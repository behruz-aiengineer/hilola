
class InteractionController {
  constructor(options) {
    this.progress = 0;
    this.target = 0;
    this.velocity = 0;
    this.reducedMotion = options.reducedMotion || false;
    this.sensitivity = options.sensitivity || 0.0016;
    this.friction = options.friction || 0.000001;
    this.dragging = false;
    this.lastY = 0;
    this._onWheel = this.onWheel.bind(this);
    this._onTouchStart = this.onTouchStart.bind(this);
    this._onTouchMove = this.onTouchMove.bind(this);
    this._onTouchEnd = this.onTouchEnd.bind(this);
    this._onKeyDown = this.onKeyDown.bind(this);
    window.addEventListener('wheel', this._onWheel, { passive: false });
    window.addEventListener('touchstart', this._onTouchStart, { passive: true });
    window.addEventListener('touchmove', this._onTouchMove, { passive: false });
    window.addEventListener('touchend', this._onTouchEnd, { passive: true });
    window.addEventListener('keydown', this._onKeyDown);
  }
  onWheel(e) {
    e.preventDefault();
    const delta = e.deltaY;
    this.target = Math.min(1, Math.max(0, this.target + delta * this.sensitivity));
  }
  onTouchStart(e) {
    if (e.touches.length === 1) { this.dragging = true; this.lastY = e.touches[0].clientY; }
  }
  onTouchMove(e) {
    if (!this.dragging) return;
    e.preventDefault();
    const y = e.touches[0].clientY;
    const dy = this.lastY - y;
    this.lastY = y;
    this.target = Math.min(1, Math.max(0, this.target + dy * 0.0022));
  }
  onTouchEnd() { this.dragging = false; }
  onKeyDown(e) {
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); this.target = Math.min(1, this.target + 0.08); }
    if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); this.target = Math.max(0, this.target - 0.08); }
    if (e.key === 'Home') { e.preventDefault(); this.target = 0; }
    if (e.key === 'End') { e.preventDefault(); this.target = 1; }
  }
  update(dt) {
    const lambda = this.reducedMotion ? 14 : 5.5;
    this.progress = this.progress + (this.target - this.progress) * (1 - Math.exp(-lambda * dt));
    if (Math.abs(this.target - this.progress) < 1e-4) this.progress = this.target;
    return this.progress;
  }
  dispose() {
    window.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('touchstart', this._onTouchStart);
    window.removeEventListener('touchmove', this._onTouchMove);
    window.removeEventListener('touchend', this._onTouchEnd);
    window.removeEventListener('keydown', this._onKeyDown);
  }
}
