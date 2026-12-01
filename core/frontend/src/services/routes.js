import { escapeHtml } from '../utils/sanitize.js';
import { apiFetch } from './API.js';

const routes = [
  {
    path: '/home',
    view: async () => {
      await import('../pages/home.js');
      return '<home-page></home-page>';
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
    path: '/settings',
    view: async () => {
      await import('../pages/settings.js');
      return '<settings-page></settings-page>';
    },
  },
  {
    path: '/',
    view: async () => {
      await import('../pages/entrypoint.js');
      return '<entrypoint-page></entrypoint-page>';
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
    path: '/dashboard',
    view: async () => {
      await import('../pages/dashboard.js');
      return '<dashboard-page></dashboard-page>';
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
    path: '/users/:username',
    view: async (params) => {
      await import('../pages/profile.js');
      return `<profile-page username="${escapeHtml(params.username)}"></profile-page>`;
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
    path: '/profile',
    view: async () => {
      const urlParams = new URLSearchParams(window.location.search);
      const userId = urlParams.get('id');
      if (userId) {
        try {
          const response = await apiFetch(`/api/users/${encodeURIComponent(userId)}/`, {
            method: 'GET',
          });
          if (!response.ok) throw new Error('User fetch failed');
          const userData = await response.json();
          const username = userData.username;
          window.history.replaceState(null, null, `/users/${encodeURIComponent(username)}`);
          await import('../pages/profile.js');
          return `<profile-page username="${escapeHtml(username)}"></profile-page>`;
        } catch {
          window.history.replaceState(null, null, '/home');
          window.dispatchEvent(new CustomEvent('stateChanged', { detail: { value: '/home' } }));
          return '<loading-progress></loading-progress>';
        }
      }
      await import('../pages/profile.js');
      return '<profile-page></profile-page>';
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
    path: '/aigame',
    view: async () => {
      await import('../pages/aigame.js');
      return '<aigame-page></aigame-page>';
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
    path: '/tournament',
    view: async () => {
      await import('../pages/tournament.js');
      return '<tournament-page></tournament-page>';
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
