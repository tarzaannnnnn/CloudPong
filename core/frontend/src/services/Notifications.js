class NotificationService {
  constructor() {
    this.socket = null;
    this.items = [];
    this.reconnectTimer = null;
  }

  connect() {
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/notifications/`;
    try {
      this.socket = new WebSocket(wsUrl);
      this.socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.items.unshift({ ...data, id: Date.now() + Math.random(), seen: false });
          if (this.items.length > 15) this.items.pop();
          window.dispatchEvent(new CustomEvent('cp:notification', { detail: data }));
        } catch {
          // ignore malformed frames
        }
      };
      this.socket.onclose = (event) => {
        this.socket = null;
        if (event.code !== 4001 && !this.reconnectTimer) {
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.connect();
          }, 5000);
        }
      };
    } catch {
      // ignore offline WS error
    }
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      this.socket.close(1000);
      this.socket = null;
    }
    this.items = [];
  }

  markAllSeen() {
    this.items.forEach((item) => {
      item.seen = true;
    });
    window.dispatchEvent(new CustomEvent('cp:notification-read'));
  }

  getUnreadCount() {
    return this.items.filter((i) => !i.seen).length;
  }
}

export default new NotificationService();
