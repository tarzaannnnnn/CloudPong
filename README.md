# CloudPong 🏓

A modern, real-time multiplayer Pong game built with a comprehensive web stack. CloudPong features advanced user management, tournament systems, live chat, and comprehensive monitoring - all containerized for seamless deployment.

![CloudPong](https://img.shields.io/badge/Status-Active-green)
![Django](https://img.shields.io/badge/Django-5.0.7-blue)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6-yellow)
![Docker](https://img.shields.io/badge/Docker-Enabled-blue)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-blue)

## 📸 Screenshots

<!-- Add screenshots here when available -->
*Screenshots of the game interface, leaderboards, and monitoring dashboards will be added soon.*

## 🎮 Features

### Core Gameplay
- **Real-time Pong Game**: Smooth, responsive gameplay with WebSocket support
- **Tournament System**: Organize and participate in competitive tournaments
- **Multiple Game Modes**: Support for various game configurations
- **Live Spectating**: Watch ongoing games in real-time

### User Management
- **User Authentication**: Secure login/signup with JWT tokens
- **Two-Factor Authentication (2FA)**: Enhanced security with OTP support
- **OAuth Integration**: Login with 42 School and Google accounts
- **Profile Management**: Customizable user profiles with avatars
- **Friends System**: Add friends, send requests, and manage connections
- **User Blocking**: Block unwanted users for a better experience

### Social Features
- **Real-time Chat**: Instant messaging between users
- **Leaderboards**: Track top players and rankings
- **Game Statistics**: Comprehensive stats tracking (wins, losses, win rate)
- **User Profiles**: View detailed player information and game history

### Technical Features
- **Responsive Design**: Works seamlessly on desktop and mobile
- **Real-time Updates**: WebSocket integration for live features
- **Comprehensive Monitoring**: Prometheus and Grafana integration
- **Security-focused**: HTTPS, CORS protection, and secure headers
- **Scalable Architecture**: Containerized microservices design

## 🏗️ Architecture

CloudPong follows a modern microservices architecture:

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│     Frontend    │    │    REST API     │    │    Database     │
│   (Vanilla JS)  │◄──►│    (Django)     │◄──►│  (PostgreSQL)   │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│     Nginx       │    │     Redis       │    │   Monitoring    │
│ (Reverse Proxy) │    │    (Cache)      │    │ (Prometheus +   │
│                 │    │                 │    │    Grafana)     │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

### Components

- **Frontend**: Vanilla JavaScript SPA with Bootstrap 5 styling
- **REST API**: Django REST Framework with WebSocket support
- **Database**: PostgreSQL for data persistence
- **Cache**: Redis for session management and real-time features
- **Reverse Proxy**: Nginx for load balancing and SSL termination
- **Monitoring**: Prometheus for metrics, Grafana for visualization

## 🚀 Quick Start

### Prerequisites

- Docker (v20.10+)
- Docker Compose (v2.0+)
- Make (optional, for convenience commands)

### Installation

1. **Clone the repository**:
   ```bash
   git clone https://github.com/7ARZAN/CloudPong.git
   cd CloudPong
   ```

2. **Set up environment variables**:
   ```bash
   # The secrets directory contains environment configuration
   # Ensure secrets/api-credentials.env and secrets/database-credentials.env are properly configured
   ```

3. **Build and start the application**:
   ```bash
   make up
   # or alternatively:
   # docker compose -f core/docker-compose.yml up -d
   ```

4. **Access the application**:
   - **Web Interface**: http://localhost (or https://localhost for SSL)
   - **API Endpoint**: http://localhost/api/
   - **Grafana Dashboard**: http://localhost/grafana/ (monitoring)

### Makefile Commands

```bash
make up        # Build and start all containers
make down      # Stop all containers
make build     # Build all Docker images
make logs      # View container logs
make status    # Show container status
make restart   # Restart all containers
make clean     # Remove containers
make fclean    # Remove containers and volumes
make prune     # Full cleanup (containers, volumes, images)
```

## 🛠️ Development Setup

### Local Development

1. **Backend Development**:
   ```bash
   cd core/rest_api
   pip install -r requirements.txt
   python manage.py migrate
   python manage.py runserver
   ```

2. **Frontend Development**:
   ```bash
   cd core/frontend
   # Open public/index.html in a browser for development
   # For live reloading, use a local server like Live Server extension
   ```

### Environment Configuration

#### Database Credentials (`secrets/database-credentials.env`):
```env
POSTGRES_DB=transcendence
POSTGRES_USER=postgres
POSTGRES_PASSWORD=your_secure_password
```

#### API Credentials (`secrets/api-credentials.env`):
```env
SECRET_KEY=your_django_secret_key
DEBUG=False
OAUTH_42_CLIENT_ID=your_42_client_id
OAUTH_42_CLIENT_SECRET=your_42_client_secret
GOOGLE_OAUTH_CLIENT_ID=your_google_client_id
GOOGLE_OAUTH_CLIENT_SECRET=your_google_client_secret
```

## 📚 API Documentation

### Authentication Endpoints

- `POST /api/auth/register/` - User registration
- `POST /api/auth/login/` - User login
- `POST /api/auth/logout/` - User logout
- `POST /api/auth/2fa/enable/` - Enable 2FA
- `POST /api/auth/2fa/verify/` - Verify 2FA token

### Game Endpoints

- `GET /api/games/` - List user's games
- `POST /api/games/create/` - Create new game
- `GET /api/games/{id}/` - Game details
- `POST /api/games/{id}/join/` - Join game

### User Management

- `GET /api/users/profile/` - Get user profile
- `PUT /api/users/profile/` - Update profile
- `GET /api/users/friends/` - List friends
- `POST /api/users/friends/request/` - Send friend request

### WebSocket Endpoints

- `/ws/game/{game_id}/` - Game real-time updates
- `/ws/chat/{user_id}/` - Private messaging
- `/ws/notifications/` - Real-time notifications

## 🔧 Technology Stack

### Frontend
- **JavaScript (ES6)**: Modern JavaScript with modules
- **Bootstrap 5**: Responsive UI framework
- **Chart.js**: Data visualization for statistics
- **Font Awesome**: Icon library
- **WebSocket API**: Real-time communication

### Backend
- **Django 5.0.7**: Web framework
- **Django REST Framework**: API development
- **Django Channels**: WebSocket support
- **PostgreSQL**: Primary database
- **Redis**: Caching and WebSocket backend
- **Celery**: Background task processing

### Security
- **JWT Authentication**: Secure token-based auth
- **2FA Support**: Time-based OTP
- **CORS Protection**: Cross-origin security
- **HTTPS/SSL**: Encrypted communication
- **OAuth Integration**: 42 School and Google

### DevOps & Monitoring
- **Docker**: Containerization
- **Docker Compose**: Multi-container orchestration
- **Nginx**: Reverse proxy and load balancer
- **Prometheus**: Metrics collection
- **Grafana**: Monitoring dashboards
- **Node Exporter**: System metrics

## 📊 Monitoring

CloudPong includes comprehensive monitoring:

### Metrics Collected
- **System Metrics**: CPU, memory, disk usage
- **Application Metrics**: Request rates, response times
- **Database Metrics**: Connection pools, query performance
- **Game Metrics**: Active games, player counts

### Grafana Dashboards
Access monitoring dashboards at `/grafana/`:
- System Overview
- Application Performance
- Database Health
- Game Analytics

## 🔒 Security Features

- **JWT Token Authentication**: Secure, stateless authentication
- **Two-Factor Authentication**: TOTP-based 2FA support
- **OAuth Integration**: Secure third-party login
- **CORS Protection**: Configured for secure cross-origin requests
- **SQL Injection Protection**: Django ORM provides protection
- **XSS Prevention**: Content Security Policy and input validation
- **Rate Limiting**: Protection against abuse
- **Secure Headers**: Security-focused HTTP headers

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m 'Add amazing feature'`
4. Push to the branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

### Development Guidelines
- Follow Django coding standards
- Use ES6+ features in frontend code
- Write meaningful commit messages
- Add tests for new features
- Update documentation as needed

## 📝 License

This project is part of the 42 School curriculum. See the school's policies regarding code sharing and academic integrity.

## 🙏 Acknowledgments

- **42 School**: For the project requirements and learning framework
- **Django Community**: For the excellent web framework
- **Bootstrap Team**: For the responsive UI framework
- **All Contributors**: For making CloudPong better

## 📞 Support

For support and questions:
- Create an issue on GitHub
- Check the documentation
- Review the monitoring dashboards for system status

## 🔧 Troubleshooting

### Common Issues

**Container build failures:**
- Ensure Docker and Docker Compose are up to date
- Check that ports 80, 443 are not in use by other services
- Verify that secrets files are properly configured

**Application not accessible:**
- Run `make status` to check container health
- Check logs with `make logs`
- Ensure no firewall is blocking the ports

**Game performance issues:**
- Check system resources with the monitoring dashboard
- Verify Redis is running and healthy
- Review WebSocket connection status in browser dev tools

**Authentication problems:**
- Verify OAuth credentials in `secrets/api-credentials.env`
- Check Django secret key is properly set
- Ensure 2FA setup is completed if enabled

---

**Built with ❤️ for the 42 School Transcendence project**