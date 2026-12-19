// Keyboard and mouse steering. Held keys and pointer position are polled
// each frame; one-shot actions (pause, restart, roll) arrive as callbacks.
import { clamp } from './random.js';

export class Input {
  constructor(canvas, actions) {
    this.keys = new Set();
    this.pointer = null;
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
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointermove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.pointer = {
        x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
        y: ((event.clientY - rect.top) / rect.height) * 2 - 1,
      };
    });
    canvas.addEventListener('pointerdown', () => actions.confirm());
    canvas.addEventListener('pointerleave', () => { this.pointer = null; });
  }

  // Current steering for the simulation, -1..1 on each axis.
  read(plane) {
    let steerX = 0;
    let steerY = 0;
    const k = this.keys;
    if (k.has('arrowleft') || k.has('a')) steerX -= 1;
    if (k.has('arrowright') || k.has('d')) steerX += 1;
    if (k.has('arrowup') || k.has('w')) steerY += 1;
    if (k.has('arrowdown') || k.has('s')) steerY -= 1;
    if (steerX === 0 && steerY === 0 && this.pointer) {
      // Mouse: fly toward where the pointer sits in the frame.
      steerX = clamp((this.pointer.x * 0.95 - plane.x * 0.55) * 2.4, -1, 1);
      steerY = clamp(((0.52 - this.pointer.y * 0.42) - plane.y) * 3.2, -1, 1);
      if (Math.abs(steerX) < 0.06) steerX = 0;
      if (Math.abs(steerY) < 0.06) steerY = 0;
    }
    return {
      steerX,
      steerY,
      boost: k.has('shift'),
      brake: k.has('control') || k.has('c'),
      roll: false, // rolls are one-shot, queued by the callback
    };
  }
}
