import { apiFetch } from '../services/API.js';
import Auth from '../services/Auth.js';
import appState from '../services/State.js';
import { getAvatarUrl } from '../utils/avatar.js';
import { escapeHtml } from '../utils/sanitize.js';

class ChatPage extends HTMLElement {
  constructor() {
    super();
    this.me = null;
    this.friends = [];
    this.onlineIds = new Set();
    this.unread = {};
    this.activeFriend = null;
    this.socket = null;
    this.typingTimer = null;
    this.peerTypingTimer = null;
    this._onNotif = () => this.refreshPresence();
  }

  async connectedCallback() {
    this.innerHTML = `
      <div class="cp-shell">
        <header-bar></header-bar>
        <main class="cp-main">
          <loading-page inline message="Connecting comms..."></loading-page>
        </main>
      </div>`;

    this.me = await Auth.getCurrentUser();
    if (!this.me) {
      appState.currentPage = '/login';
      return;
    }

    await this.loadSidebarData();
    this.renderShell();
    window.addEventListener('cp:notification', this._onNotif);

    const targetUserId = new URLSearchParams(window.location.search).get('user');
    if (targetUserId) {
      const match = this.friends.find((f) => String(f.id) === String(targetUserId));
      if (match) await this.selectFriend(match);
    } else if (this.friends.length > 0) {
      await this.selectFriend(this.friends[0]);
    }
  }

  disconnectedCallback() {
    window.removeEventListener('cp:notification', this._onNotif);
    this.socket?.close();
  }

  async loadSidebarData() {
    const [fRes, oRes, uRes] = await Promise.all([
      apiFetch('/api/friends/', { method: 'GET' }),
      apiFetch('/api/friends/online/', { method: 'GET' }),
      apiFetch('/api/messages/unread-counts/', { method: 'GET' }),
    ]);
    const rawFriends = fRes.ok ? await fRes.json() : [];
    this.friends = rawFriends.map((f) => f.friend).filter(Boolean);
    const oData = oRes.ok ? await oRes.json() : { online_friend_ids: [] };
    this.onlineIds = new Set(oData.online_friend_ids || []);
    this.unread = uRes.ok ? await uRes.json() : {};
  }

  async refreshPresence() {
    const oRes = await apiFetch('/api/friends/online/', { method: 'GET' }).catch(() => null);
    if (oRes && oRes.ok) {
      const oData = await oRes.json();
      this.onlineIds = new Set(oData.online_friend_ids || []);
      this.renderFriendList();
    }
  }

  renderShell() {
    const main = this.querySelector('.cp-main');
    main.innerHTML = /*html*/ `
      <div style="display:grid;grid-template-columns:280px 1fr;gap:1rem;height:calc(100vh - 135px);min-height:520px;" class="chat-grid">
        <aside class="cp-card" style="display:flex;flex-direction:column;gap:0.75rem;padding:1rem;overflow:hidden;">
          <input class="cp-input" id="friendFilter" type="search" placeholder="Filter friends..." />
          <div id="friendList" style="flex:1;overflow-y:auto;display:grid;gap:0.4rem;align-content:start;"></div>
        </aside>

        <section class="cp-card" style="display:flex;flex-direction:column;padding:0;overflow:hidden;">
          <div id="chatHeader" style="padding:0.9rem 1.15rem;border-bottom:1px solid var(--border-subtle);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.65rem;">
            <span class="cp-subtitle">Select a friend to start messaging</span>
          </div>

          <div id="msgFeed" style="flex:1;overflow-y:auto;padding:1rem 1.15rem;display:flex;flex-direction:column;gap:0.6rem;"></div>

          <div id="typingRow" style="padding:0 1.15rem 0.35rem;font-size:0.78rem;color:var(--accent);min-height:1.2rem;"></div>

          <form id="msgForm" style="padding:0.85rem 1.15rem;border-top:1px solid var(--border-subtle);display:flex;gap:0.55rem;align-items:center;">
            <button class="cp-btn" type="button" id="emojiBtn" title="Send thumbs up" disabled>👍</button>
            <input class="cp-input" id="msgInput" placeholder="Write a message..." maxlength="200" autocomplete="off" disabled />
            <button class="cp-btn cp-btn-primary" type="submit" id="sendBtn" disabled>Send</button>
          </form>
        </section>
      </div>
      <style>
        @media (max-width: 780px) {
          .chat-grid { grid-template-columns: 1fr !important; height: auto !important; }
          #msgFeed { min-height: 300px; max-height: 420px; }
        }
      </style>
    `;

    this.querySelector('#friendFilter').addEventListener('input', () => this.renderFriendList());
    this.querySelector('#emojiBtn').addEventListener('click', () => this.sendChatMessage('👍', true));
    this.querySelector('#msgForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = this.querySelector('#msgInput');
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      this.sendChatMessage(text, false);
    });

