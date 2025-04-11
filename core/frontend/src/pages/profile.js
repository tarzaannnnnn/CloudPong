const template = document.createElement("template");
template.innerHTML = /*html*/ `
<div id="public-profile-page" class="profile-page">
  <div class="container">
    <header-bar></header-bar>
    <div class="container-content">
      <div class="profile-header">
        <h1>PUBLIC PROFILE</h1>
      </div>
      <div class="profile-content">
        <div class="profile-content-infos">
          <div class="profile-content-infos-header">
            <div class="profile-content-infos-header-username">
              <h2>
                <span>Hi, </span>
                <span class="ownerName" id="displayUsername"></span>
                <span class="wavingHand">👋🏽</span>
              </h2>
            </div>
            <div class="profile-content-infos-message">
              <p>Welcome to the public profile, connect with other peers</p>
            </div>
          </div>

          <section class="profile-content-infos-details">
            <div class="profilePictureChanger">
              <div class="picturChanger">
                <img src="/src/assets/images/default.jpg" alt="Profile Picture" class="profilePicture" id="profileImage">
              </div>
              <div class="userBasicInfo">
                <div class="userFullName" id="displayFullName">Loading...</div>
                <div class="userPhoneNumber" id="displayPhone">Loading...</div>
                <div class="userStats">
                  <div class="stat-item">
                    <span class="stat-label">Games</span>
                    <span class="stat-value" id="totalGames">0</span>
                  </div>
                  <div class="stat-item">
                    <span class="stat-label">Wins</span>
                    <span class="stat-value" id="totalWins">0</span>
                  </div>
                  <div class="stat-item">
                    <span class="stat-label">Win Rate</span>
                    <span class="stat-value" id="winRate">0%</span>
                  </div>
                </div>
                <div class="friend-actions" id="friendActions">
                  <button id="addFriendBtn" class="add-friend-btn">
                    <ion-icon name="person-add-outline"></ion-icon>
                    Add Friend
                  </button>
                  <button id="sendMessageBtn" class="send-message-btn">
                    <ion-icon name="chatbox-outline"></ion-icon>
                    Send Message
                  </button>
                </div>
              </div>
            </div>

            <div class="profileDashboard">
              <div class="title-box">
                <div class="dashboard-tabs">
                  <button class="dashboard-tab-button active" data-dashboard-tab="game">Dashboard</button>
                  <button class="dashboard-tab-button" data-dashboard-tab="friends">Friends List</button>
                </div>
              </div>
              <div class="dashboard-content">
                <div id="game-dashboard" class="dashboard-tab-content active">
                  <div class="dashboard-container">
                    <div class="dashboard-placeholder">
                      <div class="game-container">
                        <div class="tabs">
                          <button class="tab-button active" data-tab="stats">Game Stats</button>
                          <button class="tab-button" data-tab="history">Game History</button>
                        </div>
                
                        <div class="content-container">
                          <div id="stats-content" class="stats-contentTab tab-content active">
                            <div class="stats-container">
                              <game-statscard></game-statscard>
                            </div>
                            <div class="dashboard-charts">
                              <match-statschart></match-statschart>
                            </div> 
                            <div class="match-stats-container">
                              <h2 class="match-stats-title">Match Stats</h2>
                              <minutes-chart></minutes-chart>
                            </div>
                          </div>

                          <div id="history-content" class="tab-content history-contentTab">
                            <h2>Game History</h2>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div id="friends-dashboard" class="dashboard-tab-content">
                  <div class="friends-list-container">
                    <div class="friends-search">
                      <input type="text" placeholder="Search friends..." id="friendSearch">
                    </div>
                    <div class="friends-list" id="friendsList">
                      <!-- Friends will be populated here -->
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  </div>
  <cloud-moving></cloud-moving>
  <div class="notification" id="notification">
    <div class="notification-content">
      <ion-icon name="checkmark-circle-outline" class="notification-icon success"></ion-icon>
      <ion-icon name="alert-circle-outline" class="notification-icon error"></ion-icon>
      <span class="notification-message"></span>
    </div>
  </div>
</div>

<style>
.dashboard-tabs {
  display: flex;
  gap: 20px;
}

.dashboard-tab-button {
  padding: 8px 16px;
  border: none;
  background: none;
  color: var(--font-color-secondry);
  cursor: pointer;
  font-family: var(--primary-font);
  font-size: 16px;
  position: relative;
}

.dashboard-tab-button.active {
  color: var(--font-color-primary);
}

.dashboard-tab-button.active::after {
  content: '';
  position: absolute;
  bottom: -5px;
  left: 0;
  width: 100%;
  height: 2px;
  background-color: var(--alive-blue);
}

.dashboard-tab-content {
  display: none;
}

.dashboard-tab-content.active {
  display: block;
}

.friends-list-container {
  padding: 20px;
}

.friends-search {
  margin-bottom: 20px;
}

.friends-search input {
  width: 100%;
  padding: 10px;
  border: 1px solid var(--alive-blue);
  border-radius: 8px;
  background: var(--secondary-blue-off);
  color: var(--font-color-primary);
}

.friends-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 20px;
}

.friend-card {
  background: var(--secondary-blue-off);
  border: 1px solid var(--alive-blue);
  border-radius: 8px;
  padding: 15px;
  display: flex;
  align-items: center;
  gap: 15px;
}

.friend-avatar {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  object-fit: cover;
}

.friend-info {
  flex: 1;
}

.friend-name {
  color: var(--font-color-primary);
  font-weight: bold;
  margin-bottom: 5px;
}

.friend-status {
  color: var(--font-color-secondry);
  font-size: 14px;
}

.friend-status.online {
  color: var(--primary-success);
}

.hidden {
  display: none;
}
</style>
`;

