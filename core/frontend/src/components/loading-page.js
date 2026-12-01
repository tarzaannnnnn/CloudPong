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
    const message = this.getAttribute('message') || 'INITIALIZING // ARENA...';
    const isInline = this.hasAttribute('inline');

    this.shadow.innerHTML = /*html*/ `
      <style>
        :host {
          display: block;
          width: 100%;
          ${isInline ? '' : 'min-height: 100vh;'}
        }
        .wrap {
          ${isInline ? 'min-height: 220px;' : 'min-height: 100vh;'}
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 1.15rem;
          background: ${isInline ? 'transparent' : '#000000'};
          color: #ffffff;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        }
        .track {
          width: 160px;
          height: 2px;
          background: rgba(255, 255, 255, 0.14);
          position: relative;
          overflow: hidden;
        }
        .bar {
          position: absolute;
          inset: 0;
          width: 45%;
          background: #ffffff;
          animation: sweep 0.9s ease-in-out infinite alternate;
        }
        .box {
          width: 22px;
          height: 22px;
          border: 1.5px solid #ffffff;
          animation: rot 1.4s linear infinite;
        }
        .msg {
          font-size: 0.7rem;
          letter-spacing: 0.22em;
          text-transform: uppercase;
          color: #a1a1aa;
        }
        @keyframes sweep {
          from { transform: translateX(-20%); }
          to { transform: translateX(140%); }
        }
        @keyframes rot {
          to { transform: rotate(360deg); }
        }
      </style>
      <div class="wrap" role="status" aria-live="polite">
        <div class="box"></div>
        <div class="track"><div class="bar"></div></div>
        <div class="msg"></div>
      </div>
    `;
    this.shadow.querySelector('.msg').textContent = message;
  }
}

customElements.define('loading-page', LoadingPage);
export default LoadingPage;
