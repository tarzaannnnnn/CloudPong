from rest_framework import serializers
from .models import User, FriendRequest, Friendship, Game, Message, UserBlock, Tournament, TournamentMatch
from .avatar import generate_default_avatar_data_uri


class UserSerializer(serializers.ModelSerializer):
    win_rate = serializers.ReadOnlyField()
    profile_picture_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name', 'phone_number',
            'profile_picture', 'is_2fa_enabled', 'profile_picture_url',
            'total_games', 'wins', 'losses', 'draws', 'win_rate',
        ]
        read_only_fields = ['is_2fa_enabled', 'total_games', 'wins', 'losses', 'draws']
        extra_kwargs = {'password': {'write_only': True}}

    def get_profile_picture_url(self, obj):
        if obj.profile_picture and hasattr(obj.profile_picture, 'url'):
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.profile_picture.url)
            return obj.profile_picture.url
        display_name = (f"{obj.first_name} {obj.last_name}".strip()) or obj.username
        return generate_default_avatar_data_uri(display_name)

    def update(self, instance, validated_data):
        if 'password' in validated_data:
            instance.set_password(validated_data.pop('password'))
        return super().update(instance, validated_data)


class PublicUserSerializer(serializers.ModelSerializer):
    win_rate = serializers.ReadOnlyField()
    profile_picture_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'first_name', 'last_name',
            'profile_picture', 'profile_picture_url',
            'total_games', 'wins', 'losses', 'draws', 'win_rate',
        ]

    def get_profile_picture_url(self, obj):
        if obj.profile_picture and hasattr(obj.profile_picture, 'url'):
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.profile_picture.url)
            return obj.profile_picture.url
        display_name = (f"{obj.first_name} {obj.last_name}".strip()) or obj.username
        return generate_default_avatar_data_uri(display_name)


class FriendRequestSerializer(serializers.ModelSerializer):
    from_user = PublicUserSerializer(read_only=True)
    to_user = PublicUserSerializer(read_only=True)
    to_user_id = serializers.IntegerField(write_only=True)

    class Meta:
        model = FriendRequest
        fields = ['id', 'from_user', 'to_user', 'to_user_id', 'status', 'created_at']
        read_only_fields = ['status']

    def create(self, validated_data):
        to_user_id = validated_data.pop('to_user_id')
        try:
            to_user = User.objects.get(id=to_user_id)
        except User.DoesNotExist:
            raise serializers.ValidationError({'to_user_id': 'Target user not found'})
        return FriendRequest.objects.create(to_user=to_user, **validated_data)


class FriendshipSerializer(serializers.ModelSerializer):
    friend = PublicUserSerializer(read_only=True)

    class Meta:
        model = Friendship
        fields = ['id', 'friend', 'since']


class GameSerializer(serializers.ModelSerializer):
    players = PublicUserSerializer(many=True, read_only=True)
    winner = PublicUserSerializer(read_only=True)

    class Meta:
        model = Game
        fields = [
            'id', 'players', 'winner', 'player1_score', 'player2_score',
            'status', 'game_mode', 'room_id', 'start_time', 'end_time',
        ]


class TournamentMatchSerializer(serializers.ModelSerializer):
    class Meta:
        model = TournamentMatch
        fields = [
            'id', 'round_name', 'player1_name', 'player2_name',
            'player1_score', 'player2_score', 'winner_name', 'room_id', 'status',
        ]


class TournamentSerializer(serializers.ModelSerializer):
    matches = TournamentMatchSerializer(many=True, read_only=True)
    creator = PublicUserSerializer(read_only=True)
    participants = PublicUserSerializer(many=True, read_only=True)
    invited_users = PublicUserSerializer(many=True, read_only=True)

    class Meta:
        model = Tournament
        fields = [
            'id', 'name', 'mode', 'size', 'win_score', 'creator',
            'participants', 'invited_users', 'players', 'status',
            'winner', 'created_at', 'matches',
        ]


class MessageSerializer(serializers.ModelSerializer):
    sender = PublicUserSerializer(read_only=True)
    recipient = PublicUserSerializer(read_only=True)
    recipient_id = serializers.IntegerField(write_only=True)

    class Meta:
        model = Message
        fields = [
            'id', 'sender', 'recipient', 'recipient_id',
            'content', 'message_type', 'metadata', 'is_read',
            'timestamp', 'is_emoji',
        ]
        read_only_fields = ['is_read']

    def create(self, validated_data):
        recipient_id = validated_data.pop('recipient_id')
        try:
            recipient = User.objects.get(id=recipient_id)
        except User.DoesNotExist:
            raise serializers.ValidationError({'recipient_id': 'Recipient user not found'})
        user = self.context['request'].user
        if UserBlock.objects.filter(user=recipient, blocked_user=user).exists() or \
           UserBlock.objects.filter(user=user, blocked_user=recipient).exists():
            raise serializers.ValidationError({'detail': 'Messaging is blocked between these users'})
        msg_type = validated_data.get('message_type', 'text')
        if msg_type not in ('text', 'emoji', 'game_invite', 'tournament_invite'):
            msg_type = 'text'
        return Message.objects.create(
            sender=user,
            recipient=recipient,
            content=validated_data.get('content'),
            message_type=msg_type,
            metadata=validated_data.get('metadata') or {},
            is_emoji=validated_data.get('is_emoji', False),
        )


class UserBlockSerializer(serializers.ModelSerializer):
    blocked_user = PublicUserSerializer(read_only=True)
    blocked_user_id = serializers.IntegerField(write_only=True)

    class Meta:
        model = UserBlock
        fields = ['id', 'blocked_user', 'blocked_user_id', 'created_at']

    def create(self, validated_data):
        blocked_user_id = validated_data.pop('blocked_user_id')
        try:
            blocked_user = User.objects.get(id=blocked_user_id)
        except User.DoesNotExist:
            raise serializers.ValidationError({'blocked_user_id': 'User not found'})
        return UserBlock.objects.create(blocked_user=blocked_user, **validated_data)
