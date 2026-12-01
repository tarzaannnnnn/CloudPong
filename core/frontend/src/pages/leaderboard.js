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
          <loading-page inline message="Fetching rankings..."></loading-page>
        </main>
      </div>`;

    const main = this.querySelector('.cp-main');
    const res = await apiFetch('/api/leaderboard/', { method: 'GET' });
    if (!res.ok) {
      main.innerHTML = `<div class="cp-error">Unable to load leaderboard.</div>`;
      return;
    }
    const users = await res.json();

    main.innerHTML = /*html*/ `
      <div style="display:grid;gap:1.25rem;">
        <div>
          <h1 class="cp-title">Global Leaderboard</h1>
          <p class="cp-subtitle">Top players ranked by server-verified wins.</p>
        </div>

        <section class="cp-card" style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;font-size:0.9rem;">
            <thead>
              <tr style="text-align:left;color:var(--text-secondary);border-bottom:1px solid var(--border-subtle);">
                <th style="padding:0.65rem;">Rank</th>
                <th style="padding:0.65rem;">Player</th>
                <th style="padding:0.65rem;">Games</th>
                <th style="padding:0.65rem;">Wins</th>
                <th style="padding:0.65rem;">Losses</th>
                <th style="padding:0.65rem;">Win Rate</th>
              </tr>
            </thead>
            <tbody>
              ${
                users.length === 0
                  ? `<tr><td colspan="6" style="padding:1.25rem;text-align:center;color:var(--text-secondary);">No players ranked yet.</td></tr>`
                  : users
                      .map(
                        (u, idx) => `
                        <tr data-user="${escapeHtml(u.username)}" style="cursor:pointer;border-bottom:1px solid var(--border-subtle);">
                          <td class="mono" style="padding:0.75rem 0.65rem;color:${idx === 0 ? 'var(--warning)' : 'var(--text-secondary)'};font-weight:700;">#${idx + 1}</td>
                          <td style="padding:0.75rem 0.65rem;display:flex;align-items:center;gap:0.65rem;">
                            <img class="cp-avatar" src="${getAvatarUrl(u)}" alt="" style="width:32px;height:32px;" />
                            <span style="font-weight:600;">${escapeHtml(u.username)}</span>
                          </td>
                          <td class="mono" style="padding:0.75rem 0.65rem;">${u.total_games}</td>
                          <td class="mono" style="padding:0.75rem 0.65rem;color:var(--success);">${u.wins}</td>
                          <td class="mono" style="padding:0.75rem 0.65rem;color:var(--danger);">${u.losses}</td>
                          <td class="mono" style="padding:0.75rem 0.65rem;color:var(--accent);">${u.win_rate}%</td>
                        </tr>`
                      )
                      .join('')
              }
            </tbody>
          </table>
        </section>
      </div>
    `;

    main.querySelectorAll('tr[data-user]').forEach((row) => {
      row.addEventListener('click', () => {
        appState.currentPage = `/users/${encodeURIComponent(row.dataset.user)}`;
      });
    });
  }
}

customElements.define('leaderboard-page', LeaderboardPage);
export default LeaderboardPage;
