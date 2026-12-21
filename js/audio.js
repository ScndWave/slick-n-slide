/**
 * Procedural Web Audio API sound engine:
 * - Multi-layered 5-speed rally Mini Cooper engine (sub-bass + sawtooth growl + dynamic lowpass + gear shifts!)
 * - Continuous turbo spool whine + authentic blow-off valve "Pssshhh-stututu!"
 * - Rally exhaust backfire pops & bangs on turbo, lift-off & handbrake entries!
 * - Tire screech, Finnish two-tone police siren, weapons, explosions, chimes.
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.unlocked = false;
    this.engineSub = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.turboOsc = null;
    this.turboGain = null;
    this.screechGain = null;
    this.screechFilter = null;
    this.sirenOsc = null;
    this.sirenGain = null;
    this.sirenPhase = 0;

    // Gearbox & rally sound state
    this.lastGear = 1;
    this.wasOnThrottle = false;
    this.wasTurboActive = false;
    this.popCooldown = 0;
    this.blowOffCooldown = 0;
  }

  _makeWarmDistortionCurve(amount = 18) {
    const n = 256;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  unlock() {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.unlocked = true;
      this._setupContinuousNodes();
    } catch {
      // Audio unsupported
    }
  }

  _setupContinuousNodes() {
    if (!this.ctx || this.engineOsc) return;
    const now = this.ctx.currentTime;

    // 1. Multi-layer Rally Engine (Sub-rumble + Sawtooth Exhaust + Harmonic Snarl + Soft Drive!)
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this._makeWarmDistortionCurve(14);
    shaper.oversample = 'none';

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.setValueAtTime(280, now);
    this.engineFilter.Q.setValueAtTime(2.2, now);

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.setValueAtTime(0.0001, now);

    this.engineSub = this.ctx.createOscillator();
    this.engineSub.type = 'triangle';
    this.engineSub.frequency.setValueAtTime(36, now);
    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.85, now);

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.setValueAtTime(72, now);

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'sawtooth';
    this.engineOsc2.frequency.setValueAtTime(108, now);
    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.42, now);

    this.engineSub.connect(subGain);
    subGain.connect(this.engineFilter);
    this.engineOsc.connect(shaper);
    this.engineOsc2.connect(osc2Gain);
    osc2Gain.connect(shaper);
    shaper.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);

    this.engineSub.start();
    this.engineOsc.start();
    this.engineOsc2.start();

    // 2. Turbocharger Spool Whine (high-pitched turbine whistle under boost & hard throttle!)
    const turboFilter = this.ctx.createBiquadFilter();
    turboFilter.type = 'bandpass';
    turboFilter.frequency.setValueAtTime(3200, now);
    turboFilter.Q.setValueAtTime(2.0, now);

    this.turboGain = this.ctx.createGain();
    this.turboGain.gain.setValueAtTime(0.0001, now);

    this.turboOsc = this.ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.setValueAtTime(2200, now);
    this.turboOsc.connect(turboFilter);
    turboFilter.connect(this.turboGain);
    this.turboGain.connect(this.ctx.destination);
    this.turboOsc.start();

    // 3. Tire screech
    const bufSize = this.ctx.sampleRate * 1.5;
    const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    this.screechFilter = this.ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.setValueAtTime(1350, now);
    this.screechFilter.Q.setValueAtTime(5.2, now);

    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.setValueAtTime(0.0001, now);

    noiseSrc.connect(this.screechFilter);
    this.screechFilter.connect(this.screechGain);
    this.screechGain.connect(this.ctx.destination);
    noiseSrc.start();

    // 4. Finnish two-tone police siren!
    const sirenFilter = this.ctx.createBiquadFilter();
    sirenFilter.type = 'lowpass';
    sirenFilter.frequency.setValueAtTime(1600, now);

    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.setValueAtTime(0.0001, now);

    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.setValueAtTime(660, now);

    this.sirenOsc.connect(sirenFilter);
    sirenFilter.connect(this.sirenGain);
    this.sirenGain.connect(this.ctx.destination);
    this.sirenOsc.start();
  }

  setMuted(m) {
    this.muted = m;
    if (this.muted) this.silenceContinuous();
  }

  silenceContinuous() {
    if (!this.ctx || !this.engineGain || !this.screechGain) return;
    const now = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0.0001, now, 0.04);
    this.screechGain.gain.setTargetAtTime(0.0001, now, 0.04);
    if (this.turboGain) this.turboGain.gain.setTargetAtTime(0.0001, now, 0.05);
    if (this.sirenGain) this.sirenGain.gain.setTargetAtTime(0.0001, now, 0.05);
  }

  updateDriving(
    speedRatio,
    driftIntensity,
    active,
    sirenProximity = 0,
    dt = 0.016,
    extras = null
  ) {
    if (!this.ctx || !this.engineGain || !this.screechGain) return;
    const now = this.ctx.currentTime;
    if (this.muted || !active) {
      this.silenceContinuous();
      return;
    }

    if (this.popCooldown > 0) this.popCooldown -= dt;
    if (this.blowOffCooldown > 0) this.blowOffCooldown -= dt;

    const throttleOn = extras ? !!extras.throttleOn : speedRatio > 0.15;
    const turboOn = extras ? !!extras.turboOn : false;
    const engineLv = extras ? extras.engineLv || 0 : 0;
    const turboLv = extras ? extras.turboLv || 0 : 0;

    // Simulated 5-speed rally gearbox!
    const spd = Math.max(0, Math.min(1.35, speedRatio));
    const gearBounds = [0, 0.24, 0.46, 0.70, 0.94, 1.4];
    let gear = 1;
    for (let g = 1; g <= 5; g++) {
      if (spd >= gearBounds[g - 1]) gear = g;
    }
    const gLo = gearBounds[gear - 1];
    const gHi = gearBounds[gear];
    const gearNorm = Math.max(0, Math.min(1, (spd - gLo) / Math.max(0.15, gHi - gLo)));

    // Trigger crisp rally pop on high-throttle upshift, or turbo blow-off on throttle lift / turbo end!
    if (gear > this.lastGear && throttleOn && spd > 0.26) {
      if (turboLv >= 1 || engineLv >= 1 || turboOn) {
        this.playTurboBlowOff(0.45);
      }
      if (this.popCooldown <= 0) {
        this.playExhaustPop(0.42);
        this.popCooldown = 0.35;
      }
    }
    if ((this.wasOnThrottle && !throttleOn && spd > 0.52) || (this.wasTurboActive && !turboOn && spd > 0.4)) {
      if (this.blowOffCooldown <= 0) {
        this.playTurboBlowOff(turboOn || this.wasTurboActive ? 0.95 : 0.6);
        this.blowOffCooldown = 0.75;
      }
      if (this.popCooldown <= 0) {
        this.playExhaustPop(0.68);
        this.popCooldown = 0.55;
      }
    }
    this.lastGear = gear;
    this.wasOnThrottle = throttleOn;
    this.wasTurboActive = turboOn;

    // Rich rally RPM pitch curve (idle 46Hz -> revving up to 175Hz with distinct gear steps)
    const rpm = Math.min(1.18, 0.12 + gearNorm * 0.72 + (throttleOn ? 0.14 : 0) + (turboOn ? 0.18 : 0) + driftIntensity * 0.1);
    const toneBoost = 1 + engineLv * 0.025;
    const baseFreq = (46 + rpm * 116 + (gear - 1) * 7.5) * toneBoost;

    this.engineSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.035);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.035);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.505, now, 0.035);

    // Filter opens wide under throttle / boost for raspy rally growl!
    const cutoff = 210 + rpm * (throttleOn ? 920 : 420) + (turboOn ? 320 : 0) + engineLv * 45;
    this.engineFilter.frequency.setTargetAtTime(Math.min(1850, cutoff), now, 0.045);

    const engVol = 0.028 + rpm * (throttleOn ? 0.045 : 0.022) + (turboOn ? 0.015 : 0);
    this.engineGain.gain.setTargetAtTime(Math.min(0.1, engVol), now, 0.045);

    // Continuous Turbocharger Spool Whine!
    if (this.turboOsc && this.turboGain) {
      const spool = turboOn
        ? 1.0
        : throttleOn && spd > 0.38
        ? Math.min(0.65, (spd - 0.35) * (0.65 + turboLv * 0.12))
        : 0;
      const tFreq = 2050 + rpm * 1950 + (turboOn ? 650 : 0);
      this.turboOsc.frequency.setTargetAtTime(tFreq, now, 0.05);
      this.turboGain.gain.setTargetAtTime(spool > 0.05 ? spool * 0.024 : 0.0001, now, 0.05);
    }

    const screech = Math.max(0, Math.min(1, driftIntensity));
    this.screechFilter.frequency.setTargetAtTime(1080 + screech * 680, now, 0.04);
    this.screechGain.gain.setTargetAtTime(screech > 0.14 ? screech * 0.052 : 0.0001, now, 0.03);

    if (this.sirenGain && this.sirenOsc) {
      if (sirenProximity > 0.05) {
        this.sirenPhase += dt * 2.3;
        const hi = Math.sin(this.sirenPhase * Math.PI * 2) > 0;
        this.sirenOsc.frequency.setTargetAtTime(hi ? 880 : 660, now, 0.02);
        this.sirenGain.gain.setTargetAtTime(Math.min(0.065, sirenProximity * 0.065), now, 0.06);
      } else {
        this.sirenGain.gain.setTargetAtTime(0.0001, now, 0.08);
      }
    }
  }

  /**
   * Turbo Boost engage: rising jet-like intake whoosh + rally antilag bang!
   */
  playTurboBoost() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Rising turbine whoosh
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1600, now);
    osc.frequency.exponentialRampToValueAtTime(4200, now + 0.32);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.048, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);

    // Air intake surge noise
    const len = Math.floor(this.ctx.sampleRate * 0.35);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(1100, now);
    flt.frequency.exponentialRampToValueAtTime(3400, now + 0.32);
    flt.Q.setValueAtTime(1.8, now);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.11, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    src.connect(flt);
    flt.connect(ng);
    ng.connect(this.ctx.destination);
    src.start(now);

    // Exhaust backfire pop right on boost kick!
    this.playExhaustPop(0.85);
  }

  /**
   * Authentic Rally Turbo Blow-Off Valve "Pssshhh-stututu!" flutter!
   */
  playTurboBlowOff(intensity = 0.8) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = 0.28;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      // Classic 3-pulse flutter envelope ("tsu-tu-tu!")
      const flutter = 0.55 + 0.45 * Math.sin(t * Math.PI * 7.5);
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 1.35) * flutter;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(3600, now);
    flt.frequency.exponentialRampToValueAtTime(1650, now + dur);
    flt.Q.setValueAtTime(2.6, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.14, 0.11 * intensity), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.ctx.destination);
    src.start(now);
  }

  /**
   * Crisp Rally Exhaust Backfire / Antilag POP-BANG!
   */
  playExhaustPop(intensity = 0.75) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const pops = intensity > 0.6 ? [0, 0.085] : [0];
    pops.forEach((offset, idx) => {
      const t0 = now + offset;
      const gainScale = (idx === 0 ? 1 : 0.65) * Math.min(1, intensity);

      // Punchy low-end thump
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(175, t0);
      osc.frequency.exponentialRampToValueAtTime(42, t0 + 0.075);
      og.gain.setValueAtTime(0.16 * gainScale, t0);
      og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.08);
      osc.connect(og);
      og.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.085);

      // Sharp crackle burst
      const len = Math.floor(this.ctx.sampleRate * 0.065);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(950, t0);
      flt.Q.setValueAtTime(1.1, t0);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.17 * gainScale, t0);
      ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.065);
      src.connect(flt);
      flt.connect(ng);
      ng.connect(this.ctx.destination);
      src.start(t0);
    });
  }

  playBeep(high = false) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(high ? 880 : 440, now);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (high ? 0.34 : 0.16));
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + (high ? 0.36 : 0.18));
  }

  playPoliceAlert() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [660, 880, 660, 880].forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + idx * 0.09);
      g.gain.setValueAtTime(0.06, now + idx * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.085);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.09);
    });
  }

  playOilDrop() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.18);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playMissileLaunch() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.26);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  playExplosion() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.46);

    const len = Math.floor(this.ctx.sampleRate * 0.35);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(850, now);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.2, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    src.connect(flt);
    flt.connect(ng);
    ng.connect(this.ctx.destination);
    src.start(now);
  }

  playCollision(intensity = 0.5) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(120 + intensity * 60, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    g.gain.setValueAtTime(Math.min(0.16, 0.05 + intensity * 0.1), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playPickup() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      g.gain.setValueAtTime(0.09, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.14);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.15);
    });
  }

  playLapFanfare(isFinish = false) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = isFinish ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      g.gain.setValueAtTime(0.08, now + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.24);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.25);
    });
  }

  playSplash() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.5);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.4);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(950, now);
    flt.frequency.exponentialRampToValueAtTime(280, now + 0.45);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.ctx.destination);
    src.start(now);
  }

  playConeHit() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.08);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playCoin(comboStep = 1) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const scale = [1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0, 2349.32, 2637.02];
    const f1 = scale[Math.min(scale.length - 1, Math.max(0, comboStep - 1))];
    const f2 = f1 * 1.25;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.setValueAtTime(f2, now + 0.055);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playCashRegister() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [880, 1318.5, 1760].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      g.gain.setValueAtTime(0.09, now + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.14);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.15);
    });
  }

  playUpgrade() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [392, 523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.05);
      g.gain.setValueAtTime(0.11, now + i * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.18);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 0.19);
    });
  }
}
