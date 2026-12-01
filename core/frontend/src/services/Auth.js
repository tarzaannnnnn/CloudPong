import { apiFetch, getCsrfToken } from './API.js';

class Auth {
  static _currentUser = null;

  static async isAuthenticated() {
    try {
      const response = await apiFetch('/api/auth/is_authenticated/', { method: 'GET' });
      if (!response.ok) {
        this._currentUser = null;
        return false;
      }
      const data = await response.json();
      if (data && data.authenticated) {
        this._currentUser = data.user || null;
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  static async getCurrentUser() {
    if (this._currentUser) return this._currentUser;
    const ok = await this.isAuthenticated();
    return ok ? this._currentUser : null;
  }

  static async refreshToken() {
    try {
      const response = await fetch('/api/auth/refresh/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRFToken': getCsrfToken(),
        },
        credentials: 'include',
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  static async logout() {
    try {
      await apiFetch('/api/auth/logout/', { method: 'POST' });
    } catch {
      // ignore network errors on logout
    }
    this._currentUser = null;
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('temporary_token');
    sessionStorage.clear();
    window.history.pushState(null, null, '/login');
    window.dispatchEvent(new CustomEvent('stateChanged', { detail: { value: '/login' } }));
  }
}

export default Auth;
