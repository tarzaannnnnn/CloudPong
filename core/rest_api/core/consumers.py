import asyncio
from http.cookies import SimpleCookie
import json
import logging
import random
import re
import uuid
from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.db.models import Q
from django.utils import timezone
from rest_framework_simplejwt.tokens import AccessToken

from .models import Game, Message, Tournament, TournamentMatch, User, UserBlock

logger = logging.getLogger(__name__)


async def authenticate_ws_scope(scope):
    """Extract and validate JWT from HttpOnly access_token cookie (or query fallback).
    Rejects 2fa_pending tokens.
    """
    raw_token = None
    headers = dict(scope.get('headers', []))
    cookie_header = headers.get(b'cookie', b'').decode('utf-8', errors='ignore')
    if cookie_header:
        cookies = SimpleCookie()
        cookies.load(cookie_header)
        if 'access_token' in cookies:
            raw_token = cookies['access_token'].value

    if not raw_token:
        query_string = scope.get('query_string', b'').decode('utf-8', errors='ignore')
        params = parse_qs(query_string)
        raw_token = params.get('token', [None])[0]

    if not raw_token:
        return None

    try:
        token = AccessToken(raw_token)
        if token.get('2fa_pending'):
            return None
        user_id = token['user_id']
        return await database_sync_to_async(User.objects.get)(id=user_id)
    except Exception:
        return None


@database_sync_to_async
def is_blocked_between(user1_id, user2_id):
    return UserBlock.objects.filter(
        (Q(user_id=user1_id) & Q(blocked_user_id=user2_id))
        | (Q(user_id=user2_id) & Q(blocked_user_id=user1_id))
    ).exists()


class ChatConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.user = await authenticate_ws_scope(self.scope)
        if not self.user:
            await self.close(code=4001)
            return

        self.room_name = self.scope['url_route']['kwargs']['room_name']
        clean_me = re.sub(r'[^a-zA-Z0-9]', '', self.user.username)
        parts = self.room_name.split('_')
        is_dm_ids = (len(parts) == 3 and parts[0] == 'dm' and str(self.user.id) in parts[1:])
        is_clean_names = (len(parts) == 2 and clean_me in parts)
        is_raw_names = (self.room_name.startswith(f"{self.user.username}_") or self.room_name.endswith(f"_{self.user.username}"))
        if not (is_dm_ids or is_clean_names or is_raw_names):
            await self.close(code=4003)
            return

        self.room_group_name = f"chat_{self.room_name}"
        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, 'room_group_name'):
            await self.channel_layer.group_discard(self.room_group_name, self.channel_name)

    async def receive(self, text_data):
        try:
            data = json.loads(text_data)
        except json.JSONDecodeError:
            return

        msg_type = data.get('type', 'chat_message')
        recipient_id = data.get('recipient_id')
        if not recipient_id:
            return

        recipient = await database_sync_to_async(User.objects.filter(id=recipient_id).first)()
        if not recipient:
            await self.send(text_data=json.dumps({'error': 'Recipient not found'}))
            return

        if await is_blocked_between(self.user.id, recipient.id):
            await self.send(text_data=json.dumps({'error': 'Messaging is blocked between these users'}))
            return

        if msg_type == 'game_invite':
            room_id = str(data.get('room_id') or f"invite_{uuid.uuid4().hex[:10]}")
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'chat_message',
                    'message_type': 'game_invite',
                    'room_id': room_id,
                    'message': f"{self.user.username} invited you to a Pong match!",
                    'sender_id': self.user.id,
                    'sender_username': self.user.username,
                    'recipient_id': recipient.id,
                    'timestamp': timezone.now().isoformat(),
                    'is_emoji': False,
                },
            )
            return

        message_text = str(data.get('message', '')).strip()
        if not message_text or len(message_text) > 200:
            await self.send(text_data=json.dumps({'error': 'Message must be 1-200 characters'}))
            return

        is_emoji = bool(data.get('is_emoji', False))
        saved_msg = await self.save_message(self.user.id, recipient.id, message_text, is_emoji)

        await self.channel_layer.group_send(
            self.room_group_name,
            {
                'type': 'chat_message',
                'message_type': 'chat_message',
                'message': message_text,
                'sender_id': self.user.id,
                'sender_username': self.user.username,
                'recipient_id': recipient.id,
                'timestamp': saved_msg.timestamp.isoformat(),
                'is_emoji': is_emoji,
            },
        )

    async def chat_message(self, event):
        await self.send(text_data=json.dumps({
            'type': event.get('message_type', 'chat_message'),
            'room_id': event.get('room_id'),
            'message': event['message'],
            'sender_id': event['sender_id'],
            'sender_username': event.get('sender_username'),
            'recipient_id': event['recipient_id'],
            'timestamp': event['timestamp'],
            'is_emoji': event['is_emoji'],
        }))

    @database_sync_to_async
    def save_message(self, sender_id, recipient_id, content, is_emoji):
        return Message.objects.create(
            sender_id=sender_id,
            recipient_id=recipient_id,
            content=content,
            is_emoji=is_emoji,
        )


