import { apiFetch } from '../services/API.js';
import appState from '../services/State.js';

class LoginPage extends HTMLElement {
  connectedCallback() {
    this.innerHTML = /*html*/ `
      <div class="cp-shell" style="justify-content:center;align-items:center;padding:2rem;">
        <form class="cp-card" id="loginForm" style="width:min(420px,94vw);display:grid;gap:1.15rem;">
          <div>
            <h1 class="cp-title" style="font-size:1.5rem;">Sign in to CloudPong</h1>
            <p class="cp-subtitle" style="margin-top:0.25rem;">Enter your username or email and password.</p>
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

          <button class="cp-btn cp-btn-primary" id="submitBtn" type="submit" style="width:100%;padding:0.72rem;">
            Sign In
          </button>

          <p class="cp-subtitle" style="text-align:center;font-size:0.86rem;">
            New here? <router-link to="/signup"><span style="color:var(--accent);font-weight:600;">Create an account</span></router-link>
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
      submitBtn.textContent = 'Signing in...';

      try {
        const payload = identifier.includes('@')
          ? { email: identifier, password }
          : { username: identifier, password };

        const res = await apiFetch('/api/auth/login/', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || data.detail || 'Invalid credentials');
        }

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
        submitBtn.textContent = 'Sign In';
      }
    });
  }
}

customElements.define('login-page', LoginPage);
export default LoginPage;
