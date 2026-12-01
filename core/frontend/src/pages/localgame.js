import appState from '../services/State.js';
import { PongCanvasRenderer } from '../utils/pongCanvas.js';

class LocalGamePage extends HTMLElement {
  constructor() {
    super();
    this.socket = null;
    this.renderer = null;
    this.leftDir = 0;
    this.rightDir = 0;
    this.isTournament = false;
    this.tournamentId = null;
    this._onKeyDown = this.handleKeyDown.bind(this);
    this._onKeyUp = this.handleKeyUp.bind(this);
  }

  connectedCallback() {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode') === 'tournament' ? 'tournament' : 'local';
    this.isTournament = mode === 'tournament';
    this.tournamentId = params.get('tournament_id') || '';
    const round = params.get('round') || '';
    const winScore = params.get('win_score') || '5';

    this.innerHTML = /*html*/ `
      <div class="cp-shell">
        <header-bar></header-bar>
        <main class="cp-main">
          <div class="cp-card" style="display:grid;gap:1rem;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem;">
              <div>
                <h1 class="cp-title" style="font-size:1.4rem;">${this.isTournament ? 'Local Tournament Match' : 'Local 2-Player Arena'}</h1>
                <p class="cp-subtitle" style="font-size:0.84rem;">Left: W / S • Right: ↑ / ↓ • First to <span id="targetPts">${winScore}</span></p>
              </div>
              <div style="display:flex;gap:0.5rem;align-items:center;">
                <button class="cp-btn" id="pauseBtn">Pause</button>
                <span class="cp-badge" id="statusPill">Connecting...</span>
              </div>
            </div>

            <div style="display:flex;justify-content:space-around;align-items:center;padding:0.75rem;border-radius:10px;background:var(--bg-input);border:1px solid var(--border-subtle);">
              <div style="text-align:center;">
                <div id="p1Name" style="font-size:0.9rem;color:var(--text-secondary);">Player 1</div>
                <div id="p1Score" class="mono" style="font-size:2rem;font-weight:700;">0</div>
              </div>
              <div class="mono" style="color:var(--text-muted);font-weight:700;">VS</div>
              <div style="text-align:center;">
                <div id="p2Name" style="font-size:0.9rem;color:var(--accent);">Player 2</div>
                <div id="p2Score" class="mono" style="font-size:2rem;font-weight:700;color:var(--accent);">0</div>
              </div>
            </div>

            <div style="position:relative;width:100%;max-width:800px;margin:0 auto;aspect-ratio:800/500;border-radius:10px;overflow:hidden;border:1px solid var(--border-subtle);">
              <canvas id="pongCanvas" width="800" height="500" style="width:100%;height:100%;display:block;"></canvas>
              <div id="overlay" style="position:absolute;inset:0;background:rgba(11,15,25,0.86);display:none;flex-direction:column;align-items:center;justify-content:center;gap:0.85rem;padding:1.5rem;text-align:center;">
                <h2 id="overlayTitle" style="font-size:1.65rem;"></h2>
                <p id="overlaySub" class="cp-subtitle"></p>
                <div style="display:flex;gap:0.75rem;">
                  <button class="cp-btn cp-btn-primary" id="restartBtn" hidden>Play Again</button>
                  <button class="cp-btn" id="backBtn">${this.isTournament ? 'Return to Bracket' : 'Back to Modes'}</button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    `;

    this.renderer = new PongCanvasRenderer(this.querySelector('#pongCanvas'));

    const goBack = () => {
      appState.currentPage = this.isTournament
        ? `/tournament?id=${encodeURIComponent(this.tournamentId)}`
        : '/selectgamemode';
    };
    this.querySelector('#backBtn').addEventListener('click', goBack);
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

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const roomId = this.isTournament
      ? `tourn_${this.tournamentId}_${round}_${Date.now()}`
      : `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const qs = new URLSearchParams({ mode, win_score: winScore });
    if (this.isTournament) {
      qs.set('tournament_id', this.tournamentId);
      qs.set('round', round);
    }

    this.socket = new WebSocket(`${proto}//${window.location.host}/ws/game/${encodeURIComponent(roomId)}/?${qs.toString()}`);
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

  sendMove(side, direction) {
    if (side === 'left' && this.leftDir === direction) return;
    if (side === 'right' && this.rightDir === direction) return;
    if (side === 'left') this.leftDir = direction;
    else this.rightDir = direction;

    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type: 'paddle_move', side, direction }));
    }
  }

  handleKeyDown(e) {
    if (e.key === 'w' || e.key === 'W') { e.preventDefault(); this.sendMove('left', -1); }
    else if (e.key === 's' || e.key === 'S') { e.preventDefault(); this.sendMove('left', 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); this.sendMove('right', -1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); this.sendMove('right', 1); }
  }

  handleKeyUp(e) {
    if (e.key === 'w' || e.key === 'W' || e.key === 's' || e.key === 'S') this.sendMove('left', 0);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') this.sendMove('right', 0);
  }

  renderState(state) {
    this.querySelector('#p1Name').textContent = state.player1 || 'Player 1';
    this.querySelector('#p2Name').textContent = state.player2 || 'Player 2';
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
      this.querySelector('#restartBtn').hidden = this.isTournament;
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

customElements.define('localgame-page', LocalGamePage);
export default LocalGamePage;
