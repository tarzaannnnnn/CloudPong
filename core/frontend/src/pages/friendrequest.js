import { apiFetch } from '../services/API.js';
import Auth from '../services/Auth.js';
import appState from '../services/State.js';
import { getAvatarUrl } from '../utils/avatar.js';
import { escapeHtml } from '../utils/sanitize.js';

class FriendRequestPage extends HTMLElement {
  async connectedCallback() {
    this.innerHTML = `
      <div class="cp-shell">
        <header-bar></header-bar>
        <main class="cp-main">
          <loading-page inline message="Loading friend requests..."></loading-page>
        </main>
      </div>`;

    const main = this.querySelector('.cp-main');
    const me = await Auth.getCurrentUser();
    if (!me) {
      appState.currentPage = '/login';
      return;
    }

    const res = await apiFetch('/api/friend-requests/', { method: 'GET' });
    const list = res.ok ? await res.json() : [];
    const incoming = list.filter((r) => r.status === 'pending' && r.to_user?.id === me.id);

    main.innerHTML = /*html*/ `
      <div style="display:grid;gap:1.25rem;max-width:720px;margin:0 auto;">
        <div>
          <h1 class="cp-title">Friend Requests</h1>
          <p class="cp-subtitle">Accept or decline incoming player requests.</p>
        </div>

        ${
          incoming.length === 0
            ? `<div class="cp-card"><p class="cp-subtitle">No pending friend requests right now.</p></div>`
            : `<div style="display:grid;gap:0.75rem;">
                ${incoming
                  .map(
                    (req) => `
                  <div class="cp-card" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:1rem;padding:1rem 1.25rem;">
                    <div style="display:flex;align-items:center;gap:0.85rem;cursor:pointer;" data-user="${escapeHtml(req.from_user.username)}">
                      <img class="cp-avatar" src="${getAvatarUrl(req.from_user)}" alt="" style="width:42px;height:42px;" />
                      <div>
                        <div style="font-weight:600;">${escapeHtml(req.from_user.username)}</div>
                        <div class="cp-subtitle" style="font-size:0.8rem;">${escapeHtml(new Date(req.created_at).toLocaleDateString())}</div>
                      </div>
                    </div>
                    <div style="display:flex;gap:0.5rem;">
                      <button class="cp-btn cp-btn-primary" data-accept="${req.id}">Accept</button>
                      <button class="cp-btn cp-btn-danger" data-reject="${req.id}">Reject</button>
                    </div>
                  </div>`
                  )
                  .join('')}
              </div>`
        }
      </div>
    `;

    main.querySelectorAll('[data-user]').forEach((el) => {
      el.addEventListener('click', () => {
        appState.currentPage = `/users/${encodeURIComponent(el.dataset.user)}`;
      });
    });

    main.querySelectorAll('[data-accept]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await apiFetch(`/api/friend-requests/${btn.dataset.accept}/accept/`, { method: 'PATCH' });
        this.connectedCallback();
      });
    });

    main.querySelectorAll('[data-reject]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await apiFetch(`/api/friend-requests/${btn.dataset.reject}/reject/`, { method: 'PATCH' });
        this.connectedCallback();
      });
    });
  }
}

customElements.define('friendrequest-page', FriendRequestPage);
export default FriendRequestPage;
