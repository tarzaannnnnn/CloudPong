let template = document.createElement("template");

template.innerHTML = /*html*/ `
<div id="chat-page" class="chat-page">
  <div class="container">
    <header-bar></header-bar>
    <div class="chat-page__container__header">
      <div class="chat-header-title">
        <h1>👾 Chat</h1>
      </div>
    </div>
    <div class="chat-page__container__body">
      <section class="chat-page__container__body__chat_friend_list">
          <div class="chat_friend_list_header">
              <div class="home_btn">
                 <router-link to="/home" class="router-link">
                    <span slot="title"><ion-icon class="home_icon" name="home"></ion-icon></span>
                 </router-link>
              </div>
              <div class="profile-avatar-container">
                <span class="profile-name">Find or start a conversation</span>
              </ promotionaldiv>
              <div class="search_firend_container">
                  <div class="wrapper">
                    <ion-icon name="search" class="search_icon"></ion-icon>
                    <input type="text" class="search_firend" placeholder="Search for a friend">
                  </div>
              </div>
          </div>
          <div class="chat_friend_list_body">
             <ul class="chat_friend_list_item"></ul> 
          </div>
      </section>

      <section class="chat-page__container__body__chat">
        <div class="chat-page__container__body__chat__header">
            <div class="chat-header-avatar">
              <img src="/media/profile_pics/default.png" alt="avatar" class="chatAvatarImage">
              <div class="chat-header-info">
                <div class="chat-header-name">Select a conversation</div>
                <div class="chat-header-status">Offline</div>
              </div>
            </div>
            <div class="extra_info_button">
              <ion-icon name="information-circle-outline" size="large"></ion-icon>
            </div>
        </div>
        <div class="chat-page__container__body__chat__messages">
            <div class="chat-container">
                <div class="chat-messages">
                </div>
                <div class="chat-input">
                    <div class="init-game-button">Play</div>    
                    <div class="emoji-button"></div>
                    <input type="text" class="messageInput" id="messageInput" placeholder="Type a message..." maxlength="200" autofocus >
                    <div class="react-buttons">
                      <button class="send-button">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <line x1="22" y1="2" x2="11" y2="13"></line>
                          <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                        </svg>
                      </button>
                      <button class="like-button">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" class="size-6">
                          <path d="M7.493 18.5c-.425 0-.82-.236-.975-.632A7.48 7.48 0 0 1 6 15.125c0-1.75.599-3.358 1.602-4.634.151-.192.373-.309.6-.397.473-.183.89-.514 1.212-.924a9.042 9.042 0 0 1 2.861-2.4c.723-.384 1.35-.956 1.653-1.715a4.498 4.498 0 0 0 .322-1.672V2.75A.75.75 0 0 1 15 2a2.25 2.25 0 0 1 2.25 2.25c0 1.152-.26 2.243-.723 3.218-.266.558.107 1.282.725 1.282h3.126c1.026 0 1.945.694 2.054 1.715.045.422.068.85.068 1.285a11.95 11.95 0 0 1-2.649 7.521c-.388.482-.987.729-1.605.729H14.23c-.483 0-.964-.078-1.423-.23l-3.114-1.04a4.501 4.501 0 0 0-1.423-.23h-.777ZM2.331 10.727a11.969 11.969 0 0 0-.831 4.398 12 12 0 0 0 .52 3.507C2.28 19.482 3.105 20 3.994 20H4.9c.445 0 .72-.498.523-.898a8.963 8.963 0 0 1-.924-3.977c0-1.708.476-3.305 1.302-4.666.245-.403-.028-.959-.5-.959H4.25c-.832 0-1.612.453-1.918 1.227Z" />
                        </svg>
                      </button>
                    </div>
                  </div>
            </div>
        </div>
      </section>
      <section class="chat-page__container__body__friend__personal__info">
        <div class="personal-info-placeholder">Select a user to view info</div>
      </section>
    </div>
  </div>
  <cloud-moving cloudCount="10"></cloud-moving> 
</div>
<style>
.chat-friend-list-body__friend {
  cursor: pointer;
  padding: 10px;
  border-radius: 8px;
}
.chat-friend-list-body__friend.selected {
  background-color: var(--secondary-blue-off);
}
.chat-friend-list-body__friend:hover {
  background-color: var(--alive-blue);
}
</style>`;

