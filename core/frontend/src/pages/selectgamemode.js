import appState from '../services/State.js';

class SelectGameModePage extends HTMLElement {
  connectedCallback() {
    this.innerHTML = /*html*/ `
      <div class="cp-shell">
        <header-bar></header-bar>
        <main class="cp-main">
          <div style="display:grid;gap:1.5rem;">
            <div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:1rem;">
              <div>
                <h1 class="cp-title">Select Game Mode</h1>
                <p class="cp-subtitle">All physics, AI, and scoring run authoritatively on the server.</p>
              </div>
              <div style="display:flex;align-items:center;gap:0.65rem;">
                <label class="cp-label" for="winScore" style="margin:0;">Target Score:</label>
                <select class="cp-select" id="winScore" style="width:auto;">
                  <option value="5" selected>5 pts</option>
                  <option value="7">7 pts</option>
                  <option value="11">11 pts</option>
                </select>
              </div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:1rem;">
              <div class="cp-card" data-mode="/onlinegame" style="cursor:pointer;display:grid;gap:0.75rem;">
                <span class="cp-badge" style="width:fit-content;">Multiplayer</span>
                <h2 style="font-size:1.25rem;">Online 1v1</h2>
                <p class="cp-subtitle" style="font-size:0.88rem;">Enter matchmaking queue or join a friend's invite room. Mouse, touch, or keyboard controls.</p>
                <button class="cp-btn cp-btn-primary" style="width:fit-content;">Queue Match</button>
              </div>

              <div class="cp-card" data-mode="/tournament" style="cursor:pointer;display:grid;gap:0.75rem;">
                <span class="cp-badge" style="width:fit-content;">4P & 8P Brackets</span>
                <h2 style="font-size:1.25rem;">Tournament</h2>
                <p class="cp-subtitle" style="font-size:0.88rem;">Create an Online Tournament with friend invites or run a Local Bracket on one keyboard.</p>
                <button class="cp-btn cp-btn-primary" style="width:fit-content;">Open Brackets</button>
              </div>

              <div class="cp-card" data-mode="/localgame" style="cursor:pointer;display:grid;gap:0.75rem;">
                <span class="cp-badge" style="width:fit-content;">Same Keyboard</span>
                <h2 style="font-size:1.25rem;">Local 2-Player</h2>
                <p class="cp-subtitle" style="font-size:0.88rem;">Play head-to-head on one device (W/S vs ↑/↓) backed by server physics.</p>
                <button class="cp-btn" style="width:fit-content;">Start Local</button>
              </div>

              <div class="cp-card" data-mode="/aigame" style="cursor:pointer;display:grid;gap:0.75rem;">
                <span class="cp-badge" style="width:fit-content;">Server CPU</span>
                <h2 style="font-size:1.25rem;">Play vs AI</h2>
                <p class="cp-subtitle" style="font-size:0.88rem;">Face Easy, Medium, or Hard server-side AI opponents to sharpen your reflexes.</p>
                <button class="cp-btn" style="width:fit-content;">Challenge CPU</button>
              </div>
            </div>
          </div>
        </main>
      </div>
    `;

    const scoreEl = this.querySelector('#winScore');
    this.querySelectorAll('[data-mode]').forEach((card) => {
      card.addEventListener('click', () => {
        const target = card.dataset.mode;
        if (target === '/tournament') {
          appState.currentPage = '/tournament';
        } else {
          appState.currentPage = `${target}?win_score=${encodeURIComponent(scoreEl.value)}`;
        }
      });
    });
  }
}

customElements.define('select-game', SelectGameModePage);
export default SelectGameModePage;
