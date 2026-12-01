import { apiFetch } from '../services/API.js';
import Auth from '../services/Auth.js';
import Notifications from '../services/Notifications.js';
import appState from '../services/State.js';
import { getAvatarUrl } from '../utils/avatar.js';
import { escapeHtml } from '../utils/sanitize.js';

class HeaderBar extends HTMLElement {
  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: 'open' });
    this._onNotification = () => this.renderNotifications();
    this._onDocClick = (e) => {
      if (!this.contains(e.target) && !this.shadow.contains(e.target)) {
        this.closePopovers();
      }
    };
  }

  async connectedCallback() {
    this.renderShell();
    this.bindEvents();
    window.addEventListener('cp:notification', this._onNotification);
    window.addEventListener('cp:notification-read', this._onNotification);
    document.addEventListener('click', this._onDocClick);
    await this.loadUser();
    this.renderNotifications();
  }

  disconnectedCallback() {
    window.removeEventListener('cp:notification', this._onNotification);
    window.removeEventListener('cp:notification-read', this._onNotification);
    document.removeEventListener('click', this._onDocClick);
  }

  renderShell() {
    const path = window.location.pathname;
    const navItems = [
      { idx: '01', to: '/home', label: 'Feed' },
      { idx: '02', to: '/selectgamemode', label: 'Arena' },
      { idx: '03', to: '/tournament', label: 'Tournaments' },
      { idx: '04', to: '/chat', label: 'Chat' },
      { idx: '05', to: '/leaderboard', label: 'Rankings' },
      { idx: '06', to: '/friendrequest', label: 'Requests' },
      { idx: '07', to: '/about', label: 'About' },
    ];

    this.shadow.innerHTML = /*html*/ `
      <style>
        :host {
          font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        }
        .rail {
          position: fixed;
          top: 0;
          left: 0;
          bottom: 0;
          width: 224px;
          background: rgba(0, 0, 0, 0.94);
          border-right: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: 1.25rem 1rem;
          z-index: 60;
        }
        .top-hairline {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          height: 1.5px;
          background: linear-gradient(90deg, #52525b, #ffffff, #52525b);
          z-index: 120;
          pointer-events: none;
        }
        .brand {
          display: flex;
          align-items: center;
          gap: 0.6rem;
          color: #ffffff;
          font-weight: 800;
          font-size: 1rem;
          letter-spacing: -0.04em;
          cursor: pointer;
          padding-bottom: 1rem;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        }
        .search-wrap {
          position: relative;
          margin: 0.85rem 0;
        }
        .search-input {
          width: 100%;
          padding: 0.45rem 0.65rem;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: #09090b;
          color: #ffffff;
          font-size: 0.8rem;
          border-radius: 2px;
          outline: none;
        }
        .search-input:focus {
          border-color: rgba(255, 255, 255, 0.5);
        }
        .nav {
          display: flex;
          flex-direction: column;
          gap: 0.2rem;
          flex: 1;
          overflow-y: auto;
        }
        .nav-link {
          display: flex;
          align-items: center;
          gap: 0.6rem;
          padding: 0.5rem 0.55rem;
          border: none;
          border-left: 2px solid transparent;
          background: transparent;
          color: #a1a1aa;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.72rem;
          letter-spacing: 0.15em;
          text-transform: uppercase;
          cursor: pointer;
          text-align: left;
          transition: color 140ms ease, border-color 140ms ease, background 140ms ease;
        }
        .nav-link:hover {
          color: #ffffff;
          background: rgba(255, 255, 255, 0.04);
        }
        .nav-link.active {
          color: #ffffff;
          border-left-color: #ffffff;
          background: rgba(255, 255, 255, 0.06);
          font-weight: 700;
        }
        .idx {
          color: #52525b;
          font-size: 0.68rem;
        }
        .nav-link.active .idx {
          color: #ffffff;
        }
        .bottom {
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          padding-top: 0.85rem;
          display: grid;
          gap: 0.6rem;
          position: relative;
        }
        .notif-row {
          display: flex;
          gap: 0.45rem;
        }
        .mini-btn {
          flex: 1;
          padding: 0.45rem 0.55rem;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: #09090b;
          color: #e4e4e7;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.66rem;
          text-transform: uppercase;
          letter-spacing: 0.14em;
          border-radius: 2px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .mini-btn:hover {
          background: #ffffff;
          color: #000000;
          border-color: #ffffff;
        }
        .badge {
          background: #ffffff;
          color: #000000;
          padding: 0 5px;
          font-size: 0.65rem;
          font-weight: 800;
          display: none;
        }
        .badge.show { display: inline-block; }
        .mini-btn:hover .badge {
          background: #000000;
          color: #ffffff;
        }
        .user-card {
          display: flex;
          align-items: center;
          gap: 0.6rem;
          padding: 0.45rem;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: #09090b;
          color: #ffffff;
          cursor: pointer;
          border-radius: 2px;
        }
        .user-card img {
          width: 30px;
          height: 30px;
          border-radius: 2px;
          image-rendering: pixelated;
          border: 1px solid rgba(255, 255, 255, 0.2);
        }
        .popover {
          position: fixed;
          left: 232px;
          bottom: 18px;
          width: 290px;
          background: #09090b;
          border: 1px solid rgba(255, 255, 255, 0.22);
          border-radius: 2px;
          padding: 0.5rem;
          display: none;
          max-height: 360px;
          overflow-y: auto;
          z-index: 90;
        }
        .popover.open { display: block; }
        .search-popover {
          position: absolute;
          top: calc(100% + 4px);
          left: 0;
          right: 0;
          background: #09090b;
          border: 1px solid rgba(255, 255, 255, 0.22);
          border-radius: 2px;
          display: none;
          z-index: 95;
          max-height: 260px;
          overflow-y: auto;
        }
        .search-popover.open { display: block; }
        .pop-item {
          display: flex;
          align-items: center;
          gap: 0.6rem;
          width: 100%;
          padding: 0.5rem;
          border: none;
          background: transparent;
          color: #ffffff;
          font-size: 0.82rem;
          text-align: left;
          cursor: pointer;
        }
        .pop-item:hover { background: rgba(255, 255, 255, 0.08); }
        .notif-card {
          padding: 0.55rem;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          font-size: 0.8rem;
          color: #e4e4e7;
        }
        .notif-card:last-child { border-bottom: none; }
        .notif-act {
          margin-top: 0.35rem;
          padding: 0.28rem 0.6rem;
          background: #ffffff;
          color: #000000;
          border: none;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.65rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.12em;
          cursor: pointer;
        }
        .mobile-bar {
          display: none;
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          height: 58px;
          background: rgba(0, 0, 0, 0.94);
          border-bottom: 1px solid rgba(255, 255, 255, 0.12);
          padding: 0 1rem;
          align-items: center;
          justify-content: space-between;
          z-index: 70;
        }
        @media (max-width: 900px) {
          .rail {
            transform: translateX(-100%);
            transition: transform 180ms ease;
            top: 58px;
          }
          .rail.mobile-open { transform: translateX(0); }
          .mobile-bar { display: flex; }
          .popover { left: 1rem; right: 1rem; bottom: auto; top: 66px; width: auto; }
        }
      </style>
      <div class="top-hairline"></div>
      <div class="mobile-bar">
        <button class="mini-btn" id="mobileMenuBtn" style="flex:0;">MENU</button>
        <span style="font-weight:800;letter-spacing:-0.04em;color:#fff;" id="mobileBrand">CLOUDPONG</span>
        <button class="mini-btn" id="mobileNotifBtn" style="flex:0;">ALERTS <span class="badge" id="mNotifBadge"></span></button>
      </div>

      <aside class="rail" id="rail">
        <div>
          <div class="brand" id="brandBtn">
            <span>CLOUDPONG // OS</span>
          </div>
          <div class="search-wrap">
            <input class="search-input" id="searchInput" type="search" placeholder="SEARCH PLAYERS..." autocomplete="off" />
            <div class="search-popover" id="searchPopover"></div>
          </div>
          <nav class="nav">
            ${navItems
              .map(
                (item) => `
              <button class="nav-link ${path === item.to ? 'active' : ''}" data-to="${item.to}">
                <span class="idx">${item.idx}.</span>
                <span>${item.label}</span>
              </button>`
              )
              .join('')}
          </nav>
        </div>

        <div class="bottom">
          <div class="notif-row">
            <button class="mini-btn" id="notifBtn">
              <span>ALERTS</span>
              <span class="badge" id="notifBadge"></span>
            </button>
            <button class="mini-btn" id="settingsQuickBtn" style="flex:0;">CFG</button>
          </div>

          <div class="user-card" id="userBtn">
            <img id="userAvatar" src="" alt="" />
            <div style="min-width:0;">
              <div id="userName" style="font-size:0.82rem;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Player</div>
              <div style="font-family:monospace;font-size:0.64rem;color:#71717a;text-transform:uppercase;">Profile / Exit</div>
            </div>
          </div>
        </div>
      </aside>

      <div class="popover" id="notifPopover"></div>
      <div class="popover" id="userPopover" style="width:200px;">
        <button class="pop-item" data-nav="/users">01. PROFILE</button>
        <button class="pop-item" data-nav="/settings">02. SETTINGS</button>
        <button class="pop-item" data-nav="/dashboard">03. TELEMETRY</button>
        <button class="pop-item" id="logoutBtn" style="color:#fca5a5;">04. LOG OUT</button>
      </div>
    `;
  }

  closePopovers() {
    this.shadow.getElementById('searchPopover')?.classList.remove('open');
    this.shadow.getElementById('notifPopover')?.classList.remove('open');
    this.shadow.getElementById('userPopover')?.classList.remove('open');
  }

  bindEvents() {
    this.shadow.getElementById('brandBtn').addEventListener('click', () => (appState.currentPage = '/home'));
    this.shadow.getElementById('mobileBrand').addEventListener('click', () => (appState.currentPage = '/home'));
    this.shadow.getElementById('settingsQuickBtn').addEventListener('click', () => (appState.currentPage = '/settings'));

    this.shadow.getElementById('mobileMenuBtn').addEventListener('click', () => {
      this.shadow.getElementById('rail').classList.toggle('mobile-open');
    });

    this.shadow.querySelectorAll('.nav-link').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.shadow.getElementById('rail').classList.remove('mobile-open');
        appState.currentPage = btn.dataset.to;
      });
    });

    const userBtn = this.shadow.getElementById('userBtn');
    const userPop = this.shadow.getElementById('userPopover');
    userBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = userPop.classList.contains('open');
      this.closePopovers();
      if (!open) userPop.classList.add('open');
    });

    userPop.querySelectorAll('[data-nav]').forEach((b) => {
      b.addEventListener('click', () => {
        this.closePopovers();
        appState.currentPage = b.dataset.nav;
      });
    });

    this.shadow.getElementById('logoutBtn').addEventListener('click', async () => {
      this.closePopovers();
      Notifications.disconnect();
      await Auth.logout();
    });

    const toggleNotif = (e) => {
      e.stopPropagation();
      const pop = this.shadow.getElementById('notifPopover');
      const open = pop.classList.contains('open');
      this.closePopovers();
      if (!open) {
        pop.classList.add('open');
        Notifications.markAllSeen();
      }
    };
    this.shadow.getElementById('notifBtn').addEventListener('click', toggleNotif);
    this.shadow.getElementById('mobileNotifBtn').addEventListener('click', toggleNotif);

    const searchInput = this.shadow.getElementById('searchInput');
    const searchPop = this.shadow.getElementById('searchPopover');
    let timer = null;
    searchInput.addEventListener('input', () => {
      clearTimeout(timer);
      const q = searchInput.value.trim();
      if (!q) {
        searchPop.classList.remove('open');
        return;
      }
      timer = setTimeout(() => this.runSearch(q), 200);
    });
  }

  async runSearch(query) {
    const searchPop = this.shadow.getElementById('searchPopover');
    try {
      const res = await apiFetch(`/api/users/search/?search=${encodeURIComponent(query)}`, { method: 'GET' });
      if (!res.ok) return;
      const users = await res.json();
      if (!users.length) {
        searchPop.innerHTML = `<div class="notif-card" style="color:#a1a1aa;">No players found</div>`;
      } else {
        searchPop.innerHTML = users
          .map(
            (u) => `
          <button class="pop-item" data-username="${escapeHtml(u.username)}">
            <img src="${getAvatarUrl(u)}" style="width:24px;height:24px;border-radius:2px;image-rendering:pixelated;" alt="" />
            <span>@${escapeHtml(u.username)}</span>
          </button>`
          )
          .join('');
        searchPop.querySelectorAll('[data-username]').forEach((el) => {
          el.addEventListener('click', () => {
            this.closePopovers();
            appState.currentPage = `/users/${encodeURIComponent(el.dataset.username)}`;
          });
        });
      }
      searchPop.classList.add('open');
    } catch {
      // ignore
    }
  }

  async loadUser() {
    try {
      const user = await Auth.getCurrentUser();
      if (!user) return;
      this.shadow.getElementById('userAvatar').src = getAvatarUrl(user);
      this.shadow.getElementById('userName').textContent = `@${user.username}`;
    } catch {
      // ignore
    }
  }

  renderNotifications() {
    const badge = this.shadow.getElementById('notifBadge');
    const mBadge = this.shadow.getElementById('mNotifBadge');
    const pop = this.shadow.getElementById('notifPopover');
    if (!badge || !pop) return;

    const unread = Notifications.getUnreadCount();
    const label = unread > 9 ? '9+' : String(unread);
    badge.textContent = label;
    badge.classList.toggle('show', unread > 0);
    if (mBadge) {
      mBadge.textContent = label;
      mBadge.classList.toggle('show', unread > 0);
    }

    if (!Notifications.items.length) {
      pop.innerHTML = `<div class="notif-card" style="color:#71717a;">No alerts in feed.</div>`;
      return;
    }

    pop.innerHTML = Notifications.items
      .map((item, idx) => {
        let actionHtml = '';
        if (item.type === 'game_invite' && item.room_id) {
          actionHtml = `<button class="notif-act" data-idx="${idx}">Join Match</button>`;
        } else if (item.type === 'tournament_invite' && item.tournament_id) {
          actionHtml = `<button class="notif-act" data-idx="${idx}">View Tournament</button>`;
        } else if (item.type === 'chat_message' && item.sender_id) {
          actionHtml = `<button class="notif-act" data-idx="${idx}">Open Chat</button>`;
        } else if (item.type === 'friend_request') {
          actionHtml = `<button class="notif-act" data-idx="${idx}">Review Request</button>`;
        }
        return `<div class="notif-card"><div>${escapeHtml(item.message || 'New notification')}</div>${actionHtml}</div>`;
      })
      .join('');

    pop.querySelectorAll('.notif-act').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = Notifications.items[Number(btn.dataset.idx)];
        this.closePopovers();
        if (item.type === 'game_invite') {
          appState.currentPage = `/onlinegame?room=${encodeURIComponent(item.room_id)}&win_score=${item.win_score || 5}`;
        } else if (item.type === 'tournament_invite') {
          appState.currentPage = `/tournament?id=${encodeURIComponent(item.tournament_id)}`;
        } else if (item.type === 'chat_message') {
          appState.currentPage = `/chat?user=${encodeURIComponent(item.sender_id)}`;
        } else if (item.type === 'friend_request') {
          appState.currentPage = '/friendrequest';
        }
      });
    });
  }
}

customElements.define('header-bar', HeaderBar);
export default HeaderBar;
