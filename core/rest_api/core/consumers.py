import json
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async
from .models import Message, User
import logging

logger = logging.getLogger(__name__)

class   ChatConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.room_name = self.scope['url_route']['kwargs']['room_name']
        self.room_group_name = f'chat_{self.room_name}'
        self.user = self.scope['user']

        if not self.user.is_authenticated:
            await self.close()
            return

        await self.channel_layer.group_add(
            self.room_group_name,
            self.channel_name
        )
        await self.accept()
        logger.info(f"User {self.user.username} connected to room {self.room_name}")

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(
            self.room_group_name,
            self.channel_name
        )
        logger.info(f"User {self.user.username} disconnected from room {self.room_name}")

    async def receive(self, text_data):
        text_data_json = json.loads(text_data)
        message = text_data_json['message']
        is_emoji = text_data_json.get('is_emoji', False)

        recipient_username = self.room_name.split('_')[1] 
        recipient = await self.get_user(recipient_username)

        if recipient:
            saved_message = await self.save_message(self.user, recipient, message, is_emoji)

            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'chat_message',
                    'message': message,
                    'sender': self.user.username,
                    'timestamp': saved_message.timestamp.isoformat(),
                    'is_emoji': is_emoji,
                }
            )
        else:
            await self.send(text_data=json.dumps({
                'error': 'Recipient not found'
            }))

    async def chat_message(self, event):
        await self.send(text_data=json.dumps({
            'message': event['message'],
            'sender': event['sender'],
            'timestamp': event['timestamp'],
            'is_emoji': event['is_emoji'],
        }))

    @database_sync_to_async
    def get_user(self, username):
        try:
            return User.objects.get(username=username)
        except User.DoesNotExist:
            return None

    @database_sync_to_async
    def save_message(self, sender, recipient, content, is_emoji):
        return Message.objects.create(
            sender=sender,
            recipient=recipient,
            content=content,
            is_emoji=is_emoji
        )
