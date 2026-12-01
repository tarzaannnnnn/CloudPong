import { apiFetch } from '../services/API.js';
import Auth from '../services/Auth.js';
import appState from '../services/State.js';
import { getAvatarUrl } from '../utils/avatar.js';
import { escapeHtml } from '../utils/sanitize.js';

class ProfilePage extends HTMLElement {
  async connectedCallback() {
    this.innerHTML = `
      <div class="cp-shell">
        <header-bar></header-bar>
        <main class="cp-main">
          <loading-page inline message="Loading player profile..."></loading-page>
        </main>
      </div>`;

    const main = this.querySelector('.cp-main');
    const me = await Auth.getCurrentUser();
    if (!me) {
      appState.currentPage = '/login';
      return;
    }

    const requestedUsername = this.getAttribute('username');
    let profileUser = me;
    let isOwn = true;

    if (requestedUsername && requestedUsername.toLowerCase() !== me.username.toLowerCase()) {
      const res = await apiFetch(`/api/users/by-username/${encodeURIComponent(requestedUsername)}/`, { method: 'GET' });
      if (!res.ok) {
        main.innerHTML = `
          <div class="cp-card" style="text-align:center;">
            <h1 class="cp-title">Player Not Found</h1>
            <p class="cp-subtitle" style="margin:0.5rem 0 1rem;">No account matches @${escapeHtml(requestedUsername)}.</p>
            <button class="cp-btn cp-btn-primary" id="goHomeBtn">Return Home</button>
          </div>`;
        main.querySelector('#goHomeBtn').addEventListener('click', () => (appState.currentPage = '/home'));
        return;
      }
      profileUser = await res.json();
      isOwn = profileUser.id === me.id;
    }

    const [dashRes, friendsRes, statusRes] = await Promise.all([
      apiFetch(isOwn ? '/api/dashboard/' : `/api/dashboard/${profileUser.id}/`, { method: 'GET' }),
      apiFetch(isOwn ? '/api/friends/' : `/api/friends/by-user/${profileUser.id}/`, { method: 'GET' }),
      isOwn ? Promise.resolve(null) : apiFetch(`/api/friends/status/${profileUser.id}/`, { method: 'GET' }),
    ]);

    const dash = dashRes.ok ? await dashRes.json() : { total_games: 0, wins: 0, losses: 0, draws: 0, win_rate: 0, game_history: [] };
    const friends = friendsRes.ok ? await friendsRes.json() : [];
    const rel = statusRes && statusRes.ok ? await statusRes.json() : { status: 'none' };

    const fullName = [profileUser.first_name, profileUser.last_name].filter(Boolean).join(' ').trim() || profileUser.username;

    main.innerHTML = /*html*/ `
      <div style="display:grid;gap:1.5rem;">
        <section class="cp-card" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:1.25rem;">
          <div style="display:flex;align-items:center;gap:1.15rem;">
            <img class="cp-avatar" src="${getAvatarUrl(profileUser)}" alt="${escapeHtml(profileUser.username)}" style="width:78px;height:78px;" />
            <div>
              <h1 class="cp-title" style="font-size:1.55rem;">${escapeHtml(fullName)}</h1>
              <p class="cp-subtitle">@${escapeHtml(profileUser.username)}</p>
            </div>
          </div>

          <div style="display:flex;gap:0.65rem;flex-wrap:wrap;" id="actionBar">
            ${
              isOwn
                ? `<button class="cp-btn cp-btn-primary" id="editProfileBtn">Edit Settings</button>`
                : this.renderRelationButtons(rel)
            }
          </div>
        </section>

        <div id="statusMsg" hidden></div>

        <section style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:1rem;">
          <div class="cp-card"><div class="cp-label">Total Games</div><div class="mono" style="font-size:1.5rem;font-weight:700;">${dash.total_games || 0}</div></div>
          <div class="cp-card"><div class="cp-label">Wins</div><div class="mono" style="font-size:1.5rem;font-weight:700;color:var(--success);">${dash.wins || 0}</div></div>
          <div class="cp-card"><div class="cp-label">Losses</div><div class="mono" style="font-size:1.5rem;font-weight:700;color:var(--danger);">${dash.losses || 0}</div></div>
          <div class="cp-card"><div class="cp-label">Win Rate</div><div class="mono" style="font-size:1.5rem;font-weight:700;color:var(--accent);">${dash.win_rate || 0}%</div></div>
        </section>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:1.5rem;">
          <section class="cp-card">
            <h2 style="font-size:1.05rem;margin-bottom:0.85rem;">Friends (${friends.length})</h2>
            ${
              friends.length === 0
                ? `<p class="cp-subtitle" style="font-size:0.86rem;">No friends yet.</p>`
                : `<div style="display:grid;gap:0.55rem;">
                    ${friends
                      .map((f) => {
                        const fr = f.friend || {};
                        return `
                          <button class="cp-btn" data-friend="${escapeHtml(fr.username)}" style="justify-content:flex-start;width:100%;">
                            <img class="cp-avatar" src="${getAvatarUrl(fr)}" alt="" style="width:28px;height:28px;" />
                            <span>${escapeHtml(fr.username)}</span>
                          </button>`;
                      })
                      .join('')}
                  </div>`
            }
          </section>

          <section class="cp-card">
            <h2 style="font-size:1.05rem;margin-bottom:0.85rem;">Match History</h2>
            ${
              (dash.game_history || []).length === 0
                ? `<p class="cp-subtitle" style="font-size:0.86rem;">No matches recorded.</p>`
                : `<div style="display:grid;gap:0.55rem;">
                    ${dash.game_history
                      .map((g) => {
                        const vs = (g.players || []).map((p) => escapeHtml(p.username)).join(' vs ') || 'Solo';
                        const winner = g.winner ? escapeHtml(g.winner.username) : 'CPU / Draw';
                        return `
                          <div style="display:flex;justify-content:space-between;align-items:center;padding:0.55rem 0.75rem;border-radius:8px;background:var(--bg-panel-elevated);border:1px solid var(--border-subtle);font-size:0.84rem;">
                            <span>${vs}</span>
                            <span class="mono">${Number(g.player1_score)}-${Number(g.player2_score)} • <strong style="color:var(--accent);">${winner}</strong></span>
                          </div>`;
                      })
                      .join('')}
                  </div>`
            }
          </section>
        </div>
      </div>
    `;

    main.querySelectorAll('[data-friend]').forEach((btn) => {
      btn.addEventListener('click', () => {
        appState.currentPage = `/users/${encodeURIComponent(btn.dataset.friend)}`;
      });
    });

    if (isOwn) {
      main.querySelector('#editProfileBtn')?.addEventListener('click', () => {
        appState.currentPage = '/settings';
      });
    } else {
      this.bindRelationActions(main, profileUser, rel, me);
    }
  }

