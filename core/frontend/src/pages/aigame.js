import appState from '../services/State.js';

const template = document.createElement('template');
template.innerHTML = /*html*/ `
<div class="online-game-page">
  <div class="container">
    <header-bar></header-bar>
  </div>
  <div class="game-shell">
    <div class="game-header">
      <div class="game-title">PONG VS SERVER AI</div>
      <div class="controls-row">
        <select id="difficultySelect" class="btn btn-secondary" aria-label="AI Difficulty">
          <option value="easy">Easy</option>
          <option value="medium" selected>Medium</option>
          <option value="hard">Hard</option>
        </select>
        <div class="status-pill" id="statusPill">Connecting...</div>
      </div>
    </div>

    <div class="scoreboard">
      <div class="player-box">
        <span class="player-name" id="p1Name">You</span>
        <span class="player-score" id="p1Score">0</span>
      </div>
      <span class="vs-label">VS</span>
      <div class="player-box">
        <span class="player-name" id="p2Name">CPU</span>
        <span class="player-score" id="p2Score">0</span>
      </div>
    </div>

    <div class="canvas-wrap">
      <canvas id="pongCanvas" width="800" height="500"></canvas>
      <div class="overlay hidden" id="overlay">
        <h2 id="overlayTitle">Match Over</h2>
        <p id="overlaySubtitle"></p>
        <div class="controls-row">
          <button class="btn" id="restartBtn">Play Again</button>
          <button class="btn btn-secondary" id="backBtn">Back to Modes</button>
        </div>
      </div>
    </div>

    <div class="controls-row">
      <button class="btn btn-secondary" id="pauseBtn">Pause / Resume</button>
      <button class="btn btn-secondary" id="backTopBtn">Exit Match</button>
    </div>
    <p class="controls-hint">Controls: W / S or ↑ / ↓ • AI & Physics computed on server (First to 5)</p>
  </div>
  <cloud-moving cloudCount="3"></cloud-moving>
</div>
`;

class AIGamePage extends HTMLElement {
  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: 'open' });
    this.shadow.appendChild(template.content.cloneNode(true));
    const linkElem = document.createElement('link');
    linkElem.setAttribute('rel', 'stylesheet');
    linkElem.setAttribute('href', '/src/assets/style/onlinegame-page.css');
    this.shadow.appendChild(linkElem);

    this.socket = null;
    this.direction = 0;
    this._onKeyDown = this.handleKeyDown.bind(this);
    this._onKeyUp = this.handleKeyUp.bind(this);
  }

  connectedCallback() {
    this.canvas = this.shadow.getElementById('pongCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.overlay = this.shadow.getElementById('overlay');
    this.overlayTitle = this.shadow.getElementById('overlayTitle');
    this.overlaySubtitle = this.shadow.getElementById('overlaySubtitle');
    this.statusPill = this.shadow.getElementById('statusPill');
    this.difficultySelect = this.shadow.getElementById('difficultySelect');

    const goBack = () => {
      appState.currentPage = '/selectgamemode';
    };
    this.shadow.getElementById('backBtn').addEventListener('click', goBack);
    this.shadow.getElementById('backTopBtn').addEventListener('click', goBack);
    this.shadow.getElementById('pauseBtn').addEventListener('click', () => {
      if (this.socket?.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify({ type: 'toggle_pause' }));
      }
    });
    this.shadow.getElementById('restartBtn').addEventListener('click', () => {
      if (this.socket?.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify({ type: 'restart' }));
      }
    });
    this.difficultySelect.addEventListener('change', () => this.connectRoom());

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    this.connectRoom();
  }

  connectRoom() {
    this.socket?.close();
    const diff = this.difficultySelect.value || 'medium';
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const roomId = `ai_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const wsUrl = `${protocol}//${window.location.host}/ws/game/${encodeURIComponent(roomId)}/?mode=ai&difficulty=${encodeURIComponent(diff)}`;

    this.statusPill.textContent = 'Connecting...';
    this.socket = new WebSocket(wsUrl);
    this.socket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'game_state') {
        this.renderState(data);
      }
    };
    this.socket.onclose = (event) => {
      if (event.code === 4001) appState.currentPage = '/login';
    };
  }

  disconnectedCallback() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.socket?.close();
  }

  sendMove(direction) {
    if (this.direction === direction) return;
    this.direction = direction;
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type: 'paddle_move', direction }));
    }
  }

  handleKeyDown(e) {
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      this.sendMove(-1);
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault();
      this.sendMove(1);
    }
  }

  handleKeyUp(e) {
    if (['ArrowUp', 'ArrowDown', 'w', 'W', 's', 'S'].includes(e.key)) {
      this.sendMove(0);
    }
  }

  renderState(state) {
    this.shadow.getElementById('p1Name').textContent = state.player1 || 'You';
    this.shadow.getElementById('p2Name').textContent = state.player2 || 'CPU';
    this.shadow.getElementById('p1Score').textContent = state.score1;
    this.shadow.getElementById('p2Score').textContent = state.score2;

    if (state.status === 'finished') {
      this.statusPill.textContent = 'Finished';
      this.overlay.classList.remove('hidden');
      this.overlayTitle.textContent = `${state.winner} Wins!`;
      this.overlaySubtitle.textContent = `Final Score: ${state.score1} - ${state.score2}`;
      this.shadow.getElementById('restartBtn').hidden = false;
    } else if (state.paused) {
      this.statusPill.textContent = 'Paused';
      this.overlay.classList.remove('hidden');
      this.overlayTitle.textContent = 'Game Paused';
      this.overlaySubtitle.textContent = 'Press Pause / Resume to continue';
      this.shadow.getElementById('restartBtn').hidden = true;
    } else {
      this.statusPill.textContent = 'Live';
      this.overlay.classList.add('hidden');
    }

    const ctx = this.ctx;
    ctx.fillStyle = '#09081d';
    ctx.fillRect(0, 0, 800, 500);
    ctx.setLineDash([10, 10]);
    ctx.strokeStyle = 'rgba(135, 205, 234, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(400, 0);
    ctx.lineTo(400, 500);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#87cdea';
    ctx.fillRect(20, state.p1_y, 14, 100);
    ctx.fillStyle = '#60a5fa';
    ctx.fillRect(800 - 20 - 14, state.p2_y, 14, 100);

    ctx.beginPath();
    ctx.arc(state.ball_x, state.ball_y, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
}

customElements.define('aigame-page', AIGamePage);
export default AIGamePage;
