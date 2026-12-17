/**
 * Unified input controller:
 * - Desktop 1P: WASD / Arrows + Space + Z/Q/X/E
 * - Desktop 2P Split-Screen:
 *     P1 (Left):  W A S D, Drift = Left Shift / Space, Oil = Q, Missile = E
 *     P2 (Right): Arrows,  Drift = Right Shift / -,    Oil = . / , , Missile = Enter / Ö
 * - Mobile / iPhone Multi-Touch (native Touch Events, zero dropped touches!):
 *     - Auto-Gas ON by default on touch screens (toggleable) so right thumb focuses cleanly on SLADI & JARRU!
 *     - Left steering pad supports BOTH tapping left/right AND smooth thumb-slide analog steering!
 */
export class InputController {
  constructor() {
    this.keys = new Set();
    this.twoPlayer = false;

    this.isTouchDevice =
      'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.touchVisible = this.isTouchDevice;

    // Auto-Gas ON by default for touch play (makes 1-thumb drifting on iPhone effortless!)
    this.autoGas = this.isTouchDevice;

    this.touch = {
      steerValue: 0, // smooth -1..1 from left steer pad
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

  toggleAutoGas() {
    this.autoGas = !this.autoGas;
    this._syncAutoGasUI();
    return this.autoGas;
  }

  _syncAutoGasUI() {
    const autoBtn = document.getElementById('touchAutoGas');
    const gasBtn = document.getElementById('touchGas');
    if (autoBtn) {
      autoBtn.classList.toggle('active-auto', this.autoGas);
      autoBtn.textContent = this.autoGas ? 'AUTO KAASU: ON' : 'MANUAALI KAASU';
    }
    if (gasBtn) {
      gasBtn.classList.toggle('hidden', this.autoGas);
    }
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)
      ) {
        e.preventDefault();
      }
      if (!this.keys.has(code)) {
        if (this.twoPlayer) {
          if (code === 'KeyQ' || code === 'KeyZ') this.p1Actions.oil = true;
          if (code === 'KeyE' || code === 'KeyX') this.p1Actions.missile = true;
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
    this._syncAutoGasUI();

    const steerPad = document.getElementById('touchSteerPad');
    const steerKnob = document.getElementById('touchSteerKnob');
    const gasBtn = document.getElementById('touchGas');
    const driftBtn = document.getElementById('touchDrift');
    const brakeBtn = document.getElementById('touchBrake');
    const oilBtn = document.getElementById('touchOil');
    const missileBtn = document.getElementById('touchMissile');
    const autoGasBtn = document.getElementById('touchAutoGas');

    if (autoGasBtn) {
      autoGasBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.toggleAutoGas();
      });
    }

    // Smooth Analog Left-Thumb Steering Pad (supports both tap-left/right AND sliding!)
    let steerTouchId = null;
    const updateSteerFromX = (clientX) => {
      if (!steerPad) return;
      const rect = steerPad.getBoundingClientRect();
      const center = rect.left + rect.width * 0.5;
      const half = Math.max(20, rect.width * 0.42);
      let norm = (clientX - center) / half;
      norm = Math.max(-1, Math.min(1, norm));
      // Small deadzone in exact center
      if (Math.abs(norm) < 0.08) norm = 0;
      this.touch.steerValue = norm;
      if (steerKnob) {
        steerKnob.style.transform = `translateX(${Math.round(norm * 38)}px)`;
      }
      steerPad.classList.toggle('active-left', norm < -0.15);
      steerPad.classList.toggle('active-right', norm > 0.15);
    };

    const resetSteer = () => {
      steerTouchId = null;
      this.touch.steerValue = 0;
      if (steerKnob) steerKnob.style.transform = 'translateX(0px)';
      if (steerPad) {
        steerPad.classList.remove('active-left', 'active-right');
      }
    };

    if (steerPad) {
      // Native Touch Events for rock-solid iOS Safari multi-touch
      steerPad.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          const t = e.changedTouches[0];
          steerTouchId = t.identifier;
          updateSteerFromX(t.clientX);
        },
        { passive: false }
      );
      steerPad.addEventListener(
        'touchmove',
        (e) => {
          e.preventDefault();
          for (let i = 0; i < e.touches.length; i++) {
            const t = e.touches[i];
            if (t.identifier === steerTouchId) {
              updateSteerFromX(t.clientX);
              break;
            }
          }
        },
        { passive: false }
      );
      const endSteer = (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === steerTouchId) {
            resetSteer();
            break;
          }
        }
      };
      steerPad.addEventListener('touchend', endSteer, { passive: false });
      steerPad.addEventListener('touchcancel', endSteer, { passive: false });

      // Mouse fallback for desktop testing of touch UI
      let mouseSteering = false;
      steerPad.addEventListener('mousedown', (e) => {
        mouseSteering = true;
        updateSteerFromX(e.clientX);
      });
      window.addEventListener('mousemove', (e) => {
        if (mouseSteering) updateSteerFromX(e.clientX);
      });
      window.addEventListener('mouseup', () => {
        if (mouseSteering) {
          mouseSteering = false;
          resetSteer();
        }
      });
    }

    // Rock-solid multi-touch hold buttons (evaluated directly from active touches!)
    const bindHoldBtn = (el, prop) => {
      if (!el) return;
      const activeIds = new Set();
      const sync = () => {
        const on = activeIds.size > 0;
        this.touch[prop] = on;
        el.classList.toggle('active', on);
      };
      el.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          for (let i = 0; i < e.changedTouches.length; i++) {
            activeIds.add(e.changedTouches[i].identifier);
          }
          sync();
        },
        { passive: false }
      );
      const onEnd = (e) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          activeIds.delete(e.changedTouches[i].identifier);
        }
        sync();
      };
      el.addEventListener('touchend', onEnd, { passive: false });
      el.addEventListener('touchcancel', onEnd, { passive: false });

      // Mouse fallback for desktop testing
      el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        activeIds.add('mouse');
        sync();
      });
      window.addEventListener('mouseup', () => {
        if (activeIds.has('mouse')) {
          activeIds.delete('mouse');
          sync();
        }
      });
    };

    bindHoldBtn(gasBtn, 'gas');
    bindHoldBtn(driftBtn, 'drift');
    bindHoldBtn(brakeBtn, 'brake');

    const bindWeaponTap = (el, actionName) => {
      if (!el) return;
      const fire = (e) => {
        e.preventDefault();
        this.p1Actions[actionName] = true;
        el.classList.add('active');
        setTimeout(() => el.classList.remove('active'), 140);
      };
      el.addEventListener('touchstart', fire, { passive: false });
      el.addEventListener('mousedown', fire);
    };

    bindWeaponTap(oilBtn, 'oil');
    bindWeaponTap(missileBtn, 'missile');
    bindWeaponTap(document.getElementById('hudOilBtn'), 'oil');
    bindWeaponTap(document.getElementById('hudMissileBtn'), 'missile');
  }

  resetTouch() {
    this.touch.steerValue = 0;
    this.touch.gas = false;
    this.touch.brake = false;
    this.touch.drift = false;
  }

  getDriveInput(playerIndex = 0) {
    if (!this.twoPlayer) {
      const kbUp = this.keys.has('ArrowUp') || this.keys.has('KeyW');
      const kbDown = this.keys.has('ArrowDown') || this.keys.has('KeyS');
      const kbLeft = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
      const kbRight = this.keys.has('ArrowRight') || this.keys.has('KeyD');
      const kbDrift = this.keys.has('Space');

      // When touch controls are visible & Auto-Gas is ON, car accelerates automatically unless braking!
      const autoThrottle =
        this.touchVisible && this.autoGas && !this.touch.brake && !kbDown ? 1 : 0;

      const up = kbUp || this.touch.gas || autoThrottle > 0;
      const down = kbDown || this.touch.brake;
      const kbSteer = (kbRight ? 1 : 0) - (kbLeft ? 1 : 0);
      const steer = kbSteer !== 0 ? kbSteer : this.touch.steerValue;
      const drift = kbDrift || this.touch.drift;

      return {
        throttle: down ? -1 : up ? 1 : 0,
        steer,
        drift,
      };
    }

    if (playerIndex === 0) {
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
