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
      <div class="cp-shell-auth" style="justify-content:center;align-items:center;padding:2rem;">
        <div class="cp-card" style="width:min(780px,94vw);padding:2.5rem;display:grid;gap:2rem;">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:1rem;padding-bottom:1.25rem;border-bottom:1px solid var(--border-subtle);">
            <div>
              <span class="cp-eyebrow" style="margin:0;">00. // ARENA TELEMETRY</span>
              <span style="font-size:1.3rem;font-weight:800;letter-spacing:-0.04em;">CLOUDPONG</span>
            </div>
            <span class="cp-badge">Server-Authoritative</span>
          </div>

          <div style="display:grid;gap:0.75rem;">
            <h1 class="cp-title" style="font-size:2.4rem;">Monochrome Pong, Brackets & Community Feed.</h1>
            <p class="cp-subtitle">
              Real-time 1v1 matchmaking, 4P & 8P online/local tournaments, community discussions, and encrypted WebSocket chat.
            </p>
          </div>

          <canvas id="previewCanvas" width="680" height="190" style="width:100%;height:auto;border:1px solid var(--border-subtle);background:#000000;"></canvas>

          <div style="display:flex;gap:0.85rem;flex-wrap:wrap;">
            <button class="cp-btn cp-btn-primary" id="loginBtn" style="padding:0.75rem 1.5rem;">Sign In</button>
            <button class="cp-btn" id="signupBtn" style="padding:0.75rem 1.5rem;">Create Account</button>
          </div>
        </div>
      </div>
    `;

    this.querySelector('#loginBtn').addEventListener('click', () => (appState.currentPage = '/login'));
    this.querySelector('#signupBtn').addEventListener('click', () => (appState.currentPage = '/signup'));
    this.startAmbientDemo();
  }

  disconnectedCallback() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  startAmbientDemo() {
    const canvas = this.querySelector('#previewCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let bx = 340, by = 95, vx = 3.2, vy = 2.1;
    let p1 = 60, p2 = 60;

    const tick = () => {
      bx += vx;
      by += vy;
      if (by < 8 || by > 182) vy *= -1;
      if (bx < 28 && Math.abs(by - (p1 + 35)) < 40) vx = Math.abs(vx);
      if (bx > 652 && Math.abs(by - (p2 + 35)) < 40) vx = -Math.abs(vx);
      if (bx < 0 || bx > 680) { bx = 340; by = 95; }
      p1 += (by - (p1 + 35)) * 0.08;
      p2 += (by - (p2 + 35)) * 0.08;

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 680, 190);
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.moveTo(340, 0);
      ctx.lineTo(340, 190);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(16, p1, 8, 70);
      ctx.fillStyle = '#a1a1aa';
      ctx.fillRect(656, p2, 8, 70);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx - 5, by - 5, 10, 10);

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }
}

customElements.define('entrypoint-page', EntrypointPage);
export default EntrypointPage;
