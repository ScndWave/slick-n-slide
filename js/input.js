/**
 * Unified input controller: Desktop keyboard + iPhone/iPad multi-touch controls.
 */
export class InputController {
  constructor() {
    this.keys = new Set();
    this.touch = {
      left: false,
      right: false,
      gas: false,
      brake: false,
      drift: false,
    };
    this.actions = {
      oil: false,
      missile: false,
      zoom: false,
      pause: false,
      mute: false,
      mapSize: false,
      toggle3d: false,
    };
    this.isTouchDevice =
      'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.touchVisible = this.isTouchDevice;

    this._bindKeyboard();
    this._bindTouchControls();
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (
        [
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'Space',
          'Tab',
        ].includes(code)
      ) {
        e.preventDefault();
      }
      if (!this.keys.has(code)) {
        if (code === 'KeyZ' || code === 'KeyQ' || code === 'ShiftLeft') {
          this.actions.oil = true;
        }
        if (code === 'KeyX' || code === 'KeyE' || code === 'Enter') {
          this.actions.missile = true;
        }
        if (code === 'KeyC') {
          this.actions.zoom = true;
        }
        if (code === 'Tab') {
          this.actions.mapSize = true;
        }
        if (code === 'KeyV') {
          this.actions.toggle3d = true;
        }
        if (code === 'Escape' || code === 'KeyP') {
          this.actions.pause = true;
        }
        if (code === 'KeyM') {
          this.actions.mute = true;
        }
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.resetTouch();
    });
  }

  _bindTouchControls() {
    const bindHold = (id, prop) => {
      const el = document.getElementById(id);
      if (!el) return;
      const pointers = new Set();
      const setActive = () => {
        const active = pointers.size > 0;
        this.touch[prop] = active;
        el.classList.toggle('active', active);
      };
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        pointers.add(e.pointerId);
        setActive();
      });
      const release = (e) => {
        pointers.delete(e.pointerId);
        setActive();
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
    };

    bindHold('touchLeft', 'left');
    bindHold('touchRight', 'right');
    bindHold('touchGas', 'gas');
    bindHold('touchBrake', 'brake');
    bindHold('touchDrift', 'drift');

    const bindTap = (id, actionName) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.actions[actionName] = true;
        el.classList.add('active');
        setTimeout(() => el.classList.remove('active'), 140);
      });
    };

    bindTap('touchOil', 'oil');
    bindTap('touchMissile', 'missile');
    bindTap('hudOilBtn', 'oil');
    bindTap('hudMissileBtn', 'missile');
  }

  resetTouch() {
    for (const k of Object.keys(this.touch)) this.touch[k] = false;
  }

  getDriveInput() {
    const up = this.keys.has('ArrowUp') || this.keys.has('KeyW') || this.touch.gas;
    const down = this.keys.has('ArrowDown') || this.keys.has('KeyS') || this.touch.brake;
    const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA') || this.touch.left;
    const right = this.keys.has('ArrowRight') || this.keys.has('KeyD') || this.touch.right;
    const drift = this.keys.has('Space') || this.touch.drift;

    return {
      throttle: (up ? 1 : 0) - (down ? 1 : 0),
      steer: (right ? 1 : 0) - (left ? 1 : 0),
      drift,
    };
  }

  consumeAction(name) {
    if (this.actions[name]) {
      this.actions[name] = false;
      return true;
    }
    return false;
  }
}