# --- Server-Authoritative Matchmaking & Multi-Mode Pong Engine ---

_matchmaking_lock = asyncio.Lock()
_matchmaking_queue = []  # [(user_id, username, channel_name)]


class MatchmakingConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.user = await authenticate_ws_scope(self.scope)
        if not self.user:
            await self.close(code=4001)
            return
        await self.accept()

        matched = None
        async with _matchmaking_lock:
            _matchmaking_queue[:] = [item for item in _matchmaking_queue if item[0] != self.user.id]
            if _matchmaking_queue:
                matched = _matchmaking_queue.pop(0)
            else:
                _matchmaking_queue.append((self.user.id, self.user.username, self.channel_name))

        if matched:
            opp_id, opp_username, opp_channel = matched
            room_id = f"match_{uuid.uuid4().hex[:12]}"
            await self.create_game_record(room_id, opp_id, self.user.id)
            await self.channel_layer.send(
                opp_channel,
                {
                    'type': 'match_found',
                    'room_id': room_id,
                    'opponent': self.user.username,
                    'side': 'left',
                },
            )
            await self.send(text_data=json.dumps({
                'type': 'match_found',
                'room_id': room_id,
                'opponent': opp_username,
                'side': 'right',
            }))
        else:
            await self.send(text_data=json.dumps({'type': 'waiting'}))

    async def disconnect(self, close_code):
        if hasattr(self, 'user') and self.user:
            async with _matchmaking_lock:
                _matchmaking_queue[:] = [item for item in _matchmaking_queue if item[0] != self.user.id]

    async def match_found(self, event):
        await self.send(text_data=json.dumps({
            'type': 'match_found',
            'room_id': event['room_id'],
            'opponent': event['opponent'],
            'side': event['side'],
        }))

    @database_sync_to_async
    def create_game_record(self, room_id, p1_id, p2_id):
        game = Game.objects.create(room_id=room_id, status='waiting', game_mode='online')
        game.players.add(p1_id, p2_id)
        return game


_game_rooms = {}
_game_rooms_lock = asyncio.Lock()

CANVAS_W = 800
CANVAS_H = 500
PADDLE_W = 14
PADDLE_H = 100
PADDLE_SPEED = 7.5
BALL_R = 8
WIN_SCORE = 5
AI_SPEEDS = {'easy': 3.8, 'medium': 5.5, 'hard': 7.5}


class GameConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.user = await authenticate_ws_scope(self.scope)
        if not self.user:
            await self.close(code=4001)
            return

        self.room_id = self.scope['url_route']['kwargs']['room_id']
        query_string = self.scope.get('query_string', b'').decode('utf-8', errors='ignore')
        params = parse_qs(query_string)
        mode = params.get('mode', ['online'])[0]
        if mode not in ('online', 'local', 'ai', 'tournament'):
            mode = 'online'
        difficulty = params.get('difficulty', ['medium'])[0]
        if difficulty not in AI_SPEEDS:
            difficulty = 'medium'
        tournament_id = params.get('tournament_id', [None])[0]
        round_name = params.get('round', [None])[0]

        self.group_name = f"pong_{self.room_id}"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

        async with _game_rooms_lock:
            room = _game_rooms.get(self.room_id)
            if not room:
                p1_label = self.user.username
                p2_label = 'Waiting...'
                if mode == 'local':
                    p1_label = params.get('p1', ['Player 1'])[0][:32] or 'Player 1'
                    p2_label = params.get('p2', ['Player 2'])[0][:32] or 'Player 2'
                elif mode == 'ai':
                    p2_label = f"CPU ({difficulty.capitalize()})"
                elif mode == 'tournament' and tournament_id and round_name:
                    names = await self.get_tournament_players(tournament_id, round_name)
                    if names:
                        p1_label, p2_label = names

                room = {
                    'mode': mode,
                    'difficulty': difficulty,
                    'tournament_id': tournament_id,
                    'round_name': round_name,
                    'players': [],  # [(user_id, username)]
                    'p1_label': p1_label,
                    'p2_label': p2_label,
                    'left_input': 0,
                    'right_input': 0,
                    'p1_y': CANVAS_H / 2 - PADDLE_H / 2,
                    'p2_y': CANVAS_H / 2 - PADDLE_H / 2,
                    'ball_x': CANVAS_W / 2,
                    'ball_y': CANVAS_H / 2,
                    'vx': 5.2 * random.choice([-1, 1]),
                    'vy': 3.5 * random.choice([-1, 1]),
                    'score1': 0,
                    'score2': 0,
                    'paused': False,
                    'status': 'waiting',
                    'winner': None,
                    'task': None,
                }
                _game_rooms[self.room_id] = room

            if not any(p[0] == self.user.id for p in room['players']) and len(room['players']) < 2:
                room['players'].append((self.user.id, self.user.username))
                if room['mode'] == 'online':
                    if len(room['players']) == 1:
                        room['p1_label'] = self.user.username
                    elif len(room['players']) == 2:
                        room['p2_label'] = self.user.username

            should_start = (
                (room['mode'] in ('local', 'ai', 'tournament') and len(room['players']) >= 1)
                or (room['mode'] == 'online' and len(room['players']) == 2)
            )
            if should_start and room['status'] == 'waiting':
                room['status'] = 'in_progress'
                room['task'] = asyncio.create_task(self.run_game_loop(self.room_id))

            await self.broadcast_state(room)

    async def disconnect(self, close_code):
        if hasattr(self, 'group_name'):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

        if not hasattr(self, 'room_id') or not hasattr(self, 'user') or not self.user:
            return

        async with _game_rooms_lock:
            room = _game_rooms.get(self.room_id)
            if not room:
                return
            remaining = [p for p in room['players'] if p[0] != self.user.id]
            if room['mode'] == 'online' and room['status'] == 'in_progress' and len(remaining) == 1:
                winner_id, winner_name = remaining[0]
                loser_id = self.user.id
                room['status'] = 'finished'
                room['winner'] = winner_name
                if room['task']:
                    room['task'].cancel()
                await self.persist_online_result(
                    self.room_id, room['players'], winner_id, loser_id, room['score1'], room['score2']
                )
                await self.broadcast_state(room)
            if len(remaining) == 0 or room['mode'] != 'online':
                if room['task']:
                    room['task'].cancel()
                _game_rooms.pop(self.room_id, None)

    async def receive(self, text_data):
        try:
            data = json.loads(text_data)
        except json.JSONDecodeError:
            return

        room = _game_rooms.get(self.room_id)
        if not room:
            return

        msg_type = data.get('type')
        if msg_type == 'paddle_move':
            direction = data.get('direction', 0)
            if direction not in (-1, 0, 1):
                direction = 0

            if room['mode'] == 'online':
                if len(room['players']) >= 1 and self.user.id == room['players'][0][0]:
                    room['left_input'] = direction
                elif len(room['players']) >= 2 and self.user.id == room['players'][1][0]:
                    room['right_input'] = direction
            elif room['mode'] == 'ai':
                room['left_input'] = direction
            elif room['mode'] in ('local', 'tournament'):
                side = data.get('side', 'left')
                if side == 'right':
                    room['right_input'] = direction
                else:
                    room['left_input'] = direction

        elif msg_type == 'toggle_pause' and room['mode'] in ('local', 'ai'):
            room['paused'] = not room['paused']
            await self.broadcast_state(room)

        elif msg_type == 'restart' and room['mode'] in ('local', 'ai'):
            room['score1'] = 0
            room['score2'] = 0
            room['p1_y'] = CANVAS_H / 2 - PADDLE_H / 2
            room['p2_y'] = CANVAS_H / 2 - PADDLE_H / 2
            room['winner'] = None
            room['paused'] = False
            self._reset_ball(room, direction=random.choice([-1, 1]))
            if room['status'] == 'finished':
                room['status'] = 'in_progress'
                room['task'] = asyncio.create_task(self.run_game_loop(self.room_id))
            await self.broadcast_state(room)

    async def broadcast_state(self, room):
        await self.channel_layer.group_send(
            self.group_name,
            {
                'type': 'game_state',
                'payload': {
                    'type': 'game_state',
                    'mode': room['mode'],
                    'status': room['status'],
                    'paused': room['paused'],
                    'player1': room['p1_label'],
                    'player2': room['p2_label'],
                    'p1_y': round(room['p1_y'], 1),
                    'p2_y': round(room['p2_y'], 1),
                    'ball_x': round(room['ball_x'], 1),
                    'ball_y': round(room['ball_y'], 1),
                    'score1': room['score1'],
                    'score2': room['score2'],
                    'winner': room['winner'],
                },
            },
        )

    async def game_state(self, event):
        await self.send(text_data=json.dumps(event['payload']))

    async def run_game_loop(self, room_id):
        tick = 0
        try:
            while True:
                await asyncio.sleep(1 / 60)
                room = _game_rooms.get(room_id)
                if not room or room['status'] != 'in_progress':
                    break
                if room['paused']:
                    continue

                # Update paddles
                room['p1_y'] = max(0, min(CANVAS_H - PADDLE_H, room['p1_y'] + room['left_input'] * PADDLE_SPEED))

                if room['mode'] == 'ai':
                    ai_center = room['p2_y'] + PADDLE_H / 2
                    ai_speed = AI_SPEEDS.get(room['difficulty'], 5.5)
                    target_y = room['ball_y'] if room['vx'] > 0 else CANVAS_H / 2
                    if ai_center < target_y - 12:
                        room['p2_y'] = min(CANVAS_H - PADDLE_H, room['p2_y'] + ai_speed)
                    elif ai_center > target_y + 12:
                        room['p2_y'] = max(0, room['p2_y'] - ai_speed)
                else:
                    room['p2_y'] = max(0, min(CANVAS_H - PADDLE_H, room['p2_y'] + room['right_input'] * PADDLE_SPEED))

                # Update ball
                room['ball_x'] += room['vx']
                room['ball_y'] += room['vy']

                if room['ball_y'] - BALL_R <= 0:
                    room['ball_y'] = BALL_R
                    room['vy'] = abs(room['vy'])
                elif room['ball_y'] + BALL_R >= CANVAS_H:
                    room['ball_y'] = CANVAS_H - BALL_R
                    room['vy'] = -abs(room['vy'])

                # Left paddle collision
                if room['ball_x'] - BALL_R <= 20 + PADDLE_W and room['vx'] < 0:
                    if room['p1_y'] <= room['ball_y'] <= room['p1_y'] + PADDLE_H:
                        room['ball_x'] = 20 + PADDLE_W + BALL_R
                        offset = (room['ball_y'] - (room['p1_y'] + PADDLE_H / 2)) / (PADDLE_H / 2)
                        room['vx'] = min(11.5, abs(room['vx']) * 1.05)
                        room['vy'] = offset * 6.0

                # Right paddle collision
                if room['ball_x'] + BALL_R >= CANVAS_W - 20 - PADDLE_W and room['vx'] > 0:
                    if room['p2_y'] <= room['ball_y'] <= room['p2_y'] + PADDLE_H:
                        room['ball_x'] = CANVAS_W - 20 - PADDLE_W - BALL_R
                        offset = (room['ball_y'] - (room['p2_y'] + PADDLE_H / 2)) / (PADDLE_H / 2)
                        room['vx'] = -min(11.5, abs(room['vx']) * 1.05)
                        room['vy'] = offset * 6.0

                # Scoring
                scored = False
                if room['ball_x'] < 0:
                    room['score2'] += 1
                    self._reset_ball(room, direction=1)
                    scored = True
                elif room['ball_x'] > CANVAS_W:
                    room['score1'] += 1
                    self._reset_ball(room, direction=-1)
                    scored = True

                if room['score1'] >= WIN_SCORE or room['score2'] >= WIN_SCORE:
                    p1_won = room['score1'] >= WIN_SCORE
                    room['status'] = 'finished'
                    room['winner'] = room['p1_label'] if p1_won else room['p2_label']

                    if room['mode'] == 'online' and len(room['players']) == 2:
                        w_idx = 0 if p1_won else 1
                        l_idx = 1 - w_idx
                        await self.persist_online_result(
                            room_id, room['players'],
                            room['players'][w_idx][0], room['players'][l_idx][0],
                            room['score1'], room['score2'],
                        )
                    elif room['mode'] == 'ai' and len(room['players']) >= 1:
                        await self.persist_solo_result(
                            room_id, room['players'][0][0], 'ai', p1_won, room['score1'], room['score2']
                        )
                    elif room['mode'] == 'local' and len(room['players']) >= 1:
                        await self.persist_solo_result(
                            room_id, room['players'][0][0], 'local', p1_won, room['score1'], room['score2']
                        )
                    elif room['mode'] == 'tournament' and room['tournament_id'] and room['round_name']:
                        await self.persist_tournament_result(
                            room['tournament_id'], room['round_name'],
                            room['winner'], room['score1'], room['score2'],
                        )

                    await self.broadcast_state(room)
                    break

                tick += 1
                if scored or tick % 2 == 0:
                    await self.broadcast_state(room)
        except asyncio.CancelledError:
            pass

    @staticmethod
    def _reset_ball(room, direction):
        room['ball_x'] = CANVAS_W / 2
        room['ball_y'] = CANVAS_H / 2
        room['vx'] = 5.2 * direction
        room['vy'] = 3.5 * random.choice([-1, 1])

    @database_sync_to_async
    def get_tournament_players(self, tournament_id, round_name):
        round_map = {'semifinal1': 'semifinal_1', 'semifinal2': 'semifinal_2', 'final': 'final'}
        db_round = round_map.get(round_name, round_name)
        match = TournamentMatch.objects.filter(tournament_id=tournament_id, round_name=db_round).first()
        if match:
            return match.player1_name, match.player2_name
        return None

    @database_sync_to_async
    def persist_tournament_result(self, tournament_id, round_name, winner_name, s1, s2):
        round_map = {'semifinal1': 'semifinal_1', 'semifinal2': 'semifinal_2', 'final': 'final'}
        db_round = round_map.get(round_name, round_name)
        tournament = Tournament.objects.filter(id=tournament_id).first()
        if not tournament:
            return
        match = tournament.matches.filter(round_name=db_round).first()
        if not match or match.status == 'completed':
            return
        match.winner_name = winner_name
        match.player1_score = s1
        match.player2_score = s2
        match.status = 'completed'
        match.save()

        if db_round in ('semifinal_1', 'semifinal_2'):
            final = tournament.matches.filter(round_name='final').first()
            if final:
                if db_round == 'semifinal_1':
                    final.player1_name = winner_name
                else:
                    final.player2_name = winner_name
                final.save()
        elif db_round == 'final':
            tournament.winner = winner_name
            tournament.status = 'completed'
            tournament.save()

    @database_sync_to_async
    def persist_solo_result(self, room_id, user_id, mode, user_won, s1, s2):
        game = Game.objects.create(
            room_id=room_id,
            game_mode=mode,
            status='finished',
            winner_id=user_id if user_won else None,
            player1_score=s1,
            player2_score=s2,
            end_time=timezone.now(),
        )
        game.players.add(user_id)
        if mode == 'ai':
            user = User.objects.filter(id=user_id).first()
            if user:
                user.total_games += 1
                if user_won:
                    user.wins += 1
                else:
                    user.losses += 1
                user.save(update_fields=['total_games', 'wins', 'losses'])

    @database_sync_to_async
    def persist_online_result(self, room_id, players, winner_id, loser_id, s1, s2):
        game = Game.objects.filter(room_id=room_id).first()
        if not game:
            game = Game.objects.create(room_id=room_id, game_mode='online')
            game.players.add(*(p[0] for p in players))
        if game.status == 'finished':
            return
        game.winner_id = winner_id
        game.player1_score = s1
        game.player2_score = s2
        game.status = 'finished'
        game.end_time = timezone.now()
        game.save()

        winner = User.objects.filter(id=winner_id).first()
        loser = User.objects.filter(id=loser_id).first()
        if winner:
            winner.total_games += 1
            winner.wins += 1
            winner.save(update_fields=['total_games', 'wins'])
        if loser:
            loser.total_games += 1
            loser.losses += 1
            loser.save(update_fields=['total_games', 'losses'])
