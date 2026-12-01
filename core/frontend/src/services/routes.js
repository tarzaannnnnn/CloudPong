import { escapeHtml } from '../utils/sanitize.js';
import { apiFetch } from './API.js';

const routes = [
  {
    path: '/',
    view: async () => {
      await import('../pages/entrypoint.js');
      return '<entrypoint-page></entrypoint-page>';
    },
  },
  {
    path: '/login',
    view: async () => {
      await import('../pages/login.js');
      return '<login-page></login-page>';
    },
  },
  {
    path: '/signup',
    view: async () => {
      await import('../pages/signup.js');
      return '<signup-page></signup-page>';
    },
  },
  {
    path: '/tfa',
    view: async () => {
      await import('../pages/towfa.js');
      return '<towfa-page></towfa-page>';
    },
  },
  {
    path: '/home',
    view: async () => {
      await import('../pages/home.js');
      return '<home-page></home-page>';
    },
  },
  {
    path: '/feed',
    view: async () => {
      await import('../pages/home.js');
      return '<home-page></home-page>';
    },
  },
  {
    path: '/selectgamemode',
    view: async () => {
      await import('../pages/selectgamemode.js');
      return '<select-game></select-game>';
    },
  },
  {
    path: '/onlinegame',
    view: async () => {
      await import('../pages/onlinegame.js');
      return '<online-game-page></online-game-page>';
    },
  },
  {
    path: '/game',
    view: async () => {
      await import('../pages/onlinegame.js');
      return '<online-game-page></online-game-page>';
    },
  },
  {
    path: '/localgame',
    view: async () => {
      await import('../pages/localgame.js');
      return '<localgame-page></localgame-page>';
    },
  },
  {
    path: '/aigame',
    view: async () => {
      await import('../pages/aigame.js');
      return '<aigame-page></aigame-page>';
    },
  },
  {
    path: '/tournament',
    view: async () => {
      await import('../pages/tournament.js');
      return '<tournament-page></tournament-page>';
    },
  },
  {
    path: '/chat',
    view: async () => {
      await import('../pages/chat.js');
      return '<chat-page></chat-page>';
    },
  },
  {
    path: '/users',
    view: async () => {
      await import('../pages/profile.js');
      return '<profile-page></profile-page>';
    },
  },
  {
    path: '/users/:username',
    view: async (params) => {
      await import('../pages/profile.js');
      return `<profile-page username="${escapeHtml(params.username)}"></profile-page>`;
    },
  },
  {
    path: '/profile',
    view: async () => {
      const urlParams = new URLSearchParams(window.location.search);
      const userId = urlParams.get('id');
      if (userId) {
        const res = await apiFetch(`/api/users/by-id/${encodeURIComponent(userId)}/`, { method: 'GET' });
        if (res.ok) {
          const user = await res.json();
          history.replaceState(null, null, `/users/${encodeURIComponent(user.username)}`);
          await import('../pages/profile.js');
          return `<profile-page username="${escapeHtml(user.username)}"></profile-page>`;
        }
      }
      await import('../pages/profile.js');
      return '<profile-page></profile-page>';
    },
  },
  {
    path: '/settings',
    view: async () => {
      await import('../pages/settings.js');
      return '<settings-page></settings-page>';
    },
  },
  {
    path: '/leaderboard',
    view: async () => {
      await import('../pages/leaderboard.js');
      return '<leaderboard-page></leaderboard-page>';
    },
  },
  {
    path: '/friendrequest',
    view: async () => {
      await import('../pages/friendrequest.js');
      return '<friendrequest-page></friendrequest-page>';
    },
  },
  {
    path: '/dashboard',
    view: async () => {
      await import('../pages/dashboard.js');
      return '<dashboard-page></dashboard-page>';
    },
  },
  {
    path: '/about',
    view: async () => {
      await import('../pages/about.js');
      return '<about-page></about-page>';
    },
  },
];

export default routes;
