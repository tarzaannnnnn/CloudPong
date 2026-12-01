import Auth from './Auth.js';

class AuthCheck {
  static async verify() {
    const publicRoutes = ['/', '/login', '/signup', '/tfa'];
    const currentPath = window.location.pathname;
    if (publicRoutes.includes(currentPath)) {
      return true;
    }
    const ok = await Auth.isAuthenticated();
    if (!ok) {
      window.history.replaceState(null, null, '/login');
      window.dispatchEvent(new CustomEvent('stateChanged', { detail: { value: '/login' } }));
      return false;
    }
    return true;
  }
}

export default AuthCheck;
