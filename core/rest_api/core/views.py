from base64 import b64encode
from io import BytesIO
import logging
import os

from PIL import Image
import qrcode
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db.models import Q
from django.http import HttpResponse
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from django_otp import devices_for_user
from django_otp.plugins.otp_totp.models import TOTPDevice
from rest_framework import permissions, serializers, status, viewsets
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
from .models import (
    FriendRequest,
    Friendship,
    Game,
    Message,
    Tournament,
    TournamentMatch,
    User,
    UserBlock,
)
from .serializers import (
    FriendRequestSerializer,
    FriendshipSerializer,
    GameSerializer,
    MessageSerializer,
    PublicUserSerializer,
    TournamentSerializer,
    UserBlockSerializer,
    UserSerializer,
)

logger = logging.getLogger(__name__)

MAX_AVATAR_BYTES = 2 * 1024 * 1024  # 2 MB
ALLOWED_IMAGE_FORMATS = {'PNG', 'JPEG', 'WEBP'}


class OTPVerifyThrottle(UserRateThrottle):
    scope = 'otp'


class LoginRateThrottle(AnonRateThrottle):
    scope = 'login'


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
    """Resolve user from authenticated request, tfa_pending_token cookie, or temporary_token."""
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
        serializer = UserSerializer(request.user, context={'request': request})
        return Response(serializer.data, status=status.HTTP_200_OK)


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

        devices = list(TOTPDevice.objects.filter(user=user))
        for device in devices:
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
            return Response({'status': 'blocked', 'message': 'User is blocked'})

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
        serializer.save(from_user=self.request.user)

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
        return Tournament.objects.filter(creator=self.request.user).order_by('-created_at')

    def create(self, request, *args, **kwargs):
        name = str(request.data.get('name', 'CloudPong Cup')).strip()[:100] or 'CloudPong Cup'
        players = request.data.get('players', [])
        if not isinstance(players, list) or len(players) != 4:
            return Response(
                {'error': 'Exactly 4 player names are required'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        clean_players = [str(p).strip()[:40] for p in players]
        if any(not p for p in clean_players) or len(set(clean_players)) != 4:
            return Response(
                {'error': 'All 4 player names must be non-empty and unique'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        tournament = Tournament.objects.create(
            name=name,
            creator=request.user,
            players=clean_players,
            status='in_progress',
        )
        TournamentMatch.objects.create(
            tournament=tournament,
            round_name='semifinal_1',
            player1_name=clean_players[0],
            player2_name=clean_players[1],
        )
        TournamentMatch.objects.create(
            tournament=tournament,
            round_name='semifinal_2',
            player1_name=clean_players[2],
            player2_name=clean_players[3],
        )
        TournamentMatch.objects.create(
            tournament=tournament,
            round_name='final',
            player1_name='TBD',
            player2_name='TBD',
        )
        return Response(
            TournamentSerializer(tournament, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=['post'], url_path='report-match')
    def report_match(self, request, pk=None):
        tournament = self.get_object()
        round_name = request.data.get('round_name')
        winner_name = str(request.data.get('winner_name', '')).strip()
        p1_score = int(request.data.get('player1_score', 0))
        p2_score = int(request.data.get('player2_score', 0))

        match = tournament.matches.filter(round_name=round_name).first()
        if not match:
            return Response({'error': 'Match not found'}, status=status.HTTP_404_NOT_FOUND)
        if winner_name not in (match.player1_name, match.player2_name):
            return Response({'error': 'Winner must be one of the match players'}, status=status.HTTP_400_BAD_REQUEST)

        match.winner_name = winner_name
        match.player1_score = p1_score
        match.player2_score = p2_score
        match.status = 'completed'
        match.save()

        if round_name in ('semifinal_1', 'semifinal_2'):
            final = tournament.matches.filter(round_name='final').first()
            if final:
                if round_name == 'semifinal_1':
                    final.player1_name = winner_name
                else:
                    final.player2_name = winner_name
                final.save()
        elif round_name == 'final':
            tournament.winner = winner_name
            tournament.status = 'completed'
            tournament.save()

        return Response(
            TournamentSerializer(tournament, context={'request': request}).data,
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
                {
                    'status': '2fa_required',
                    'user_id': authenticated_user.id,
                },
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
        users = User.objects.order_by('-wins', 'losses')[:10]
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
