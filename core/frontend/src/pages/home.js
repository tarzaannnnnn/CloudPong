import { apiFetch } from '../services/API.js';
import Auth from '../services/Auth.js';
import appState from '../services/State.js';
import { getAvatarUrl } from '../utils/avatar.js';
import { escapeHtml } from '../utils/sanitize.js';

class HomePage extends HTMLElement {
  async connectedCallback() {
    this.innerHTML = `
      <div class="cp-shell">
        <header-bar></header-bar>
        <main class="cp-main">
          <loading-page inline message="Loading command deck..."></loading-page>
        </main>
      </div>`;

    const [user, dash] = await Promise.all([
      Auth.getCurrentUser(),
      apiFetch('/api/dashboard/', { method: 'GET' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);

    if (!user) {
      appState.currentPage = '/login';
      return;
    }

    const main = this.querySelector('.cp-main');
    const total = dash?.total_games ?? user.total_games ?? 0;
    const wins = dash?.wins ?? user.wins ?? 0;
    const winRate = dash?.win_rate ?? user.win_rate ?? 0;
    const games = dash?.game_history || [];

    main.innerHTML = /*html*/ `
      <div style="display:grid;gap:1.5rem;">
        <section class="cp-card" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:1.25rem;">
          <div style="display:flex;align-items:center;gap:1rem;">
            <img class="cp-avatar" src="${getAvatarUrl(user)}" alt="${escapeHtml(user.username)}" style="width:60px;height:60px;" />
            <div>
              <h1 class="cp-title" style="font-size:1.5rem;">Welcome back, ${escapeHtml(user.first_name || user.username)}</h1>
              <p class="cp-subtitle">@${escapeHtml(user.username)} • Ready for match telemetry</p>
            </div>
          </div>
          <div style="display:flex;gap:1.5rem;flex-wrap:wrap;">
            <div><div class="cp-label">Matches</div><div class="mono" style="font-size:1.35rem;font-weight:700;">${total}</div></div>
            <div><div class="cp-label">Wins</div><div class="mono" style="font-size:1.35rem;font-weight:700;color:var(--accent);">${wins}</div></div>
            <div><div class="cp-label">Win Rate</div><div class="mono" style="font-size:1.35rem;font-weight:700;">${winRate}%</div></div>
          </div>
        </section>

        <section style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:1rem;">
          <div class="cp-card" data-nav="/onlinegame" style="cursor:pointer;display:grid;gap:0.5rem;">
            <span class="cp-badge" style="width:fit-content;">Live Matchmaking</span>
            <h2 style="font-size:1.15rem;">Online 1v1</h2>
            <p class="cp-subtitle" style="font-size:0.86rem;">Queue against real players with server-side physics.</p>
          </div>
          <div class="cp-card" data-nav="/tournament" style="cursor:pointer;display:grid;gap:0.5rem;">
            <span class="cp-badge" style="width:fit-content;">4P & 8P Brackets</span>
            <h2 style="font-size:1.15rem;">Tournaments</h2>
            <p class="cp-subtitle" style="font-size:0.86rem;">Host online invited brackets or local couch cups.</p>
          </div>
          <div class="cp-card" data-nav="/selectgamemode" style="cursor:pointer;display:grid;gap:0.5rem;">
            <span class="cp-badge" style="width:fit-content;">Local & Server AI</span>
            <h2 style="font-size:1.15rem;">Arcade Modes</h2>
            <p class="cp-subtitle" style="font-size:0.86rem;">Play 2P local or challenge the Easy/Med/Hard CPU.</p>
          </div>
          <div class="cp-card" data-nav="/chat" style="cursor:pointer;display:grid;gap:0.5rem;">
            <span class="cp-badge" style="width:fit-content;">Direct & Invites</span>
            <h2 style="font-size:1.15rem;">Comms & Chat</h2>
            <p class="cp-subtitle" style="font-size:0.86rem;">Message friends, see who is online, and send game invites.</p>
          </div>
        </section>

        <section class="cp-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
            <h2 style="font-size:1.05rem;">Recent Matches</h2>
            <button class="cp-btn" data-nav="/leaderboard" style="padding:0.38rem 0.75rem;font-size:0.82rem;">View Leaderboard</button>
          </div>
          ${
            games.length === 0
              ? `<p class="cp-subtitle" style="font-size:0.88rem;">No matches played yet. Launch Online 1v1 or AI Pong to record your first game.</p>`
              : `<div style="display:grid;gap:0.5rem;">
                  ${games
                    .slice(0, 6)
                    .map((g) => {
                      const vs = (g.players || []).map((p) => escapeHtml(p.username)).join(' vs ') || 'Solo';
                      const winner = g.winner ? escapeHtml(g.winner.username) : 'CPU / Draw';
                      return `
                        <div style="display:flex;justify-content:space-between;align-items:center;padding:0.6rem 0.85rem;border-radius:8px;background:var(--bg-panel-elevated);border:1px solid var(--border-subtle);font-size:0.86rem;">
                          <span>${vs} <span style="color:var(--text-muted);">(${escapeHtml(g.game_mode)})</span></span>
                          <span class="mono">${Number(g.player1_score)} - ${Number(g.player2_score)} • <strong style="color:var(--accent);">${winner}</strong></span>
                        </div>`;
                    })
                    .join('')}
                </div>`
          }
        </section>
      </div>
    `;

    main.querySelectorAll('[data-nav]').forEach((el) => {
      el.addEventListener('click', () => {
        appState.currentPage = el.dataset.nav;
      });
    });
  }
}

customElements.define('home-page', HomePage);
export default HomePage;
