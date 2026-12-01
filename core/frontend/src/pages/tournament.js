import { apiFetch } from '../services/API.js';
import Auth from '../services/Auth.js';
import appState from '../services/State.js';
import { escapeHtml } from '../utils/sanitize.js';

class TournamentPage extends HTMLElement {
  constructor() {
    super();
    this.me = null;
    this.tournaments = [];
    this.selected = null;
    this.friends = [];
    this.ws = null;
  }

  async connectedCallback() {
    this.innerHTML = `
      <div class="cp-shell">
        <header-bar></header-bar>
        <main class="cp-main">
          <loading-page inline message="Loading tournament brackets..."></loading-page>
        </main>
      </div>`;

    this.me = await Auth.getCurrentUser();
    if (!this.me) {
      appState.currentPage = '/login';
      return;
    }

    await this.refreshData();
    this.render();
  }

  disconnectedCallback() {
    this.ws?.close();
  }

  async refreshData() {
    const [tRes, fRes] = await Promise.all([
      apiFetch('/api/tournaments/', { method: 'GET' }),
      apiFetch('/api/friends/', { method: 'GET' }),
    ]);
    this.tournaments = tRes.ok ? await tRes.json() : [];
    this.friends = fRes.ok ? await fRes.json() : [];

    const urlId = new URLSearchParams(window.location.search).get('id');
    if (urlId) {
      this.selected = this.tournaments.find((t) => String(t.id) === String(urlId)) || this.tournaments[0] || null;
    } else if (this.selected) {
      this.selected = this.tournaments.find((t) => t.id === this.selected.id) || this.tournaments[0] || null;
    } else {
      this.selected = this.tournaments[0] || null;
    }
  }

  connectTournamentWs(tournamentId) {
    this.ws?.close();
    if (!tournamentId) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.ws = new WebSocket(`${proto}//${window.location.host}/ws/tournament/${tournamentId}/`);
    this.ws.onmessage = (e) => {
      const data = JSON.parse(e.data);
      if (data.type === 'tournament_update' && data.tournament) {
        const idx = this.tournaments.findIndex((t) => t.id === data.tournament.id);
        if (idx >= 0) this.tournaments[idx] = data.tournament;
        else this.tournaments.unshift(data.tournament);
        if (this.selected?.id === data.tournament.id) {
          this.selected = data.tournament;
          this.renderSelectedOnly();
        }
      }
    };
  }

  render() {
    const main = this.querySelector('.cp-main');
    main.innerHTML = /*html*/ `
      <div style="display:grid;gap:1.5rem;">
        <div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:1rem;">
          <div>
            <h1 class="cp-title">Tournaments</h1>
            <p class="cp-subtitle">Create 4 or 8-player Local Brackets or Online Cups with friend invites.</p>
          </div>
          <button class="cp-btn" id="backModesBtn">Back to Modes</button>
        </div>

        <section class="cp-card" style="display:grid;gap:1rem;">
          <h2 style="font-size:1.05rem;">Create New Tournament</h2>
          <div id="createErr" class="cp-error" hidden></div>
          <form id="createForm" style="display:grid;gap:0.85rem;">
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:0.75rem;">
              <div>
                <label class="cp-label" for="tName">Tournament Name</label>
                <input class="cp-input" id="tName" value="CloudPong Cup" maxlength="60" required />
              </div>
              <div>
                <label class="cp-label" for="tMode">Mode</label>
                <select class="cp-select" id="tMode">
                  <option value="online">Online (Invite Friends)</option>
                  <option value="local">Local (Same Keyboard)</option>
                </select>
              </div>
              <div>
                <label class="cp-label" for="tSize">Players</label>
                <select class="cp-select" id="tSize">
                  <option value="4" selected>4 Players</option>
                  <option value="8">8 Players</option>
                </select>
              </div>
              <div>
                <label class="cp-label" for="tScore">Win Score</label>
                <select class="cp-select" id="tScore">
                  <option value="5" selected>5 pts</option>
                  <option value="7">7 pts</option>
                  <option value="11">11 pts</option>
                </select>
              </div>
            </div>

            <div id="localAliases" hidden style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:0.65rem;"></div>

            <div>
              <button class="cp-btn cp-btn-primary" type="submit">Create Tournament</button>
            </div>
          </form>
        </section>

        <div style="display:grid;grid-template-columns:280px 1fr;gap:1.25rem;align-items:start;" class="t-layout">
          <aside class="cp-card" style="display:grid;gap:0.5rem;">
            <h2 style="font-size:0.98rem;margin-bottom:0.25rem;">Lobbies & Brackets</h2>
            <div id="tList" style="display:grid;gap:0.45rem;"></div>
          </aside>

          <section class="cp-card" id="tDetail"></section>
        </div>
      </div>
      <style>
        @media (max-width: 820px) {
          .t-layout { grid-template-columns: 1fr !important; }
        }
      </style>
    `;

    this.querySelector('#backModesBtn').addEventListener('click', () => (appState.currentPage = '/selectgamemode'));

    const modeEl = this.querySelector('#tMode');
    const sizeEl = this.querySelector('#tSize');
    const aliasBox = this.querySelector('#localAliases');

    const syncAliasInputs = () => {
      const isLocal = modeEl.value === 'local';
      const count = Number(sizeEl.value);
      aliasBox.hidden = !isLocal;
      if (!isLocal) {
        aliasBox.innerHTML = '';
        return;
      }
      aliasBox.innerHTML = Array.from({ length: count }, (_, i) => `
        <input class="cp-input alias-inp" data-idx="${i}" placeholder="Player ${i + 1}" value="Player ${i + 1}" maxlength="24" required />
      `).join('');
    };
    modeEl.addEventListener('change', syncAliasInputs);
    sizeEl.addEventListener('change', syncAliasInputs);
    syncAliasInputs();

    this.querySelector('#createForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = this.querySelector('#createErr');
      errEl.hidden = true;
      const mode = modeEl.value;
      const size = Number(sizeEl.value);
      const win_score = Number(this.querySelector('#tScore').value);
      const name = this.querySelector('#tName').value.trim() || 'CloudPong Cup';
      const payload = { name, mode, size, win_score };
      if (mode === 'local') {
        payload.players = Array.from(this.querySelectorAll('.alias-inp')).map((i) => i.value.trim());
      }

      const res = await apiFetch('/api/tournaments/', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        errEl.textContent = data.error || 'Could not create tournament';
        errEl.hidden = false;
        return;
      }
      this.tournaments.unshift(data);
      this.selected = data;
      this.renderList();
      this.renderSelectedOnly();
    });

