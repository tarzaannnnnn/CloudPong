let template = document.createElement("template");

template.innerHTML = 
  /*html*/
`<div class="game-container">
    <div class="game-header">
      <div class="game-title-container">
        <h1 class="game-title" data-text="META PONG">META PONG</h1>
        <div class="title-glow-effect"></div>
      </div>
      <div id="game-status">Press Start to Play</div>
    </div>

    <div class="score-board">
      <div class="score">
        <div class="player-label">P1</div>
        <div id="player1-score">0</div>
      </div>
      <div class="vs-badge">VS</div>
      <div class="score">
        <div class="player-label">P2</div>
        <div id="player2-score">0</div>
      </div>
    </div>

    <canvas id="gameCanvas" width="800" height="500"></canvas>

    <div class="game-controls">
      <button id="startButton" class="primary-button">
        <span class="button-text">Start Game</span>
        <span class="button-glow"></span>
      </button>
      <button id="resetButton">
        <span class="button-text">Reset Game</span>
        <span class="button-glow"></span>
      </button>
      <button id="backButton">
        <span class="button-text">Go Back</span>
        <span class="button-glow"></span>
      </button>
    </div>
</div>

<!-- Victory Overlay -->
<div id="victory-overlay">
  <div class="confetti-container"></div>
  <div class="victory-content">
    <div class="trophy-container">
      <div class="trophy-glow"></div>
      <div class="trophy-icon">
        <i class="fas fa-trophy"></i>
      </div>
    </div>
    <h2 class="victory-title">Victory!</h2>
    <p class="victory-message">Congratulations!</p>
    <div id="final-score" class="victory-score">0 - 0</div>
    <div class="victory-buttons">
      <button id="rematch-button" class="victory-button primary-button">
        <i class="fas fa-redo-alt"></i> Rematch
      </button>
      <button id="back-home-button" class="victory-button">
        <i class="fas fa-home"></i> Back Home
      </button>
    </div>
  </div>
</div>`;