class PublicProfile extends HTMLElement {
  #api = {
    async fetchUserProfile(userId) {
      const url = userId ? `https://localhost/api/users/${userId}/` : "https://localhost/api/users/me/";
      console.log("Fetching URL:", url);
      try {
        const response = await fetch(url, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            "Content-Type": "application/json",
          },
          credentials: "include",
        });
        console.log("Response status:", response.status);
        if (!response.ok) {
          if (response.status === 404) {
            console.log("User not found");
            return null;
          }
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        console.log("Response data:", data);
        // Validate that the returned username matches the requested userId
        if (userId && data.username !== userId) {
          console.error("Received data for wrong user:", data.username, "expected:", userId);
          return null;
        }
        return data;
      } catch (error) {
        console.error("Error fetching user profile:", error);
        return null;
      }
    },

    async fetchCurrentUser() {
      try {
        const response = await fetch("https://localhost/api/users/me/", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            "Content-Type": "application/json",
          },
          credentials: "include",
        });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return response.json();
      } catch (error) {
        console.error("Error fetching current user:", error);
        return null;
      }
    },

    async sendFriendRequest(toUserId) {
      try {
        const response = await fetch("https://localhost/api/friend-requests/", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({ to_user: toUserId }),
        });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return response.json();
      } catch (error) {
        console.error("Error sending friend request:", error);
        throw error;
      }
    },

    async checkFriendshipStatus(targetUserId) {
      try {
        const response = await fetch(`https://localhost/api/friends/status/${targetUserId}/`, {
          headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` },
          credentials: "include",
        });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return response.json();
      } catch (error) {
        console.error("Error checking friendship status:", error);
        return { status: "none" };
      }
    },

    async acceptFriendRequest(requestId) {
      try {
        const response = await fetch(`https://localhost/api/friend-requests/${requestId}/accept/`, {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            "Content-Type": "application/json",
          },
          credentials: "include",
        });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return response.json();
      } catch (error) {
        console.error("Error accepting friend request:", error);
        throw error;
      }
    },

    async refreshToken() {
      const refresh = localStorage.getItem("refresh_token");
      if (!refresh) throw new Error("No refresh token available");
      const response = await fetch("https://localhost/api/auth/refresh/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh }),
      });
      if (!response.ok) throw new Error("Token refresh failed");
      const data = await response.json();
      localStorage.setItem("access_token", data.access);
      return data.access;
    },

    async getFriendsList() {
      try {
        const response = await fetch("https://localhost/api/friends/", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            "Content-Type": "application/json",
          },
          credentials: "include",
        });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        const friendships = await response.json();
        return friendships.map(f => f.friend);
      } catch (error) {
        console.error("Error fetching friends list:", error);
        return [];
      }
    },

    async getGameHistory() {
      try {
        const response = await fetch("https://localhost/api/dashboard/", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            "Content-Type": "application/json",
          },
          credentials: "include",
        });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return response.json();
      } catch (error) {
        console.error("Error fetching game history:", error);
        return { game_history: [] };
      }
    },
  };

  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: "open" });
    this.userId = this.getAttribute("username") || null; // Username from attribute or null for current user
    this.currentUserId = null;
    this.friendshipStatus = "none"; // none, pending, accepted, received
    this.friendRequestId = null;
    this.isCurrentUser = false;
    this.loadUserProfile = this.loadUserProfile.bind(this);
    this.checkFriendshipStatus = this.checkFriendshipStatus.bind(this);
    this.handleFriendRequest = this.handleFriendRequest.bind(this);
    this.showNotification = this.showNotification.bind(this);
    this.switchDashboardTab = this.switchDashboardTab.bind(this);
    this.loadFriendsList = this.loadFriendsList.bind(this);
  }

  async connectedCallback() {
    this.shadow.appendChild(template.content.cloneNode(true));
    const linkElem = document.createElement("link");
    linkElem.setAttribute("rel", "stylesheet");
    linkElem.setAttribute("href", "/src/assets/style/profile-page.css");
    this.shadow.appendChild(linkElem);

    const token = localStorage.getItem("access_token");
    if (!token) {
      navigateTo("/login");
      return;
    }

    await this.loadUserProfile();
    if (!this.isCurrentUser) await this.checkFriendshipStatus();
    this.setupEventListeners();

    // Load dashboard data
    this.fetchDashboardData()
      .then(data => {
        window.dispatchEvent(new CustomEvent("gameStatsLoaded", { detail: data }));
        window.dispatchEvent(new CustomEvent("minutesChartLoaded", { detail: data }));
        window.dispatchEvent(new CustomEvent("matchStatsLoaded", { detail: data }));
        this.renderGameHistory(data.game_history);
      })
      .catch(error => console.error("Error fetching dashboard data:", error));
  }

  disconnectedCallback() {
    this.removeEventListeners();
  }

  async fetchDashboardData() {
    try {
      const response = await fetch("https://localhost/api/dashboard/", {
        headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` },
        credentials: "include",
      });
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      const data = await response.json();
      return { ...data, game_history: data.game_history || [] };
    } catch (error) {
      console.error("Error fetching dashboard data:", error);
      return { game_history: [] };
    }
  }

  getUrlUserId() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get("username") || urlParams.get("id");
  }

  async loadUserProfile() {
    console.log("Fetching profile for userId:", this.userId);
    try {
      const userData = await this.#api.fetchUserProfile(this.userId);
      if (!userData) {
        this.showNotification(`User ${this.userId || "profile"} not found`, false);
        navigateTo("/home"); // Redirect to home if user not found
        return;
      }
      const currentUser = await this.#api.fetchCurrentUser();
      if (currentUser) {
        this.currentUserId = currentUser.id;
        this.isCurrentUser = !this.userId || userData.id === this.currentUserId;
      }
      this.populateUserData(userData);
      if (this.isCurrentUser) {
        this.shadow.getElementById("friendActions").classList.add("hidden");
      }
    } catch (error) {
      console.error("Load user profile error:", error);
      this.showNotification("Error loading profile data", false);
      navigateTo("/home");
    }
  }

  async checkFriendshipStatus() {
    if (this.isCurrentUser) return;
    try {
      const targetUser = await this.#api.fetchUserProfile(this.userId);
      if (!targetUser) {
        console.error("Target user not found for friendship check");
        return;
      }
      const targetUserId = targetUser.id;
      const data = await this.#api.checkFriendshipStatus(targetUserId);
      console.log("Friendship status response:", data);
      this.friendshipStatus = data.status;
      if (data.request_id) {
        this.friendRequestId = data.request_id;
      }
      this.updateFriendButton();
    } catch (error) {
      console.error("Error checking friendship status:", error);
      this.friendshipStatus = "none";
      this.updateFriendButton();
    }
  }

  populateUserData(userData) {
    this.shadow.getElementById("displayUsername").textContent = userData.username || "Unknown";
    this.shadow.getElementById("displayFullName").textContent =
      `${userData.first_name || ""} ${userData.last_name || ""}`.trim() || "Unknown";
    this.shadow.getElementById("displayPhone").textContent = userData.phone_number || "Not set";
    const profileImage = this.shadow.getElementById("profileImage");
    if (userData.profile_picture) {
      profileImage.src = userData.profile_picture;
    }
    this.shadow.getElementById("totalGames").textContent = userData.total_games || 0;
    this.shadow.getElementById("totalWins").textContent = userData.wins || 0;
    this.shadow.getElementById("winRate").textContent = userData.win_rate ? `${userData.win_rate}%` : "0%";
  }

  updateFriendButton() {
    const addFriendBtn = this.shadow.getElementById("addFriendBtn");
    console.log("Updating friend button with status:", this.friendshipStatus, "requestId:", this.friendRequestId);
    switch (this.friendshipStatus) {
      case "accepted":
        addFriendBtn.textContent = "Friends";
        addFriendBtn.disabled = true;
        addFriendBtn.style.backgroundColor = "var(--primary-success)";
        break;
      case "pending":
        addFriendBtn.textContent = "Request Sent";
        addFriendBtn.disabled = true;
        addFriendBtn.style.backgroundColor = "var(--primary-warning)";
        break;
      case "received":
        addFriendBtn.innerHTML = '<ion-icon name="checkmark-outline"></ion-icon> Accept Request';
        addFriendBtn.disabled = false;
        addFriendBtn.style.backgroundColor = "var(--primary-success)";
        if (this.friendRequestId) {
          addFriendBtn.dataset.requestId = this.friendRequestId;
        }
        break;
      default:
        addFriendBtn.innerHTML = '<ion-icon name="person-add-outline"></ion-icon> Add Friend';
        addFriendBtn.disabled = false;
        addFriendBtn.style.backgroundColor = "var(--secondary-blue)";
    }
  }

  setupEventListeners() {
    const addFriendBtn = this.shadow.getElementById("addFriendBtn");
    const sendMessageBtn = this.shadow.getElementById("sendMessageBtn");

    if (addFriendBtn && !this.isCurrentUser) {
      addFriendBtn.addEventListener("click", () => {
        if (this.friendshipStatus === "received") {
          this.handleAcceptRequest(addFriendBtn.dataset.requestId);
        } else {
          this.handleFriendRequest();
        }
      });
    }

    if (sendMessageBtn && !this.isCurrentUser) {
      sendMessageBtn.addEventListener("click", () => navigateTo(`/chat?recipient_id=${this.userId}`));
    }

    const tabButtons = this.shadow.querySelectorAll(".tab-button");
    tabButtons.forEach(button => {
      button.addEventListener("click", () => {
        const tabId = button.getAttribute("data-tab");
        this.switchTab(tabId);
      });
    });

    const dashboardTabButtons = this.shadow.querySelectorAll(".dashboard-tab-button");
    dashboardTabButtons.forEach(button => {
      button.addEventListener("click", () => {
        const tabId = button.getAttribute("data-dashboard-tab");
        this.switchDashboardTab(tabId);
      });
    });

    const friendSearch = this.shadow.getElementById("friendSearch");
    if (friendSearch) {
      friendSearch.addEventListener("input", this.handleFriendSearch.bind(this));
    }
  }

  switchTab(tabId) {
    const tabButtons = this.shadow.querySelectorAll(".tab-button");
    const tabContents = this.shadow.querySelectorAll(".tab-content");
    tabButtons.forEach(button => button.classList.remove("active"));
    tabContents.forEach(content => content.classList.remove("active"));

    const selectedButton = this.shadow.querySelector(`[data-tab="${tabId}"]`);
    const selectedContent = this.shadow.getElementById(`${tabId}-content`);
    if (selectedButton && selectedContent) {
      selectedButton.classList.add("active");
      selectedContent.classList.add("active");
    }
  }

  switchDashboardTab(tabId) {
    const tabButtons = this.shadow.querySelectorAll(".dashboard-tab-button");
    const tabContents = this.shadow.querySelectorAll(".dashboard-tab-content");
    tabButtons.forEach(button => button.classList.remove("active"));
    tabContents.forEach(content => content.classList.remove("active"));

    const selectedButton = this.shadow.querySelector(`[data-dashboard-tab="${tabId}"]`);
    const selectedContent = this.shadow.getElementById(`${tabId}-dashboard`);
    if (selectedButton && selectedContent) {
      selectedButton.classList.add("active");
      selectedContent.classList.add("active");
      if (tabId === "friends") {
        this.loadFriendsList();
      }
    }
  }

  removeEventListeners() {
    const addFriendBtn = this.shadow.getElementById("addFriendBtn");
    const sendMessageBtn = this.shadow.getElementById("sendMessageBtn");
    if (addFriendBtn) addFriendBtn.removeEventListener("click", this.handleFriendRequest);
    if (sendMessageBtn) sendMessageBtn.removeEventListener("click", () => navigateTo(`/chat?recipient_id=${this.userId}`));
  }

  async handleFriendRequest() {
    if (this.friendshipStatus === "accepted" || this.friendshipStatus === "pending") return;

    try {
      const targetUser = await this.#api.fetchUserProfile(this.userId);
      if (!targetUser) {
        this.showNotification("User not found", false);
        return;
      }
      const result = await this.#api.sendFriendRequest(targetUser.id);
      this.friendshipStatus = "pending";
      this.updateFriendButton();
      this.showNotification("Friend request sent successfully", true);
    } catch (error) {
      if (error.message.includes("401")) {
        try {
          await this.#api.refreshToken();
          const targetUser = await this.#api.fetchUserProfile(this.userId);
          if (!targetUser) {
            this.showNotification("User not found", false);
            return;
          }
          const result = await this.#api.sendFriendRequest(targetUser.id);
          this.friendshipStatus = "pending";
          this.updateFriendButton();
          this.showNotification("Friend request sent successfully", true);
        } catch (refreshError) {
          this.showNotification("Please log in to send friend requests", false);
          navigateTo("/login");
        }
      } else {
        this.showNotification("Failed to send friend request", false);
      }
    }
  }

  async handleAcceptRequest(requestId) {
    try {
      const result = await this.#api.acceptFriendRequest(requestId);
      this.friendshipStatus = "accepted";
      this.updateFriendButton();
      this.showNotification("Friend request accepted", true);
    } catch (error) {
      this.showNotification("Failed to accept friend request", false);
    }
  }

  showNotification(message, isSuccess) {
    const notification = this.shadow.getElementById("notification");
    const notificationMessage = this.shadow.querySelector(".notification-message");
    const successIcon = this.shadow.querySelector(".notification-icon.success");
    const errorIcon = this.shadow.querySelector(".notification-icon.error");

    notificationMessage.textContent = message;
    notification.className = `notification show ${isSuccess ? "success" : "error"}`;
    successIcon.hidden = !isSuccess;
    errorIcon.hidden = isSuccess;
    setTimeout(() => (notification.className = "notification"), 3000);
  }

  async loadFriendsList() {
    try {
      const friendsList = await this.#api.getFriendsList();
      const friendsContainer = this.shadow.getElementById("friendsList");
      if (friendsContainer) {
        friendsContainer.innerHTML = "";
        if (friendsList.length === 0) {
          friendsContainer.innerHTML = '<p class="no-friends">No friends found</p>';
          return;
        }
        friendsList.forEach(friend => {
          const friendCard = document.createElement("div");
          friendCard.className = "friend-card";
          friendCard.innerHTML = `
            <img src="${friend.profile_picture || '/src/assets/images/default.jpg'}" 
                 alt="${friend.username}" 
                 class="friend-avatar">
            <div class="friend-info">
              <div class="friend-name">${friend.username}</div>
              <div class="friend-status">Offline</div> <!-- No online status in backend -->
            </div>
          `;
          friendsContainer.appendChild(friendCard);
        });
      }
    } catch (error) {
      console.error("Error loading friends list:", error);
      this.showNotification("Failed to load friends list", false);
    }
  }

  handleFriendSearch(event) {
    const searchTerm = event.target.value.toLowerCase();
    const friendCards = this.shadow.querySelectorAll(".friend-card");
    friendCards.forEach(card => {
      const friendName = card.querySelector(".friend-name").textContent.toLowerCase();
      card.style.display = friendName.includes(searchTerm) ? "flex" : "none";
    });
  }

  renderGameHistory(gameHistory) {
    const historyContainer = this.shadow.querySelector(".history-contentTab");
    historyContainer.innerHTML = "<h2>Game History</h2>";
    if (gameHistory.length === 0) {
      historyContainer.innerHTML += "<p>No game history available</p>";
      return;
    }
    gameHistory.forEach(game => {
      const gameCard = document.createElement("div");
      gameCard.className = "game-history-card";
      const players = game.players.map(p => p.username).join(" vs ");
      const winner = game.winner ? game.winner.username : "Draw";
      gameCard.innerHTML = `
        <p>${players}</p>
        <p>Winner: ${winner}</p>
        <p>Start: ${new Date(game.start_time).toLocaleString()}</p>
      `;
      historyContainer.appendChild(gameCard);
    });
  }
}

customElements.define("profile-page", PublicProfile);
export default PublicProfile;
