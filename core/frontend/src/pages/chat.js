let template = document.createElement("template");

template.innerHTML = /*html*/
`
<div id="chat-page" class="chat-page">
  <div class="container">
    <header-bar></header-bar>
    <div class="chat-page__container__header">
      <div class="chat-header-title">
        <h1>👾</h1>
      </div>
    </div>
    <!-- start the body of chat divided to three sections -->
    <div class="chat-page__container__body">
      <section class="chat-page__container__body__chat_friend_list">
          <div class="chat_friend_list_header">
              <div class="home_btn">
                 <router-link to="/home" class="router-link">
                    <span slot="title"><ion-icon class="home_icon" name="home"></ion-icon></span>
                 </router-link>
              </div>
              <div class="profile-avatar-container">
                <span class="profile-name">find or start a conversation</span>
              </div>
              <div class="search_firend_container">
                  <div class="wrapper">
                    <ion-icon name="search" class="search_icon"></ion-icon>
                    <input type="text" class="search_firend" placeholder="Search for a friend">
                  </div>
              </div>
          </div>
          <div class="chat_friend_list_body">
             <ul class="chat_friend_list_item">
             </ul> 
          </div>
      </section>

      <!-- 🔰 Start chat body ----------->
      <section class="chat-page__container__body__chat">
        <div class="chat-page__container__body__chat__header">
            <div class="chat-header-avatar">
              <img src="https://cdn.intra.42.fr/users/d9f9db534fb3caa1b1e7eb8bb338f390/haguezou.jpg" alt="avatar" class="chatAvatarImage">
              <div class="chat-header-info">
                <div class="chat-header-name"></div>
                <div class="chat-header-status"></div>
              </div>
            </div>
            <div class="extra_info_button">
              <ion-icon name="information-circle-outline" size="large"></ion-icon>
            </div>
        </div>
        <div class="chat-page__container__body__chat__messages">
             <!-- start message -->
            <div class="chat-container">
                <div class="chat-messages">
                  <!-- messages -->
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
                      <!-- ---Buttons--- -->
                      <button class="like-button">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" class="size-6">
                          <path d="M7.493 18.5c-.425 0-.82-.236-.975-.632A7.48 7.48 0 0 1 6 15.125c0-1.75.599-3.358 1.602-4.634.151-.192.373-.309.6-.397.473-.183.89-.514 1.212-.924a9.042 9.042 0 0 1 2.861-2.4c.723-.384 1.35-.956 1.653-1.715a4.498 4.498 0 0 0 .322-1.672V2.75A.75.75 0 0 1 15 2a2.25 2.25 0 0 1 2.25 2.25c0 1.152-.26 2.243-.723 3.218-.266.558.107 1.282.725 1.282h3.126c1.026 0 1.945.694 2.054 1.715.045.422.068.85.068 1.285a11.95 11.95 0 0 1-2.649 7.521c-.388.482-.987.729-1.605.729H14.23c-.483 0-.964-.078-1.423-.23l-3.114-1.04a4.501 4.501 0 0 0-1.423-.23h-.777ZM2.331 10.727a11.969 11.969 0 0 0-.831 4.398 12 12 0 0 0 .52 3.507C2.28 19.482 3.105 20 3.994 20H4.9c.445 0 .72-.498.523-.898a8.963 8.963 0 0 1-.924-3.977c0-1.708.476-3.305 1.302-4.666.245-.403-.028-.959-.5-.959H4.25c-.832 0-1.612.453-1.918 1.227Z" />
                        </svg>
                      </button>
                    </div>
                  </div>
            </div>
             <!-- end message -->
        </div>
      </section>
      <!-- 🔰 End chat body ------------->
      <section class="chat-page__container__body__friend__personal__info">Hassab</section>
    </div>
    <!-- end the body of chat divided to three sections -->
  </div>
  <cloud-moving cloudCount="10"></cloud-moving> 
</div>`;


