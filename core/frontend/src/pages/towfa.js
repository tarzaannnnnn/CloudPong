import { apiFetch } from '../services/API.js';
import Auth from '../services/Auth.js';
import appState from '../services/State.js';

class TowfaPage extends HTMLElement {
  async connectedCallback() {
    const isAuth = await Auth.isAuthenticated();
    const isPending = sessionStorage.getItem('tfa_pending') === '1';

    if (!isAuth && !isPending) {
      appState.currentPage = '/login';
      return;
    }

    const isEnabling = isAuth && !isPending;

    this.innerHTML = /*html*/ `
      <div class="cp-shell-auth" style="justify-content:center;align-items:center;padding:2rem;">
        <form class="cp-card" id="tfaForm" style="width:min(400px,94vw);display:grid;gap:1.15rem;text-align:center;">
          <div>
            <h1 class="cp-title" style="font-size:1.45rem;">Two-Factor Authentication</h1>
            <p class="cp-subtitle" id="tfaSubtitle" style="margin-top:0.25rem;">
              ${isEnabling ? 'Scan QR code with your authenticator app, then enter the 6-digit code.' : 'Enter the 6-digit code from your authenticator app.'}
            </p>
          </div>

          <div id="qrWrap" style="display:flex;justify-content:center;">
            <img id="qrCodeImage" alt="2FA QR Code" style="width:180px;height:180px;border-radius:10px;background:#fff;padding:8px;" hidden />
          </div>

          <div id="errBox" class="cp-error" hidden></div>

          <div>
            <label class="cp-label" for="otpCode">6-Digit Code</label>
            <input class="cp-input mono" id="otpCode" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="000000" style="text-align:center;font-size:1.35rem;letter-spacing:0.35em;" required autofocus />
          </div>

          <button class="cp-btn cp-btn-primary" id="submitBtn" type="submit">Verify Code</button>
          <button class="cp-btn" type="button" id="cancelBtn">Back</button>
        </form>
      </div>
    `;

    this.querySelector('#cancelBtn').addEventListener('click', () => {
      sessionStorage.removeItem('tfa_pending');
      appState.currentPage = isEnabling ? '/settings' : '/login';
    });

    const errBox = this.querySelector('#errBox');
    const qrImg = this.querySelector('#qrCodeImage');

    try {
      const endpoint = isEnabling ? '/api/users/2fa/enable/' : '/api/users/2fa/qr/';
      const res = await apiFetch(endpoint, { method: 'GET' });
      if (res.ok) {
        const data = await res.json();
        if (data.qr_code) {
          qrImg.src = data.qr_code;
          qrImg.hidden = false;
        }
      }
    } catch {
      // QR optional during login verify
    }

    this.querySelector('#tfaForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.hidden = true;
      const code = this.querySelector('#otpCode').value.trim();
      const btn = this.querySelector('#submitBtn');
      btn.disabled = true;
      btn.textContent = 'Verifying...';

      try {
        const res = await apiFetch('/api/users/2fa/verify/', {
          method: 'POST',
          body: JSON.stringify({ code }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Invalid 2FA code');
        sessionStorage.removeItem('tfa_pending');
        appState.currentPage = isEnabling ? '/settings' : '/home';
      } catch (err) {
        errBox.textContent = err.message || 'Verification failed';
        errBox.hidden = false;
        btn.disabled = false;
        btn.textContent = 'Verify Code';
      }
    });
  }
}

customElements.define('towfa-page', TowfaPage);
export default TowfaPage;
