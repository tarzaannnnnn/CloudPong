from django.db import models
from django.contrib.auth.models import AbstractUser, UserManager
from django.core.validators import RegexValidator


class User(AbstractUser):
    email = models.EmailField(unique=True)
    phone_number = models.CharField(
        max_length=15,
        blank=True,
        null=True,
        validators=[RegexValidator(
            regex=r'^\+[0-9]{10,15}$',
            message='Phone number must be in the format: +1234567890 (10-15 digits)'
        )],
    )
    profile_picture = models.ImageField(
        upload_to='profile_pics/',
        blank=True,
        null=True,
    )
    is_2fa_enabled = models.BooleanField(default=False)
    total_games = models.IntegerField(default=0)
    wins = models.IntegerField(default=0)
    losses = models.IntegerField(default=0)
    draws = models.IntegerField(default=0)

    objects = UserManager()

    @property
    def win_rate(self):
        return round((self.wins / self.total_games * 100) if self.total_games > 0 else 0)

    groups = models.ManyToManyField(
        'auth.Group',
        related_name='custom_users',
        blank=True,
        help_text='The groups this user belongs to.'
    )
    user_permissions = models.ManyToManyField(
        'auth.Permission',
        related_name='custom_users',
        blank=True,
        help_text='Specific permissions for this user.'
    )

    def __str__(self):
        return self.username


class FriendRequest(models.Model):
    STATUS_CHOICES = (
        ('pending', 'Pending'),
        ('accepted', 'Accepted'),
        ('rejected', 'Rejected'),
    )
    from_user = models.ForeignKey(User, related_name='sent_requests', on_delete=models.CASCADE)
    to_user = models.ForeignKey(User, related_name='received_requests', on_delete=models.CASCADE)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='pending')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('from_user', 'to_user')


class Friendship(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='friendships')
    friend = models.ForeignKey(User, on_delete=models.CASCADE, related_name='friends_of')
    since = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'friend')

    def __str__(self):
        return f"{self.user.username} is friends with {self.friend.username}"


class UserBlock(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='blocking')
    blocked_user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='blocked_by')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'blocked_user')

    def __str__(self):
        return f"{self.user.username} blocked {self.blocked_user.username}"


class Game(models.Model):
    STATUS_CHOICES = (
        ('waiting', 'Waiting'),
        ('in_progress', 'In Progress'),
        ('finished', 'Finished'),
        ('cancelled', 'Cancelled'),
    )
    MODE_CHOICES = (
        ('online', 'Online'),
        ('local', 'Local'),
        ('ai', 'AI'),
        ('tournament', 'Tournament'),
    )
    players = models.ManyToManyField(User, related_name='games')
    winner = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='won_games')
    player1_score = models.IntegerField(default=0)
    player2_score = models.IntegerField(default=0)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='waiting')
    game_mode = models.CharField(max_length=20, choices=MODE_CHOICES, default='online')
    room_id = models.CharField(max_length=64, blank=True, null=True)
    start_time = models.DateTimeField(auto_now_add=True)
    end_time = models.DateTimeField(null=True, blank=True)


class Tournament(models.Model):
    MODE_CHOICES = (
        ('local', 'Local'),
        ('online', 'Online'),
    )
    STATUS_CHOICES = (
        ('open', 'Open'),
        ('in_progress', 'In Progress'),
        ('completed', 'Completed'),
    )
    name = models.CharField(max_length=100, default='CloudPong Cup')
    mode = models.CharField(max_length=10, choices=MODE_CHOICES, default='local')
    size = models.IntegerField(default=4)
    win_score = models.IntegerField(default=5)
    creator = models.ForeignKey(User, on_delete=models.CASCADE, related_name='created_tournaments')
    participants = models.ManyToManyField(User, related_name='tournaments', blank=True)
    invited_users = models.ManyToManyField(User, related_name='tournament_invites', blank=True)
    players = models.JSONField(default=list)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='in_progress')
    winner = models.CharField(max_length=100, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)


class TournamentMatch(models.Model):
    STATUS_CHOICES = (
        ('pending', 'Pending'),
        ('completed', 'Completed'),
    )
    tournament = models.ForeignKey(Tournament, on_delete=models.CASCADE, related_name='matches')
    round_name = models.CharField(max_length=32)
    player1_name = models.CharField(max_length=100)
    player2_name = models.CharField(max_length=100)
    player1_score = models.IntegerField(default=0)
    player2_score = models.IntegerField(default=0)
    winner_name = models.CharField(max_length=100, blank=True, null=True)
    room_id = models.CharField(max_length=64, blank=True, null=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')


class Message(models.Model):
    TYPE_CHOICES = (
        ('text', 'Text'),
        ('emoji', 'Emoji'),
        ('game_invite', 'Game Invite'),
        ('tournament_invite', 'Tournament Invite'),
    )
    sender = models.ForeignKey(User, related_name='sent_messages', on_delete=models.CASCADE)
    recipient = models.ForeignKey(User, related_name='received_messages', on_delete=models.CASCADE)
    content = models.TextField(max_length=200)
    message_type = models.CharField(max_length=24, choices=TYPE_CHOICES, default='text')
    metadata = models.JSONField(default=dict, blank=True)
    is_read = models.BooleanField(default=False)
    timestamp = models.DateTimeField(auto_now_add=True)
    is_emoji = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.sender.username} to {self.recipient.username}: {self.content[:20]}"


class Post(models.Model):
    CATEGORY_CHOICES = (
        ('discussion', 'Discussion'),
        ('highlight', 'Highlight'),
        ('lfg', 'Looking For Game'),
        ('tournament', 'Tournament'),
    )
    author = models.ForeignKey(User, related_name='posts', on_delete=models.CASCADE)
    title = models.CharField(max_length=140)
    content = models.TextField(max_length=1200)
    category = models.CharField(max_length=20, choices=CATEGORY_CHOICES, default='discussion')
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.author.username}: {self.title[:30]}"


class PostVote(models.Model):
    post = models.ForeignKey(Post, related_name='votes', on_delete=models.CASCADE)
    user = models.ForeignKey(User, related_name='post_votes', on_delete=models.CASCADE)
    value = models.SmallIntegerField(default=1)  # 1 or -1

    class Meta:
        unique_together = ('post', 'user')


class PostComment(models.Model):
    post = models.ForeignKey(Post, related_name='comments', on_delete=models.CASCADE)
    author = models.ForeignKey(User, related_name='post_comments', on_delete=models.CASCADE)
    content = models.TextField(max_length=400)
    created_at = models.DateTimeField(auto_now_add=True)
