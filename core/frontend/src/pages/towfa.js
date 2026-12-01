import appState from "../services/State.js";
import Auth from "../services/Auth.js";
import { apiFetch } from "../services/API.js";

let template = document.createElement("template");
template.innerHTML = /*html*/ `
<div id="towfa-page" class="towfaPage">
  <div class="container">
    <form class="form shadow">
      <div class="form-header">
        <span><img src="/src/assets/images/42_logo.svg" alt="logo" /></span>
        <h2 class="title">2FA</h2>
        <p class="slugan" id="slugan">Loading...</p>
      </div>
      <div class="form-body">
        <div class="form-group">
          <div class="form-field">
            <img id="qrCodeImage" src="" alt="QR Code" style="max-width: 220px; border-radius: 12px;" />
          </div>
          <div class="form-field">
            <label for="OTP_1">Verification Code</label>
            <div class="otp-inputs">
              <input type="text" class="code-verefication" id="OTP_1" maxlength="1" inputmode="numeric" autocomplete="one-time-code" required />
              <input type="text" class="code-verefication" id="OTP_2" maxlength="1" inputmode="numeric" required />
              <input type="text" class="code-verefication" id="OTP_3" maxlength="1" inputmode="numeric" required />
              <input type="text" class="code-verefication" id="OTP_4" maxlength="1" inputmode="numeric" required />
              <input type="text" class="code-verefication" id="OTP_5" maxlength="1" inputmode="numeric" required />
              <input type="text" class="code-verefication" id="OTP_6" maxlength="1" inputmode="numeric" required />
            </div>
            <p class="error" id="code-error" hidden></p>
          </div>
          <div class="form-field">
            <button class="btn_submit" type="submit">Verify</button>
          </div>
        </div>
      </div>
    </form>
  </div>
  <cloud-moving></cloud-moving>
</div>
`;

class TOWFA extends HTMLElement {
  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: "open" });
    this.shadow.appendChild(template.content.cloneNode(true));
    const linkElem = document.createElement("link");
    linkElem.setAttribute("rel", "stylesheet");
    linkElem.setAttribute("href", "/src/assets/style/towfa-page.css");
    this.shadow.appendChild(linkElem);
    this._onPaste = null;
  }

  async connectedCallback() {
    const isAuthenticated = await Auth.isAuthenticated();
    const isPending = sessionStorage.getItem("tfa_pending") === "1";

    if (!isAuthenticated && !isPending) {
      appState.currentPage = "/login";
      return;
    }

    const isEnabling2FA = isAuthenticated && !isPending;
    await this.fetchQrCode(isEnabling2FA);
    this.attachInputListener();
    this.submitForm(isEnabling2FA);
  }

  async fetchQrCode(isEnabling2FA) {
    const endpoint = isEnabling2FA ? "/api/users/2fa/enable/" : "/api/users/2fa/qr/";
    try {
      this.shadow.getElementById("slugan").textContent = isEnabling2FA
        ? "Enable two-factor authentication"
        : "Verify two-factor authentication";
      const response = await apiFetch(endpoint, { method: "GET" });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to fetch QR code");
      }
      const data = await response.json();
      this.shadow.getElementById("qrCodeImage").src = data.qr_code;
    } catch (error) {
      const errEl = this.shadow.getElementById("code-error");
      errEl.textContent = error.message || "Failed to load QR code.";
      errEl.hidden = false;
      setTimeout(() => {
        appState.currentPage = isEnabling2FA ? "/settings" : "/login";
      }, 2000);
    }
  }

  validityCheck() {
    const inputs = this.shadow.querySelectorAll(".code-verefication");
    return Array.from(inputs).every((input) => input.value.trim().length === 1);
  }

  showError(msg) {
    const field = this.shadow.querySelector(".form-field");
    const errEl = this.shadow.getElementById("code-error");
    field.classList.add("shake");
    errEl.textContent = msg;
    errEl.hidden = false;
    setTimeout(() => field.classList.remove("shake"), 300);
    setTimeout(() => {
      errEl.hidden = true;
    }, 4000);
  }

  submitForm(isEnabling2FA) {
    const form = this.shadow.querySelector("form");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!this.validityCheck()) {
        this.showError("Please enter all 6 digits.");
        return;
      }

      const inputs = this.shadow.querySelectorAll(".code-verefication");
      const code = Array.from(inputs).map((input) => input.value.trim()).join("");
      const loadingProgress = document.createElement("loading-progress");
      this.shadow.appendChild(loadingProgress);

      try {
        const response = await apiFetch("/api/users/2fa/verify/", {
          method: "POST",
          body: JSON.stringify({ code }),
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.error || "Failed to verify 2FA code");
        }

        await response.json();
        sessionStorage.removeItem("tfa_pending");
        this.shadow.querySelector("loading-progress")?.remove();
        appState.currentPage = isEnabling2FA ? "/settings" : "/home";
      } catch (error) {
        this.shadow.querySelector("loading-progress")?.remove();
        this.showError(error.message || "Invalid code. Please try again.");
      }
    });
  }

  attachInputListener() {
    const inputs = this.shadow.querySelectorAll(".code-verefication");
    if (inputs.length) inputs[0].focus();

    inputs.forEach((OTPinput, index) => {
      OTPinput.addEventListener("input", () => {
        if (OTPinput.value.length === 1 && index < inputs.length - 1) {
          inputs[index + 1].focus();
        }
      });

      OTPinput.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && index > 0 && !OTPinput.value) {
          inputs[index - 1].focus();
        }
      });
    });

    this._onPaste = (e) => {
      const text = (e.clipboardData?.getData("text") || "").trim();
      if (/^\d{6}$/.test(text)) {
        text.split("").forEach((val, idx) => {
          if (inputs[idx]) inputs[idx].value = val;
        });
        inputs[inputs.length - 1]?.focus();
      }
    };
    this.shadow.addEventListener("paste", this._onPaste);
  }

  disconnectedCallback() {
    if (this._onPaste) {
      this.shadow.removeEventListener("paste", this._onPaste);
    }
  }
}

window.customElements.define("towfa-page", TOWFA);
export default TOWFA;
