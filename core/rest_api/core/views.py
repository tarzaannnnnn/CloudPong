from base64 import b64encode
from io import BytesIO
import logging
import os

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from PIL import Image
import qrcode
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db.models import Count, Q
from django.http import HttpResponse
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from django_otp import devices_for_user
from django_otp.plugins.otp_totp.models import TOTPDevice
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.filters import SearchFilter
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView

from .authentication import (
    clear_auth_cookies,
    create_2fa_pending_token,
    set_2fa_pending_cookie,
    set_auth_cookies,
)
from .avatar import generate_default_avatar_svg
from .consumers import get_online_user_ids
from .models import (
    FriendRequest,
    Friendship,
    Game,
    Message,
    Post,
    PostComment,
    PostVote,
    Tournament,
    User,
    UserBlock,
)
from .serializers import (
    FriendRequestSerializer,
    FriendshipSerializer,
    GameSerializer,
    MessageSerializer,
    PostCommentSerializer,
    PostSerializer,
    PublicUserSerializer,
    TournamentSerializer,
    UserBlockSerializer,
    UserSerializer,
)
from .tournament_logic import advance_tournament_match, generate_bracket_matches

logger = logging.getLogger(__name__)

MAX_AVATAR_BYTES = 2 * 1024 * 1024
ALLOWED_IMAGE_FORMATS = {'PNG', 'JPEG', 'WEBP'}


class OTPVerifyThrottle(UserRateThrottle):
    scope = 'otp'


class LoginRateThrottle(AnonRateThrottle):
    scope = 'login'


def _notify_user(user_id: int, payload: dict):
    try:
        channel_layer = get_channel_layer()
        if channel_layer:
            async_to_sync(channel_layer.group_send)(
                f"user_{user_id}",
                {'type': 'push_notification', 'payload': payload},
            )
    except Exception as exc:
        logger.warning(f"Notification push failed for user {user_id}: {exc}")


def _broadcast_tournament(tournament, request=None):
    try:
        channel_layer = get_channel_layer()
        if channel_layer:
            data = TournamentSerializer(tournament, context={'request': request} if request else {}).data
            async_to_sync(channel_layer.group_send)(
                f"tournament_{tournament.id}",
                {'type': 'tournament_update', 'payload': {'type': 'tournament_update', 'tournament': data}},
            )
    except Exception as exc:
        logger.warning(f"Tournament broadcast failed: {exc}")


def _validate_and_save_avatar(user, uploaded_file):
    if uploaded_file.size > MAX_AVATAR_BYTES:
        return 'Image file size must be 2 MB or less.'
    ext = os.path.splitext(uploaded_file.name)[1].lower()
    if ext not in {'.png', '.jpg', '.jpeg', '.webp'}:
        return 'Unsupported image extension. Allowed: png, jpg, jpeg, webp.'
    try:
        img = Image.open(uploaded_file)
        img.verify()
        if img.format not in ALLOWED_IMAGE_FORMATS:
            return 'Unsupported image format.'
        uploaded_file.seek(0)
    except Exception:
        return 'Invalid or corrupted image file.'

    if user.profile_picture and user.profile_picture.name:
        user.profile_picture.delete(save=False)
    user.profile_picture = uploaded_file
    user.save()
    return None


def _extract_2fa_user(request):
    if request.user and request.user.is_authenticated:
        return request.user, None
    raw_token = (
        request.COOKIES.get('tfa_pending_token')
        or request.headers.get('Authorization', '').replace('Bearer ', '').strip()
        or request.data.get('temporary_token')
    )
    if not raw_token:
        return None, 'Verification token required'
    try:
        token_obj = AccessToken(raw_token)
        user = User.objects.get(id=token_obj['user_id'])
        return user, None
    except Exception:
        return None, 'Invalid or expired verification token'


class CSRFTokenView(APIView):
    permission_classes = [AllowAny]

    @method_decorator(ensure_csrf_cookie)
    def get(self, request):
        return Response({'detail': 'CSRF cookie set'}, status=status.HTTP_200_OK)


class UserAvatarView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, username):
        user = User.objects.filter(username=username).first()
        display_name = (
            (f"{user.first_name} {user.last_name}".strip() or user.username)
            if user
            else username
        )
        svg = generate_default_avatar_svg(display_name)
        return HttpResponse(svg, content_type='image/svg+xml')


class UserProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = UserSerializer(request.user, context={'request': request})
        return Response(serializer.data, status=status.HTTP_200_OK)

    def patch(self, request):
        serializer = UserSerializer(
            request.user, data=request.data, partial=True, context={'request': request}
        )
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class ProfilePictureUploadView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser]

    def post(self, request):
        if 'profile_picture' not in request.FILES:
            return Response({'error': 'No file uploaded'}, status=status.HTTP_400_BAD_REQUEST)
        error = _validate_and_save_avatar(request.user, request.FILES['profile_picture'])
        if error:
            return Response({'error': error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            UserSerializer(request.user, context={'request': request}).data,
            status=status.HTTP_200_OK,
        )


class UserViewSet(viewsets.ModelViewSet):
    queryset = User.objects.all()
    serializer_class = UserSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [SearchFilter]
    search_fields = ['username', 'first_name', 'last_name']

    def get_permissions(self):
        if self.action in ['get_2fa_qr', 'verify_2fa']:
            return [AllowAny()]
        return [IsAuthenticated()]

    def get_object(self):
        if self.action in ['update', 'partial_update', 'destroy', 'profile_picture', 'enable_2fa']:
            return self.request.user
        if self.action == 'retrieve':
            lookup_url_kwarg = self.lookup_url_kwarg or self.lookup_field
            lookup_value = self.kwargs.get(lookup_url_kwarg)
            if lookup_value == 'me' or str(lookup_value) == str(self.request.user.id):
                return self.request.user
        return super().get_object()

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        serializer = PublicUserSerializer(queryset, many=True, context={'request': request})
        return Response(serializer.data)

    def create(self, request, *args, **kwargs):
        return Response({'error': 'Use /api/auth/register/'}, status=status.HTTP_405_METHOD_NOT_ALLOWED)

    @action(detail=False, methods=['post'], url_path='profile-picture', parser_classes=[MultiPartParser])
    def profile_picture(self, request):
        if 'profile_picture' not in request.FILES:
            return Response({'error': 'No file provided'}, status=status.HTTP_400_BAD_REQUEST)
        error = _validate_and_save_avatar(request.user, request.FILES['profile_picture'])
        if error:
            return Response({'error': error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            UserSerializer(request.user, context={'request': request}).data,
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=['get'], url_path='2fa/enable')
    def enable_2fa(self, request):
        user = request.user
        if user.is_2fa_enabled:
            return Response({'error': '2FA already enabled'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            TOTPDevice.objects.filter(user=user, confirmed=False).delete()
            device = TOTPDevice.objects.create(
                user=user, name=f"{user.username}_authenticator", confirmed=False
            )
            qr = qrcode.QRCode(version=1, box_size=10, border=4)
            qr.add_data(device.config_url)
            qr.make(fit=True)
            img = qr.make_image(fill_color="black", back_color="white")
            buffer = BytesIO()
            img.save(buffer, format='PNG')
            qr_code = b64encode(buffer.getvalue()).decode('utf-8')
            return Response({'qr_code': f'data:image/png;base64,{qr_code}'}, status=status.HTTP_200_OK)
        except Exception as e:
            logger.error(f"2FA setup failed: {e}")
            return Response({'error': '2FA configuration error'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=False, methods=['post'], url_path='2fa/disable')
    def disable_2fa(self, request):
        user = request.user
        if not user.is_2fa_enabled:
            return Response({'error': '2FA is not enabled'}, status=status.HTTP_400_BAD_REQUEST)
        TOTPDevice.objects.filter(user=user).delete()
        user.is_2fa_enabled = False
        user.save()
        return Response({'is_2fa_enabled': False}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='2fa/qr', permission_classes=[AllowAny])
    def get_2fa_qr(self, request):
        user, err = _extract_2fa_user(request)
        if err:
            return Response({'error': err}, status=status.HTTP_401_UNAUTHORIZED)
        if not user.is_2fa_enabled:
            return Response({'error': '2FA not enabled for this user'}, status=status.HTTP_400_BAD_REQUEST)
        device = TOTPDevice.objects.filter(user=user, confirmed=True).first() or TOTPDevice.objects.filter(user=user).first()
        if not device:
            return Response({'error': 'No 2FA device found'}, status=status.HTTP_400_BAD_REQUEST)
        qr = qrcode.QRCode(version=1, box_size=10, border=4)
        qr.add_data(device.config_url)
        qr.make(fit=True)
        img = qr.make_image(fill_color="black", back_color="white")
        buffer = BytesIO()
        img.save(buffer, format='PNG')
        qr_code = b64encode(buffer.getvalue()).decode('utf-8')
        return Response({'qr_code': f'data:image/png;base64,{qr_code}'}, status=status.HTTP_200_OK)

    @action(
        detail=False,
        methods=['post'],
        url_path='2fa/verify',
        permission_classes=[AllowAny],
        throttle_classes=[OTPVerifyThrottle],
    )
    def verify_2fa(self, request):
        code = str(request.data.get('code', '')).strip()
        if not code:
            return Response({'error': 'Verification code required'}, status=status.HTTP_400_BAD_REQUEST)
        user, err = _extract_2fa_user(request)
        if err:
            return Response({'error': err}, status=status.HTTP_401_UNAUTHORIZED)

        for device in TOTPDevice.objects.filter(user=user):
            if device.verify_token(code):
                if not device.confirmed:
                    device.confirmed = True
                    device.save()
                if not user.is_2fa_enabled:
                    user.is_2fa_enabled = True
                    user.save()
                refresh = RefreshToken.for_user(user)
                resp = Response(
                    {
                        'is_2fa_enabled': user.is_2fa_enabled,
                        'user': UserSerializer(user, context={'request': request}).data,
                    },
                    status=status.HTTP_200_OK,
                )
                set_auth_cookies(resp, refresh)
                return resp
        return Response({'error': 'Invalid 2FA code'}, status=status.HTTP_400_BAD_REQUEST)


class PublicUserView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, id=None, username=None):
        user = None
        if id is not None:
            user = User.objects.filter(id=id).first()
        elif username is not None:
            user = User.objects.filter(username=username).first() or User.objects.filter(username__iexact=username).first()
        else:
            return Response({'error': 'ID or username required'}, status=status.HTTP_400_BAD_REQUEST)
        if not user:
            return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)
        return Response(PublicUserSerializer(user, context={'request': request}).data, status=status.HTTP_200_OK)


class FriendRequestViewSet(viewsets.ModelViewSet):
    serializer_class = FriendRequestSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return FriendRequest.objects.filter(
            Q(from_user=self.request.user) | Q(to_user=self.request.user)
        )

    @action(detail=False, methods=['GET'], url_path='status/(?P<user_id>[^/.]+)')
    def check_status(self, request, user_id=None):
        target_user = (
            User.objects.filter(id=user_id).first()
            if user_id.isdigit()
            else User.objects.filter(username__iexact=user_id).first()
        )
        if not target_user:
            return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)

        is_blocked = UserBlock.objects.filter(
            (Q(user=request.user) & Q(blocked_user=target_user))
            | (Q(user=target_user) & Q(blocked_user=request.user))
        ).exists()
        if is_blocked:
            blocked_by_me = UserBlock.objects.filter(user=request.user, blocked_user=target_user).exists()
            return Response({'status': 'blocked', 'blocked_by_me': blocked_by_me, 'message': 'User is blocked'})

        if Friendship.objects.filter(
            Q(user=request.user, friend=target_user) | Q(user=target_user, friend=request.user)
        ).exists():
            return Response({'status': 'accepted', 'message': 'Already friends'})

        sent = FriendRequest.objects.filter(from_user=request.user, to_user=target_user, status='pending').first()
        if sent:
            return Response({'status': 'pending', 'request_id': sent.id, 'message': 'Friend request sent'})

        received = FriendRequest.objects.filter(from_user=target_user, to_user=request.user, status='pending').first()
        if received:
            return Response({'status': 'received', 'request_id': received.id, 'message': 'Friend request received'})

        return Response({'status': 'none', 'message': 'No friendship or requests'})

    def perform_create(self, serializer):
        to_user_id = serializer.validated_data.get('to_user_id')
        if to_user_id == self.request.user.id:
            raise serializers.ValidationError({'to_user_id': 'Cannot send friend request to yourself'})
        if UserBlock.objects.filter(
            (Q(user=self.request.user) & Q(blocked_user_id=to_user_id))
            | (Q(user_id=to_user_id) & Q(blocked_user=self.request.user))
        ).exists():
            raise serializers.ValidationError({'detail': 'Cannot send request to blocked user'})
        if FriendRequest.objects.filter(from_user=self.request.user, to_user_id=to_user_id, status='pending').exists():
            raise serializers.ValidationError({'detail': 'Friend request already sent'})
        FriendRequest.objects.filter(from_user=self.request.user, to_user_id=to_user_id).delete()
        fr = serializer.save(from_user=self.request.user)
        _notify_user(to_user_id, {
            'type': 'friend_request',
            'from_username': self.request.user.username,
            'message': f"{self.request.user.username} sent you a friend request.",
        })

    @action(detail=False, methods=['DELETE'], url_path='cancel/(?P<user_id>[^/.]+)')
    def cancel_request(self, request, user_id=None):
        user = User.objects.filter(id=user_id).first()
        if not user:
            return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)
        deleted_count = FriendRequest.objects.filter(from_user=request.user, to_user=user).delete()[0]
        msg = 'Friend request cancelled' if deleted_count > 0 else 'No friend request found'
        return Response({'detail': msg}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['PATCH'], url_path='accept')
    def accept(self, request, pk=None):
        friend_request = self.get_object()
        if friend_request.to_user != request.user:
            return Response({'error': 'You can only accept requests sent to you'}, status=status.HTTP_403_FORBIDDEN)
        friend_request.status = 'accepted'
        friend_request.save()
        Friendship.objects.get_or_create(user=friend_request.from_user, friend=friend_request.to_user)
        Friendship.objects.get_or_create(user=friend_request.to_user, friend=friend_request.from_user)
        return Response({'message': 'Friend request accepted'}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['PATCH'], url_path='reject')
    def reject(self, request, pk=None):
        friend_request = self.get_object()
        if friend_request.to_user != request.user:
            return Response({'error': 'You can only reject requests sent to you'}, status=status.HTTP_403_FORBIDDEN)
        friend_request.status = 'rejected'
        friend_request.save()
        return Response({'message': 'Friend request rejected'}, status=status.HTTP_200_OK)


class FriendshipViewSet(viewsets.ModelViewSet):
    queryset = Friendship.objects.all()
    serializer_class = FriendshipSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'delete', 'head', 'options']

    def get_queryset(self):
        user_id = self.request.query_params.get('user_id')
        if user_id:
            target = User.objects.filter(id=user_id).first()
            return Friendship.objects.filter(user=target) if target else Friendship.objects.none()
        return Friendship.objects.filter(user=self.request.user)

    @action(detail=False, methods=['GET'], url_path='online')
    def online_friends(self, request):
        online_ids = get_online_user_ids()
        friend_ids = list(
            Friendship.objects.filter(user=request.user).values_list('friend_id', flat=True)
        )
        return Response({'online_friend_ids': [fid for fid in friend_ids if fid in online_ids]})

    @action(detail=False, methods=['GET'], url_path='by-user/(?P<user_id>[^/.]+)')
    def get_user_friends(self, request, user_id=None):
        target_user = User.objects.filter(id=user_id).first()
        if not target_user:
            return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)
        friendships = Friendship.objects.filter(user=target_user)
        return Response(self.get_serializer(friendships, many=True).data)

    @action(detail=False, methods=['DELETE'], url_path='remove/(?P<friend_id>[^/.]+)')
    def remove_friend(self, request, friend_id=None):
        friend = User.objects.filter(id=friend_id).first()
        if not friend:
            return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)
        f1 = Friendship.objects.filter(user=request.user, friend=friend)
        f2 = Friendship.objects.filter(user=friend, friend=request.user)
        if not f1.exists() and not f2.exists():
            return Response({'error': 'Friendship does not exist'}, status=status.HTTP_404_NOT_FOUND)
        f1.delete()
        f2.delete()
        return Response({'message': 'Friend removed successfully'}, status=status.HTTP_200_OK)