    this.renderList();
    this.renderSelectedOnly();
  }

  renderList() {
    const listEl = this.querySelector('#tList');
    if (!this.tournaments.length) {
      listEl.innerHTML = `<p class="cp-subtitle" style="font-size:0.84rem;">No tournaments yet.</p>`;
      return;
    }
    listEl.innerHTML = this.tournaments
      .map(
        (t) => `
        <button class="cp-btn" data-tid="${t.id}" style="justify-content:space-between;width:100%;border-color:${this.selected?.id === t.id ? 'var(--accent)' : 'var(--border-subtle)'};">
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(t.name)}</span>
          <span class="cp-badge">${t.mode === 'online' ? 'Online' : 'Local'} ${t.size}P</span>
        </button>`
      )
      .join('');

    listEl.querySelectorAll('[data-tid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selected = this.tournaments.find((t) => String(t.id) === btn.dataset.tid) || null;
        this.renderList();
        this.renderSelectedOnly();
      });
    });
  }

  renderSelectedOnly() {
    const detail = this.querySelector('#tDetail');
    const t = this.selected;
    if (!t) {
      detail.innerHTML = `<p class="cp-subtitle">Create or select a tournament to view its lobby or bracket.</p>`;
      return;
    }

    this.connectTournamentWs(t.id);

    const isHost = t.creator?.id === this.me.id;
    const isJoined = (t.players || []).includes(this.me.username);

    if (t.status === 'open') {
      detail.innerHTML = /*html*/ `
        <div style="display:grid;gap:1.15rem;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem;">
            <div>
              <h2 style="font-size:1.3rem;">${escapeHtml(t.name)}</h2>
              <p class="cp-subtitle">Online Lobby • ${(t.players || []).length} / ${t.size} Players • First to ${t.win_score}</p>
            </div>
            ${
              !isJoined
                ? `<button class="cp-btn cp-btn-primary" id="joinBtn">Join Tournament</button>`
                : `<span class="cp-badge">Joined — Waiting for players</span>`
            }
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:0.65rem;">
            ${Array.from({ length: t.size }, (_, idx) => {
              const pname = (t.players || [])[idx];
              return `
                <div style="padding:0.75rem;border-radius:8px;background:var(--bg-input);border:1px solid var(--border-subtle);">
                  <div class="cp-label">Slot ${idx + 1}</div>
                  <div style="font-weight:600;color:${pname ? 'var(--text-primary)' : 'var(--text-muted)'};">${pname ? escapeHtml(pname) : 'Open Slot'}</div>
                </div>`;
            }).join('')}
          </div>

          ${
            isHost
              ? `<div style="display:flex;gap:0.65rem;flex-wrap:wrap;align-items:center;padding-top:0.5rem;border-top:1px solid var(--border-subtle);">
                  <select class="cp-select" id="inviteFriendSelect" style="max-width:220px;">
                    <option value="">Select friend to invite...</option>
                    ${this.friends
                      .map((f) => `<option value="${f.friend.id}">${escapeHtml(f.friend.username)}</option>`)
                      .join('')}
                  </select>
                  <input class="cp-input" id="inviteUserInput" placeholder="or username" style="max-width:180px;" />
                  <button class="cp-btn cp-btn-primary" id="sendInviteBtn">Invite to Tournament</button>
                  <span id="inviteStatus" class="cp-subtitle" style="font-size:0.84rem;"></span>
                </div>`
              : ''
          }
        </div>
      `;

      detail.querySelector('#joinBtn')?.addEventListener('click', async () => {
        const res = await apiFetch(`/api/tournaments/${t.id}/join/`, { method: 'POST' });
        if (res.ok) {
          this.selected = await res.json();
          this.renderList();
          this.renderSelectedOnly();
        }
      });

      detail.querySelector('#sendInviteBtn')?.addEventListener('click', async () => {
        const selId = detail.querySelector('#inviteFriendSelect').value;
        const uname = detail.querySelector('#inviteUserInput').value.trim();
        const statusEl = detail.querySelector('#inviteStatus');
        const payload = selId ? { user_id: Number(selId) } : { username: uname };
        if (!selId && !uname) return;

        const res = await apiFetch(`/api/tournaments/${t.id}/invite/`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        statusEl.textContent = res.ok ? 'Invite sent!' : (data.error || 'Invite failed');
      });
      return;
    }

    const matches = t.matches || [];
    const qfs = matches.filter((m) => m.round_name.startsWith('quarterfinal'));
    const sfs = matches.filter((m) => m.round_name.startsWith('semifinal'));
    const finalM = matches.find((m) => m.round_name === 'final');

    const renderMatchCard = (m, label) => {
      const ready = m.status === 'pending' && m.player1_name !== 'TBD' && m.player2_name !== 'TBD';
      const canPlay =
        ready &&
        (t.mode === 'local'
          ? isHost
          : m.player1_name === this.me.username || m.player2_name === this.me.username);
      return `
        <div style="padding:0.85rem;border-radius:10px;background:var(--bg-panel-elevated);border:1px solid var(--border-subtle);display:grid;gap:0.5rem;">
          <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--text-secondary);">
            <span>${label}</span>
            <span class="mono">${m.status === 'completed' ? `${m.player1_score}-${m.player2_score}` : m.status}</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-weight:600;">
            <span>${escapeHtml(m.player1_name)}</span>
            <span style="color:var(--text-muted);font-size:0.78rem;">vs</span>
            <span style="color:var(--accent);">${escapeHtml(m.player2_name)}</span>
          </div>
          ${
            m.status === 'completed'
              ? `<div style="font-size:0.82rem;color:var(--success);">Winner: ${escapeHtml(m.winner_name)}</div>`
              : canPlay
                ? `<button class="cp-btn cp-btn-primary play-m-btn" data-round="${escapeHtml(m.round_name)}" data-room="${escapeHtml(m.room_id || '')}" style="padding:0.42rem 0.75rem;font-size:0.82rem;">Play Match</button>`
                : ''
          }
        </div>`;
    };

    detail.innerHTML = /*html*/ `
      <div style="display:grid;gap:1.25rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem;">
          <div>
            <h2 style="font-size:1.3rem;">${escapeHtml(t.name)}</h2>
            <p class="cp-subtitle">${t.mode === 'online' ? 'Online' : 'Local'} ${t.size}P Bracket • First to ${t.win_score}</p>
          </div>
          ${
            t.winner
              ? `<span class="cp-badge" style="color:var(--warning);border-color:rgba(245,158,11,0.4);">Champion: ${escapeHtml(t.winner)}</span>`
              : `<span class="cp-badge">In Progress</span>`
          }
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:1rem;align-items:start;">
          ${qfs.length ? `<div style="display:grid;gap:0.65rem;"><div class="cp-label">Quarterfinals</div>${qfs.map((m, i) => renderMatchCard(m, `QF ${i + 1}`)).join('')}</div>` : ''}
          <div style="display:grid;gap:0.65rem;"><div class="cp-label">Semifinals</div>${sfs.map((m, i) => renderMatchCard(m, `SF ${i + 1}`)).join('')}</div>
          ${finalM ? `<div style="display:grid;gap:0.65rem;"><div class="cp-label">Final</div>${renderMatchCard(finalM, 'Championship Final')}</div>` : ''}
        </div>
      </div>
    `;

    detail.querySelectorAll('.play-m-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const round = btn.dataset.round;
        const room = btn.dataset.room;
        if (t.mode === 'online' && room) {
          appState.currentPage = `/onlinegame?room=${encodeURIComponent(room)}&tournament_id=${t.id}&round=${encodeURIComponent(round)}`;
        } else {
          appState.currentPage = `/localgame?mode=tournament&tournament_id=${t.id}&round=${encodeURIComponent(round)}`;
        }
      });
    });
  }
}

customElements.define('tournament-page', TournamentPage);
export default TournamentPage;
