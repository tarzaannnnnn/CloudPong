class LoadingPage extends HTMLElement {
  static get observedAttributes() {
    return ['message', 'inline'];
  }

  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: 'open' });
  }

  connectedCallback() {
    this.render();
  }

  attributeChangedCallback() {
    this.render();
  }

  render() {
    const message = this.getAttribute('message') || 'Establishing orbital link...';
    const isInline = this.hasAttribute('inline');

    this.shadow.innerHTML = /*html*/ `
      <style>
        :host {
          display: block;
          width: 100%;
          ${isInline ? '' : 'min-height: 100vh;'}
        }
        .loader-wrap {
          ${isInline ? 'min-height: 280px;' : 'min-height: 100vh;'}
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 1.25rem;
          color: #f8fafc;
          font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          background: ${isInline ? 'transparent' : '#0b0f19'};
        }
        .orbit {
          position: relative;
          width: 56px;
          height: 56px;
          border-radius: 50%;
          border: 2px solid rgba(148, 163, 184, 0.18);
          border-top-color: #38bdf8;
          animation: spin 0.85s linear infinite;
        }
        .core {
          position: absolute;
          inset: 18px;
          border-radius: 50%;
          background: #38bdf8;
          opacity: 0.85;
        }
        .msg {
          font-size: 0.92rem;
          color: #94a3b8;
          letter-spacing: 0.02em;
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      </style>
      <div class="loader-wrap" role="status" aria-live="polite">
        <div class="orbit"><div class="core"></div></div>
        <div class="msg"></div>
      </div>
    `;
    this.shadow.querySelector('.msg').textContent = message;
  }
}

customElements.define('loading-page', LoadingPage);
export default LoadingPage;
