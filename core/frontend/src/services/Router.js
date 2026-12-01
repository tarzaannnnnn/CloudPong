import routes from './routes.js';
import AuthCheck from './AuthCheck.js';
import Auth from './Auth.js';
import Notifications from './Notifications.js';

function getAppRoot() {
  let app = document.querySelector('#app');
  if (!app) {
    app = document.createElement('div');
    app.id = 'app';
    document.body.appendChild(app);
  }
  return app;
}

function matchRoute(pathname) {
  const pathParts = pathname.split('/').filter(Boolean);
  let best = null;

  for (const route of routes) {
    if (route.path === pathname) {
      return { route, params: {}, score: 100 };
    }
    const routeParts = route.path.split('/').filter(Boolean);
    if (routeParts.length !== pathParts.length) continue;

    const params = {};
    let staticCount = 0;
    const ok = routeParts.every((part, i) => {
      if (part.startsWith(':')) {
        params[part.slice(1)] = decodeURIComponent(pathParts[i]);
        return true;
      }
      if (part === pathParts[i]) {
        staticCount++;
        return true;
      }
      return false;
    });
    if (ok) {
      const score = 50 + staticCount * 10;
      if (!best || score > best.score) best = { route, params, score };
    }
  }
  return best;
}

async function renderCurrentRoute() {
  const app = getAppRoot();
  const pathname = location.pathname;
  document.body.setAttribute('data-route', pathname);

  app.innerHTML = '<loading-page message="Loading sector..."></loading-page>';

  try {
    const allowed = await AuthCheck.verify();
    if (!allowed) return;

    const publicRoutes = ['/', '/login', '/signup', '/tfa'];
    if (!publicRoutes.includes(pathname) && (await Auth.getCurrentUser())) {
      Notifications.connect();
    } else if (publicRoutes.includes(pathname)) {
      Notifications.disconnect();
    }

    const matched = matchRoute(pathname);
    if (!matched) {
      app.innerHTML = `
        <div class="cp-shell">
          <div class="cp-main" style="display:flex;align-items:center;justify-content:center;min-height:70vh;">
            <div class="cp-card" style="text-align:center;max-width:420px;">
              <h1 class="cp-title">404 — Sector Not Found</h1>
              <p class="cp-subtitle" style="margin:0.75rem 0 1.25rem;">The coordinates you requested do not exist.</p>
              <router-link to="/home"><button class="cp-btn cp-btn-primary">Return Home</button></router-link>
            </div>
          </div>
        </div>`;
      return;
    }

    const html = await matched.route.view(matched.params);
    app.innerHTML = html;
  } catch (err) {
    console.error('Routing error:', err);
    app.innerHTML = `
      <div class="cp-shell">
        <div class="cp-main" style="display:flex;align-items:center;justify-content:center;min-height:70vh;">
          <div class="cp-card" style="text-align:center;max-width:420px;">
            <h1 class="cp-title">Navigation Error</h1>
            <p class="cp-subtitle" style="margin:0.75rem 0 1.25rem;">Unable to load this page.</p>
            <router-link to="/home"><button class="cp-btn cp-btn-primary">Go Home</button></router-link>
          </div>
        </div>
      </div>`;
  }
}

function navigateTo(url) {
  if (`${location.pathname}${location.search}` === url) return;
  history.pushState(null, null, url);
  renderCurrentRoute();
}

const Router = {
  init: () => {
    window.addEventListener('stateChanged', (e) => {
      if (e.detail?.value) navigateTo(e.detail.value);
    });
    window.addEventListener('popstate', () => {
      renderCurrentRoute();
    });
    renderCurrentRoute();
  },
};

export default Router;