class CHAT extends HTMLElement {
  #messageInfo = {
    message: "",
    time: "",
    type: "",
    emoji: false,
  };

  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: "open" });
    this.shadow.appendChild(template.content.cloneNode(true));
    const linkElem = document.createElement("link");
    linkElem.setAttribute("rel", "stylesheet");
    linkElem.setAttribute("href", "/src/assets/style/chat-page.css");
    this.shadow.appendChild(linkElem);

    this.currentUser = null;
    this.selectedRecipientId = null;
  }

  async connectedCallback() {
    console.log("CHAT is Connected");

    this.chatAvatarImage = this.shadow.querySelector(".chatAvatarImage");
    this.chatHeaderName = this.shadow.querySelector(".chat-header-name");
    this.chatHeaderStatus = this.shadow.querySelector(".chat-header-status");
    this.chatMessages = this.shadow.querySelector(".chat-messages");
    this.chatFriendListParent = this.shadow.querySelector(".chat_friend_list_item");
    this.infoButton = this.shadow.querySelector(".extra_info_button");
    this.personalInfoSection = this.shadow.querySelector(".chat-page__container__body__friend__personal__info");

    const token = localStorage.getItem("access_token");
    if (!token) {
      window.history.replaceState(null, null, "/login");
      window.dispatchEvent(new CustomEvent("stateChanged", { detail: { value: "/login" } }));
      return;
    }

    try {
      this.currentUser = await this.fetchCurrentUser();
    } catch (error) {
      console.error("Error fetching current user:", error);
      this.showNotification("Failed to load user data", false);
      window.history.replaceState(null, null, "/login");
      window.dispatchEvent(new CustomEvent("stateChanged", { detail: { value: "/login" } }));
      return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    this.selectedRecipientId = urlParams.get("recipient_id");

    await this.conversationList();
    if (this.selectedRecipientId) {
      await this.selectRecipientById(this.selectedRecipientId);
    } else if (this.chatFriendListParent.children.length > 0) {
      this.selectFriend(this.chatFriendListParent.children[0]);
    }

    this.observeActionButtons();
    this.setupSearch();
    this.getExtraInfo();
  }

  disconnectedCallback() {
    console.log("CHAT is Disconnected");
    if (this.websocket) {
      this.websocket.close();
    }
  }

  async fetchCurrentUser() {
    const response = await fetch("https://localhost/api/users/me/", {
      headers: {
        Authorization: `Bearer ${localStorage.getItem("access_token")}`,
        "Content-Type": "application/json",
      },
      credentials: "include",
    });
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
    return response.json();
  }

  async fetchUserInfo(userId) {
    const response = await fetch(`https://localhost/api/users/${userId}/`, {
      headers: {
        Authorization: `Bearer ${localStorage.getItem("access_token")}`,
        "Content-Type": "application/json",
      },
      credentials: "include",
    });
    if (!response.ok) throw new Error(`Failed to fetch user: ${response.status}`);
    return response.json();
  }

  async fetchMessages(recipientId) {
    const response = await fetch(`https://localhost/api/messages/?recipient_id=${recipientId}`, {
      headers: {
        Authorization: `Bearer ${localStorage.getItem("access_token")}`,
        "Content-Type": "application/json",
      },
      credentials: "include",
    });
    if (!response.ok) throw new Error(`Failed to fetch messages: ${response.status}`);
    return response.json();
  }

  async sendMessageApi(recipientId, content, isEmoji) {
    const response = await fetch("https://localhost/api/messages/", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${localStorage.getItem("access_token")}`,
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify({
        recipient: recipientId,
        content,
        is_emoji: isEmoji,
      }),
    });
    if (!response.ok) throw new Error(`Failed to send message: ${response.status}`);
    return response.json();
  }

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
  }

  initWebSocket(recipientId, recipientUsername) {
    if (this.websocket) {
      this.websocket.close();
    }
    const roomName = this.getRoomName(this.currentUser.username, recipientUsername);
    this.websocket = new WebSocket(
      `wss://localhost/ws/chat/${roomName}/?token=${localStorage.getItem("access_token")}`
    );

    this.websocket.onopen = () => {
      console.log(`WebSocket connected to room: ${roomName}`);
    };

    this.websocket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.error) {
        console.error("WebSocket error:", data.error);
        this.showNotification(data.error, false);
        return;
      }
      this.#messageInfo = {
        message: data.message,
        time: new Date(data.timestamp).toLocaleTimeString(),
        type: data.sender === this.currentUser.username ? "sent" : "received",
        emoji: data.is_emoji,
      };
      this.addMessage(this.#messageInfo);
    };

    this.websocket.onclose = () => {
      console.log("WebSocket disconnected");
    };

    this.websocket.onerror = (error) => {
      console.error("WebSocket error:", error);
      this.showNotification("Connection error", false);
    };
  }

  getRoomName(user1, user2) {
    return [user1, user2].sort().join("_");
  }

  sendWebSocketMessage(messageInfo) {
    if (this.websocket && this.websocket.readyState === WebSocket.OPEN) {
      this.websocket.send(
        JSON.stringify({
          message: messageInfo.message,
          is_emoji: messageInfo.emoji,
        })
      );
    } else {
      console.error("WebSocket not open");
      this.showNotification("Cannot send message: connection not established", false);
    }
  }

  getMessage() {
    const input = this.shadow.getElementById("messageInput");
    if (!input.value) return null;
    const entityMap = {
      "&": "&",
      "<": "<",
      ">": ">",
      '"': '"',
      "'": "'",
      "/": "/",
    };
    const value = input.value.trim();
    if (!value) return null;
    return value.replace(/[&<>"'/]/g, (s) => entityMap[s]);
  }

  observeActionButtons() {
    const sendButton = this.shadow.querySelector(".send-button");
    sendButton.addEventListener("click", async () => {
      const message = this.getMessage();
      if (message && this.selectedRecipientId) {
        this.#messageInfo = {
          message,
          time: new Date().toLocaleTimeString(),
          type: "sent",
          emoji: false,
        };
        try {
          await this.sendMessageApi(this.selectedRecipientId, message, false);
          this.sendWebSocketMessage(this.#messageInfo);
          this.addMessage(this.#messageInfo);
        } catch (error) {
          console.error("Error sending message:", error);
          this.showNotification("Failed to send message", false);
        }
      }
    });

    this.shadow.addEventListener("keydown", async (e) => {
      if (e.key === "Enter" && e.target.id === "messageInput" && this.selectedRecipientId) {
        const message = this.getMessage();
        if (message) {
          this.#messageInfo = {
            message,
            time: new Date().toLocaleTimeString(),
            type: "sent",
            emoji: false,
          };
          try {
            await this.sendMessageApi(this.selectedRecipientId, message, false);
            this.sendWebSocketMessage(this.#messageInfo);
            this.addMessage(this.#messageInfo);
          } catch (error) {
            console.error("Error sending message:", error);
            this.showNotification("Failed to send message", false);
          }
        }
      }
    });

    const likeButton = this.shadow.querySelector(".like-button");
    likeButton.addEventListener("click", async () => {
      if (this.selectedRecipientId) {
        this.#messageInfo = {
          message: "👍",
          time: new Date().toLocaleTimeString(),
          type: "sent",
          emoji: true,
        };
        try {
          await this.sendMessageApi(this.selectedRecipientId, "👍", true);
          this.sendWebSocketMessage(this.#messageInfo);
          this.addMessage(this.#messageInfo);
        } catch (error) {
          console.error("Error sending emoji:", error);
          this.showNotification("Failed to send emoji", false);
        }
      }
    });
  }

  addMessage(messageInfo) {
    if (!messageInfo.message) return;
    const message = document.createElement("div");
    message.classList.add("message", messageInfo.type);
    if (messageInfo.emoji) {
      message.classList.add("emoji");
    }
    message.innerHTML = `
      <p>${messageInfo.message}</p>
      <div class="message-time">${messageInfo.time}</div>
    `;
    this.chatMessages.appendChild(message);
    this.chatMessages.classList.add("selectedChat");
    if (!messageInfo.emoji) {
      this.clearInput();
    }
    this.scrollDown();
  }

  scrollDown() {
    this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
  }

  clearInput() {
    const input = this.shadow.getElementById("messageInput");
    input.value = "";
    input.focus();
  }

  async selectFriend(friendElement, clearInput = false) {
    if (clearInput) this.clearInput();
    this.chatFriendListParent.querySelectorAll(".chat_friend_list_body__friend").forEach((friend) => {
      friend.classList.remove("selected");
    });
    friendElement.classList.add("selected");

    const friendId = friendElement.dataset.id;
    this.selectedRecipientId = friendId;

    try {
      const friendInfo = await this.getFriendInfo(friendId);
      this.updateChatInterface(friendInfo);
      this.initWebSocket(friendId, friendInfo.username);
    } catch (error) {
      console.error("Error selecting friend:", error);
      this.chatMessages.innerHTML = "<p>Error loading conversation</p>";
      this.showNotification("Failed to load conversation", false);
    }
  }

  async selectRecipientById(recipientId) {
    try {
      const recipientInfo = await this.getFriendInfo(recipientId);

      let friendElement = this.shadow.querySelector(`.chat_friend_list_body__friend[data-id="${recipientId}"]`);
      if (!friendElement) {
        this.addFriendToConversation({
          friend: {
            id: recipientInfo.userID,
            username: recipientInfo.username,
            first_name: recipientInfo.firstName,
            last_name: recipientInfo.lastName,
            profile_picture: recipientInfo.profile_picture_url,
            status: recipientInfo.status,
          },
        });
        friendElement = this.shadow.querySelector(`.chat_friend_list_body__friend[data-id="${recipientId}"]`);
      }

      this.selectFriend(friendElement);
    } catch (error) {
      console.error("Error selecting recipient:", error);
      this.chatMessages.innerHTML = "<p>User not found or error loading conversation</p>";
      this.showNotification("Failed to load user conversation", false);
    }
  }

  async getFriendInfo(id) {
    const friend = await this.fetchUserInfo(id);
    const messages = await this.fetchMessages(id);
    return {
      userID: friend.id,
      username: friend.username,
      firstName: friend.first_name,
      lastName: friend.last_name,
      profile_picture_url: friend.profile_picture || "/media/profile_pics/default.png",
      status: false,
      discussion: messages.map((msg) => ({
        message: msg.content,
        timestamp: msg.timestamp,
        message_type: msg.sender.id === this.currentUser.id ? "sent" : "received",
        is_emoji: msg.is_emoji,
      })),
    };
  }

  async conversationList() {
    try {
      const response = await fetch("https://localhost/api/friends/", {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          "Content-Type": "application/json",
        },
        credentials: "include",
      });
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      const friends = await response.json();

      this.chatFriendListParent.innerHTML = "";
      friends.forEach((friend) => {
        this.addFriendToConversation(friend);
      });

      this.chatFriendListParent.querySelectorAll(".chat_friend_list_body__friend").forEach((friend) => {
        friend.addEventListener("click", () => this.selectFriend(friend, true));
      });
    } catch (error) {
      console.error("Error fetching friends:", error);
      this.showNotification("Failed to load friends list", false);
    }
  }

  addFriendToConversation(friend) {
    const child = document.createElement("li");
    child.classList.add("chat_friend_list_body__friend");
    child.dataset.id = friend.friend.id;
    const status = friend.friend.status ? "online" : "offline";
    const firstName = friend.friend.first_name || "";
    const lastName = friend.friend.last_name || "";
    const lastMessage = "Start a conversation";
    const avatar = friend.friend.profile_picture || "/media/profile_pics/default.png";
    child.innerHTML = `
      <div class="firend-info">
        <div class="friend-avatar">
          <img src="${avatar}" alt="avatar" class="friendAvatarImage" style="--isOnline: ${status === 'online'}">
          <div class="friend-status" data-${status}></div>
        </div>
      </div>
      <div class="firend-info-message">
        <div class="friend-name">${firstName} ${lastName}</div>
        <div class="friend-last-message">${lastMessage}</div>
      </div>
    `;
    this.chatFriendListParent.appendChild(child);
  }

  setupSearch() {
    const searchInput = this.shadow.querySelector(".search_firend");
    searchInput.addEventListener("input", () => {
      const searchTerm = searchInput.value.toLowerCase();
      this.chatFriendListParent.querySelectorAll(".chat_friend_list_body__friend").forEach((friend) => {
        const friendName = friend.querySelector(".friend-name").textContent.toLowerCase();
        friend.style.display = friendName.includes(searchTerm) ? "block" : "none";
      });
    });
  }

  getExtraInfo() {
    this.infoButton.addEventListener("click", async () => {
      if (this.selectedRecipientId) {
        try {
          const recipientInfo = await this.fetchUserInfo(this.selectedRecipientId);
          const username = recipientInfo.username;
          window.history.pushState({}, "", `/users/${username}`);
          window.dispatchEvent(
            new CustomEvent("stateChanged", { detail: { value: `/users/${username}` } })
          );
        } catch (error) {
          console.error("Error fetching recipient info:", error);
          this.showNotification("Failed to load user info", false);
        }
      } else {
        this.showNotification("No user selected", false);
      }
    });
  }

  showNotification(message, isSuccess) {
    let notification = this.shadow.querySelector(".notification");
    if (!notification) {
      notification = document.createElement("div");
      notification.className = "notification";
      notification.innerHTML = `
        <div class="notification-content">
          <ion-icon name="checkmark-circle-outline" class="notification-icon success"></ion-icon>
          <ion-icon name="alert-circle-outline" class="notification-icon error"></ion-icon>
          <span class="notification-message"></span>
        </div>
      `;
      this.shadow.appendChild(notification);
    }

    const notificationMessage = notification.querySelector(".notification-message");
    const successIcon = notification.querySelector(".notification-icon.success");
    const errorIcon = notification.querySelector(".notification-icon.error");

    notificationMessage.textContent = message;
    notification.className = `notification show ${isSuccess ? "success" : "error"}`;
    successIcon.hidden = !isSuccess;
    errorIcon.hidden = isSuccess;
    setTimeout(() => (notification.className = "notification"), 3000);
  }
}

customElements.define("chat-page", CHAT);
export default CHAT;
