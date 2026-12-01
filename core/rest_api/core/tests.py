from io import BytesIO
from PIL import Image
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django_otp.plugins.otp_totp.models import TOTPDevice
import pyotp
from rest_framework.test import APIClient

from .avatar import generate_default_avatar_svg, get_avatar_colors
from .models import FriendRequest, Message, Tournament, User, UserBlock


class SecurityAndFeatureTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.password = 'Str0ngPong!Pass99'

    def test_oauth_routes_removed(self):
        self.assertEqual(self.client.get('/api/auth/42/login/').status_code, 404)
        self.assertEqual(self.client.get('/api/auth/google/login/').status_code, 404)

    def test_traditional_register_login_and_avatar(self):
        res = self.client.post('/api/auth/register/', {
            'username': 'alice',
            'email': 'alice@example.com',
            'password': self.password,
            'first_name': 'Alice',
            'last_name': 'Wonder',
        }, format='json')
        self.assertEqual(res.status_code, 201)
        self.assertIn('access_token', res.cookies)
        self.assertTrue(res.data['user']['profile_picture_url'].startswith('data:image/svg+xml'))

        avatar_res = self.client.get('/api/users/alice/avatar/')
        self.assertEqual(avatar_res.status_code, 200)
        self.assertEqual(avatar_res['Content-Type'], 'image/svg+xml')
        self.assertIn('AW', avatar_res.content.decode('utf-8'))

        self.assertNotEqual(get_avatar_colors('alice'), get_avatar_colors('bob'))
        self.assertEqual(generate_default_avatar_svg('alice'), generate_default_avatar_svg('alice'))

    def test_weak_password_rejected(self):
        res = self.client.post('/api/auth/register/', {
            'username': 'weakuser',
            'email': 'weak@example.com',
            'password': '123',
        }, format='json')
        self.assertEqual(res.status_code, 400)

    def test_2fa_pending_token_cannot_bypass_auth(self):
        user = User.objects.create_user(username='tfa_user', email='tfa@example.com', password=self.password)
        device = TOTPDevice.objects.create(user=user, name='test', confirmed=True)
        user.is_2fa_enabled = True
        user.save()

        login_res = self.client.post('/api/auth/login/', {
            'username': 'tfa_user',
            'password': self.password,
        }, format='json')
        self.assertEqual(login_res.status_code, 200)
        self.assertEqual(login_res.data['status'], '2fa_required')
        self.assertIn('tfa_pending_token', login_res.cookies)
        self.assertNotIn('access_token', login_res.cookies)

        # Pending token must NOT grant access to protected endpoints
        pending_token = login_res.cookies['tfa_pending_token'].value
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {pending_token}')
        me_res = self.client.get('/api/users/me/')
        self.assertEqual(me_res.status_code, 401)
        self.client.credentials()

        # Completing 2FA grants full access_token cookie
        totp = pyotp.TOTP(pyotp.utils.strings.random_base32())
        code = pyotp.TOTP(
            __import__('base64').b32encode(device.bin_key).decode('utf-8')
        ).now()
        verify_res = self.client.post('/api/users/2fa/verify/', {'code': code}, format='json')
        self.assertEqual(verify_res.status_code, 200)
        self.assertIn('access_token', verify_res.cookies)

    def test_idor_and_block_protections(self):
        u1 = User.objects.create_user(username='u1', email='u1@example.com', password=self.password)
        u2 = User.objects.create_user(username='u2', email='u2@example.com', password=self.password)

        # Unauthenticated user listing blocked
        self.assertEqual(self.client.get('/api/users/').status_code, 401)

        self.client.force_authenticate(user=u1)
        # Cannot forge stats or 2FA flag via PATCH
        self.client.patch('/api/users/me/', {'wins': 999, 'is_2fa_enabled': True}, format='json')
        u1.refresh_from_db()
        self.assertEqual(u1.wins, 0)
        self.assertFalse(u1.is_2fa_enabled)

        # Friend request reject IDOR check
        fr = FriendRequest.objects.create(from_user=u1, to_user=u2)
        reject_res = self.client.patch(f'/api/friend-requests/{fr.id}/reject/')
        self.assertEqual(reject_res.status_code, 403)

        # Blocking prevents messaging
        UserBlock.objects.create(user=u2, blocked_user=u1)
        msg_res = self.client.post('/api/messages/', {'recipient_id': u2.id, 'content': 'hello'}, format='json')
        self.assertEqual(msg_res.status_code, 400)

    def test_invalid_avatar_upload_rejected_and_valid_accepted(self):
        u1 = User.objects.create_user(username='imguser', email='img@example.com', password=self.password)
        self.client.force_authenticate(user=u1)

        bad_file = SimpleUploadedFile('evil.php', b'<?php echo 1; ?>', content_type='application/x-php')
        bad_res = self.client.post('/api/users/me/upload-picture/', {'profile_picture': bad_file}, format='multipart')
        self.assertEqual(bad_res.status_code, 400)

        buf = BytesIO()
        Image.new('RGB', (32, 32), color='blue').save(buf, format='PNG')
        buf.seek(0)
        good_file = SimpleUploadedFile('avatar.png', buf.read(), content_type='image/png')
        good_res = self.client.post('/api/users/me/upload-picture/', {'profile_picture': good_file}, format='multipart')
        self.assertEqual(good_res.status_code, 200)

    def test_tournament_creation_and_progression(self):
        u1 = User.objects.create_user(username='host', email='host@example.com', password=self.password)
        self.client.force_authenticate(user=u1)

        create_res = self.client.post('/api/tournaments/', {
            'name': 'Spring Cup',
            'players': ['P1', 'P2', 'P3', 'P4'],
        }, format='json')
        self.assertEqual(create_res.status_code, 201)
        tid = create_res.data['id']

        self.client.post(f'/api/tournaments/{tid}/report-match/', {
            'round_name': 'semifinal_1', 'winner_name': 'P1', 'player1_score': 5, 'player2_score': 2
        }, format='json')
        self.client.post(f'/api/tournaments/{tid}/report-match/', {
            'round_name': 'semifinal_2', 'winner_name': 'P4', 'player1_score': 1, 'player2_score': 5
        }, format='json')
        final_res = self.client.post(f'/api/tournaments/{tid}/report-match/', {
            'round_name': 'final', 'winner_name': 'P4', 'player1_score': 3, 'player2_score': 5
        }, format='json')
        self.assertEqual(final_res.status_code, 200)
        self.assertEqual(final_res.data['status'], 'completed')
        self.assertEqual(final_res.data['winner'], 'P4')