class CHAT extends HTMLElement {
  #messageInfo = {
    message: "",
    time: "",
    type: "",
    emoji: false
  };

  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: 'open' });
    this.shadow.appendChild(template.content.cloneNode(true));
    const linkElem = document.createElement('link');
    linkElem.setAttribute('rel', 'stylesheet');
    linkElem.setAttribute('href', 'src/assets/style/chat-page.css');
    this.shadow.appendChild(linkElem);
  }

  connectedCallback() {
    console.log("CHAT is Connected");
    this.chatAvatarImage = this.shadow.querySelector('.chatAvatarImage');
    this.chatHeaderName = this.shadow.querySelector('.chat-header-name');
    this.chatHeaderStatus = this.shadow.querySelector('.chat-header-status');
    this.chatMessages = this.shadow.querySelector('.chat-messages');
    this.chatFriendListParent = this.shadow.querySelector('.chat_friend_list_item');
    this.infoButton = this.shadow.querySelector('.extra_info_button');

    // Get current user ID (assuming it's stored in localStorage or similar)
    this.currentUserId = localStorage.getItem('user_id') || '1'; // Replace with actual logic to get user ID
    this.currentUsername = localStorage.getItem('username') || 'user1'; // Replace with actual username

    this.observeActionButtons();
    this.conversationList();
    this.selectConversation();
    this.getExtraInfo();
  }

  disconnectedCallback() {
    console.log('CHAT is Disconnected');
    if (this.websocket) {
      this.websocket.close();
    }
  }

  static get observedAttributes() {
    return [];
  }

  attributeChangedCallback(name, oldValue, newValue) {
    // Called when observed attributes change
  }

  // *********[ Methods ]******************************************************************************************************************************************

  // ------ WebSocket Handling ------

  initWebSocket(recipientId) {
    if (this.websocket) {
      this.websocket.close();
    }
    const roomName = this.getRoomName(this.currentUsername, recipientId);
    // Use wss:// with the current host to match Nginx's HTTPS proxying
    this.websocket = new WebSocket(`wss://${window.location.host}/ws/chat/${roomName}/?token=${localStorage.getItem('access_token')}`);

    this.websocket.onopen = () => {
      console.log(`WebSocket connected to room: ${roomName}`);
    };

    this.websocket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.error) {
        console.error(data.error);
        return;
      }
      this.#messageInfo = {
        message: data.message,
        time: new Date(data.timestamp).toLocaleTimeString(),
        type: data.sender === this.currentUsername ? "sent" : "received",
        emoji: data.is_emoji
      };
      this.addMessage(this.#messageInfo);
    };

    this.websocket.onclose = () => {
      console.log("WebSocket disconnected");
    };

    this.websocket.onerror = (error) => {
      console.error("WebSocket error:", error);
    };
  }

  getRoomName(user1, user2) {
    // Ensure consistent room naming (e.g., alphabetically sorted)
    return [user1, user2].sort().join('_');
  }

  sendWebSocketMessage(messageInfo) {
    if (this.websocket && this.websocket.readyState === WebSocket.OPEN) {
      this.websocket.send(JSON.stringify({
        message: messageInfo.message,
        is_emoji: messageInfo.emoji
      }));
    } else {
      console.error("WebSocket not open");
    }
  }

  // ------ Message Treatment ------

  getMessage() {
    const input = this.shadow.getElementById("messageInput");
    if (!input.value) return;
    const entityMap = {
      "&": "&",
      "<": "<",
      ">": ">",
      '"': '"',
      "'": "'",
      "/": '/'
    };
    input.value = input.value.trim();
    if (input.value === "") return;
    const newValue = input.value.replace(/[&<>"'/]/g, s => entityMap[s]);
    return newValue;
  }

  observeActionButtons() {
    const sendButton = this.shadow.querySelector('.send-button');
    sendButton.addEventListener('click', (e) => {
      this.#messageInfo.message = this.getMessage();
      if (this.#messageInfo.message) {
        this.#messageInfo.time = new Date().toLocaleTimeString();
        this.#messageInfo.type = "sent";
        this.#messageInfo.emoji = false;
        this.sendWebSocketMessage(this.#messageInfo);
        this.addMessage(this.#messageInfo); // Optimistic UI update
      }
    });

    this.shadow.addEventListener("keydown", (e) => {
      if (e.keyCode == 13 && e.target.tagName == "INPUT") {
        this.#messageInfo.message = this.getMessage();
        if (this.#messageInfo.message) {
          this.#messageInfo.time = new Date().toLocaleTimeString();
          this.#messageInfo.type = "sent";
          this.#messageInfo.emoji = false;
          this.sendWebSocketMessage(this.#messageInfo);
          this.addMessage(this.#messageInfo);
        }
      }
    });

    const likeButton = this.shadow.querySelector('.like-button');
    likeButton.addEventListener('click', (e) => {
      this.#messageInfo.message = "👍";
      this.#messageInfo.time = new Date().toLocaleTimeString();
      this.#messageInfo.type = "sent";
      this.#messageInfo.emoji = true;
      this.sendWebSocketMessage(this.#messageInfo);
      this.addMessage(this.#messageInfo);
    });
  }

  addMessage(messageInfo) {
    const chatMessages = this.shadow.querySelector('.chat-messages');
    const message = document.createElement('div');

    chatMessages.classList.add('selectedChat');
    if (!messageInfo.message) return;
    message.classList.add('message', messageInfo.type);
    message.innerHTML = `
      <p>${messageInfo.message}</p>
      <div class="message-time">${messageInfo.time}</div>
    `;
    chatMessages.appendChild(message);
    if (messageInfo.emoji) {
      message.classList.add('emoji');
    } else {
      this.clearInput();
      message.classList.remove('emoji');
    }
    this.scrollDown();
  }

  scrollDown() {
    const chatMessages = this.shadow.querySelector('.chat-messages');
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  clearInput() {
    const input = this.shadow.getElementById("messageInput");
    input.value = "";
    input.focus();
  }

  // ------ Select the Conversation from the List ------

  async selectFriend(friendElement, clearInput = false) {
    const friendId = friendElement.dataset.id;
    if (clearInput) this.clearInput();
    friendElement.parentNode.querySelectorAll('.chat_friend_list_body__friend').forEach((friend) => {
      friend.classList.remove('selected');
    });
    friendElement.classList.add('selected');

    try {
      const friendInfo = await this.getFriendInfo(friendId);
      this.updateChatInterface(friendInfo);
      this.initWebSocket(friendId); // Initialize WebSocket for this conversation
    } catch (err) {
      console.error(err);
      this.chatMessages.innerHTML = "Error loading conversation";
    }
  }

  selectConversation() {
    const observer = new MutationObserver((mutations) => {
      if (this.chatFriendListParent.children.length > 0) {
        const chatFriendListChild = this.chatFriendListParent.children;
        const firstFriend = chatFriendListChild[0];
        this.selectFriend(firstFriend);

        Array.from(chatFriendListChild).forEach((friend) => {
          friend.addEventListener('click', async (e) => {
            this.selectFriend(friend, true);
          });
        });
        observer.disconnect();
      }
    });
    observer.observe(this.chatFriendListParent, { childList: true });
  }

  updateChatInterface(friendInfo) {
    this.chatAvatarImage.src = friendInfo.profile_picture_url || '/media/profile_pics/default.png';
    this.chatHeaderName.textContent = `${friendInfo.firstName} ${friendInfo.lastName}`;
    this.chatHeaderStatus.textContent = friendInfo.status ? "Active now" : "Offline";
    this.chatMessages.innerHTML = "";
    friendInfo.discussion.forEach((discussion) => {
      const messageInfo = {
        message: discussion.message,
        time: new Date(discussion.timestamp).toLocaleTimeString(),
        type: discussion.message_type,
        emoji: discussion.is_emoji
      };
      this.addMessage(messageInfo);
    });
  }

  async getFriendInfo(id) {
    const token = localStorage.getItem('access_token');
    const response = await fetch(`/api/users/${id}/`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    if (!response.ok) throw new Error(`Failed to fetch user: ${response.status}`);

    const friend = await response.json();
    const messagesResponse = await fetch(`/api/messages/?recipient_id=${id}`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    if (!messagesResponse.ok) throw new Error(`Failed to fetch messages: ${messagesResponse.status}`);

    const messages = await messagesResponse.json();
    return {
      userID: friend.id,
      firstName: friend.first_name,
      lastName: friend.last_name,
      profile_picture_url: friend.profile_picture_url,
      status: true, // Replace with actual status logic if available
      discussion: messages.map(msg => ({
        message: msg.content,
        timestamp: msg.timestamp,
        message_type: msg.sender.id === parseInt(this.currentUserId) ? "sent" : "received",
        is_emoji: msg.is_emoji
      }))
    };
  }

  async conversationList() {
    try {
      const token = localStorage.getItem('access_token');
      const response = await fetch('/api/friends/', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

      const friends = await response.json();
      friends.forEach((friend) => {
        this.addFriendToConversation(friend);
      });
    } catch (err) {
      console.error("Error fetching friends:", err);
    }
  }

  addFriendToConversation(friend) {
    let conversationListParent = this.shadow.querySelector('.chat_friend_list_item');
    let child = document.createElement('li');
    child.classList.add('chat_friend_list_body__friend');
    child.dataset.id = friend.friend.id;
    let status = friend.friend.status ? "online" : "offline"; // Adjust based on your API
    let firstName = friend.friend.first_name;
    let lastName = friend.friend.last_name;
    let lastMessage = "Start a conversation"; // Replace with actual last message if available
    let avatar = friend.friend.profile_picture_url || '/media/profile_pics/default.png';
    child.innerHTML = `
      <div class="firend-info">
        <div class="friend-avatar">
          <img src="${avatar}" alt="avatar" class="friendAvatarImage" style="--isOnline:${status === 'online'}">
          <div class="friend-status" data-${status}></div>
        </div>
      </div>
      <div class="firend-info-message">
        <div class="friend-name">${firstName} ${lastName}</div>
        <div class="friend-last-message">${lastMessage}</div>
      </div>
    `;
    conversationListParent.appendChild(child);
  }

  // ------ Extra Info ------

  getExtraInfo() {
    this.shadow.querySelector('.extra_info_button').addEventListener('click', (e) => {
      const selectedFriend = this.shadow.querySelector('.chat_friend_list_body__friend.selected');
      if (selectedFriend) {
        const id = selectedFriend.dataset.id;
        alert(`Extra Info for friend ID: ${id}`);
        console.log("Extra Info for:", id);
      }
    });
  }
}

customElements.define('chat-page', CHAT);

export default CHAT;
