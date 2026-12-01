import { apiFetch } from '../services/API.js';
import Auth from '../services/Auth.js';
import appState from '../services/State.js';
import { getAvatarUrl } from '../utils/avatar.js';
import { escapeHtml } from '../utils/sanitize.js';

class SettingsPage extends HTMLElement {
  async connectedCallback() {
    this.innerHTML = `
      <div class="cp-shell">
        <header-bar></header-bar>
        <main class="cp-main">
          <loading-page inline message="Loading settings..."></loading-page>
        </main>
      </div>`;

    const main = this.querySelector('.cp-main');
    const res = await apiFetch('/api/users/me/', { method: 'GET' });
    if (!res.ok) {
      appState.currentPage = '/login';
      return;
    }
    const user = await res.json();

    main.innerHTML = /*html*/ `
      <div style="display:grid;gap:1.5rem;max-width:760px;margin:0 auto;">
        <section class="cp-card" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:1.25rem;">
          <div style="display:flex;align-items:center;gap:1rem;">
            <img id="avatarPreview" class="cp-avatar" src="${getAvatarUrl(user)}" alt="" style="width:72px;height:72px;" />
            <div>
              <h1 class="cp-title" style="font-size:1.45rem;">Account Settings</h1>
              <p class="cp-subtitle">@${escapeHtml(user.username)}</p>
            </div>
          </div>
          <label class="cp-btn" style="cursor:pointer;">
            Upload Avatar
            <input id="avatarInput" type="file" accept="image/png,image/jpeg,image/webp" hidden />
          </label>
        </section>

        <div id="feedback" hidden></div>

        <form id="profileForm" class="cp-card" style="display:grid;gap:1rem;">
          <h2 style="font-size:1.05rem;">Profile & Contact</h2>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">
            <div>
              <label class="cp-label" for="firstName">First Name</label>
              <input class="cp-input" id="firstName" value="${escapeHtml(user.first_name || '')}" />
            </div>
            <div>
              <label class="cp-label" for="lastName">Last Name</label>
              <input class="cp-input" id="lastName" value="${escapeHtml(user.last_name || '')}" />
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">
            <div>
              <label class="cp-label" for="username">Username</label>
              <input class="cp-input" id="username" value="${escapeHtml(user.username || '')}" required />
            </div>
            <div>
              <label class="cp-label" for="email">Email</label>
              <input class="cp-input" id="email" type="email" value="${escapeHtml(user.email || '')}" required />
            </div>
          </div>
          <div>
            <label class="cp-label" for="phone">Phone (+1234567890)</label>
            <input class="cp-input" id="phone" value="${escapeHtml(user.phone_number || '')}" placeholder="+1234567890" />
          </div>
          <div>
            <label class="cp-label" for="password">New Password (leave blank to keep current)</label>
            <input class="cp-input" id="password" type="password" minlength="8" autocomplete="new-password" />
          </div>
          <div>
            <button class="cp-btn cp-btn-primary" type="submit">Save Changes</button>
          </div>
        </form>

        <section class="cp-card" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:1rem;">
          <div>
            <h2 style="font-size:1.05rem;">Two-Factor Authentication (TOTP)</h2>
            <p class="cp-subtitle" style="font-size:0.86rem;">
              Status: <strong style="color:${user.is_2fa_enabled ? 'var(--success)' : 'var(--text-secondary)'};">${user.is_2fa_enabled ? 'Enabled' : 'Disabled'}</strong>
            </p>
          </div>
          <button class="cp-btn ${user.is_2fa_enabled ? 'cp-btn-danger' : 'cp-btn-primary'}" id="tfaToggleBtn">
            ${user.is_2fa_enabled ? 'Disable 2FA' : 'Enable 2FA'}
          </button>
        </section>
      </div>
    `;

    const feedback = main.querySelector('#feedback');
    const showFeedback = (msg, ok = true) => {
      feedback.className = ok ? 'cp-success' : 'cp-error';
      feedback.textContent = msg;
      feedback.hidden = false;
    };

    main.querySelector('#avatarInput').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) {
        showFeedback('Image must be 2 MB or less.', false);
        return;
      }
      const fd = new FormData();
      fd.append('profile_picture', file);
      const upRes = await apiFetch('/api/users/me/upload-picture/', { method: 'POST', body: fd });
      const data = await upRes.json().catch(() => ({}));
      if (!upRes.ok) {
        showFeedback(data.error || 'Avatar upload failed', false);
        return;
      }
      Auth._currentUser = data;
      main.querySelector('#avatarPreview').src = getAvatarUrl(data);
      showFeedback('Avatar updated.');
    });

    main.querySelector('#profileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        first_name: main.querySelector('#firstName').value.trim(),
        last_name: main.querySelector('#lastName').value.trim(),
        username: main.querySelector('#username').value.trim(),
        email: main.querySelector('#email').value.trim(),
        phone_number: main.querySelector('#phone').value.trim() || null,
      };
      const pw = main.querySelector('#password').value;
      if (pw) payload.password = pw;

      const patchRes = await apiFetch('/api/users/me/', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const data = await patchRes.json().catch(() => ({}));
      if (!patchRes.ok) {
        showFeedback(data.error || data.detail || Object.values(data).flat().join(' ') || 'Update failed', false);
        return;
      }
      Auth._currentUser = data;
      main.querySelector('#password').value = '';
      main.querySelector('#avatarPreview').src = getAvatarUrl(data);
      showFeedback('Settings saved.');
    });

    main.querySelector('#tfaToggleBtn').addEventListener('click', async () => {
      if (user.is_2fa_enabled) {
        const disRes = await apiFetch('/api/users/2fa/disable/', { method: 'POST' });
        if (disRes.ok) {
          Auth._currentUser = null;
          this.connectedCallback();
        } else {
          showFeedback('Could not disable 2FA', false);
        }
      } else {
        sessionStorage.removeItem('tfa_pending');
        appState.currentPage = '/tfa';
      }
    });
  }
}

customElements.define('settings-page', SettingsPage);
export default SettingsPage;
