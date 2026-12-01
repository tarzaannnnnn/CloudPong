import appState from '../services/State.js';
import Auth from '../services/Auth.js';

class EntrypointPage extends HTMLElement {
  constructor() {
    super();
    this.rafId = null;
  }

  async connectedCallback() {
    if (await Auth.isAuthenticated()) {
      appState.currentPage = '/home';
      return;
    }

    this.innerHTML = /*html*/ `
      <div class="cp-shell" style="justify-content:center;align-items:center;padding:2rem;">
        <div class="cp-card" style="width:min(760px,94vw);padding:2.5rem;display:grid;gap:2rem;">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:1rem;">
            <div style="display:flex;align-items:center;gap:0.75rem;">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="9.5" stroke="#38BDF8" stroke-width="1.6"/>
                <rect x="6.5" y="8" width="2" height="8" rx="1" fill="#F8FAFC"/>
                <rect x="15.5" y="8" width="2" height="8" rx="1" fill="#38BDF8"/>
                <circle cx="12" cy="12" r="1.7" fill="#F8FAFC"/>
              </svg>
              <span style="font-size:1.35rem;font-weight:700;letter-spacing:-0.02em;">CloudPong</span>
            </div>
            <span class="cp-badge">Server-Authoritative Arena</span>
          </div>

          <div style="display:grid;gap:0.75rem;">
            <h1 class="cp-title" style="font-size:2.2rem;">Real-time Pong, Tournaments & Chat.</h1>
            <p class="cp-subtitle">
              Compete in 1v1 matchmaking, 4 or 8-player online & local tournaments, or challenge the server AI. Built lightweight with zero client-side score tampering.
            </p>
          </div>

          <canvas id="previewCanvas" width="680" height="200" style="width:100%;height:auto;border-radius:10px;border:1px solid var(--border-subtle);background:#080c15;"></canvas>

          <div style="display:flex;gap:0.85rem;flex-wrap:wrap;">
            <button class="cp-btn cp-btn-primary" id="loginBtn" style="padding:0.75rem 1.5rem;">Sign In</button>
            <button class="cp-btn" id="signupBtn" style="padding:0.75rem 1.5rem;">Create Account</button>
          </div>
        </div>
      </div>
    `;

    this.querySelector('#loginBtn').addEventListener('click', () => {
      appState.currentPage = '/login';
    });
    this.querySelector('#signupBtn').addEventListener('click', () => {
      appState.currentPage = '/signup';
    });

    this.startAmbientDemo();
  }

  disconnectedCallback() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  startAmbientDemo() {
    const canvas = this.querySelector('#previewCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let bx = 340, by = 100, vx = 3.2, vy = 2.1;
    let p1 = 65, p2 = 65;

    const tick = () => {
      bx += vx;
      by += vy;
      if (by < 8 || by > 192) vy *= -1;
      if (bx < 28 && Math.abs(by - (p1 + 35)) < 40) vx = Math.abs(vx);
      if (bx > 652 && Math.abs(by - (p2 + 35)) < 40) vx = -Math.abs(vx);
      if (bx < 0 || bx > 680) {
        bx = 340;
        by = 100;
      }
      p1 += (by - (p1 + 35)) * 0.08;
      p2 += (by - (p2 + 35)) * 0.08;

      ctx.fillStyle = '#080c15';
      ctx.fillRect(0, 0, 680, 200);
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(148,163,184,0.22)';
      ctx.beginPath();
      ctx.moveTo(340, 0);
      ctx.lineTo(340, 200);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(16, p1, 8, 70);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(656, p2, 8, 70);
      ctx.beginPath();
      ctx.arc(bx, by, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }
}

customElements.define('entrypoint-page', EntrypointPage);
export default EntrypointPage;
