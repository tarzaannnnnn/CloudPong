const template = document.createElement("template")
template.innerHTML = /*html*/ `
<div id="select-game" class="select-game">
    <div class="container">
       
      <header-bar></header-bar>
        <main class="game-options">
            <div class="game-option" id="tournament">
                <div class="option-content">
                    <img class="option-image" src="https://i.ytimg.com/vi/KtSoqmke8fE/maxresdefault.jpg" alt="Tournament mode" loading="lazy">
                    <div class="option-controls">
                        <h3>Tournament</h3>
                        <span class="action-btn">
                            <ion-icon name="trophy-outline"></ion-icon>
                        </span>
                    </div>
                </div>
            </div>
            <div class="game-option " id="play-online" data-role="localgame">
                <div class="option-content">
                    <img class="option-image" src="https://i.ytimg.com/vi/ECdqrJFTLDM/maxresdefault.jpg" alt="Play online mode" loading="lazy">
                    <div class="option-controls">
                        <h3>Play<i</h3>
                        <span class="action-btn">
                            <ion-icon name="people-outline"></ion-icon>
                        </span>
                    </div>
                </div>
            </div>
            <div class="game-option" id="play-ai" data-role="aigame">
                <div class="option-content">
                    <img class="option-image" src="https://miro.medium.com/v2/resize:fit:1280/0*9UXP9CSoFZoFw3OD" alt="Play with AI mode" loading="lazy">
                    <div class="option-controls">
                        <h3>Play with AI</h3>
                        <span class="action-btn">
                            <ion-icon name="hardware-chip-outline"></ion-icon>
                        </span>
                    </div>
                </div>
            </div>
        </main>
    </div>
	<cloud-moving cloudCount="10"></cloud-moving> 
</div>`

class SelectGame extends HTMLElement {
  constructor() {
    super()
    this.shadow = this.attachShadow({ mode: "open" })

    // Add Ionicons script
    const ioniconsModule = document.createElement("script")
    ioniconsModule.setAttribute("type", "module")
    ioniconsModule.setAttribute("src", "https://unpkg.com/ionicons@7.1.0/dist/ionicons/ionicons.esm.js")

    const ioniconsNoModule = document.createElement("script")
    ioniconsNoModule.setAttribute("nomodule", "")
    ioniconsNoModule.setAttribute("src", "https://unpkg.com/ionicons@7.1.0/dist/ionicons/ionicons.js")

    // Add CSS
    const linkElem = document.createElement("link")
    linkElem.setAttribute("rel", "stylesheet")
    linkElem.setAttribute("href", "select-game.css")

    // Append elements to shadow DOM
    this.shadow.appendChild(ioniconsModule)
    this.shadow.appendChild(ioniconsNoModule)
    this.shadow.appendChild(linkElem)

    // Current theme state
    this.currentTheme = null
  }

  connectedCallback() {
    console.log("SelectGame component connected")
    this.shadow.appendChild(template.content.cloneNode(true))
    const linkElem = document.createElement("link");
    linkElem.setAttribute("rel", "stylesheet");
    linkElem.setAttribute("href", "src/assets/style/selectgamemode-page.css");
    this.shadow.appendChild(linkElem);
    
    // Set default theme
    this.setTheme("default")

    // Setup event listeners
    this.setupEventListeners()

    // Make online game active by default
    setTimeout(() => {
      this.selectOption("play-online")
    }, 100)
  }

  setupEventListeners() {
    // Get all game option elements
    const gameOptions = this.shadow.querySelectorAll(".game-option")

    // Add click and hover event listeners to each option
    gameOptions.forEach((option) => {
      option.addEventListener("click", (e) => {
        let data = e.currentTarget.getAttribute("data-role");
        console.log(data);
        app.state.currentPage = "/".concat(data);
      })

      // Add hover events for theme changes
      option.addEventListener("mouseenter", (e) => {
        const optionId = e.currentTarget.id
        if (optionId === "tournament") {
          this.setTheme("fire")
        } else if (optionId === "play-online") {
          this.setTheme("water")
        } else if (optionId === "play-ai") {
          this.setTheme("earth")
        }
      })

      // Reset theme when mouse leaves
      option.addEventListener("mouseleave", () => {
        // Only reset if the option is not active
        if (!option.classList.contains("active")) {
          this.setTheme("default")
        }
      })
    })

    // Add back button functionality
    const backButton = this.shadow.querySelector(".back-button")
    if (backButton) {
      backButton.addEventListener("click", () => {
        this.goBack()
      })
    }
  }

  handleOptionClick(optionId) {
    console.log(`Selected option: ${optionId}`)

    // Add active class to the clicked option
    const selectedOption = this.shadow.getElementById(optionId)
    const elemntData = selectedOption.getAttribute("data-role")

    // Remove active class from all options first
    const allOptions = this.shadow.querySelectorAll(".game-option")
    allOptions.forEach((option) => option.classList.remove("active"))

    // Add active class to the selected option
    selectedOption.classList.add("active")

    // Dispatch a custom event with the selected option
    const event = new CustomEvent("gameOptionSelected", {
      detail: { option: optionId },
      bubbles: true,
      composed: true,
    })
    // add loading animation
    // app.state.currentPage = "/".concat(elemntData);
    this.dispatchEvent(event)
  }

  setTheme(theme) {
    // Skip if it's the same theme
    if (this.currentTheme === theme) return

    const selectGameElement = this.shadow.querySelector(".select-game")

    // Remove all theme classes
    selectGameElement.classList.remove("water-theme", "fire-theme", "earth-theme")

    // Add new theme class
    if (theme === "water") {
      selectGameElement.classList.add("water-theme")
    } else if (theme === "fire") {
      selectGameElement.classList.add("fire-theme")
    } else if (theme === "earth") {
      selectGameElement.classList.add("earth-theme")
    }

    // Update current theme
    this.currentTheme = theme

    // Dispatch theme change event
    const event = new CustomEvent("themeChanged", {
      detail: { theme },
      bubbles: true,
      composed: true,
    })

    this.dispatchEvent(event)
  }

  goBack() {
    console.log("Going back to previous page")
    // Dispatch a custom event for navigation
    const event = new CustomEvent("navigateBack", {
      bubbles: true,
      composed: true,
    })

    this.dispatchEvent(event)
  }

  // Public method to programmatically select a game option
  selectOption(optionId) {
    if (["tournament", "play-online", "play-ai"].includes(optionId)) {
      this.handleOptionClick(optionId)
    } else {
      console.error(`Invalid option ID: ${optionId}`)
    }
  }

  // Public method to programmatically set theme
  changeTheme(theme) {
    if (["default", "water", "fire", "earth"].includes(theme)) {
      this.setTheme(theme)
    } else {
      console.error(`Invalid theme: ${theme}`)
    }
  }

  disconnectedCallback() {
    console.log("SelectGame component disconnected")

    // Clean up event listeners if needed
    const gameOptions = this.shadow.querySelectorAll(".game-option")
    gameOptions.forEach((option) => {
      option.removeEventListener("click", this.handleOptionClick)
    })

    const backButton = this.shadow.querySelector(".back-button")
    if (backButton) {
      backButton.removeEventListener("click", this.goBack)
    }
  }

  static get observedAttributes() {
    return ["theme", "selected-option"]
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (name === "theme" && oldValue !== newValue) {
      this.changeTheme(newValue)
    }

    if (name === "selected-option" && oldValue !== newValue) {
      this.selectOption(newValue)
    }
  }
}

customElements.define("select-game", SelectGame)
export default SelectGame