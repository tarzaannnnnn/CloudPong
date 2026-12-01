import { apiFetch } from '../services/API.js';
import Auth from '../services/Auth.js';
import appState from '../services/State.js';
import { getAvatarUrl } from '../utils/avatar.js';
import { escapeHtml } from '../utils/sanitize.js';

class HomePage extends HTMLElement {
  constructor() {
    super();
    this.me = null;
    this.posts = [];
    this.sort = 'new';
    this.category = 'all';
    this.expandedComments = new Set();
  }

  async connectedCallback() {
    this.innerHTML = `
      <div class="cp-shell">
        <header-bar></header-bar>
        <main class="cp-main">
          <loading-page inline message="INITIALIZING // COMMUNITY FEED..."></loading-page>
        </main>
      </div>`;

    this.me = await Auth.getCurrentUser();
    if (!this.me) {
      appState.currentPage = '/login';
      return;
    }

    await this.fetchPosts();
    this.render();
  }

  async fetchPosts() {
    const params = new URLSearchParams({ sort: this.sort });
    if (this.category !== 'all') params.set('category', this.category);
    const res = await apiFetch(`/api/posts/?${params.toString()}`, { method: 'GET' });
    this.posts = res.ok ? await res.json() : [];
  }

  render() {
    const main = this.querySelector('.cp-main');
    main.innerHTML = /*html*/ `
      <div style="display:grid;gap:1.5rem;">
        <div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:1rem;padding-bottom:1.25rem;border-bottom:1px solid var(--border-subtle);">
          <div>
            <span class="cp-eyebrow">01. // COMMUNITY FEED</span>
            <h1 class="cp-title">CloudPong Feed</h1>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
            <button class="cp-btn cp-btn-primary" data-nav="/onlinegame">Play 1v1</button>
            <button class="cp-btn" data-nav="/tournament">Tournaments</button>
            <button class="cp-btn" data-nav="/chat">Chat</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 290px;gap:1.5rem;align-items:start;" class="feed-grid">
          <div style="display:grid;gap:1.15rem;">
            <form class="cp-card" id="postForm" style="display:grid;gap:0.75rem;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span class="cp-eyebrow" style="margin:0;">CREATE POST</span>
                <select class="cp-select" id="postCategory" style="width:auto;padding:0.3rem 0.6rem;font-size:0.78rem;">
                  <option value="discussion">Discussion</option>
                  <option value="highlight">Highlight</option>
                  <option value="lfg">Looking For Game</option>
                  <option value="tournament">Tournament</option>
                </select>
              </div>
              <input class="cp-input" id="postTitle" maxlength="140" placeholder="Title (e.g. Looking for 1v1 match or tournament squad)" required />
              <textarea class="cp-textarea" id="postBody" rows="2" maxlength="1200" placeholder="Share match highlights, strategies, or challenge players..." required></textarea>
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span id="postErr" class="cp-subtitle" style="font-size:0.78rem;color:#fca5a5;"></span>
                <button class="cp-btn cp-btn-primary" type="submit">Publish Post</button>
              </div>
            </form>

            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;">
              <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                ${['all', 'discussion', 'highlight', 'lfg', 'tournament']
                  .map(
                    (cat) => `
                  <button class="cp-btn cat-btn ${this.category === cat ? 'cp-btn-primary' : ''}" data-cat="${cat}" style="padding:0.35rem 0.65rem;font-size:0.68rem;">
                    ${cat}
                  </button>`
                  )
                  .join('')}
              </div>
              <div style="display:flex;gap:0.35rem;">
                <button class="cp-btn sort-btn ${this.sort === 'new' ? 'cp-btn-primary' : ''}" data-sort="new" style="padding:0.35rem 0.65rem;font-size:0.68rem;">New</button>
                <button class="cp-btn sort-btn ${this.sort === 'hot' ? 'cp-btn-primary' : ''}" data-sort="hot" style="padding:0.35rem 0.65rem;font-size:0.68rem;">Top</button>
              </div>
            </div>

            <div id="feedList" style="display:grid;gap:0.85rem;"></div>
          </div>

          <aside style="display:grid;gap:1rem;">
            <div class="cp-card" style="display:grid;gap:0.85rem;border-left:2px solid rgba(255,255,255,0.35);">
              <div style="display:flex;align-items:center;gap:0.75rem;">
                <img class="cp-avatar" src="${getAvatarUrl(this.me)}" alt="" style="width:44px;height:44px;" />
                <div>
                  <div style="font-weight:700;">@${escapeHtml(this.me.username)}</div>
                  <div class="cp-subtitle" style="font-size:0.78rem;">Player Telemetry</div>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:0.5rem;border-top:1px solid var(--border-subtle);padding-top:0.75rem;">
                <div><div class="cp-label">Games</div><div class="mono" style="font-weight:700;">${this.me.total_games || 0}</div></div>
                <div><div class="cp-label">Wins</div><div class="mono" style="font-weight:700;">${this.me.wins || 0}</div></div>
                <div><div class="cp-label">Rate</div><div class="mono" style="font-weight:700;">${this.me.win_rate || 0}%</div></div>
              </div>
              <button class="cp-btn" data-nav="/users" style="width:100%;">Open Profile</button>
            </div>

            <div class="cp-card" style="display:grid;gap:0.6rem;">
              <span class="cp-eyebrow" style="margin:0;">QUICK LAUNCH</span>
              <button class="cp-btn" data-nav="/aigame" style="width:100%;justify-content:space-between;"><span>VS SERVER AI</span><span>-></span></button>
              <button class="cp-btn" data-nav="/localgame" style="width:100%;justify-content:space-between;"><span>LOCAL 2P</span><span>-></span></button>
              <button class="cp-btn" data-nav="/leaderboard" style="width:100%;justify-content:space-between;"><span>RANKINGS</span><span>-></span></button>
            </div>
          </aside>
        </div>
      </div>
      <style>
        @media (max-width: 880px) {
          .feed-grid { grid-template-columns: 1fr !important; }
        }
      </style>
    `;

    main.querySelectorAll('[data-nav]').forEach((el) => {
      el.addEventListener('click', () => (appState.currentPage = el.dataset.nav));
    });

    main.querySelectorAll('.cat-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        this.category = btn.dataset.cat;
        await this.fetchPosts();
        this.render();
      });
    });

    main.querySelectorAll('.sort-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        this.sort = btn.dataset.sort;
        await this.fetchPosts();
        this.render();
      });
    });

    main.querySelector('#postForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = main.querySelector('#postErr');
      errEl.textContent = '';
      const res = await apiFetch('/api/posts/', {
        method: 'POST',
        body: JSON.stringify({
          title: main.querySelector('#postTitle').value.trim(),
          content: main.querySelector('#postBody').value.trim(),
          category: main.querySelector('#postCategory').value,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        errEl.textContent = d.error || 'Could not publish post.';
        return;
      }
      await this.fetchPosts();
      this.render();
    });

    this.renderPosts();
  }

  renderPosts() {
    const list = this.querySelector('#feedList');
    if (!this.posts.length) {
      list.innerHTML = `<div class="cp-card"><p class="cp-subtitle">No posts yet. Be the first to start a thread.</p></div>`;
      return;
    }

    list.innerHTML = this.posts
      .map((p) => {
        const isMine = p.author?.id === this.me.id;
        const openComments = this.expandedComments.has(p.id);
        return /*html*/ `
          <article class="cp-card" style="display:grid;grid-template-columns:46px 1fr;gap:1rem;padding:1rem 1.15rem;">
            <div style="display:flex;flex-direction:column;align-items:center;gap:0.25rem;border-right:1px solid var(--border-subtle);padding-right:0.75rem;">
              <button class="cp-btn vote-btn" data-pid="${p.id}" data-val="1" style="padding:0.2rem 0.45rem;${p.user_vote === 1 ? 'background:#fff;color:#000;' : ''}" aria-label="Upvote">▲</button>
              <span class="mono" style="font-size:0.88rem;font-weight:700;">${p.score}</span>
              <button class="cp-btn vote-btn" data-pid="${p.id}" data-val="-1" style="padding:0.2rem 0.45rem;${p.user_vote === -1 ? 'background:#fff;color:#000;' : ''}" aria-label="Downvote">▼</button>
            </div>

            <div style="display:grid;gap:0.55rem;min-width:0;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;">
                <div style="display:flex;align-items:center;gap:0.55rem;font-size:0.8rem;color:var(--text-secondary);">
                  <img class="cp-avatar" src="${getAvatarUrl(p.author)}" alt="" style="width:22px;height:22px;" />
                  <button data-author="${escapeHtml(p.author?.username)}" style="background:none;border:none;color:#fff;font-weight:600;cursor:pointer;padding:0;">@${escapeHtml(p.author?.username)}</button>
                  <span class="cp-badge">${escapeHtml(p.category)}</span>
                  <span class="mono" style="font-size:0.7rem;color:var(--text-muted);">${escapeHtml(new Date(p.created_at).toLocaleDateString())}</span>
                </div>
                ${isMine ? `<button class="cp-btn cp-btn-danger del-post-btn" data-pid="${p.id}" style="padding:0.22rem 0.5rem;font-size:0.65rem;">Delete</button>` : ''}
              </div>

              <h3 style="font-size:1.08rem;font-weight:700;letter-spacing:-0.02em;">${escapeHtml(p.title)}</h3>
              <p style="font-size:0.9rem;color:#d4d4d8;white-space:pre-wrap;word-break:break-word;">${escapeHtml(p.content)}</p>

              <div style="display:flex;gap:0.75rem;align-items:center;padding-top:0.25rem;">
                <button class="cp-btn toggle-comments-btn" data-pid="${p.id}" style="padding:0.28rem 0.6rem;font-size:0.68rem;">
                  ${p.comment_count || 0} Comments
                </button>
              </div>

              ${
                openComments
                  ? `<div style="margin-top:0.5rem;padding-top:0.75rem;border-top:1px solid var(--border-subtle);display:grid;gap:0.55rem;">
                      ${(p.comments || [])
                        .map(
                          (c) => `
                        <div style="border-left:2px solid rgba(255,255,255,0.16);padding-left:0.65rem;display:grid;gap:0.15rem;">
                          <div style="display:flex;align-items:center;gap:0.45rem;font-size:0.76rem;color:var(--text-secondary);">
                            <img class="cp-avatar" src="${getAvatarUrl(c.author)}" alt="" style="width:18px;height:18px;" />
                            <strong style="color:#fff;">@${escapeHtml(c.author?.username)}</strong>
                          </div>
                          <div style="font-size:0.85rem;color:#e4e4e7;">${escapeHtml(c.content)}</div>
                        </div>`
                        )
                        .join('')}
                      <form class="comment-form" data-pid="${p.id}" style="display:flex;gap:0.45rem;margin-top:0.25rem;">
                        <input class="cp-input" maxlength="400" placeholder="Add a comment..." required />
                        <button class="cp-btn cp-btn-primary" type="submit">Reply</button>
                      </form>
                    </div>`
                  : ''
              }
            </div>
          </article>
        `;
      })
      .join('');

    list.querySelectorAll('[data-author]').forEach((el) => {
      el.addEventListener('click', () => {
        appState.currentPage = `/users/${encodeURIComponent(el.dataset.author)}`;
      });
    });

    list.querySelectorAll('.vote-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await apiFetch(`/api/posts/${btn.dataset.pid}/vote/`, {
          method: 'POST',
          body: JSON.stringify({ value: Number(btn.dataset.val) }),
        });
        if (res.ok) {
          const updated = await res.json();
          const idx = this.posts.findIndex((p) => p.id === updated.id);
          if (idx >= 0) this.posts[idx] = updated;
          this.renderPosts();
        }
      });
    });

    list.querySelectorAll('.del-post-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await apiFetch(`/api/posts/${btn.dataset.pid}/`, { method: 'DELETE' });
        if (res.ok) {
          this.posts = this.posts.filter((p) => String(p.id) !== btn.dataset.pid);
          this.renderPosts();
        }
      });
    });

    list.querySelectorAll('.toggle-comments-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = Number(btn.dataset.pid);
        if (this.expandedComments.has(pid)) this.expandedComments.delete(pid);
        else this.expandedComments.add(pid);
        this.renderPosts();
      });
    });

    list.querySelectorAll('.comment-form').forEach((form) => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const pid = form.dataset.pid;
        const input = form.querySelector('input');
        const content = input.value.trim();
        if (!content) return;
        const res = await apiFetch(`/api/posts/${pid}/comment/`, {
          method: 'POST',
          body: JSON.stringify({ content }),
        });
        if (res.ok) {
          const comment = await res.json();
          const post = this.posts.find((p) => String(p.id) === pid);
          if (post) {
            post.comments = [...(post.comments || []), comment];
            post.comment_count = (post.comment_count || 0) + 1;
          }
          this.renderPosts();
        }
      });
    });
  }
}

customElements.define('home-page', HomePage);
export default HomePage;
