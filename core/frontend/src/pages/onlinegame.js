import appState from '../services/State.js';
import { PongCanvasRenderer } from '../utils/pongCanvas.js';

class OnlineGamePage extends HTMLElement {
  constructor() {
    super();
    this.matchSocket = null;
    this.gameSocket = null;
    this.renderer = null;
    this.direction = 0;
    this.lastMouseSent = 0;
    this.tournamentId = null;
    this._onKeyDown = this.handleKeyDown.bind(this);
    this._onKeyUp = this.handleKeyUp.bind(this);
  }

  connectedCallback() {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room');
    const winScore = params.get('win_score') || '5';
    this.tournamentId = params.get('tournament_id');
    const roundName = params.get('round');

    this.innerHTML = /*html*/ `
      <div class="cp-shell">
        <header-bar></header-bar>
        <main class="cp-main">
          <div class="cp-card" style="display:grid;gap:1rem;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem;">
              <div>
                <h1 class="cp-title" style="font-size:1.4rem;">${this.tournamentId ? 'Online Tournament Match' : 'Online 1v1 Arena'}</h1>
                <p class="cp-subtitle" style="font-size:0.84rem;">W/S, ↑/↓, or move mouse/touch inside the arena • First to <span id="targetPts">${winScore}</span></p>
              </div>
              <span class="cp-badge" id="statusPill">Connecting...</span>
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
              <canvas id="pongCanvas" width="800" height="500" style="width:100%;height:100%;display:block;touch-action:none;"></canvas>
              <div id="overlay" style="position:absolute;inset:0;background:rgba(11,15,25,0.86);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0.85rem;padding:1.5rem;text-align:center;">
                <div id="loaderSlot"><loading-page inline message="Finding an opponent..."></loading-page></div>
                <h2 id="overlayTitle" hidden style="font-size:1.65rem;"></h2>
                <p id="overlaySub" class="cp-subtitle" hidden></p>
                <div style="display:flex;gap:0.75rem;flex-wrap:wrap;">
                  <button class="cp-btn cp-btn-primary" id="playAgainBtn" hidden>Find New Match</button>
                  <button class="cp-btn" id="backBtn">${this.tournamentId ? 'Return to Bracket' : 'Back to Modes'}</button>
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
      if (!this.gameSocket || this.gameSocket.readyState !== WebSocket.OPEN) return;
      const now = performance.now();
      if (now - this.lastMouseSent < 28) return;
      this.lastMouseSent = now;
      const rect = canvas.getBoundingClientRect();
      const y = ((e.clientY - rect.top) / rect.height) * 500;
      this.gameSocket.send(JSON.stringify({ type: 'paddle_move', target_y: y }));
    });

    this.querySelector('#backBtn').addEventListener('click', () => {
      appState.currentPage = this.tournamentId ? `/tournament?id=${encodeURIComponent(this.tournamentId)}` : '/selectgamemode';
    });

    this.querySelector('#playAgainBtn').addEventListener('click', () => {
      this.cleanup();
      this.startMatchmaking(winScore);
    });

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);

    if (room) {
      this.connectGameRoom(room, { tournamentId: this.tournamentId, roundName, winScore });
    } else {
      this.startMatchmaking(winScore);
    }
  }

  disconnectedCallback() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.cleanup();
    this.renderer?.destroy();
  }

  cleanup() {
    this.matchSocket?.close();
    this.matchSocket = null;
    this.gameSocket?.close();
    this.gameSocket = null;
  }

  wsProto() {
    return window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  }

  startMatchmaking(winScore) {
    this.querySelector('#statusPill').textContent = 'In Queue';
    this.querySelector('#overlay').style.display = 'flex';
    this.querySelector('#loaderSlot').hidden = false;
    this.querySelector('#overlayTitle').hidden = true;
    this.querySelector('#overlaySub').hidden = true;
    this.querySelector('#playAgainBtn').hidden = true;

    const wsUrl = `${this.wsProto()}//${window.location.host}/ws/matchmaking/?win_score=${encodeURIComponent(winScore)}`;
    this.matchSocket = new WebSocket(wsUrl);
    this.matchSocket.onmessage = (e) => {
      const data = JSON.parse(e.data);
      if (data.type === 'match_found') {
        this.matchSocket?.close();
        this.matchSocket = null;
        this.connectGameRoom(data.room_id, { winScore: data.win_score });
      }
    };
    this.matchSocket.onclose = (e) => {
      if (e.code === 4001) appState.currentPage = '/login';
    };
  }

  connectGameRoom(roomId, opts = {}) {
    this.querySelector('#statusPill').textContent = 'Waiting for Opponent';
    this.querySelector('#overlay').style.display = 'flex';
    this.querySelector('#loaderSlot').innerHTML = `<loading-page inline message="Waiting for opponent in room..."></loading-page>`;
    this.querySelector('#loaderSlot').hidden = false;

    const qs = new URLSearchParams();
    if (opts.tournamentId && opts.roundName) {
      qs.set('mode', 'tournament');
      qs.set('tournament_id', opts.tournamentId);
      qs.set('round', opts.roundName);
    } else {
      qs.set('mode', 'online');
      qs.set('win_score', opts.winScore || '5');
    }

    const wsUrl = `${this.wsProto()}//${window.location.host}/ws/game/${encodeURIComponent(roomId)}/?${qs.toString()}`;
    this.gameSocket = new WebSocket(wsUrl);
    this.gameSocket.onmessage = (e) => {
      const data = JSON.parse(e.data);
      if (data.type === 'game_state') this.renderState(data);
    };
    this.gameSocket.onclose = (e) => {
      if (e.code === 4001) appState.currentPage = '/login';
    };
  }

  handleKeyDown(e) {
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      this.sendDir(-1);
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault();
      this.sendDir(1);
    }
  }

  handleKeyUp(e) {
    if (['ArrowUp', 'ArrowDown', 'w', 'W', 's', 'S'].includes(e.key)) {
      this.sendDir(0);
    }
  }

  sendDir(direction) {
    if (this.direction === direction) return;
    this.direction = direction;
    if (this.gameSocket?.readyState === WebSocket.OPEN) {
      this.gameSocket.send(JSON.stringify({ type: 'paddle_move', direction }));
    }
  }

  renderState(state) {
    this.querySelector('#p1Name').textContent = state.player1 || 'Player 1';
    this.querySelector('#p2Name').textContent = state.player2 || 'Player 2';
    this.querySelector('#p1Score').textContent = state.score1;
    this.querySelector('#p2Score').textContent = state.score2;
    this.querySelector('#targetPts').textContent = state.win_score || 5;

    const overlay = this.querySelector('#overlay');
    const pill = this.querySelector('#statusPill');

    if (state.status === 'in_progress') {
      pill.textContent = 'Live Match';
      overlay.style.display = 'none';
    } else if (state.status === 'finished') {
      pill.textContent = 'Finished';
      overlay.style.display = 'flex';
      this.querySelector('#loaderSlot').hidden = true;
      const t = this.querySelector('#overlayTitle');
      const s = this.querySelector('#overlaySub');
      t.textContent = `${state.winner} Wins!`;
      s.textContent = `Final Score: ${state.score1} - ${state.score2}`;
      t.hidden = false;
      s.hidden = false;
      this.querySelector('#playAgainBtn').hidden = !!this.tournamentId;
    }

    this.renderer.updateTarget(state);
  }
}

customElements.define('online-game-page', OnlineGamePage);
export default OnlineGamePage;
