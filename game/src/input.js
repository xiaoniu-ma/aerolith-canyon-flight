// Keyboard, mouse and touch steering. Held keys and pointer position are
// polled each frame; one-shot actions (pause, restart, roll) arrive as
// callbacks.
//
// Touch: one finger drags to steer, two fingers swipe up/down to step the
// throttle up/down (speed against fuel), double-tap barrel-rolls. Mouse
// hover steers toward the pointer; a mouse drag steers relatively, like a
// finger. Touch never leaves a stale hover pointer behind on release.
import { clamp } from './random.js';

export class Input {
  constructor(canvas, actions) {
    this.keys = new Set();
    this.pointer = null;
    this.drag = null;
    this.pointers = new Map();
    this.twoFingerY = null;
    this.throttleQueue = 0;
    this.lastThrottleRelease = -1000; // first touch step releases at once
    this.lastTapAt = 0;
    this.lastTapPos = null;
    this.actions = actions;

    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        event.preventDefault();
      }
      if (event.repeat) return;
      this.keys.add(key);
      if (key === 'p' || key === 'escape') actions.pause();
      else if (key === 'r') actions.restart();
      else if (key === 'm') actions.mute();
      else if (key === 'enter') actions.confirm();
      else if (key === ' ') actions.roll();
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.pointers.clear();
      this.drag = null;
      this.twoFingerY = null;
    });

    canvas.style.touchAction = 'none';

    canvas.addEventListener('pointerdown', (event) => {
      try { canvas.setPointerCapture(event.pointerId); } catch { /* optional */ }
      const type = event.pointerType || 'mouse';
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, type });
      if (this.pointers.size === 1) {
        actions.confirm();
        this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
        if (type !== 'mouse') {
          const now = performance.now();
          const near = this.lastTapPos &&
            Math.hypot(event.clientX - this.lastTapPos.x, event.clientY - this.lastTapPos.y) < 60;
          if (near && now - this.lastTapAt < 350) {
            actions.roll();
            this.lastTapAt = 0;
            this.lastTapPos = null;
          } else {
            this.lastTapAt = now;
            this.lastTapPos = { x: event.clientX, y: event.clientY };
          }
        }
      } else if (this.pointers.size === 2) {
        this.drag = null;
        this.twoFingerY = this.centroidY();
      }
    });

    canvas.addEventListener('pointermove', (event) => {
      const type = event.pointerType || 'mouse';
      if (type === 'mouse' && !this.pointers.has(event.pointerId)) {
        const rect = canvas.getBoundingClientRect();
        this.pointer = {
          x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
          y: ((event.clientY - rect.top) / rect.height) * 2 - 1,
        };
      }
      if (!this.pointers.has(event.pointerId)) return;
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, type });
      if (this.pointers.size >= 2 && this.twoFingerY !== null) {
        let delta = this.twoFingerY - this.centroidY();
        while (delta >= 55) { this.queueThrottle(1); this.twoFingerY -= 55; delta -= 55; }
        while (delta <= -55) { this.queueThrottle(-1); this.twoFingerY += 55; delta += 55; }
      } else if (this.drag && this.drag.id === event.pointerId) {
        this.drag.dx = clamp((event.clientX - this.drag.x) / 90, -1, 1);
        this.drag.dy = clamp(-(event.clientY - this.drag.y) / 90, -1, 1);
      }
    });

    const endPointer = (event) => {
      const was = this.pointers.get(event.pointerId);
      this.pointers.delete(event.pointerId);
      if (was && was.type !== 'mouse') this.pointer = null;
      if (this.drag && this.drag.id === event.pointerId) this.drag = null;
      if (this.pointers.size < 2) this.twoFingerY = null;
      if (this.pointers.size === 1 && !this.drag) {
        const [id, pos] = [...this.pointers.entries()][0];
        this.drag = { id, x: pos.x, y: pos.y, dx: 0, dy: 0 };
      }
    };
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('pointerleave', (event) => {
      if ((event.pointerType || 'mouse') === 'mouse') this.pointer = null;
    });
  }

  centroidY() {
    let sum = 0;
    for (const pos of this.pointers.values()) sum += pos.y;
    return sum / Math.max(1, this.pointers.size);
  }

  queueThrottle(step) {
    this.throttleQueue = clamp(this.throttleQueue + step, -3, 3);
  }

  takeTouchThrottle() {
    if (this.throttleQueue === 0) return 0;
    const now = performance.now();
    if (now - this.lastThrottleRelease < 300) return 0;
    this.lastThrottleRelease = now;
    const step = Math.sign(this.throttleQueue);
    this.throttleQueue -= step;
    return step;
  }

  read(plane) {
    let steerX = 0;
    let steerY = 0;
    const k = this.keys;
    if (k.has('arrowleft') || k.has('a')) steerX -= 1;
    if (k.has('arrowright') || k.has('d')) steerX += 1;
    if (k.has('arrowup') || k.has('w')) steerY += 1;
    if (k.has('arrowdown') || k.has('s')) steerY -= 1;
    if (steerX === 0 && steerY === 0 && this.drag &&
        (Math.abs(this.drag.dx) > 0.08 || Math.abs(this.drag.dy) > 0.08)) {
      steerX = this.drag.dx;
      steerY = this.drag.dy;
    } else if (steerX === 0 && steerY === 0 && this.pointer) {
      steerX = clamp((this.pointer.x * 0.95 - plane.x * 0.55) * 2.4, -1, 1);
      steerY = clamp(((0.52 - this.pointer.y * 0.42) - plane.y) * 3.2, -1, 1);
      if (Math.abs(steerX) < 0.06) steerX = 0;
      if (Math.abs(steerY) < 0.06) steerY = 0;
    }
    const keyThrottle = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0);
    return {
      steerX,
      steerY,
      throttle: keyThrottle !== 0 ? keyThrottle : this.takeTouchThrottle(),
      boost: k.has('shift'),
      brake: k.has('control') || k.has('c'),
      roll: false,
    };
  }
}
