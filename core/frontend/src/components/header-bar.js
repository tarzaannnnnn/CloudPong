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
        this.closeMenus();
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
      { to: '/home', label: 'Home' },
      { to: '/selectgamemode', label: 'Play' },
      { to: '/tournament', label: 'Tournaments' },
      { to: '/chat', label: 'Chat' },
      { to: '/leaderboard', label: 'Leaderboard' },
      { to: '/friendrequest', label: 'Requests' },
      { to: '/about', label: 'About' },
    ];

    this.shadow.innerHTML = /*html*/ `
      <style>
        :host {
          display: block;
          position: sticky;
          top: 0;
          z-index: 40;
          background: rgba(11, 15, 25, 0.9);
          border-bottom: 1px solid rgba(148, 163, 184, 0.16);
          backdrop-filter: blur(8px);
          font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        }
        .bar {
          width: min(1160px, 94vw);
          height: 58px;
          margin: 0 auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
        }
        .brand {
          display: flex;
          align-items: center;
          gap: 0.6rem;
          color: #f8fafc;
          font-weight: 700;
          font-size: 1rem;
          letter-spacing: -0.02em;
          cursor: pointer;
          white-space: nowrap;
        }
        .nav {
          display: flex;
          align-items: center;
          gap: 0.25rem;
          overflow-x: auto;
        }
        .nav-link {
          padding: 0.4rem 0.7rem;
          border-radius: 7px;
          font-size: 0.85rem;
          font-weight: 500;
          color: #94a3b8;
          cursor: pointer;
          border: none;
          background: transparent;
          white-space: nowrap;
          transition: color 140ms ease, background 140ms ease;
        }
        .nav-link:hover, .nav-link.active {
          color: #f8fafc;
          background: rgba(56, 189, 248, 0.1);
        }
        .nav-link.active {
          color: #38bdf8;
        }
        .right {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          position: relative;
        }
        .search-box {
          position: relative;
        }
        .search-input {
          width: 180px;
          padding: 0.4rem 0.75rem;
          border-radius: 8px;
          border: 1px solid rgba(148, 163, 184, 0.18);
          background: #121826;
          color: #f8fafc;
          font-size: 0.84rem;
          outline: none;
        }
        .search-input:focus {
          border-color: #38bdf8;
        }
        .popover {
          position: absolute;
          top: calc(100% + 8px);
          right: 0;
          width: 280px;
          background: #121826;
          border: 1px solid rgba(148, 163, 184, 0.2);
          border-radius: 10px;
          padding: 0.4rem;
          box-shadow: 0 14px 34px rgba(0, 0, 0, 0.45);
          display: none;
          max-height: 340px;
          overflow-y: auto;
        }
        .popover.open {
          display: block;
        }
        .pop-item {
          display: flex;
          align-items: center;
          gap: 0.65rem;
          padding: 0.5rem 0.65rem;
          border-radius: 7px;
          color: #f8fafc;
          font-size: 0.85rem;
          cursor: pointer;
          border: none;
          background: transparent;
          width: 100%;
          text-align: left;
        }
        .pop-item:hover {
          background: rgba(56, 189, 248, 0.12);
        }
        .icon-btn {
          position: relative;
          width: 34px;
          height: 34px;
          border-radius: 8px;
          border: 1px solid rgba(148, 163, 184, 0.18);
          background: #121826;
          color: #cbd5e1;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .icon-btn:hover {
          border-color: rgba(56, 189, 248, 0.5);
          color: #38bdf8;
        }
        .dot-badge {
          position: absolute;
          top: -4px;
          right: -4px;
          min-width: 16px;
          height: 16px;
          padding: 0 4px;
          border-radius: 999px;
          background: #38bdf8;
          color: #06101d;
          font-size: 0.68rem;
          font-weight: 700;
          display: none;
          align-items: center;
          justify-content: center;
        }
        .dot-badge.show {
          display: inline-flex;
        }
        .avatar-btn {
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.22rem 0.6rem 0.22rem 0.25rem;
          border-radius: 999px;
          border: 1px solid rgba(148, 163, 184, 0.2);
          background: #121826;
          color: #f8fafc;
          cursor: pointer;
          font-size: 0.84rem;
        }
        .avatar-btn img {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          object-fit: cover;
        }
        .notif-card {
          padding: 0.55rem 0.65rem;
          border-bottom: 1px solid rgba(148, 163, 184, 0.12);
          font-size: 0.82rem;
          color: #e2e8f0;
        }
        .notif-card:last-child { border-bottom: none; }
        .notif-act {
          margin-top: 0.4rem;
          padding: 0.3rem 0.6rem;
          border-radius: 6px;
          border: none;
          background: #38bdf8;
          color: #06101d;
          font-size: 0.76rem;
          font-weight: 600;
          cursor: pointer;
        }
        @media (max-width: 860px) {
          .search-box { display: none; }
          .brand-text { display: none; }
        }
      </style>
      <header class="bar">
        <div class="brand" id="brandBtn">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="9.5" stroke="#38BDF8" stroke-width="1.6"/>
            <rect x="6.5" y="8" width="2" height="8" rx="1" fill="#F8FAFC"/>
            <rect x="15.5" y="8" width="2" height="8" rx="1" fill="#38BDF8"/>
            <circle cx="12" cy="12" r="1.7" fill="#F8FAFC"/>
          </svg>
          <span class="brand-text">CloudPong</span>
        </div>

        <nav class="nav">
          ${navItems
            .map(
              (item) =>
                `<button class="nav-link ${path === item.to ? 'active' : ''}" data-to="${item.to}">${item.label}</button>`
            )
            .join('')}
        </nav>

        <div class="right">
          <div class="search-box">
            <input class="search-input" id="searchInput" type="search" placeholder="Search players..." autocomplete="off" />
            <div class="popover" id="searchPopover"></div>
          </div>

          <button class="icon-btn" id="notifBtn" aria-label="Notifications">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
            <span class="dot-badge" id="notifBadge"></span>
          </button>
          <div class="popover" id="notifPopover"></div>

          <button class="avatar-btn" id="userBtn">
            <img id="userAvatar" src="" alt="avatar" />
            <span id="userName">Player</span>
          </button>
          <div class="popover" id="userPopover" style="width:180px;">
            <button class="pop-item" data-nav="/users">Profile</button>
            <button class="pop-item" data-nav="/settings">Settings</button>
            <button class="pop-item" data-nav="/dashboard">Stats</button>
            <button class="pop-item" id="logoutBtn" style="color:#fca5a5;">Log Out</button>
          </div>
        </div>
      </header>
    `;
  }

  closeMenus() {
    this.shadow.getElementById('searchPopover')?.classList.remove('open');
    this.shadow.getElementById('notifPopover')?.classList.remove('open');
    this.shadow.getElementById('userPopover')?.classList.remove('open');
  }

  bindEvents() {
    this.shadow.getElementById('brandBtn').addEventListener('click', () => {
      appState.currentPage = '/home';
    });

    this.shadow.querySelectorAll('.nav-link').forEach((btn) => {
      btn.addEventListener('click', () => {
        appState.currentPage = btn.dataset.to;
      });
    });

    const userBtn = this.shadow.getElementById('userBtn');
    const userPop = this.shadow.getElementById('userPopover');
    userBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = userPop.classList.contains('open');
      this.closeMenus();
      if (!isOpen) userPop.classList.add('open');
    });

    userPop.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.closeMenus();
        appState.currentPage = btn.dataset.nav;
      });
    });

    this.shadow.getElementById('logoutBtn').addEventListener('click', async () => {
      this.closeMenus();
      Notifications.disconnect();
      await Auth.logout();
    });

    const notifBtn = this.shadow.getElementById('notifBtn');
    const notifPop = this.shadow.getElementById('notifPopover');
    notifBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = notifPop.classList.contains('open');
      this.closeMenus();
      if (!isOpen) {
        notifPop.classList.add('open');
        Notifications.markAllSeen();
      }
    });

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
        searchPop.innerHTML = `<div class="notif-card" style="color:#94a3b8;">No players found</div>`;
      } else {
        searchPop.innerHTML = users
          .map(
            (u) => `
          <button class="pop-item" data-username="${escapeHtml(u.username)}">
            <img src="${getAvatarUrl(u)}" style="width:28px;height:28px;border-radius:50%;" alt="" />
            <div>
              <div style="font-weight:600;">${escapeHtml(u.username)}</div>
              <div style="font-size:0.75rem;color:#94a3b8;">${escapeHtml(u.first_name || '')} ${escapeHtml(u.last_name || '')}</div>
            </div>
          </button>`
          )
          .join('');
        searchPop.querySelectorAll('[data-username]').forEach((el) => {
          el.addEventListener('click', () => {
            this.closeMenus();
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
      this.shadow.getElementById('userName').textContent = user.username;
    } catch {
      // ignore
    }
  }

  renderNotifications() {
    const badge = this.shadow.getElementById('notifBadge');
    const pop = this.shadow.getElementById('notifPopover');
    if (!badge || !pop) return;

    const unread = Notifications.getUnreadCount();
    badge.textContent = unread > 9 ? '9+' : String(unread);
    badge.classList.toggle('show', unread > 0);

    if (!Notifications.items.length) {
      pop.innerHTML = `<div class="notif-card" style="color:#94a3b8;">No recent alerts</div>`;
      return;
    }

    pop.innerHTML = Notifications.items
      .map((item, idx) => {
        let actionHtml = '';
        if (item.type === 'game_invite' && item.room_id) {
          actionHtml = `<button class="notif-act" data-idx="${idx}">Join Match</button>`;
        } else if (item.type === 'tournament_invite' && item.tournament_id) {
          actionHtml = `<button class="notif-act" data-idx="${idx}">View Tournament</button>`;
        } else if (item.type === 'friend_request') {
          actionHtml = `<button class="notif-act" data-idx="${idx}">Review Request</button>`;
        }
        return `<div class="notif-card"><div>${escapeHtml(item.message || 'New notification')}</div>${actionHtml}</div>`;
      })
      .join('');

    pop.querySelectorAll('.notif-act').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = Notifications.items[Number(btn.dataset.idx)];
        this.closeMenus();
        if (item.type === 'game_invite') {
          appState.currentPage = `/onlinegame?room=${encodeURIComponent(item.room_id)}&win_score=${item.win_score || 5}`;
        } else if (item.type === 'tournament_invite') {
          appState.currentPage = `/tournament?id=${encodeURIComponent(item.tournament_id)}`;
        } else if (item.type === 'friend_request') {
          appState.currentPage = '/friendrequest';
        }
      });
    });
  }
}

customElements.define('header-bar', HeaderBar);
export default HeaderBar;