class LocalGamePage extends HTMLElement {
  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: 'open' });
    this.shadow.appendChild(template.content.cloneNode(true));
    
    // Add required external stylesheets
    this.addExternalStylesheet('https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0-beta3/css/all.min.css');
    this.addExternalStylesheet('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;900&display=swap');
    
    // Add component stylesheet
    const linkElem = document.createElement('link');
    linkElem.setAttribute('rel', 'stylesheet');
    linkElem.setAttribute('href', 'src/assets/style/localgame-page.css');
    this.shadow.appendChild(linkElem);
    
    this.checkCanvasInterval = null;
  }

  addExternalStylesheet(url) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = url;
    document.head.appendChild(link);
  }

  connectedCallback() {
    console.log("LocalGamePage is Connected");
    
    // Setup event listeners for buttons
    this.setupEventListeners();
    
    // Initialize the game
    this.initGame();
    
    // Apply title animation
    this.setupTitleAnimation();
  }
  
  setupTitleAnimation() {
    const titleStyle = document.createElement('style');
    titleStyle.textContent = `
      .game-title-container {
        position: relative;
        display: inline-block;
      }
      
      .game-title {
        font-size: 2.8em;
        font-weight: 900;
        text-transform: uppercase;
        letter-spacing: 4px;
        color: #ffffff;
        text-shadow: 0 0 10px rgba(255, 255, 255, 0.8), 0 0 20px rgba(255, 255, 255, 0.4);
        position: relative;
        z-index: 2;
      }
      
      .game-title::before {
        content: attr(data-text);
        position: absolute;
        z-index: 1;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        opacity: 0.3;
        color: rgba(255, 255, 255, 0.4);
        animation: neon-pulse 2s infinite alternate;
      }
      
      .title-glow-effect {
        position: absolute;
        top: 50%;
        left: 0;
        width: 100%;
        height: 3px;
        background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.8), transparent);
        transform: translateY(10px);
        filter: blur(5px);
        opacity: 0.7;
        z-index: 1;
        animation: scan-line 3s linear infinite;
      }
      
      @keyframes neon-pulse {
        0% { text-shadow: 0 0 5px rgba(255, 255, 255, 0.6), 0 0 10px rgba(255, 255, 255, 0.6); }
        100% { text-shadow: 0 0 10px rgba(255, 255, 255, 0.8), 0 0 20px rgba(255, 255, 255, 0.6), 0 0 30px rgba(255, 255, 255, 0.4); }
      }
      
      /* Score animation keyframes */
      @keyframes score-pulse {
        0% { transform: scale(1); }
        50% { transform: scale(1.5); color: #ffdd00; text-shadow: 0 0 15px rgba(255, 221, 0, 0.8); }
        100% { transform: scale(1); }
      }
      
      @keyframes goal-flash {
        0% { background-color: rgba(255, 255, 255, 0); }
        25% { background-color: rgba(255, 255, 255, 0.3); }
        50% { background-color: rgba(255, 255, 255, 0); }
        75% { background-color: rgba(255, 255, 255, 0.3); }
        100% { background-color: rgba(255, 255, 255, 0); }
      }
      
      .score-animation {
        animation: score-pulse 0.7s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
      }
      
      .score-container-flash {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        z-index: 5;
        pointer-events: none;
        animation: goal-flash 0.6s ease-out;
        border-radius: 8px;
      }
      
      @keyframes scan-line {
        0% { transform: translateY(10px) translateX(-100%); }
        100% { transform: translateY(10px) translateX(100%); }
      }
      
      /* Enhanced game control buttons */
      .game-controls {
        display: flex;
        justify-content: center;
        gap: 15px;
        margin-top: 20px;
      }
      
      .game-controls button {
        position: relative;
        padding: 12px 24px;
        border: none;
        border-radius: 8px;
        font-weight: 600;
        font-size: 16px;
        letter-spacing: 0.5px;
        overflow: hidden;
        cursor: pointer;
        transition: all 0.3s ease;
        background: linear-gradient(135deg, rgba(14, 12, 40, 0.9), rgba(25, 25, 50, 0.9));
        color: #fff;
        box-shadow: 0 4px 8px rgba(0, 0, 0, 0.2), 0 0 0 2px rgba(255, 255, 255, 0.05);
        text-transform: uppercase;
      }
      
      .game-controls button::before {
        content: '';
        position: absolute;
        top: 0;
        left: -100%;
        width: 100%;
        height: 100%;
        background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.1), transparent);
        transition: all 0.4s ease;
      }
      
      .game-controls button:hover {
        transform: translateY(-3px);
        box-shadow: 0 6px 12px rgba(0, 0, 0, 0.3), 0 0 0 2px rgba(255, 255, 255, 0.1);
      }
      
      .game-controls button:hover::before {
        left: 100%;
        transition: all 0.7s ease;
      }
      
      .game-controls button:active {
        transform: translateY(1px);
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
      }
      
      /* Specific button styling for each button */
      .game-controls #startButton {
        background: linear-gradient(135deg, rgba(14, 12, 40, 0.9), rgba(25, 25, 50, 0.9));
      }
      
      .game-controls #resetButton {
        background: linear-gradient(135deg, rgba(14, 12, 40, 0.9), rgba(25, 25, 50, 0.9));
      }
      
      .game-controls #backButton {
        background: linear-gradient(135deg, rgba(14, 12, 40, 0.9), rgba(25, 25, 50, 0.9));
      }
      
      /* Button glow effects */
      .button-text {
        position: relative;
        z-index: 2;
      }
      
      .button-glow {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: radial-gradient(circle at center, rgba(255, 255, 255, 0.2) 0%, rgba(255, 255, 255, 0) 70%);
        opacity: 0;
        transition: opacity 0.3s ease;
        z-index: 1;
        border-radius: 8px;
      }
      
      .game-controls button:hover .button-glow {
        opacity: 1;
        animation: button-pulse 1.5s infinite alternate;
      }
      
      @keyframes button-pulse {
        0% { opacity: 0.3; }
        100% { opacity: 0.7; }
      }
    `;
    this.shadow.appendChild(titleStyle);
  }

  disconnectedCallback() {
    // Clean up event listeners when the component is removed
    if (this.checkCanvasInterval) {
      clearInterval(this.checkCanvasInterval);
      this.checkCanvasInterval = null;
    }
  }

  setupEventListeners() {
    // Back button navigation
    const backButton = this.shadow.getElementById('backButton');
    if (backButton) {
      backButton.addEventListener('click', () => {
        window.dispatchEvent(new CustomEvent('stateChanged', {
          detail: { value: '/selectgamemode' }
        }));
      });
    }

    // Victory overlay event listeners
    const rematchButton = this.shadow.getElementById('rematch-button');
    const backHomeButton = this.shadow.getElementById('back-home-button');
    
    if (rematchButton) {
      rematchButton.addEventListener('click', () => {
        const victoryOverlay = this.shadow.getElementById('victory-overlay');
        victoryOverlay.classList.remove('active');
        
        // Important: Delay before resetting to avoid infinite recursion
        setTimeout(() => {
          if (typeof window.resetGame === 'function') {
            window.resetGame();
          }
        }, 300);
      });
    }
    
    if (backHomeButton) {
      backHomeButton.addEventListener('click', () => {
        window.dispatchEvent(new CustomEvent('stateChanged', {
          detail: { value: '/selectgamemode' }
        }));
      });
    }
  }

  initGame() {
    // Create a new inline script that will handle the game initialization
    const component = this;
    
    // Clear any existing interval
    if (component.checkCanvasInterval) {
      clearInterval(component.checkCanvasInterval);
    }
    
    // Detect when our canvas is fully loaded in the DOM
    component.checkCanvasInterval = setInterval(() => {
      const canvas = component.shadow.getElementById('gameCanvas');
      if (canvas) {
        console.log('Canvas found, initializing game...');
        clearInterval(component.checkCanvasInterval);
        component.checkCanvasInterval = null;
        
        // Force canvas redraw to ensure it's properly rendered
        const width = canvas.width;
        const height = canvas.height;
        canvas.width = 10; // Force redraw
        canvas.width = width; 
        canvas.height = height;
        
        // Draw a test rectangle to confirm canvas is working
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = 'red';
        ctx.fillRect(0, 0, 50, 50);
        
        // Make canvas globally accessible
        window.gameCanvas = canvas;
        window.gameContext = ctx; // Store context globally too
        
        // Properly configure game elements
        component.setupGameElements();
        
        // Skip external script loading attempts and go straight to inline implementation
        console.log('Using inline script implementation...');
        component.loadScriptInline();
      }
    }, 100);
  }
  
  loadScriptInline() {
    // As a last resort, try to manually embed the code
    console.log('Attempting inline script loading as fallback...');
    
    // Create an inline script with the Local Pong functionality
    const script = document.createElement('script');
    script.textContent = `
      // Basic Local Pong Game Implementation
      (function() {
        // Game variables
        let canvas, ctx;
        let ballX = 400, ballY = 250;
        let ballSpeedX = 5, ballSpeedY = 5;
        let player1Y = 250, player2Y = 250;
        let player1Score = 0, player2Score = 0;
        let gameRunning = false;
        let gamePaused = false;
        let gameLoopId = null;
        let scoringCooldown = false; // Add scoring cooldown flag
        
        // Constants
        const PADDLE_HEIGHT = 100;
        const PADDLE_WIDTH = 10;
        const BALL_RADIUS = 10;
        const WINNING_SCORE = 5;
        const PADDLE_SPEED = 8; // Reduced for smoother movement applied each frame
        
        // Key states
        const keyState = {
          w: false,
          s: false,
          arrowUp: false,
          arrowDown: false
        };
        
        // Initialize once DOM is loaded
        window.resetGame = function() {
          console.log('Game reset called');
          
          // Get canvas from global variable set by the component
          canvas = window.gameCanvas;
          if (!canvas) {
            console.error('Canvas element not found');
            return;
          }
          
          // Use the pre-stored context
          ctx = window.gameContext;
          if (!ctx) {
            console.error('Canvas context not found, trying to create it');
            ctx = canvas.getContext('2d');
            if (!ctx) {
              console.error('Failed to create canvas context');
              return;
            }
          }
          
          // Clear any existing game loop
          if (gameLoopId) {
            console.log('Cancelling existing game loop');
            cancelAnimationFrame(gameLoopId);
            gameLoopId = null;
          }
          
          // Make sure canvas has proper dimensions
          if (!canvas.width || !canvas.height) {
            console.log('Canvas has no dimensions, setting default size');
            canvas.width = 800;
            canvas.height = 500;
          }
          
          // Reset ball position and speed
          ballX = canvas.width / 2;
          ballY = canvas.height / 2;
          ballSpeedX = 5 * (Math.random() > 0.5 ? 1 : -1);
          ballSpeedY = 5 * (Math.random() > 0.5 ? 1 : -1);
          
          // Reset scores
          player1Score = 0;
          player2Score = 0;
          updateScoreDisplay(null);
          
          // Reset paddle positions
          player1Y = canvas.height / 2 - PADDLE_HEIGHT / 2;
          player2Y = canvas.height / 2 - PADDLE_HEIGHT / 2;
          
          // Reset game state
          gameRunning = false;
          gamePaused = false;
          
          // Reset key states
          keyState.w = false;
          keyState.s = false;
          keyState.arrowUp = false;
          keyState.arrowDown = false;
          
          // Setup key event listeners
          document.removeEventListener('keydown', handleKeyDown);
          document.removeEventListener('keyup', handleKeyUp);
          document.addEventListener('keydown', handleKeyDown);
          document.addEventListener('keyup', handleKeyUp);
          
          // Draw initial state
          drawEverything();
          updateScoreDisplay();
          
          // Display game instructions
          if (window.gameStatus) {
            window.gameStatus.textContent = "Press SPACE to start/pause";
          }
        };
        
        function handleKeyDown(event) {
          // Space bar to toggle game state (start/pause/resume)
          if (event.code === 'Space') {
            event.preventDefault(); // Prevent page scrolling
            
            if (!gameRunning) {
              // Start the game if not running
              startGame();
            } else {
              // Toggle pause if already running
              togglePause();
            }
            return;
          }
          
          // P key as alternative to toggle pause
          if (event.code === 'KeyP') {
            event.preventDefault();
            togglePause();
            return;
          }
          
          // Track key states for smooth movement
          switch(event.code) {
            case 'KeyW':
              keyState.w = true;
              break;
            case 'KeyS':
              keyState.s = true;
              break;
            case 'ArrowUp':
              keyState.arrowUp = true;
              break;
            case 'ArrowDown':
              keyState.arrowDown = true;
              break;
          }
        }
        
        // Add key up handler to stop paddle movement when keys are released
        function handleKeyUp(event) {
          switch(event.code) {
            case 'KeyW':
              keyState.w = false;
              break;
            case 'KeyS':
              keyState.s = false;
              break;
            case 'ArrowUp':
              keyState.arrowUp = false;
              break;
            case 'ArrowDown':
              keyState.arrowDown = false;
              break;
          }
        }
        
        // Toggle pause state
        function togglePause() {
          if (!gameRunning) {
            // If game is not running, start it
            startGame();
            return;
          }
          
          gamePaused = !gamePaused;
          
          if (gamePaused) {
            // Pause the game
            cancelAnimationFrame(gameLoopId);
            gameLoopId = null;
            if (window.gameStatus) {
              window.gameStatus.textContent = "Game Paused - Press SPACE or P to resume";
            }
          } else {
            // Resume the game
            if (window.gameStatus) {
              window.gameStatus.textContent = "Game Running - Press SPACE or P to pause";
            }
            gameLoop();
          }
        }
        
        function startGame() {
          if (!gameRunning) {
            console.log('Starting game loop');
            gameRunning = true;
            gamePaused = false;
            if (window.gameStatus) {
              window.gameStatus.textContent = "Game Running - Press SPACE or P to pause";
            }
            gameLoop();
          } else if (gamePaused) {
            // If game is paused, resume it
            togglePause();
          }
        }
        
        function resetGame() {
          // Reset ball position and speed
          ballX = canvas.width / 2;
          ballY = canvas.height / 2;
          ballSpeedX = 5 * (Math.random() > 0.5 ? 1 : -1);
          ballSpeedY = 5 * (Math.random() > 0.5 ? 1 : -1);
          
          // Reset scores
          player1Score = 0;
          player2Score = 0;
          updateScoreDisplay(null);
          
          // Reset paddle positions
          player1Y = canvas.height / 2 - PADDLE_HEIGHT / 2;
          player2Y = canvas.height / 2 - PADDLE_HEIGHT / 2;
          
          // Reset game state
          gameRunning = false;
          gamePaused = false;
          
          // Clear any existing game loop
          if (gameLoopId) {
            cancelAnimationFrame(gameLoopId);
            gameLoopId = null;
          }
          
          // Update game status
          if (window.gameStatus) {
            window.gameStatus.textContent = "Press SPACE to start/pause";
          }
          
          // Force redraw
          if (!gameRunning) {
            drawEverything();
          }
        }
        
        function updateScoreDisplay(scorer) {
          console.log("Updating score display:", player1Score, "-", player2Score);
          
          if (window.player1ScoreElement) {
            window.player1ScoreElement.textContent = player1Score;
            if (scorer === 'player1') {
              // Animate player1 score
              window.player1ScoreElement.classList.remove('score-animation');
              // Trigger reflow to restart animation
              void window.player1ScoreElement.offsetWidth;
              window.player1ScoreElement.classList.add('score-animation');
              
              // Create goal flash effect
              createGoalFlash();
            }
          }
          
          if (window.player2ScoreElement) {
            window.player2ScoreElement.textContent = player2Score;
            if (scorer === 'player2') {
              // Animate player2 score
              window.player2ScoreElement.classList.remove('score-animation');
              // Trigger reflow to restart animation
              void window.player2ScoreElement.offsetWidth;
              window.player2ScoreElement.classList.add('score-animation');
              
              // Create goal flash effect
              createGoalFlash();
            }
          }
        }
        
        function createGoalFlash() {
          // Find the score-board element
          const scoreBoard = document.querySelector('.score-board');
          if (!scoreBoard) return;
          
          // Create and append flash element to the score-board
          const flashElement = document.createElement('div');
          flashElement.classList.add('score-container-flash');
          scoreBoard.style.position = 'relative'; // Ensure position context
          scoreBoard.appendChild(flashElement);
          
          // Remove the element after animation completes
          setTimeout(() => {
            if (flashElement.parentNode) {
              flashElement.parentNode.removeChild(flashElement);
            }
          }, 600);
        }
        
        function movePlayers() {
          // Player 1 controls (W and S keys)
          if (keyState.w) {
            player1Y -= PADDLE_SPEED;
          }
          if (keyState.s) {
            player1Y += PADDLE_SPEED;
          }
          
          // Player 2 controls (Arrow keys)
          if (keyState.arrowUp) {
            player2Y -= PADDLE_SPEED;
          }
          if (keyState.arrowDown) {
            player2Y += PADDLE_SPEED;
          }
          
          // Keep paddles on screen
          if (player1Y < 0) player1Y = 0;
          if (player1Y > canvas.height - PADDLE_HEIGHT) player1Y = canvas.height - PADDLE_HEIGHT;
          if (player2Y < 0) player2Y = 0;
          if (player2Y > canvas.height - PADDLE_HEIGHT) player2Y = canvas.height - PADDLE_HEIGHT;
        }
        
        function moveBall() {
          // Store previous position for better collision detection
          const prevBallX = ballX;
          const prevBallY = ballY;
          
          // Update ball position
          ballX += ballSpeedX;
          ballY += ballSpeedY;
          
          // Top and bottom wall collision
          if (ballY < BALL_RADIUS || ballY > canvas.height - BALL_RADIUS) {
            ballSpeedY = -ballSpeedY;
            // Correct ball position to prevent getting stuck in the wall
            if (ballY < BALL_RADIUS) ballY = BALL_RADIUS;
            if (ballY > canvas.height - BALL_RADIUS) ballY = canvas.height - BALL_RADIUS;
          }
          
          // Adjust paddle collision detection to account for rounded corners
          const cornerRadius = 15; // Match the paddle corner radius
          
          // Left paddle collision with adjusted collision bounds
          if (ballSpeedX < 0 && 
              ballX <= 30 + PADDLE_WIDTH && 
              prevBallX > 30 + PADDLE_WIDTH && // Check if ball was outside paddle in previous frame
              ballY >= player1Y && 
              ballY <= player1Y + PADDLE_HEIGHT) {
            
            ballSpeedX = -ballSpeedX * 1.1; // Speed up slightly
            
            // Adjust angle based on where ball hits paddle
            const deltaY = ballY - (player1Y + PADDLE_HEIGHT / 2);
            ballSpeedY = deltaY * 0.2;
            
            // Correct ball position to prevent getting stuck in the paddle
            ballX = 30 + PADDLE_WIDTH + 1;
          }
          
          // Right paddle collision with adjusted collision bounds
          if (ballSpeedX > 0 && 
              ballX >= canvas.width - 30 - PADDLE_WIDTH && 
              prevBallX < canvas.width - 30 - PADDLE_WIDTH && // Check if ball was outside paddle in previous frame
              ballY >= player2Y && 
              ballY <= player2Y + PADDLE_HEIGHT) {
            
            ballSpeedX = -ballSpeedX * 1.1; // Speed up slightly
            
            // Adjust angle based on where ball hits paddle
            const deltaY = ballY - (player2Y + PADDLE_HEIGHT / 2);
            ballSpeedY = deltaY * 0.2;
            
            // Correct ball position to prevent getting stuck in the paddle
            ballX = canvas.width - 30 - PADDLE_WIDTH - 1;
          }
          
          // Process scoring - ensure we're looking for boundary crossings
          // Only count scores once when the ball fully crosses the boundary
          if (!scoringCooldown) {
            // Score points - ball fully goes past left edge (Player 2 scores)
            if (ballX < -BALL_RADIUS && prevBallX >= -BALL_RADIUS) {
              // Set cooldown to prevent multiple score counts
              scoringCooldown = true;
              player2Score++;
              console.log("Player 2 scores! Score is now", player1Score, "-", player2Score);
              updateScoreDisplay('player2');
              checkWinner();
              resetBall();
              return;
            }
            
            // Score points - ball fully goes past right edge (Player 1 scores)
            if (ballX > canvas.width + BALL_RADIUS && prevBallX <= canvas.width + BALL_RADIUS) {
              // Set cooldown to prevent multiple score counts
              scoringCooldown = true;
              player1Score++;
              console.log("Player 1 scores! Score is now", player1Score, "-", player2Score);
              updateScoreDisplay('player1');
              checkWinner();
              resetBall();
              return;
            }
          }
        }
        
        function resetBall() {
          // Reset ball to center
          ballX = canvas.width / 2;
          ballY = canvas.height / 2;
          
          // Add a slight delay before the ball starts moving again
          ballSpeedX = 0;
          ballSpeedY = 0;
          
          // Use setTimeout to give players a moment to prepare
          setTimeout(() => {
            if (gameRunning && !gamePaused) {
              // Set random direction but consistent initial speed
              ballSpeedX = 5 * (Math.random() > 0.5 ? 1 : -1);
              ballSpeedY = 3 * (Math.random() > 0.5 ? 1 : -1);
              
              // Reset scoring cooldown so we can score again
              scoringCooldown = false;
            }
          }, 1000);
        }
        
        function checkWinner() {
          if (player1Score >= WINNING_SCORE || player2Score >= WINNING_SCORE) {
            // Stop the game completely
            gameRunning = false;
            
            // Ensure animation loop is canceled
            if (gameLoopId) {
              cancelAnimationFrame(gameLoopId);
              gameLoopId = null;
            }
            
            // Update game status
            if (window.gameStatus) {
              window.gameStatus.textContent = "Game Over - Rematch or return home";
            }
            
            // Show victory screen
            if (window.victoryOverlay) {
              window.victoryOverlay.classList.add('active');
              
              if (window.finalScore) {
                window.finalScore.textContent = player1Score + " - " + player2Score;
              }
              
              if (window.victoryMessage) {
                if (player1Score === WINNING_SCORE) {
                  window.victoryMessage.textContent = "Player 1 Won!";
                } else {
                  window.victoryMessage.textContent = "Player 2 Won!";
                }
              }
              
              // Add confetti animation
              if (window.confettiContainer) {
                createConfetti();
              }
            }
          }
        }
        
        function createConfetti() {
          if (!window.confettiContainer) return;
          
          window.confettiContainer.innerHTML = '';
          
          for (let i = 0; i < 100; i++) {
            const confetti = document.createElement('div');
            confetti.className = 'confetti';
            confetti.style.left = Math.random() * 100 + '%';
            confetti.style.animationDelay = Math.random() * 3 + 's';
            confetti.style.backgroundColor = getRandomColor();
            window.confettiContainer.appendChild(confetti);
          }
        }
        
        function getRandomColor() {
          const colors = ['#f44336', '#e91e63', '#9c27b0', '#673ab7', '#3f51b5', '#2196f3', '#03a9f4', '#00bcd4', '#009688', '#4CAF50', '#8BC34A', '#FFEB3B', '#FFC107', '#FF9800', '#FF5722'];
          return colors[Math.floor(Math.random() * colors.length)];
        }
                function drawEverything() {
          if (!ctx) {
            console.error('Cannot draw: context is null');
            return;
          }
          
          // Clear canvas with black background
          ctx.fillStyle = '#000';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          
          // Draw center line
          ctx.strokeStyle = '#fff';
          ctx.setLineDash([10, 15]);
          ctx.beginPath();
          ctx.moveTo(canvas.width / 2, 0);
          ctx.lineTo(canvas.width / 2, canvas.height);
          ctx.stroke();
          ctx.setLineDash([]);
          
          // Draw paddles with enhanced design
          
          // Left paddle (player 1) - blue gradient with segments
          drawAdvancedPaddle(
            ctx,
            20,
            player1Y,
            PADDLE_WIDTH,
            PADDLE_HEIGHT,
            '#00BFFF',  // Deep Sky Blue
            '#1E90FF',  // Dodger Blue
            '#00FFFF',  // Cyan highlight
            '#0000CD'   // Medium Blue accent
          );
          
          // Right paddle (player 2) - green gradient with segments
          drawAdvancedPaddle(
            ctx,
            canvas.width - 20 - PADDLE_WIDTH,
            player2Y,
            PADDLE_WIDTH,
            PADDLE_HEIGHT,
            '#32CD32',  // Lime Green
            '#006400',  // Dark Green
            '#7FFF00',  // Chartreuse highlight
            '#008000'   // Green accent
          );
          
          // Draw ball - white glow effect
          ctx.beginPath();
          ctx.arc(ballX, ballY, BALL_RADIUS, 0, Math.PI * 2);
          ctx.fillStyle = '#fff';
          ctx.fill();
          
          // Add glow effect to ball
          ctx.beginPath();
          ctx.arc(ballX, ballY, BALL_RADIUS + 2, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        
        // Helper function to draw rounded rectangles
        function drawRoundedRect(context, x, y, width, height, radius) {
          context.beginPath();
          context.moveTo(x + radius, y);
          context.lineTo(x + width - radius, y);
          context.quadraticCurveTo(x + width, y, x + width, y + radius);
          context.lineTo(x + width, y + height - radius);
          context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
          context.lineTo(x + radius, y + height);
          context.quadraticCurveTo(x, y + height, x, y + height - radius);
          context.lineTo(x, y + radius);
          context.quadraticCurveTo(x, y, x + radius, y);
          context.closePath();
          context.fill();
        }
        
        // Advanced paddle drawing with segments and glow effects
        function drawAdvancedPaddle(context, x, y, width, height, colorStart, colorEnd, highlightColor, accentColor) {
          // Set a larger border radius for more rounded paddles
          const cornerRadius = 15; // Increased from 5 to 15
          
          // Create gradient for the main paddle
          const gradient = context.createLinearGradient(x, 0, x + width, 0);
          gradient.addColorStop(0, colorStart);
          gradient.addColorStop(1, colorEnd);
          context.fillStyle = gradient;
          
          // Draw the main paddle shape with increased radius
          drawRoundedRect(context, x, y, width, height, cornerRadius);
          
          // Add outer glow/highlight with matching rounded corners
          context.strokeStyle = highlightColor;
          context.lineWidth = 2;
          // Use the same rounded rectangle function for the stroke to match the fill
          context.save();
          context.beginPath();
          drawRoundedRectPath(context, x, y, width, height, cornerRadius);
          context.stroke();
          context.restore();
          
          // Add segments to the paddle (horizontal lines)
          context.beginPath();
          const segments = 5;
          const segmentHeight = height / segments;
          
          // Make segments respect the rounded corners
          const insetAmount = cornerRadius / 2;
          
          for (let i = 1; i < segments; i++) {
            context.moveTo(x + insetAmount, y + i * segmentHeight);
            context.lineTo(x + width - insetAmount, y + i * segmentHeight);
          }
          
          context.strokeStyle = accentColor;
          context.lineWidth = 1;
          context.stroke();
          
          // Add a grip pattern on the side
          context.beginPath();
          const gripDots = 8;
          const gripSpacing = height / (gripDots + 1);
          
          for (let i = 1; i <= gripDots; i++) {
            // Slightly move the grip dots inward
            context.rect(x + width - 4, y + i * gripSpacing, 2, 2);
          }
          
          context.fillStyle = highlightColor;
          context.fill();
          
          // Add a subtle inner glow with rounded corners
          context.shadowColor = highlightColor;
          context.shadowBlur = 10;
          context.shadowOffsetX = 0;
          context.shadowOffsetY = 0;
          context.strokeStyle = 'rgba(255,255,255,0.3)';
          context.lineWidth = 1;
          
          // Use rounded corners for the inner glow as well
          context.beginPath();
          drawRoundedRectPath(context, x + 2, y + 2, width - 4, height - 4, cornerRadius - 2);
          context.stroke();
          
          // Reset shadow
          context.shadowColor = 'transparent';
          context.shadowBlur = 0;
        }
        
        // Helper function to create rounded rectangle path without filling
        function drawRoundedRectPath(context, x, y, width, height, radius) {
          context.moveTo(x + radius, y);
          context.lineTo(x + width - radius, y);
          context.quadraticCurveTo(x + width, y, x + width, y + radius);
          context.lineTo(x + width, y + height - radius);
          context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
          context.lineTo(x + radius, y + height);
          context.quadraticCurveTo(x, y + height, x, y + height - radius);
          context.lineTo(x, y + radius);
          context.quadraticCurveTo(x, y, x + radius, y);
          context.closePath();
        }
        
        function gameLoop() {
          if (!gameRunning || gamePaused) {
            console.log('Game not running or paused, stopping loop');
            return;
          }
          
          // Update paddle positions based on key states
          movePlayers();
          
          // Update ball position and check for scoring
          moveBall();
          
          // Draw everything
          drawEverything();
          
          // Add FPS limiter to ensure consistent game speed
          // and prevent ball from moving too fast
          setTimeout(() => {
            // Store the ID to be able to cancel it later
            gameLoopId = requestAnimationFrame(gameLoop);
          }, 1000 / 60); // Target 60 FPS
        }
        
        // Immediately initialize the game
        if (window.gameCanvas && window.gameContext) {
          console.log('Canvas and context ready, initializing game immediately');
          window.resetGame();
          
          // Add event listeners for start and reset buttons
          if (window.startButton) {
            window.startButton.addEventListener('click', startGame);
          }
          
          if (window.resetButton) {
            window.resetButton.addEventListener('click', window.resetGame);
          }
        } else {
          console.error('Canvas or context not ready, game initialization will be delayed');
        }
      })();
    `;
    
    document.body.appendChild(script);
    console.log('Inline game script injected');
    
    // Double-check that the game is initialized after a short delay
    setTimeout(() => {
      if (typeof window.resetGame === 'function' && !window.gameRunning) {
        console.log('Ensuring game is initialized');
        window.resetGame();
      }
    }, 1000);
  }
  
  setupGameElements() {
    const component = this;
    
    // Expose shadow DOM elements to global scope for the game script to access
    window.player1ScoreElement = component.shadow.getElementById('player1-score');
    window.player2ScoreElement = component.shadow.getElementById('player2-score');
    window.startButton = component.shadow.getElementById('startButton');
    window.resetButton = component.shadow.getElementById('resetButton');
    window.gameStatus = component.shadow.getElementById('game-status');
    window.victoryOverlay = component.shadow.getElementById('victory-overlay');
    window.finalScore = component.shadow.getElementById('final-score');
    window.victoryMessage = component.shadow.querySelector('.victory-message');
    window.confettiContainer = component.shadow.querySelector('.confetti-container');
  }

}

customElements.define('localgame-page', LocalGamePage);
export default LocalGamePage;