/**
 * Unified input controller:
 * - Desktop 1P: WASD / Arrows + Space + Z/Q/X/E
 * - Desktop 2P Split-Screen:
 *     P1 (Left):  W A S D, Drift = Left Shift / Space, Oil = Q, Missile = E
 *     P2 (Right): Arrows,  Drift = Right Shift / -,    Oil = . / , , Missile = Enter / Ö
 * - Mobile / iPhone Multi-Touch (Global Active-Touch Hit-Test Engine!):
 *     Recomputes ALL held buttons fresh from e.touches on every touchstart/touchmove/touchend/touchcancel
 *     with generous hitboxes & smooth thumb slide-across between ◀ and ▶ — NEVER drops or jams simultaneous
 *     steering + gas/drift/brake!
 */
export class InputController {
  constructor() {
    this.keys = new Set();
    this.twoPlayer = false;

    this.isTouchDevice =
      'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.touchVisible = this.isTouchDevice;

    // Auto-Gas ON by default for touch play (toggleable to manual gas)
    this.autoGas = this.isTouchDevice;
    // Touch steering mode: 'buttons' (separate ◀ ▶) | 'slide' (smooth analog thumb slide)
    this.steerMode = 'buttons';

    this.touch = {
      left: false,
      right: false,
      steerAnalog: 0,
      gas: false,
      brake: false,
      drift: false,
    };
    this._mouseHoldProp = null;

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

  setAutoGas(enabled) {
    this.autoGas = !!enabled;
    this._syncAutoGasUI();
  }

  setSteerMode(mode) {
    this.steerMode = mode === 'slide' ? 'slide' : 'buttons';
    this.touch.left = false;
    this.touch.right = false;
    this.touch.steerAnalog = 0;
    const btnWrap = document.getElementById('touchSteerButtons');
    const slidePad = document.getElementById('touchSlidePad');
    btnWrap?.classList.toggle('hidden', this.steerMode !== 'buttons');
    slidePad?.classList.toggle('hidden', this.steerMode !== 'slide');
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
    if (this.autoGas) {
      this.touch.gas = false;
      gasBtn?.classList.remove('active');
    }
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      // Ignore keyboard driving while typing in an input/textarea (e.g., multiplayer room code or name)
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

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

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.keys.clear();
        this.resetTouch();
      }
    });
  }

  _bindTouchControls() {
    this._syncAutoGasUI();

    const container = document.getElementById('touchControls');
    const leftBtn = document.getElementById('touchLeft');
    const rightBtn = document.getElementById('touchRight');
    const slidePad = document.getElementById('touchSlidePad');
    const slideThumb = document.getElementById('touchSlideThumb');
    const gasBtn = document.getElementById('touchGas');
    const driftBtn = document.getElementById('touchDrift');
    const brakeBtn = document.getElementById('touchBrake');
    const oilBtn = document.getElementById('touchOil');
    const missileBtn = document.getElementById('touchMissile');
    const autoGasBtn = document.getElementById('touchAutoGas');

    // Prevent iOS Safari 2-finger gesture/pinch from cancelling active multi-touch controls!
    const blockGesture = (e) => {
      if (this.touchVisible) e.preventDefault();
    };
    document.addEventListener('gesturestart', blockGesture, { passive: false });
    document.addEventListener('gesturechange', blockGesture, { passive: false });
    document.addEventListener('gestureend', blockGesture, { passive: false });

    const holdButtons = [
      { el: leftBtn, prop: 'left', pad: 16 },
      { el: rightBtn, prop: 'right', pad: 16 },
      { el: gasBtn, prop: 'gas', pad: 14 },
      { el: driftBtn, prop: 'drift', pad: 14 },
      { el: brakeBtn, prop: 'brake', pad: 14 },
    ];

    const isVisible = (el) => el && !el.classList.contains('hidden') && el.offsetWidth > 0;

    // Unified Multi-Touch Evaluator: recomputes ALL held controls fresh from e.touches!
    const evaluateTouches = (touchList) => {
      const next = { left: false, right: false, steerAnalog: 0, gas: false, brake: false, drift: false };

      if (this._mouseHoldProp && next[this._mouseHoldProp] !== undefined) {
        next[this._mouseHoldProp] = true;
      }

      const lRect = isVisible(leftBtn) ? leftBtn.getBoundingClientRect() : null;
      const rRect = isVisible(rightBtn) ? rightBtn.getBoundingClientRect() : null;
      const sRect = this.steerMode === 'slide' && isVisible(slidePad) ? slidePad.getBoundingClientRect() : null;

      for (let i = 0; i < touchList.length; i++) {
        const t = touchList[i];
        const x = t.clientX;
        const y = t.clientY;

        // 1a. Analog Slide Steering Pad (when steerMode === 'slide')
        if (sRect) {
          const pad = 22;
          if (
            x >= sRect.left - pad &&
            x <= sRect.right + pad &&
            y >= sRect.top - pad &&
            y <= sRect.bottom + pad
          ) {
            const cx = (sRect.left + sRect.right) * 0.5;
            const halfW = Math.max(24, sRect.width * 0.44);
            const raw = (x - cx) / halfW;
            next.steerAnalog = Math.max(-1, Math.min(1, Math.abs(raw) < 0.08 ? 0 : raw));
            continue;
          }
        }

        // 1b. Left steering pair (◀ / ▶) — supports crisp tapping AND sliding thumb across the gap!
        if (lRect && rRect) {
          const pad = 18;
          if (
            x >= lRect.left - pad &&
            x <= rRect.right + pad &&
            y >= Math.min(lRect.top, rRect.top) - pad &&
            y <= Math.max(lRect.bottom, rRect.bottom) + pad
          ) {
            const splitX = (lRect.right + rRect.left) * 0.5;
            if (x < splitX) next.left = true;
            else next.right = true;
            continue;
          }
        }

        // 2. Right-side pedals (JARRU / SLADI / KAASU) — generous hitboxes, pick nearest if overlapping!
        let bestProp = null;
        let bestDist = Infinity;
        for (let b = 2; b < holdButtons.length; b++) {
          const hb = holdButtons[b];
          if (!isVisible(hb.el)) continue;
          const rect = hb.el.getBoundingClientRect();
          if (
            x >= rect.left - hb.pad &&
            x <= rect.right + hb.pad &&
            y >= rect.top - hb.pad &&
            y <= rect.bottom + hb.pad
          ) {
            const cx = (rect.left + rect.right) * 0.5;
            const cy = (rect.top + rect.bottom) * 0.5;
            const d = Math.hypot(x - cx, y - cy);
            if (d < bestDist) {
              bestDist = d;
              bestProp = hb.prop;
            }
          }
        }
        if (bestProp) next[bestProp] = true;
      }

      this.touch.steerAnalog = next.steerAnalog;
      if (slideThumb && slidePad) {
        slidePad.classList.toggle('active', Math.abs(next.steerAnalog) > 0.05);
        slideThumb.style.transform = `translateX(${Math.round(next.steerAnalog * 42)}px)`;
      }

      for (const hb of holdButtons) {
        this.touch[hb.prop] = next[hb.prop];
        if (hb.el) hb.el.classList.toggle('active', next[hb.prop]);
      }
    };

    // Debounced auto-gas toggle works immediately even while holding steering with the other thumb!
    let lastAutoToggle = 0;
    const handleAutoToggle = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const now = performance.now();
      if (now - lastAutoToggle < 240) return;
      lastAutoToggle = now;
      this.toggleAutoGas();
    };
    if (autoGasBtn) {
      autoGasBtn.addEventListener('touchstart', handleAutoToggle, { passive: false });
      autoGasBtn.addEventListener('click', handleAutoToggle);
    }

    // Bind unified multi-touch listeners on touchControls + global touchend/touchcancel safety net!
    if (container) {
      const onTouchUpdate = (e) => {
        if (!this.touchVisible || container.classList.contains('hidden')) return;
        // Let auto-gas pill handle its own tap without blocking simultaneous fingers
        if (e.target !== autoGasBtn) {
          e.preventDefault();
        }
        evaluateTouches(e.touches);
      };
      container.addEventListener('touchstart', onTouchUpdate, { passive: false });
      container.addEventListener('touchmove', onTouchUpdate, { passive: false });
      container.addEventListener('touchend', onTouchUpdate, { passive: false });
      container.addEventListener('touchcancel', onTouchUpdate, { passive: false });
    }

    // Global safety net: if a finger started on a button, drifted onto the canvas, and lifted -> ALWAYS sync!
    const onGlobalTouchSync = (e) => {
      if (!this.touchVisible || !container || container.classList.contains('hidden')) return;
      evaluateTouches(e.touches);
    };
    window.addEventListener('touchend', onGlobalTouchSync, { passive: true });
    window.addEventListener('touchcancel', onGlobalTouchSync, { passive: true });
    window.addEventListener('touchmove', onGlobalTouchSync, { passive: true });

    // Desktop mouse fallback for testing touch buttons in browser
    for (const hb of holdButtons) {
      if (!hb.el) continue;
      hb.el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        this._mouseHoldProp = hb.prop;
        evaluateTouches([]);
      });
    }
    window.addEventListener('mouseup', () => {
      if (this._mouseHoldProp) {
        this._mouseHoldProp = null;
        evaluateTouches([]);
      }
    });

    const bindWeaponTap = (el, actionName) => {
      if (!el) return;
      let lastFire = 0;
      const fire = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const now = performance.now();
        if (now - lastFire < 140) return;
        lastFire = now;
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
    this._mouseHoldProp = null;
    this.touch.left = false;
    this.touch.right = false;
    this.touch.steerAnalog = 0;
    this.touch.gas = false;
    this.touch.brake = false;
    this.touch.drift = false;
    for (const id of ['touchLeft', 'touchRight', 'touchGas', 'touchDrift', 'touchBrake', 'touchSlidePad']) {
      document.getElementById(id)?.classList.remove('active');
    }
    const thumb = document.getElementById('touchSlideThumb');
    if (thumb) thumb.style.transform = 'translateX(0px)';
  }

  getDriveInput(playerIndex = 0) {
    if (!this.twoPlayer) {
      const kbUp = this.keys.has('ArrowUp') || this.keys.has('KeyW');
      const kbDown = this.keys.has('ArrowDown') || this.keys.has('KeyS');
      const kbLeft = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
      const kbRight = this.keys.has('ArrowRight') || this.keys.has('KeyD');
      const kbDrift = this.keys.has('Space');

      const autoThrottle =
        this.touchVisible && this.autoGas && !this.touch.brake && !kbDown ? 1 : 0;

      const up = kbUp || this.touch.gas || autoThrottle > 0;
      const down = kbDown || this.touch.brake;
      const left = kbLeft || this.touch.left;
      const right = kbRight || this.touch.right;
      const drift = kbDrift || this.touch.drift;
      const digitalSteer = (right ? 1 : 0) - (left ? 1 : 0);
      const steer =
        digitalSteer !== 0
          ? digitalSteer
          : this.steerMode === 'slide'
          ? this.touch.steerAnalog
          : 0;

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
    const bag = playerIndex === 0 ? this.p1Actions : this.p2Actions;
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
