import appState from '../services/State.js';

const template = document.createElement('template');
template.innerHTML = /*html*/ `
<div class="online-game-page">
  <div class="container">
    <header-bar></header-bar>
  </div>
  <div class="game-shell">
    <div class="game-header">
      <div class="game-title">ONLINE PONG</div>
      <div class="status-pill" id="statusPill">Connecting...</div>
    </div>

    <div class="scoreboard">
      <div class="player-box">
        <span class="player-name" id="p1Name">Player 1</span>
        <span class="player-score" id="p1Score">0</span>
      </div>
      <span class="vs-label">VS</span>
      <div class="player-box">
        <span class="player-name" id="p2Name">Player 2</span>
        <span class="player-score" id="p2Score">0</span>
      </div>
    </div>

    <div class="canvas-wrap">
      <canvas id="pongCanvas" width="800" height="500"></canvas>
      <div class="overlay" id="overlay">
        <h2 id="overlayTitle">Finding an Opponent...</h2>
        <p id="overlaySubtitle">Waiting in matchmaking queue</p>
        <div class="controls-row">
          <button class="btn" id="playAgainBtn" hidden>Find New Match</button>
          <button class="btn btn-secondary" id="backBtn">Back to Game Modes</button>
        </div>
      </div>
    </div>

    <div class="controls-row">
      <button class="btn btn-secondary" id="touchUpBtn">Up (W / ↑)</button>
      <button class="btn btn-secondary" id="touchDownBtn">Down (S / ↓)</button>
    </div>
    <p class="controls-hint">Controls: W / S or Arrow Up / Arrow Down • First to 5 points wins</p>
  </div>
  <cloud-moving></cloud-moving>
</div>
`;

class OnlineGamePage extends HTMLElement {
  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: 'open' });
    this.shadow.appendChild(template.content.cloneNode(true));
    const linkElem = document.createElement('link');
    linkElem.setAttribute('rel', 'stylesheet');
    linkElem.setAttribute('href', '/src/assets/style/onlinegame-page.css');
    this.shadow.appendChild(linkElem);

    this.matchSocket = null;
    this.gameSocket = null;
    this.currentDirection = 0;
    this.state = null;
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
    this.playAgainBtn = this.shadow.getElementById('playAgainBtn');
    this.backBtn = this.shadow.getElementById('backBtn');

    this.backBtn.addEventListener('click', () => {
      appState.currentPage = '/selectgamemode';
    });
    this.playAgainBtn.addEventListener('click', () => {
      this.cleanupSockets();
      this.playAgainBtn.hidden = true;
      this.startMatchmaking();
    });

    const upBtn = this.shadow.getElementById('touchUpBtn');
    const downBtn = this.shadow.getElementById('touchDownBtn');
    upBtn.addEventListener('mousedown', () => this.sendMove(-1));
    upBtn.addEventListener('mouseup', () => this.sendMove(0));
    upBtn.addEventListener('touchstart', (e) => { e.preventDefault(); this.sendMove(-1); });
    upBtn.addEventListener('touchend', () => this.sendMove(0));
    downBtn.addEventListener('mousedown', () => this.sendMove(1));
    downBtn.addEventListener('mouseup', () => this.sendMove(0));
    downBtn.addEventListener('touchstart', (e) => { e.preventDefault(); this.sendMove(1); });
    downBtn.addEventListener('touchend', () => this.sendMove(0));

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);

    this.drawEmptyBoard();

    const params = new URLSearchParams(window.location.search);
    const room = params.get('room');
    if (room) {
      this.connectToGameRoom(room);
    } else {
      this.startMatchmaking();
    }
  }

  disconnectedCallback() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.cleanupSockets();
  }

  cleanupSockets() {
    if (this.matchSocket) {
      this.matchSocket.close();
      this.matchSocket = null;
    }
    if (this.gameSocket) {
      this.gameSocket.close();
      this.gameSocket = null;
    }
  }

  wsProtocol() {
    return window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  }

  startMatchmaking() {
    this.statusPill.textContent = 'Searching...';
    this.overlay.classList.remove('hidden');
    this.overlayTitle.textContent = 'Finding an Opponent...';
    this.overlaySubtitle.textContent = 'Waiting in matchmaking queue';

    const wsUrl = `${this.wsProtocol()}//${window.location.host}/ws/matchmaking/`;
    this.matchSocket = new WebSocket(wsUrl);

    this.matchSocket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'waiting') {
        this.statusPill.textContent = 'In Queue';
      } else if (data.type === 'match_found') {
        this.matchSocket?.close();
        this.matchSocket = null;
        this.connectToGameRoom(data.room_id);
      }
    };

    this.matchSocket.onerror = () => {
      this.statusPill.textContent = 'Connection Error';
      this.overlayTitle.textContent = 'Unable to connect';
      this.overlaySubtitle.textContent = 'Please make sure you are logged in.';
    };
  }

  connectToGameRoom(roomId) {
    this.statusPill.textContent = `Room: ${roomId}`;
    this.overlay.classList.remove('hidden');
    this.overlayTitle.textContent = 'Waiting for Opponent...';
    this.overlaySubtitle.textContent = `Room ${roomId}`;

    const wsUrl = `${this.wsProtocol()}//${window.location.host}/ws/game/${encodeURIComponent(roomId)}/`;
    this.gameSocket = new WebSocket(wsUrl);

    this.gameSocket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'game_state') {
        this.renderState(data);
      }
    };

    this.gameSocket.onclose = (event) => {
      if (event.code === 4001) {
        this.statusPill.textContent = 'Unauthorized';
        appState.currentPage = '/login';
      }
    };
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

  sendMove(direction) {
    if (this.currentDirection === direction) return;
    this.currentDirection = direction;
    if (this.gameSocket && this.gameSocket.readyState === WebSocket.OPEN) {
      this.gameSocket.send(JSON.stringify({ type: 'paddle_move', direction }));
    }
  }

  drawEmptyBoard() {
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
  }

  renderState(state) {
    this.shadow.getElementById('p1Name').textContent = state.player1 || 'Player 1';
    this.shadow.getElementById('p2Name').textContent = state.player2 || 'Player 2';
    this.shadow.getElementById('p1Score').textContent = state.score1;
    this.shadow.getElementById('p2Score').textContent = state.score2;

    if (state.status === 'waiting') {
      this.statusPill.textContent = 'Waiting';
      this.overlay.classList.remove('hidden');
      this.overlayTitle.textContent = 'Waiting for Opponent...';
      this.overlaySubtitle.textContent = 'Share room or wait for player 2 to join';
    } else if (state.status === 'in_progress') {
      this.statusPill.textContent = 'Live Match';
      this.overlay.classList.add('hidden');
    } else if (state.status === 'finished') {
      this.statusPill.textContent = 'Match Finished';
      this.overlay.classList.remove('hidden');
      this.overlayTitle.textContent = `${state.winner} Wins!`;
      this.overlaySubtitle.textContent = `Final Score: ${state.score1} - ${state.score2}`;
      this.playAgainBtn.hidden = false;
    }

    const ctx = this.ctx;
    this.drawEmptyBoard();

    // Paddles
    ctx.fillStyle = '#87cdea';
    ctx.fillRect(20, state.p1_y, 14, 100);
    ctx.fillStyle = '#60a5fa';
    ctx.fillRect(800 - 20 - 14, state.p2_y, 14, 100);

    // Ball
    ctx.beginPath();
    ctx.arc(state.ball_x, state.ball_y, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
}

customElements.define('online-game-page', OnlineGamePage);
export default OnlineGamePage;
