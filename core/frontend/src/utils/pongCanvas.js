export class PongCanvasRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.target = { p1_y: 200, p2_y: 200, ball_x: 400, ball_y: 250 };
    this.display = { p1_y: 200, p2_y: 200, ball_x: 400, ball_y: 250 };
    this.rafId = null;
    this.startLoop();
  }

  updateTarget(state) {
    if (typeof state.p1_y === 'number') this.target.p1_y = state.p1_y;
    if (typeof state.p2_y === 'number') this.target.p2_y = state.p2_y;
    if (typeof state.ball_x === 'number') {
      // Snap on ball reset across center
      if (Math.abs(state.ball_x - this.display.ball_x) > 180) {
        this.display.ball_x = state.ball_x;
        this.display.ball_y = state.ball_y;
      }
      this.target.ball_x = state.ball_x;
    }
    if (typeof state.ball_y === 'number') this.target.ball_y = state.ball_y;
  }

  startLoop() {
    const draw = () => {
      const alpha = 0.45;
      this.display.p1_y += (this.target.p1_y - this.display.p1_y) * alpha;
      this.display.p2_y += (this.target.p2_y - this.display.p2_y) * alpha;
      this.display.ball_x += (this.target.ball_x - this.display.ball_x) * 0.55;
      this.display.ball_y += (this.target.ball_y - this.display.ball_y) * 0.55;

      const ctx = this.ctx;
      ctx.fillStyle = '#080c15';
      ctx.fillRect(0, 0, 800, 500);

      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(400, 0);
      ctx.lineTo(400, 500);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(20, this.display.p1_y, 14, 100);

      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(800 - 34, this.display.p2_y, 14, 100);

      ctx.beginPath();
      ctx.arc(this.display.ball_x, this.display.ball_y, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();

      this.rafId = requestAnimationFrame(draw);
    };
    this.rafId = requestAnimationFrame(draw);
  }

  destroy() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }
}