  renderRelationButtons(rel) {
    const btns = [];
    if (rel.status === 'blocked') {
      if (rel.blocked_by_me) {
        btns.push(`<button class="cp-btn" id="unblockBtn">Unblock</button>`);
      } else {
        btns.push(`<span class="cp-badge">Unavailable</span>`);
      }
      return btns.join('');
    }
    if (rel.status === 'accepted') {
      btns.push(`<button class="cp-btn cp-btn-primary" id="msgBtn">Message</button>`);
      btns.push(`<button class="cp-btn" id="inviteBtn">Invite to Pong</button>`);
      btns.push(`<button class="cp-btn cp-btn-danger" id="removeBtn">Remove Friend</button>`);
    } else if (rel.status === 'pending') {
      btns.push(`<button class="cp-btn" id="cancelBtn">Cancel Request</button>`);
    } else if (rel.status === 'received') {
      btns.push(`<button class="cp-btn cp-btn-primary" id="acceptBtn" data-req="${rel.request_id}">Accept Request</button>`);
    } else {
      btns.push(`<button class="cp-btn cp-btn-primary" id="addBtn">Add Friend</button>`);
    }
    btns.push(`<button class="cp-btn cp-btn-danger" id="blockBtn">Block</button>`);
    return btns.join('');
  }

  bindRelationActions(main, targetUser, rel, me) {
    const msgEl = main.querySelector('#statusMsg');
    const notify = (text, ok = true) => {
      msgEl.className = ok ? 'cp-success' : 'cp-error';
      msgEl.textContent = text;
      msgEl.hidden = false;
    };

    main.querySelector('#addBtn')?.addEventListener('click', async () => {
      const res = await apiFetch('/api/friend-requests/', {
        method: 'POST',
        body: JSON.stringify({ to_user_id: targetUser.id }),
      });
      if (res.ok) this.connectedCallback();
      else notify('Failed to send friend request', false);
    });

    main.querySelector('#cancelBtn')?.addEventListener('click', async () => {
      const res = await apiFetch(`/api/friend-requests/cancel/${targetUser.id}/`, { method: 'DELETE' });
      if (res.ok) this.connectedCallback();
    });

    main.querySelector('#acceptBtn')?.addEventListener('click', async (e) => {
      const id = e.currentTarget.dataset.req;
      const res = await apiFetch(`/api/friend-requests/${id}/accept/`, { method: 'PATCH' });
      if (res.ok) this.connectedCallback();
    });

    main.querySelector('#removeBtn')?.addEventListener('click', async () => {
      const res = await apiFetch(`/api/friends/remove/${targetUser.id}/`, { method: 'DELETE' });
      if (res.ok) this.connectedCallback();
    });

    main.querySelector('#blockBtn')?.addEventListener('click', async () => {
      const res = await apiFetch('/api/blocks/', {
        method: 'POST',
        body: JSON.stringify({ blocked_user_id: targetUser.id }),
      });
      if (res.ok) this.connectedCallback();
      else notify('Could not block user', false);
    });

    main.querySelector('#unblockBtn')?.addEventListener('click', async () => {
      const res = await apiFetch(`/api/blocks/unblock/${targetUser.id}/`, { method: 'DELETE' });
      if (res.ok) this.connectedCallback();
    });

    main.querySelector('#msgBtn')?.addEventListener('click', () => {
      appState.currentPage = `/chat?user=${encodeURIComponent(targetUser.id)}`;
    });

    main.querySelector('#inviteBtn')?.addEventListener('click', () => {
      const roomId = `invite_${me.id}_${targetUser.id}_${Date.now()}`;
      appState.currentPage = `/onlinegame?room=${encodeURIComponent(roomId)}`;
    });
  }
}

customElements.define('profile-page', ProfilePage);
export default ProfilePage;
