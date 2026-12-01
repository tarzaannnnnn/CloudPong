import { apiFetch } from '../services/API.js';
import appState from '../services/State.js';
import { getAvatarUrl } from '../utils/avatar.js';
import { escapeHtml } from '../utils/sanitize.js';

class LeaderboardPage extends HTMLElement {
  async connectedCallback() {
    this.innerHTML = `
      <div class="cp-shell">
        <header-bar></header-bar>
        <main class="cp-main">
          <loading-page inline message="INITIALIZING // GLOBAL RANKINGS..."></loading-page>
        </main>
      </div>`;

    await this.load();
  }

  async load() {
    const main = this.querySelector('.cp-main');
    const res = await apiFetch('/api/leaderboard/', { method: 'GET' });
    if (!res.ok) {
      main.innerHTML = `<div class="cp-error">Unable to load leaderboard.</div>`;
      return;
    }
    const users = await res.json();

    main.innerHTML = /*html*/ `
      <div style="display:grid;gap:1.25rem;">
        <div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:1rem;padding-bottom:1rem;border-bottom:1px solid var(--border-subtle);">
          <div>
            <span class="cp-eyebrow">05. // GLOBAL RANKINGS</span>
            <h1 class="cp-title">Leaderboard</h1>
          </div>
          <button class="cp-btn" id="refreshBtn">Refresh</button>
        </div>

        <section class="cp-card" style="overflow-x:auto;padding:0;">
          <table style="width:100%;border-collapse:collapse;font-size:0.88rem;">
            <thead>
              <tr style="text-align:left;color:var(--text-secondary);border-bottom:1px solid var(--border-subtle);font-family:var(--font-mono);font-size:0.7rem;text-transform:uppercase;letter-spacing:0.15em;">
                <th style="padding:0.85rem 1rem;">Rank</th>
                <th style="padding:0.85rem 1rem;">Player</th>
                <th style="padding:0.85rem 1rem;">Games</th>
                <th style="padding:0.85rem 1rem;">Wins</th>
                <th style="padding:0.85rem 1rem;">Losses</th>
                <th style="padding:0.85rem 1rem;">Win Rate</th>
              </tr>
            </thead>
            <tbody>
              ${
                users.length === 0
                  ? `<tr><td colspan="6" style="padding:1.5rem;text-align:center;color:var(--text-secondary);">No players ranked yet.</td></tr>`
                  : users
                      .map(
                        (u, idx) => `
                        <tr data-user="${escapeHtml(u.username)}" style="cursor:pointer;border-bottom:1px solid var(--border-subtle);">
                          <td class="mono" style="padding:0.8rem 1rem;color:${idx === 0 ? '#ffffff' : 'var(--text-secondary)'};font-weight:700;">${String(idx + 1).padStart(2, '0')}</td>
                          <td style="padding:0.8rem 1rem;display:flex;align-items:center;gap:0.65rem;">
                            <img class="cp-avatar" src="${getAvatarUrl(u)}" alt="" style="width:30px;height:30px;" />
                            <span style="font-weight:600;">@${escapeHtml(u.username)}</span>
                          </td>
                          <td class="mono" style="padding:0.8rem 1rem;">${u.total_games}</td>
                          <td class="mono" style="padding:0.8rem 1rem;color:var(--success);">${u.wins}</td>
                          <td class="mono" style="padding:0.8rem 1rem;color:var(--danger);">${u.losses}</td>
                          <td class="mono" style="padding:0.8rem 1rem;">${u.win_rate}%</td>
                        </tr>`
                      )
                      .join('')
              }
            </tbody>
          </table>
        </section>
      </div>
    `;

    main.querySelector('#refreshBtn').addEventListener('click', () => this.load());
    main.querySelectorAll('tr[data-user]').forEach((row) => {
      row.addEventListener('click', () => {
        appState.currentPage = `/users/${encodeURIComponent(row.dataset.user)}`;
      });
    });
  }
}

customElements.define('leaderboard-page', LeaderboardPage);
export default LeaderboardPage;