class UserBlockViewSet(viewsets.ModelViewSet):
    serializer_class = UserBlockSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return UserBlock.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        blocked_user_id = serializer.validated_data.get('blocked_user_id')
        if blocked_user_id == self.request.user.id:
            raise serializers.ValidationError('You cannot block yourself')
        blocked_user = User.objects.filter(id=blocked_user_id).first()
        if not blocked_user:
            raise serializers.ValidationError('User not found')
        Friendship.objects.filter(
            (Q(user=self.request.user) & Q(friend=blocked_user))
            | (Q(user=blocked_user) & Q(friend=self.request.user))
        ).delete()
        FriendRequest.objects.filter(
            (Q(from_user=self.request.user) & Q(to_user=blocked_user))
            | (Q(from_user=blocked_user) & Q(to_user=self.request.user))
        ).delete()
        serializer.save(user=self.request.user)

    @action(detail=False, methods=['DELETE'], url_path='unblock/(?P<user_id>[^/.]+)')
    def unblock_user(self, request, user_id=None):
        blocked_user = User.objects.filter(id=user_id).first()
        if not blocked_user:
            return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)
        block = UserBlock.objects.filter(user=request.user, blocked_user=blocked_user).first()
        if not block:
            return Response({'error': 'User is not blocked'}, status=status.HTTP_404_NOT_FOUND)
        block.delete()
        return Response({'message': 'User unblocked successfully'}, status=status.HTTP_200_OK)


class FriendshipStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, user_id):
        return FriendRequestViewSet.as_view({'get': 'check_status'})(request._request, user_id=user_id)


class GameViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Game.objects.all().order_by('-start_time')
    serializer_class = GameSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Game.objects.filter(players=self.request.user).order_by('-start_time')


class TournamentViewSet(viewsets.ModelViewSet):
    serializer_class = TournamentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        return Tournament.objects.filter(
            Q(creator=user)
            | Q(participants=user)
            | Q(invited_users=user)
            | Q(mode='online', status='open')
        ).distinct().order_by('-created_at')

    def create(self, request, *args, **kwargs):
        name = str(request.data.get('name', 'CloudPong Cup')).strip()[:100] or 'CloudPong Cup'
        mode = request.data.get('mode', 'local')
        if mode not in ('local', 'online'):
            return Response({'error': 'Mode must be local or online'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            size = int(request.data.get('size', 4))
        except (TypeError, ValueError):
            size = 4
        if size not in (4, 8):
            return Response({'error': 'Tournament size must be 4 or 8'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            win_score = int(request.data.get('win_score', 5))
        except (TypeError, ValueError):
            win_score = 5
        if win_score not in (5, 7, 11):
            win_score = 5

        if mode == 'local':
            players = request.data.get('players', [])
            if not isinstance(players, list) or len(players) != size:
                return Response(
                    {'error': f'Exactly {size} player names are required'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            clean_players = [str(p).strip()[:32] for p in players]
            if any(not p for p in clean_players) or len(set(clean_players)) != size:
                return Response(
                    {'error': f'All {size} player names must be non-empty and unique'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            tournament = Tournament.objects.create(
                name=name,
                mode='local',
                size=size,
                win_score=win_score,
                creator=request.user,
                players=clean_players,
                status='in_progress',
            )
            generate_bracket_matches(tournament)
        else:
            tournament = Tournament.objects.create(
                name=name,
                mode='online',
                size=size,
                win_score=win_score,
                creator=request.user,
                players=[request.user.username],
                status='open',
            )
            tournament.participants.add(request.user)

        return Response(
            TournamentSerializer(tournament, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=['post'], url_path='join')
    def join(self, request, pk=None):
        tournament = self.get_object()
        if tournament.mode != 'online':
            return Response({'error': 'Only online tournaments can be joined'}, status=status.HTTP_400_BAD_REQUEST)
        if tournament.status != 'open':
            return Response({'error': 'Tournament is no longer open'}, status=status.HTTP_400_BAD_REQUEST)
        if tournament.participants.filter(id=request.user.id).exists():
            return Response(TournamentSerializer(tournament, context={'request': request}).data)

        if tournament.participants.count() >= tournament.size:
            return Response({'error': 'Tournament is full'}, status=status.HTTP_400_BAD_REQUEST)

        tournament.participants.add(request.user)
        players = list(tournament.players or [])
        if request.user.username not in players:
            players.append(request.user.username)
        tournament.players = players

        if len(players) == tournament.size:
            tournament.status = 'in_progress'
            tournament.save()
            generate_bracket_matches(tournament)
        else:
            tournament.save()

        _broadcast_tournament(tournament, request)
        return Response(
            TournamentSerializer(tournament, context={'request': request}).data,
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=['post'], url_path='invite')
    def invite(self, request, pk=None):
        tournament = self.get_object()
        if tournament.mode != 'online':
            return Response({'error': 'Invites are only for online tournaments'}, status=status.HTTP_400_BAD_REQUEST)
        if tournament.creator != request.user:
            return Response({'error': 'Only the tournament host can send invites'}, status=status.HTTP_403_FORBIDDEN)

        user_id = request.data.get('user_id')
        username = (request.data.get('username') or '').strip()
        target = (
            User.objects.filter(id=user_id).first()
            if user_id
            else User.objects.filter(username__iexact=username).first()
        )
        if not target:
            return Response({'error': 'Target user not found'}, status=status.HTTP_404_NOT_FOUND)
        if target == request.user:
            return Response({'error': 'Cannot invite yourself'}, status=status.HTTP_400_BAD_REQUEST)
        if UserBlock.objects.filter(
            (Q(user=request.user) & Q(blocked_user=target))
            | (Q(user=target) & Q(blocked_user=request.user))
        ).exists():
            return Response({'error': 'Cannot invite blocked user'}, status=status.HTTP_400_BAD_REQUEST)

        tournament.invited_users.add(target)
        Message.objects.create(
            sender=request.user,
            recipient=target,
            content=f"Invited you to online tournament: {tournament.name} ({tournament.size}P)",
            message_type='tournament_invite',
            metadata={'tournament_id': tournament.id, 'tournament_name': tournament.name},
        )
        _notify_user(target.id, {
            'type': 'tournament_invite',
            'tournament_id': tournament.id,
            'tournament_name': tournament.name,
            'from_username': request.user.username,
            'message': f"{request.user.username} invited you to {tournament.name}",
        })
        _broadcast_tournament(tournament, request)
        return Response(
            TournamentSerializer(tournament, context={'request': request}).data,
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=['post'], url_path='report-match')
    def report_match(self, request, pk=None):
        tournament = self.get_object()
        if tournament.creator != request.user:
            return Response({'error': 'Only host can report local matches'}, status=status.HTTP_403_FORBIDDEN)
        round_name = request.data.get('round_name')
        winner_name = str(request.data.get('winner_name', '')).strip()
        p1_score = int(request.data.get('player1_score', 0))
        p2_score = int(request.data.get('player2_score', 0))

        updated, err = advance_tournament_match(tournament, round_name, winner_name, p1_score, p2_score)
        if err:
            return Response({'error': err}, status=status.HTTP_400_BAD_REQUEST)
        _broadcast_tournament(updated, request)
        return Response(
            TournamentSerializer(updated, context={'request': request}).data,
            status=status.HTTP_200_OK,
        )


class LoginView(APIView):
    permission_classes = [AllowAny]
    renderer_classes = [JSONRenderer]
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        username = (request.data.get('username') or '').strip()
        email = (request.data.get('email') or '').strip()
        password = request.data.get('password')

        if not password or not (username or email):
            return Response(
                {'error': 'Username or email and password are required'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        authenticated_user = None
        if email:
            authenticated_user = authenticate(request, email=email, password=password)
        elif username:
            authenticated_user = authenticate(request, username=username, password=password)

        if authenticated_user is None:
            return Response({'error': 'Invalid credentials'}, status=status.HTTP_401_UNAUTHORIZED)

        if authenticated_user.is_2fa_enabled:
            pending_token = create_2fa_pending_token(authenticated_user)
            resp = Response(
                {'status': '2fa_required', 'user_id': authenticated_user.id},
                status=status.HTTP_200_OK,
            )
            set_2fa_pending_cookie(resp, pending_token)
            return resp

        refresh = RefreshToken.for_user(authenticated_user)
        resp = Response(
            {
                'status': 'authenticated',
                'user': UserSerializer(authenticated_user, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )
        set_auth_cookies(resp, refresh)
        return resp


class LogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        raw_refresh = request.COOKIES.get('refresh_token') or request.data.get('refresh')
        if raw_refresh:
            try:
                token = RefreshToken(raw_refresh)
                token.blacklist()
            except TokenError:
                pass
        resp = Response({'detail': 'Logged out'}, status=status.HTTP_200_OK)
        clear_auth_cookies(resp)
        return resp


class RegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        username = (request.data.get('username') or '').strip()
        email = (request.data.get('email') or '').strip().lower()
        password = request.data.get('password') or ''
        first_name = (request.data.get('first_name') or '').strip()
        last_name = (request.data.get('last_name') or '').strip()

        if not all([username, email, password]):
            return Response(
                {'error': 'Username, email, and password are required'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            validate_email(email)
        except DjangoValidationError:
            return Response({'error': 'Invalid email address'}, status=status.HTTP_400_BAD_REQUEST)

        if User.objects.filter(username__iexact=username).exists():
            return Response({'error': 'Username already exists'}, status=status.HTTP_400_BAD_REQUEST)

        if User.objects.filter(email__iexact=email).exists():
            return Response({'error': 'Email already exists'}, status=status.HTTP_400_BAD_REQUEST)

        temp_user = User(username=username, email=email, first_name=first_name, last_name=last_name)
        try:
            validate_password(password, user=temp_user)
        except DjangoValidationError as e:
            return Response({'error': ' '.join(e.messages)}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.create_user(
            username=username,
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name,
        )
        refresh = RefreshToken.for_user(user)
        resp = Response(
            {
                'status': 'authenticated',
                'user': UserSerializer(user, context={'request': request}).data,
            },
            status=status.HTTP_201_CREATED,
        )
        set_auth_cookies(resp, refresh)
        return resp


class Verify2FAView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [OTPVerifyThrottle]

    def post(self, request):
        code = str(request.data.get('code', '')).strip()
        if not code:
            return Response({'error': 'Verification code is required'}, status=status.HTTP_400_BAD_REQUEST)
        user, err = _extract_2fa_user(request)
        if err:
            return Response({'error': err}, status=status.HTTP_401_UNAUTHORIZED)

        for device in devices_for_user(user):
            if device.verify_token(code):
                refresh = RefreshToken.for_user(user)
                resp = Response(
                    {'user': UserSerializer(user, context={'request': request}).data},
                    status=status.HTTP_200_OK,
                )
                set_auth_cookies(resp, refresh)
                return resp
        return Response({'error': 'Invalid 2FA code'}, status=status.HTTP_400_BAD_REQUEST)


class LeaderboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        users = User.objects.order_by('-wins', 'losses', '-total_games', 'username')[:50]
        return Response(PublicUserSerializer(users, many=True, context={'request': request}).data)


class DashboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, user_id=None):
        if user_id:
            user = (
                User.objects.filter(id=user_id).first()
                if user_id.isdigit()
                else User.objects.filter(username__iexact=user_id).first()
            )
            if not user:
                return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)
        else:
            user = request.user

        games = Game.objects.filter(players=user).order_by('-start_time')[:20]
        return Response({
            'total_games': user.total_games,
            'wins': user.wins,
            'losses': user.losses,
            'draws': user.draws,
            'win_rate': user.win_rate,
            'game_history': GameSerializer(games, many=True, context={'request': request}).data,
        })


class IsAuthenticatedView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(
            {
                'authenticated': True,
                'user': UserSerializer(request.user, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class CustomTokenRefreshView(TokenRefreshView):
    def post(self, request, *args, **kwargs):
        raw_refresh = request.COOKIES.get('refresh_token') or request.data.get('refresh')
        if not raw_refresh:
            return Response({'error': 'Refresh token required'}, status=status.HTTP_401_UNAUTHORIZED)
        try:
            old_refresh = RefreshToken(raw_refresh)
            user_id = old_refresh['user_id']
            user = User.objects.get(id=user_id)
            old_refresh.blacklist()
            new_refresh = RefreshToken.for_user(user)
            resp = Response({'detail': 'Token refreshed'}, status=status.HTTP_200_OK)
            set_auth_cookies(resp, new_refresh)
            return resp
        except (User.DoesNotExist, TokenError, InvalidToken):
            resp = Response({'error': 'Invalid or expired refresh token'}, status=status.HTTP_401_UNAUTHORIZED)
            clear_auth_cookies(resp)
            return resp


class UserSearchView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        query = (request.query_params.get('search') or '').strip()
        if not query:
            return Response([], status=status.HTTP_200_OK)
        users = User.objects.filter(
            Q(username__icontains=query)
            | Q(first_name__icontains=query)
            | Q(last_name__icontains=query)
        ).exclude(id=request.user.id)[:8]
        return Response(
            PublicUserSerializer(users, many=True, context={'request': request}).data,
            status=status.HTTP_200_OK,
        )


class MessageViewSet(viewsets.ModelViewSet):
    serializer_class = MessageSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'post', 'head', 'options']

    def perform_create(self, serializer):
        msg = serializer.save()
        _notify_user(msg.recipient_id, {
            'type': 'chat_message',
            'sender_id': self.request.user.id,
            'from_username': self.request.user.username,
            'message': f"{self.request.user.username}: {msg.content[:80]}",
        })

    def get_queryset(self):
        user = self.request.user
        blocked_ids = set(
            UserBlock.objects.filter(user=user).values_list('blocked_user_id', flat=True)
        ) | set(
            UserBlock.objects.filter(blocked_user=user).values_list('user_id', flat=True)
        )
        recipient_id = self.request.query_params.get('recipient_id')
        if recipient_id:
            if recipient_id.isdigit() and int(recipient_id) in blocked_ids:
                return Message.objects.none()
            return Message.objects.filter(
                (Q(sender=user) & Q(recipient_id=recipient_id))
                | (Q(sender_id=recipient_id) & Q(recipient=user))
            ).order_by('timestamp')
        return Message.objects.filter(
            (Q(sender=user) & ~Q(recipient_id__in=blocked_ids))
            | (Q(recipient=user) & ~Q(sender_id__in=blocked_ids))
        ).order_by('timestamp')

    @action(detail=False, methods=['get'], url_path='unread-counts')
    def unread_counts(self, request):
        rows = (
            Message.objects.filter(recipient=request.user, is_read=False)
            .values('sender_id')
            .annotate(count=Count('id'))
        )
        return Response({str(r['sender_id']): r['count'] for r in rows})

    @action(detail=False, methods=['post'], url_path='mark-read')
    def mark_read(self, request):
        sender_id = request.data.get('sender_id')
        if not sender_id:
            return Response({'error': 'sender_id required'}, status=status.HTTP_400_BAD_REQUEST)
        updated = Message.objects.filter(
            sender_id=sender_id, recipient=request.user, is_read=False
        ).update(is_read=True)
        return Response({'marked': updated})


class PostViewSet(viewsets.ModelViewSet):
    serializer_class = PostSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'post', 'delete', 'head', 'options']

    def get_queryset(self):
        user = self.request.user
        blocked_ids = set(
            UserBlock.objects.filter(user=user).values_list('blocked_user_id', flat=True)
        ) | set(
            UserBlock.objects.filter(blocked_user=user).values_list('user_id', flat=True)
        )
        qs = (
            Post.objects.exclude(author_id__in=blocked_ids)
            .select_related('author')
            .prefetch_related('votes', 'comments__author')
        )
        category = self.request.query_params.get('category')
        if category and category in ('discussion', 'highlight', 'lfg', 'tournament'):
            qs = qs.filter(category=category)
        return qs.order_by('-created_at')

    def list(self, request, *args, **kwargs):
        qs = self.get_queryset()
        serializer = self.get_serializer(qs, many=True)
        data = list(serializer.data)
        if request.query_params.get('sort') == 'hot':
            data.sort(key=lambda p: (p['score'], p['comment_count']), reverse=True)
        return Response(data)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    def destroy(self, request, *args, **kwargs):
        post = self.get_object()
        if post.author != request.user:
            return Response({'error': 'Only the author can delete this post'}, status=status.HTTP_403_FORBIDDEN)
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=['post'], url_path='vote')
    def vote(self, request, pk=None):
        post = self.get_object()
        try:
            val = int(request.data.get('value', 1))
        except (TypeError, ValueError):
            return Response({'error': 'Invalid vote value'}, status=status.HTTP_400_BAD_REQUEST)
        if val not in (1, -1):
            return Response({'error': 'Vote must be 1 or -1'}, status=status.HTTP_400_BAD_REQUEST)

        existing = PostVote.objects.filter(post=post, user=request.user).first()
        if existing:
            if existing.value == val:
                existing.delete()
            else:
                existing.value = val
                existing.save()
        else:
            PostVote.objects.create(post=post, user=request.user, value=val)

        post.refresh_from_db()
        return Response(self.get_serializer(post).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='comment')
    def comment(self, request, pk=None):
        post = self.get_object()
        content = str(request.data.get('content', '')).strip()
        if not content or len(content) > 400:
            return Response({'error': 'Comment must be 1-400 characters'}, status=status.HTTP_400_BAD_REQUEST)
        c = PostComment.objects.create(post=post, author=request.user, content=content)
        return Response(
            PostCommentSerializer(c, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )
