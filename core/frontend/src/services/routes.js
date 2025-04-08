import Auth from './Auth.js';

const routes = [
  {
    path: '/home',
    view: async () => {
      await import("../pages/home.js");
      return "<home-page></home-page>";
    }
  },
  {
    path: '/login',
    view: async () => {
      await import("../pages/login.js");
      return "<login-page></login-page>";
    }
  },
  {
    path: '/signup',
    view: async () => {
      await import("../pages/signup.js");
      return "<signup-page></signup-page>";
    }
  },
  {
    path: '/tfa',
    view: async () => {
      await import("../pages/towfa.js");
      return "<towfa-page></towfa-page>";
    }
  },
  {
    path: '/profile',
    view: async () => {
      await import('../pages/profile.js');
      return '<profile-page></profile-page>';
    }
  },
  {
    path: '/oauth-callback',
    view: async () => {
      await import("../pages/login.js");
      const urlParams = new URLSearchParams(window.location.search);
      const refresh = urlParams.get('refresh');
      const access = urlParams.get('access');
      const provider = urlParams.get('provider');

      console.log("OAuth callback parameters:", { refresh, access, provider });

      if (refresh && access && provider) {
        const LoginPage = await import("../pages/login.js").then(module => module.default);
        LoginPage.storeTokens(refresh, access);
        setTimeout(() => {
          window.history.replaceState(null, null, '/home');
          window.dispatchEvent(new CustomEvent('stateChanged', { detail: { value: '/home' } }));
        }, 100);
      } else {
        console.error("Missing OAuth parameters");
        setTimeout(() => {
          window.history.replaceState(null, null, '/login');
          window.dispatchEvent(new CustomEvent('stateChanged', { detail: { value: '/login' } }));
        }, 100);
      }

      return "<loading-progress></loading-progress>";
    }
  },
  {
    path: '/',
    view: async () => {
      await import('../pages/entrypoint.js');
      return '<entrypoint-page></entrypoint-page>';
    }
  },
  {
    path: '/chat',
    view: async () => {
      await import('../pages/chat.js');
      return '<chat-page></chat-page>';
    }
  },
  {
    path: '/dashboard',
    view: async () => {
      await import('../pages/dashboard.js');
      return '<dashboard-page></dashboard-page>';
    }
  },
  {
    path: '/leaderboard',
    view: async () => {
      await import('../pages/leaderboard.js');
      return '<leaderboard-page></leaderboard-page>';
    }
  },
  {
    path: '/friendrequest',
    view: async () => {
      await import('../pages/friendrequest.js');
      return '<friendrequest-page></friendrequest-page>';
    }
  },
  {
    path: '/user/:username',
    view: async (params) => {
      await import('../pages/publicprofile.js');
      return `<public-profile-page username="${params.username}"></public-profile-page>`;
    }
  },
  {
    path: '/selectgamemode',
    view: async () => {
      await import('../pages/selectgamemode.js');
      return '<selectgamemode-page></selectgamemode-page>';
    }
  },
];

export default routes;
