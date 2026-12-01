import appState from '../services/State.js';
import { PongCanvasRenderer } from '../utils/pongCanvas.js';

class AIGamePage extends HTMLElement {
  constructor() {
    super();
    this.socket = null;
    this.renderer = null;
    this.direction = 0;
    this.lastMouseSent = 0;
    this._onKeyDown = this.handleKeyDown.bind(this);
    this._onKeyUp = this.handleKeyUp.bind(this);
  }

  connectedCallback() {
    const params = new URLSearchParams(window.location.search);
    const winScore = params.get('win_score') || '5';

    this.innerHTML = /*html*/ `
      <div class="cp-shell">
        <header-bar></header-bar>
        <main class="cp-main">
          <div class="cp-card" style="display:grid;gap:1rem;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem;">
              <div>
                <h1 class="cp-title" style="font-size:1.4rem;">Pong vs Server AI</h1>
                <p class="cp-subtitle" style="font-size:0.84rem;">W/S, ↑/↓, or move mouse/touch inside arena • First to <span id="targetPts">${winScore}</span></p>
              </div>
              <div style="display:flex;gap:0.5rem;align-items:center;">
                <select id="difficulty" class="cp-select" style="width:auto;">
                  <option value="easy">Easy</option>
                  <option value="medium" selected>Medium</option>
                  <option value="hard">Hard</option>
                </select>
                <button class="cp-btn" id="pauseBtn">Pause</button>
                <span class="cp-badge" id="statusPill">Connecting...</span>
              </div>
            </div>

            <div style="display:flex;justify-content:space-around;align-items:center;padding:0.75rem;border-radius:10px;background:var(--bg-input);border:1px solid var(--border-subtle);">
              <div style="text-align:center;">
                <div id="p1Name" style="font-size:0.9rem;color:var(--text-secondary);">You</div>
                <div id="p1Score" class="mono" style="font-size:2rem;font-weight:700;">0</div>
              </div>
              <div class="mono" style="color:var(--text-muted);font-weight:700;">VS</div>
              <div style="text-align:center;">
                <div id="p2Name" style="font-size:0.9rem;color:var(--accent);">CPU</div>
                <div id="p2Score" class="mono" style="font-size:2rem;font-weight:700;color:var(--accent);">0</div>
              </div>
            </div>

            <div style="position:relative;width:100%;max-width:800px;margin:0 auto;aspect-ratio:800/500;border-radius:10px;overflow:hidden;border:1px solid var(--border-subtle);">
              <canvas id="pongCanvas" width="800" height="500" style="width:100%;height:100%;display:block;touch-action:none;"></canvas>
              <div id="overlay" style="position:absolute;inset:0;background:rgba(11,15,25,0.86);display:none;flex-direction:column;align-items:center;justify-content:center;gap:0.85rem;padding:1.5rem;text-align:center;">
                <h2 id="overlayTitle" style="font-size:1.65rem;"></h2>
                <p id="overlaySub" class="cp-subtitle"></p>
                <div style="display:flex;gap:0.75rem;">
                  <button class="cp-btn cp-btn-primary" id="restartBtn">Play Again</button>
                  <button class="cp-btn" id="backBtn">Back to Modes</button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    `;

    const canvas = this.querySelector('#pongCanvas');
    this.renderer = new PongCanvasRenderer(canvas);

    canvas.addEventListener('pointermove', (e) => {
      if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
      const now = performance.now();
      if (now - this.lastMouseSent < 28) return;
      this.lastMouseSent = now;
      const rect = canvas.getBoundingClientRect();
      const y = ((e.clientY - rect.top) / rect.height) * 500;
      this.socket.send(JSON.stringify({ type: 'paddle_move', target_y: y }));
    });

    this.querySelector('#backBtn').addEventListener('click', () => (appState.currentPage = '/selectgamemode'));
    this.querySelector('#pauseBtn').addEventListener('click', () => {
      if (this.socket?.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify({ type: 'toggle_pause' }));
      }
    });
    this.querySelector('#restartBtn').addEventListener('click', () => {
      if (this.socket?.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify({ type: 'restart' }));
      }
    });
    this.querySelector('#difficulty').addEventListener('change', () => this.connectRoom(winScore));

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    this.connectRoom(winScore);
  }

  connectRoom(winScore) {
    this.socket?.close();
    const diff = this.querySelector('#difficulty').value || 'medium';
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const roomId = `ai_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.socket = new WebSocket(
      `${proto}//${window.location.host}/ws/game/${encodeURIComponent(roomId)}/?mode=ai&difficulty=${encodeURIComponent(diff)}&win_score=${encodeURIComponent(winScore)}`
    );
    this.socket.onmessage = (e) => {
      const data = JSON.parse(e.data);
      if (data.type === 'game_state') this.renderState(data);
    };
    this.socket.onclose = (e) => {
      if (e.code === 4001) appState.currentPage = '/login';
    };
  }

  disconnectedCallback() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.socket?.close();
    this.renderer?.destroy();
  }

  handleKeyDown(e) {
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); this.sendDir(-1); }
    else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); this.sendDir(1); }
  }

  handleKeyUp(e) {
    if (['ArrowUp', 'ArrowDown', 'w', 'W', 's', 'S'].includes(e.key)) this.sendDir(0);
  }

  sendDir(direction) {
    if (this.direction === direction) return;
    this.direction = direction;
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type: 'paddle_move', direction }));
    }
  }

  renderState(state) {
    this.querySelector('#p1Name').textContent = state.player1 || 'You';
    this.querySelector('#p2Name').textContent = state.player2 || 'CPU';
    this.querySelector('#p1Score').textContent = state.score1;
    this.querySelector('#p2Score').textContent = state.score2;
    this.querySelector('#targetPts').textContent = state.win_score || 5;

    const overlay = this.querySelector('#overlay');
    const pill = this.querySelector('#statusPill');

    if (state.status === 'finished') {
      pill.textContent = 'Finished';
      overlay.style.display = 'flex';
      this.querySelector('#overlayTitle').textContent = `${state.winner} Wins!`;
      this.querySelector('#overlaySub').textContent = `Final Score: ${state.score1} - ${state.score2}`;
      this.querySelector('#restartBtn').hidden = false;
    } else if (state.paused) {
      pill.textContent = 'Paused';
      overlay.style.display = 'flex';
      this.querySelector('#overlayTitle').textContent = 'Paused';
      this.querySelector('#overlaySub').textContent = 'Click Pause to resume.';
      this.querySelector('#restartBtn').hidden = true;
    } else {
      pill.textContent = 'Live';
      overlay.style.display = 'none';
    }

    this.renderer.updateTarget(state);
  }
}

customElements.define('aigame-page', AIGamePage);
export default AIGamePage;
