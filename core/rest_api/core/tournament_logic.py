import uuid
from .models import TournamentMatch

ROUND_ADVANCE_MAP = {
    'quarterfinal_1': ('semifinal_1', 'player1_name'),
    'quarterfinal_2': ('semifinal_1', 'player2_name'),
    'quarterfinal_3': ('semifinal_2', 'player1_name'),
    'quarterfinal_4': ('semifinal_2', 'player2_name'),
    'semifinal_1': ('final', 'player1_name'),
    'semifinal_2': ('final', 'player2_name'),
}


def generate_bracket_matches(tournament):
    """Create initial bracket matches for 4-player or 8-player tournaments."""
    players = tournament.players or []
    is_online = tournament.mode == 'online'

    def make_room(round_name):
        return f"tourn_{tournament.id}_{round_name}_{uuid.uuid4().hex[:6]}" if is_online else None

    if tournament.size == 8 and len(players) == 8:
        for i in range(4):
            rname = f"quarterfinal_{i + 1}"
            TournamentMatch.objects.create(
                tournament=tournament,
                round_name=rname,
                player1_name=players[i * 2],
                player2_name=players[i * 2 + 1],
                room_id=make_room(rname),
            )
        for i in range(2):
            rname = f"semifinal_{i + 1}"
            TournamentMatch.objects.create(
                tournament=tournament,
                round_name=rname,
                player1_name='TBD',
                player2_name='TBD',
                room_id=make_room(rname),
            )
    else:
        for i in range(2):
            rname = f"semifinal_{i + 1}"
            TournamentMatch.objects.create(
                tournament=tournament,
                round_name=rname,
                player1_name=players[i * 2],
                player2_name=players[i * 2 + 1],
                room_id=make_room(rname),
            )

    TournamentMatch.objects.create(
        tournament=tournament,
        round_name='final',
        player1_name='TBD',
        player2_name='TBD',
        room_id=make_room('final'),
    )


def advance_tournament_match(tournament, round_name, winner_name, p1_score=0, p2_score=0):
    """Mark match complete and advance winner into the next bracket slot."""
    match = tournament.matches.filter(round_name=round_name).first()
    if not match:
        return None, 'Match not found'
    if winner_name not in (match.player1_name, match.player2_name):
        return None, 'Winner must be one of the match players'
    if match.status == 'completed':
        return tournament, None

    match.winner_name = winner_name
    match.player1_score = p1_score
    match.player2_score = p2_score
    match.status = 'completed'
    match.save()

    if round_name in ROUND_ADVANCE_MAP:
        next_round, attr = ROUND_ADVANCE_MAP[round_name]
        next_match = tournament.matches.filter(round_name=next_round).first()
        if next_match:
            setattr(next_match, attr, winner_name)
            next_match.save()
    elif round_name == 'final':
        tournament.winner = winner_name
        tournament.status = 'completed'
        tournament.save()

    return tournament, None
