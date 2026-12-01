import appState from '../services/State.js';

class RouterLink extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  connectedCallback() {
    const to = this.getAttribute('to') || '/';
    this.shadowRoot.innerHTML = /*html*/ `
      <style>
        a {
          color: inherit;
          text-decoration: none;
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          cursor: pointer;
        }
      </style>
      <a href="${to}"><slot></slot><slot name="title"></slot><slot name="icon"></slot></a>
    `;
    this.shadowRoot.querySelector('a').addEventListener('click', (e) => {
      e.preventDefault();
      appState.currentPage = to;
    });
  }
}

customElements.define('router-link', RouterLink);
export default RouterLink;
