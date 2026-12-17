/**
 * Unified input controller:
 * - 1P mode: WASD + Arrows + Space + Z/Q/X/E + mobile multi-touch controls.
 * - 2P Split-Screen mode (same keyboard):
 *     P1 (Left):  W A S D, Drift = Left Shift / Space, Oil = Q, Missile = E
 *     P2 (Right): Arrows,  Drift = Right Shift / Slash(-), Oil = Period(.) / Comma(,), Missile = Enter / Backslash
 * Designed so Player 2 can later be fed seamlessly by wireless iOS MultipeerConnectivity!
 */
export class InputController {
  constructor() {
    this.keys = new Set();
    this.twoPlayer = false;

    this.touch = {
      left: false,
      right: false,
      gas: false,
      brake: false,
      drift: false,
    };

    this.p1Actions = { oil: false, missile: false };
    this.p2Actions = { oil: false, missile: false };

    this.actions = {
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

  setTwoPlayer(enabled) {
    this.twoPlayer = !!enabled;
    this.p1Actions.oil = false;
    this.p1Actions.missile = false;
    this.p2Actions.oil = false;
    this.p2Actions.missile = false;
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
        if (this.twoPlayer) {
          // Player 1 weapons (left hand)
          if (code === 'KeyQ' || code === 'KeyZ') this.p1Actions.oil = true;
          if (code === 'KeyE' || code === 'KeyX') this.p1Actions.missile = true;
          // Player 2 weapons (right hand near arrows on FI/US keyboards)
          if (code === 'Period' || code === 'Comma' || code === 'KeyK') {
            this.p2Actions.oil = true;
          }
          if (code === 'Enter' || code === 'KeyL' || code === 'Semicolon') {
            this.p2Actions.missile = true;
          }
        } else {
          if (code === 'KeyZ' || code === 'KeyQ' || code === 'ShiftLeft') {
            this.p1Actions.oil = true;
          }
          if (code === 'KeyX' || code === 'KeyE' || code === 'Enter') {
            this.p1Actions.missile = true;
          }
        }

        // Global shortcuts
        if (code === 'KeyC') this.actions.zoom = true;
        if (code === 'Tab') this.actions.mapSize = true;
        if (code === 'KeyV') this.actions.toggle3d = true;
        if (code === 'Escape' || code === 'KeyP') this.actions.pause = true;
        if (code === 'KeyM') this.actions.mute = true;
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

    const bindP1Tap = (id, actionName) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.p1Actions[actionName] = true;
        el.classList.add('active');
        setTimeout(() => el.classList.remove('active'), 140);
      });
    };

    bindP1Tap('touchOil', 'oil');
    bindP1Tap('touchMissile', 'missile');
    bindP1Tap('hudOilBtn', 'oil');
    bindP1Tap('hudMissileBtn', 'missile');
  }

  resetTouch() {
    for (const k of Object.keys(this.touch)) this.touch[k] = false;
  }

  /**
   * Returns { throttle, steer, drift } for playerIndex 0 (P1) or 1 (P2).
   */
  getDriveInput(playerIndex = 0) {
    if (!this.twoPlayer) {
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

    if (playerIndex === 0) {
      // Player 1: WASD + Left Shift / Space
      const up = this.keys.has('KeyW');
      const down = this.keys.has('KeyS');
      const left = this.keys.has('KeyA');
      const right = this.keys.has('KeyD');
      const drift = this.keys.has('ShiftLeft') || this.keys.has('Space');
      return {
        throttle: (up ? 1 : 0) - (down ? 1 : 0),
        steer: (right ? 1 : 0) - (left ? 1 : 0),
        drift,
      };
    }

    // Player 2: Arrow keys + Right Shift / Slash (-)
    const up = this.keys.has('ArrowUp');
    const down = this.keys.has('ArrowDown');
    const left = this.keys.has('ArrowLeft');
    const right = this.keys.has('ArrowRight');
    const drift = this.keys.has('ShiftRight') || this.keys.has('Slash') || this.keys.has('KeyN');
    return {
      throttle: (up ? 1 : 0) - (down ? 1 : 0),
      steer: (right ? 1 : 0) - (left ? 1 : 0),
      drift,
    };
  }

  consumePlayerAction(playerIndex, name) {
    const bag = playerIndex === 1 ? this.p2Actions : this.p1Actions;
    if (bag[name]) {
      bag[name] = false;
      return true;
    }
    return false;
  }

  consumeAction(name) {
    if (this.actions[name]) {
      this.actions[name] = false;
      return true;
    }
    return false;
  }
}