    this.querySelector('#msgInput').addEventListener('input', () => {
      if (!this.activeFriend || this.socket?.readyState !== WebSocket.OPEN) return;
      this.socket.send(JSON.stringify({ type: 'typing_start', recipient_id: this.activeFriend.id }));
      clearTimeout(this.typingTimer);
      this.typingTimer = setTimeout(() => {
        if (this.socket?.readyState === WebSocket.OPEN && this.activeFriend) {
          this.socket.send(JSON.stringify({ type: 'typing_stop', recipient_id: this.activeFriend.id }));
        }
      }, 1400);
    });

    this.renderFriendList();
  }

  renderFriendList() {
    const listEl = this.querySelector('#friendList');
    const q = (this.querySelector('#friendFilter')?.value || '').trim().toLowerCase();
    const filtered = this.friends.filter((f) => f.username.toLowerCase().includes(q));

    if (!filtered.length) {
      listEl.innerHTML = `<p class="cp-subtitle" style="font-size:0.84rem;padding:0.5rem;">No friends available. Add players from search or leaderboard.</p>`;
      return;
    }

    listEl.innerHTML = filtered
      .map((f) => {
        const isOnline = this.onlineIds.has(f.id);
        const count = this.unread[String(f.id)] || 0;
        const selected = this.activeFriend?.id === f.id;
        return `
          <button class="cp-btn" data-fid="${f.id}" style="justify-content:space-between;width:100%;padding:0.55rem 0.65rem;border-color:${selected ? 'var(--accent)' : 'var(--border-subtle)'};">
            <span style="display:flex;align-items:center;gap:0.6rem;min-width:0;">
              <span style="position:relative;display:inline-flex;">
                <img class="cp-avatar" src="${getAvatarUrl(f)}" alt="" style="width:32px;height:32px;" />
                <span style="position:absolute;bottom:0;right:0;width:9px;height:9px;border-radius:50%;border:2px solid var(--bg-panel);background:${isOnline ? 'var(--success)' : 'var(--text-muted)'};"></span>
              </span>
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;">${escapeHtml(f.username)}</span>
            </span>
            ${count > 0 ? `<span class="cp-badge">${count}</span>` : ''}
          </button>`;
      })
      .join('');

    listEl.querySelectorAll('[data-fid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const friend = this.friends.find((f) => String(f.id) === btn.dataset.fid);
        if (friend) this.selectFriend(friend);
      });
    });
  }

  async selectFriend(friend) {
    this.activeFriend = friend;
    this.unread[String(friend.id)] = 0;
    this.renderFriendList();

    this.querySelector('#msgInput').disabled = false;
    this.querySelector('#sendBtn').disabled = false;
    this.querySelector('#emojiBtn').disabled = false;

    const isOnline = this.onlineIds.has(friend.id);
    const header = this.querySelector('#chatHeader');
    header.innerHTML = /*html*/ `
      <div style="display:flex;align-items:center;gap:0.7rem;">
        <img class="cp-avatar" src="${getAvatarUrl(friend)}" alt="" style="width:36px;height:36px;" />
        <div>
          <div style="font-weight:600;">${escapeHtml(friend.username)}</div>
          <div style="font-size:0.76rem;color:${isOnline ? 'var(--success)' : 'var(--text-muted)'};">${isOnline ? 'Online' : 'Offline'}</div>
        </div>
      </div>
      <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
        <button class="cp-btn cp-btn-primary" id="inviteGameBtn" style="padding:0.4rem 0.75rem;font-size:0.82rem;">Invite to Game</button>
        <button class="cp-btn" id="inviteTournBtn" style="padding:0.4rem 0.75rem;font-size:0.82rem;">Invite to Tournament</button>
        <button class="cp-btn" id="viewProfileBtn" style="padding:0.4rem 0.75rem;font-size:0.82rem;">Profile</button>
        <button class="cp-btn cp-btn-danger" id="blockBtn" style="padding:0.4rem 0.75rem;font-size:0.82rem;">Block</button>
      </div>
    `;

    header.querySelector('#inviteGameBtn').addEventListener('click', () => this.sendGameInvite());
    header.querySelector('#inviteTournBtn').addEventListener('click', () => this.sendTournamentInvite());
    header.querySelector('#viewProfileBtn').addEventListener('click', () => {
      appState.currentPage = `/users/${encodeURIComponent(friend.username)}`;
    });
    header.querySelector('#blockBtn').addEventListener('click', async () => {
      const res = await apiFetch('/api/blocks/', {
        method: 'POST',
        body: JSON.stringify({ blocked_user_id: friend.id }),
      });
      if (res.ok) {
        this.friends = this.friends.filter((f) => f.id !== friend.id);
        this.activeFriend = null;
        this.socket?.close();
        this.renderShell();
      }
    });

    const feed = this.querySelector('#msgFeed');
    feed.innerHTML = `<loading-page inline message="Loading messages..."></loading-page>`;

    const [msgRes] = await Promise.all([
      apiFetch(`/api/messages/?recipient_id=${friend.id}`, { method: 'GET' }),
      apiFetch('/api/messages/mark-read/', {
        method: 'POST',
        body: JSON.stringify({ sender_id: friend.id }),
      }),
    ]);

    const messages = msgRes.ok ? await msgRes.json() : [];
    feed.innerHTML = '';
    messages.forEach((m) =>
      this.appendMessage({
        message: m.content,
        message_type: m.message_type,
        metadata: m.metadata,
        sender_id: m.sender?.id,
        timestamp: m.timestamp,
        is_emoji: m.is_emoji,
        is_read: m.is_read,
      })
    );

    this.connectChatWs(friend);
  }

  connectChatWs(friend) {
    this.socket?.close();
    const ids = [this.me.id, friend.id].sort((a, b) => a - b);
    const roomName = `dm_${ids[0]}_${ids[1]}`;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.socket = new WebSocket(`${proto}//${window.location.host}/ws/chat/${roomName}/`);

    this.socket.onopen = () => {
      this.socket.send(JSON.stringify({ type: 'read_receipt', recipient_id: friend.id }));
    };

    this.socket.onmessage = (e) => {
      const data = JSON.parse(e.data);
      if (data.error) return;
      if (data.type === 'typing_start' && data.sender_id === friend.id) {
        this.querySelector('#typingRow').textContent = `${friend.username} is typing...`;
        clearTimeout(this.peerTypingTimer);
        this.peerTypingTimer = setTimeout(() => {
          const row = this.querySelector('#typingRow');
          if (row) row.textContent = '';
        }, 2500);
        return;
      }
      if (data.type === 'typing_stop' && data.sender_id === friend.id) {
        this.querySelector('#typingRow').textContent = '';
        return;
      }
      if (data.type === 'read_receipt' && data.reader_id === friend.id) {
        this.querySelectorAll('.read-mark').forEach((el) => (el.textContent = '✓✓'));
        return;
      }
      if (data.type === 'chat_message' || data.type === 'game_invite') {
        this.querySelector('#typingRow').textContent = '';
        this.appendMessage(data);
        if (data.sender_id === friend.id && this.socket?.readyState === WebSocket.OPEN) {
          this.socket.send(JSON.stringify({ type: 'read_receipt', recipient_id: friend.id }));
        }
      }
    };
  }

  async sendChatMessage(text, isEmoji) {
    if (!this.activeFriend) return;
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(
        JSON.stringify({
          type: 'chat_message',
          recipient_id: this.activeFriend.id,
          message: text,
          is_emoji: isEmoji,
        })
      );
    } else {
      const res = await apiFetch('/api/messages/', {
        method: 'POST',
        body: JSON.stringify({ recipient_id: this.activeFriend.id, content: text, is_emoji: isEmoji }),
      });
      if (res.ok) {
        const m = await res.json();
        this.appendMessage({
          message: m.content,
          sender_id: this.me.id,
          timestamp: m.timestamp,
          is_emoji: isEmoji,
          is_read: false,
        });
      }
    }
  }

  sendGameInvite() {
    if (!this.activeFriend) return;
    const roomId = `invite_${this.me.id}_${this.activeFriend.id}_${Date.now()}`;
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(
        JSON.stringify({
          type: 'game_invite',
          recipient_id: this.activeFriend.id,
          room_id: roomId,
          win_score: 5,
        })
      );
    }
    appState.currentPage = `/onlinegame?room=${encodeURIComponent(roomId)}&win_score=5`;
  }

  async sendTournamentInvite() {
    if (!this.activeFriend) return;
    const tRes = await apiFetch('/api/tournaments/', { method: 'GET' });
    const list = tRes.ok ? await tRes.json() : [];
    const openOwned = list.find((t) => t.mode === 'online' && t.status === 'open' && t.creator?.id === this.me.id);
    if (!openOwned) {
      appState.currentPage = '/tournament';
      return;
    }
    const invRes = await apiFetch(`/api/tournaments/${openOwned.id}/invite/`, {
      method: 'POST',
      body: JSON.stringify({ user_id: this.activeFriend.id }),
    });
    if (invRes.ok) {
      this.appendMessage({
        message: `Invited ${this.activeFriend.username} to tournament: ${openOwned.name}`,
        message_type: 'tournament_invite',
        metadata: { tournament_id: openOwned.id },
        sender_id: this.me.id,
        timestamp: new Date().toISOString(),
      });
    }
  }

  appendMessage(m) {
    const feed = this.querySelector('#msgFeed');
    if (!feed) return;
    const isMine = m.sender_id === this.me.id;
    const bubble = document.createElement('div');
    bubble.style.cssText = `
      max-width: 74%;
      align-self: ${isMine ? 'flex-end' : 'flex-start'};
      background: ${isMine ? 'rgba(56, 189, 248, 0.14)' : 'var(--bg-panel-elevated)'};
      border: 1px solid ${isMine ? 'rgba(56, 189, 248, 0.35)' : 'var(--border-subtle)'};
      padding: 0.55rem 0.85rem;
      border-radius: 10px;
      display: grid;
      gap: 0.3rem;
      font-size: ${m.is_emoji ? '1.6rem' : '0.9rem'};
    `;

    const timeStr = m.timestamp
      ? new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';

    let actionBtn = '';
    const roomId = m.room_id || m.metadata?.room_id;
    const tournId = m.metadata?.tournament_id;

    if ((m.type === 'game_invite' || m.message_type === 'game_invite') && roomId) {
      actionBtn = `<button class="cp-btn cp-btn-primary join-g-btn" data-room="${escapeHtml(roomId)}" data-score="${Number(m.win_score || m.metadata?.win_score || 5)}" style="padding:0.35rem 0.65rem;font-size:0.78rem;width:fit-content;">Join Match</button>`;
    } else if ((m.type === 'tournament_invite' || m.message_type === 'tournament_invite') && tournId) {
      actionBtn = `<button class="cp-btn cp-btn-primary join-t-btn" data-tid="${Number(tournId)}" style="padding:0.35rem 0.65rem;font-size:0.78rem;width:fit-content;">Open Tournament</button>`;
    }

    bubble.innerHTML = `
      <div>${escapeHtml(m.message || m.content || '')}</div>
      ${actionBtn}
      <div style="font-size:0.7rem;color:var(--text-muted);display:flex;justify-content:flex-end;gap:0.35rem;">
        <span>${escapeHtml(timeStr)}</span>
        ${isMine ? `<span class="read-mark">${m.is_read ? '✓✓' : '✓'}</span>` : ''}
      </div>
    `;

    bubble.querySelector('.join-g-btn')?.addEventListener('click', (e) => {
      const r = e.currentTarget.dataset.room;
      const ws = e.currentTarget.dataset.score;
      appState.currentPage = `/onlinegame?room=${encodeURIComponent(r)}&win_score=${ws}`;
    });
    bubble.querySelector('.join-t-btn')?.addEventListener('click', (e) => {
      appState.currentPage = `/tournament?id=${e.currentTarget.dataset.tid}`;
    });

    feed.appendChild(bubble);
    feed.scrollTop = feed.scrollHeight;
  }
}

customElements.define('chat-page', ChatPage);
export default ChatPage;
