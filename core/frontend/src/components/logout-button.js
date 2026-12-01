import Auth from "../services/Auth.js";

let template = document.createElement("template");

template.innerHTML = /*html*/`
<button class="logout-button">Logout</button>
`;

class LogoutButton extends HTMLElement {
  constructor() {
    super();
  }

  connectedCallback() {
    this.innerHTML = template.innerHTML;
    // Use arrow function to preserve 'this' context correctly
    const logoutButton = this.querySelector('.logout-button');
    if (logoutButton) {
      logoutButton.addEventListener("click", (e) => this.logout(e));
    }
  }

  disconnectedCallback() {
    this.innerHTML = "";
    const logoutButton = this.querySelector('.logout-button');
    if (logoutButton) {
      logoutButton.removeEventListener("click", (e) => this.logout(e));
    }
  }

  static get observedAttributes() {
    return ["text"];
  }

  attributeChangedCallback(name, oldValue, newValue) {
    this.innerHTML = newValue;
  }

  async logout(e) {
    e.preventDefault();
    await Auth.logout();
  }
}

customElements.define("logout-button", LogoutButton);

export default LogoutButton;