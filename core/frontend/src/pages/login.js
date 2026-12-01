import { apiFetch } from '../services/API.js';
import appState from '../services/State.js';

class LoginPage extends HTMLElement {
  connectedCallback() {
    this.innerHTML = /*html*/ `
      <div class="cp-shell-auth" style="justify-content:center;align-items:center;padding:2rem;">
        <form class="cp-card" id="loginForm" style="width:min(420px,94vw);display:grid;gap:1.15rem;">
          <div>
            <span class="cp-eyebrow">00. // AUTHENTICATION</span>
            <h1 class="cp-title" style="font-size:1.55rem;">Sign In</h1>
            <p class="cp-subtitle" style="margin-top:0.25rem;">Username or email with password.</p>
          </div>

          <div id="errBox" class="cp-error" hidden></div>

          <div>
            <label class="cp-label" for="identifier">Username or Email</label>
            <input class="cp-input" id="identifier" type="text" autocomplete="username" required />
          </div>

          <div>
            <label class="cp-label" for="password">Password</label>
            <input class="cp-input" id="password" type="password" autocomplete="current-password" minlength="8" required />
          </div>

          <button class="cp-btn cp-btn-primary" id="submitBtn" type="submit" style="width:100%;padding:0.75rem;">
            Authenticate
          </button>

          <p class="cp-subtitle" style="text-align:center;font-size:0.84rem;">
            No account? <router-link to="/signup"><span style="color:#fff;font-weight:600;text-decoration:underline;">Register</span></router-link>
          </p>
        </form>
      </div>
    `;

    const form = this.querySelector('#loginForm');
    const errBox = this.querySelector('#errBox');
    const submitBtn = this.querySelector('#submitBtn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.hidden = true;
      const identifier = this.querySelector('#identifier').value.trim();
      const password = this.querySelector('#password').value;

      submitBtn.disabled = true;
      submitBtn.textContent = 'AUTHENTICATING...';

      try {
        const payload = identifier.includes('@')
          ? { email: identifier, password }
          : { username: identifier, password };

        const res = await apiFetch('/api/auth/login/', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || data.detail || 'Invalid credentials');

        if (data.status === '2fa_required') {
          sessionStorage.setItem('tfa_pending', '1');
          appState.currentPage = '/tfa';
        } else {
          sessionStorage.removeItem('tfa_pending');
          appState.currentPage = '/home';
        }
      } catch (err) {
        errBox.textContent = err.message || 'Login failed';
        errBox.hidden = false;
        submitBtn.disabled = false;
        submitBtn.textContent = 'Authenticate';
      }
    });
  }
}

customElements.define('login-page', LoginPage);
export default LoginPage;
