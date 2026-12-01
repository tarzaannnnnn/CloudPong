import { apiFetch } from '../services/API.js';
import appState from '../services/State.js';

class SignupPage extends HTMLElement {
  connectedCallback() {
    this.innerHTML = /*html*/ `
      <div class="cp-shell-auth" style="justify-content:center;align-items:center;padding:2rem;">
        <form class="cp-card" id="signupForm" style="width:min(460px,94vw);display:grid;gap:1rem;">
          <div>
            <span class="cp-eyebrow">00. // NEW ACCOUNT</span>
            <h1 class="cp-title" style="font-size:1.55rem;">Create Account</h1>
            <p class="cp-subtitle" style="margin-top:0.25rem;">Your pixelated avatar colors are generated from your name.</p>
          </div>

          <div id="errBox" class="cp-error" hidden></div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">
            <div>
              <label class="cp-label" for="firstName">First Name</label>
              <input class="cp-input" id="firstName" type="text" maxlength="30" required />
            </div>
            <div>
              <label class="cp-label" for="lastName">Last Name</label>
              <input class="cp-input" id="lastName" type="text" maxlength="30" required />
            </div>
          </div>

          <div>
            <label class="cp-label" for="username">Username</label>
            <input class="cp-input" id="username" type="text" minlength="3" maxlength="30" autocomplete="username" required />
          </div>

          <div>
            <label class="cp-label" for="email">Email</label>
            <input class="cp-input" id="email" type="email" autocomplete="email" required />
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">
            <div>
              <label class="cp-label" for="password">Password (min 8)</label>
              <input class="cp-input" id="password" type="password" minlength="8" autocomplete="new-password" required />
            </div>
            <div>
              <label class="cp-label" for="confirmPassword">Confirm</label>
              <input class="cp-input" id="confirmPassword" type="password" minlength="8" autocomplete="new-password" required />
            </div>
          </div>

          <button class="cp-btn cp-btn-primary" id="submitBtn" type="submit" style="width:100%;padding:0.75rem;">
            Register
          </button>

          <p class="cp-subtitle" style="text-align:center;font-size:0.84rem;">
            Already registered? <router-link to="/login"><span style="color:#fff;font-weight:600;text-decoration:underline;">Sign In</span></router-link>
          </p>
        </form>
      </div>
    `;

    const form = this.querySelector('#signupForm');
    const errBox = this.querySelector('#errBox');
    const submitBtn = this.querySelector('#submitBtn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.hidden = true;

      const password = this.querySelector('#password').value;
      const confirm = this.querySelector('#confirmPassword').value;
      if (password !== confirm) {
        errBox.textContent = 'Passwords do not match.';
        errBox.hidden = false;
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'CREATING...';

      try {
        const res = await apiFetch('/api/auth/register/', {
          method: 'POST',
          body: JSON.stringify({
            first_name: this.querySelector('#firstName').value.trim(),
            last_name: this.querySelector('#lastName').value.trim(),
            username: this.querySelector('#username').value.trim(),
            email: this.querySelector('#email').value.trim(),
            password,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || data.detail || Object.values(data).flat().join(' ') || 'Registration failed');
        }
        appState.currentPage = '/home';
      } catch (err) {
        errBox.textContent = err.message || 'Registration failed';
        errBox.hidden = false;
        submitBtn.disabled = false;
        submitBtn.textContent = 'Register';
      }
    });
  }
}

customElements.define('signup-page', SignupPage);
export default SignupPage;
