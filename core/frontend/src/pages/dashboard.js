import { apiFetch } from '../services/API.js';
import { escapeHtml } from '../utils/sanitize.js';

class DashboardPage extends HTMLElement {
  async connectedCallback() {
    this.innerHTML = `
      <div class="cp-shell">
        <header-bar></header-bar>
        <main class="cp-main">
          <loading-page inline message="Loading telemetry..."></loading-page>
        </main>
      </div>`;

    const main = this.querySelector('.cp-main');
    const res = await apiFetch('/api/dashboard/', { method: 'GET' });
    if (!res.ok) {
      main.innerHTML = `<div class="cp-error">Unable to load dashboard stats.</div>`;
      return;
    }
    const dash = await res.json();
    const total = dash.total_games || 0;
    const winPct = total > 0 ? Math.round((dash.wins / total) * 100) : 0;

    main.innerHTML = /*html*/ `
      <div style="display:grid;gap:1.5rem;">
        <div>
          <h1 class="cp-title">Match Telemetry</h1>
          <p class="cp-subtitle">Server-verified performance summary.</p>
        </div>

        <section style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:1rem;">
          <div class="cp-card"><div class="cp-label">Matches Played</div><div class="mono" style="font-size:1.6rem;font-weight:700;">${total}</div></div>
          <div class="cp-card"><div class="cp-label">Wins</div><div class="mono" style="font-size:1.6rem;font-weight:700;color:var(--success);">${dash.wins || 0}</div></div>
          <div class="cp-card"><div class="cp-label">Losses</div><div class="mono" style="font-size:1.6rem;font-weight:700;color:var(--danger);">${dash.losses || 0}</div></div>
          <div class="cp-card"><div class="cp-label">Win Rate</div><div class="mono" style="font-size:1.6rem;font-weight:700;color:var(--accent);">${dash.win_rate || 0}%</div></div>
        </section>

        <section class="cp-card">
          <div style="display:flex;justify-content:space-between;margin-bottom:0.5rem;">
            <span class="cp-label">Win / Loss Ratio</span>
            <span class="mono" style="font-size:0.85rem;">${winPct}%</span>
          </div>
          <div style="height:10px;border-radius:999px;background:var(--bg-input);overflow:hidden;border:1px solid var(--border-subtle);">
            <div style="height:100%;width:${winPct}%;background:var(--accent);"></div>
          </div>
        </section>

        <section class="cp-card">
          <h2 style="font-size:1.05rem;margin-bottom:0.85rem;">Full Match Log</h2>
          ${
            (dash.game_history || []).length === 0
              ? `<p class="cp-subtitle">No games recorded yet.</p>`
              : `<div style="display:grid;gap:0.5rem;">
                  ${dash.game_history
                    .map((g) => {
                      const vs = (g.players || []).map((p) => escapeHtml(p.username)).join(' vs ') || 'Solo';
                      const winner = g.winner ? escapeHtml(g.winner.username) : 'CPU / Draw';
                      return `
                        <div style="display:flex;justify-content:space-between;padding:0.6rem 0.85rem;border-radius:8px;background:var(--bg-panel-elevated);border:1px solid var(--border-subtle);font-size:0.86rem;">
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
  }
}

customElements.define('dashboard-page', DashboardPage);
export default DashboardPage;
