import { CONFIG } from './config.js';

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class Car {
  constructor(opts) {
    this.id = opts.id;
    this.name = opts.name || 'Pelaaja';
    this.role = opts.role || 'player'; // 'player' | 'ai' | 'traffic' | 'police'
    this.color =
      this.role === 'police'
        ? CONFIG.POLICE_COLOR
        : opts.color || CONFIG.CAR_COLORS[0];

    this.x = opts.x || 0;
    this.y = opts.y || 0;
    this.angle = opts.angle || 0;
    this.angVel = 0;

    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.forwardSpeed = 0;
    this.lateralSpeed = 0;
    this.slipAngle = 0;
    this.driftAmount = 0;

    this.driftHoldTimer = 0;
    this.wasDrifting = false;
    this.driftDuration = 0;

    this.input = { throttle: 0, steer: 0, drift: false };

    // Weapons & status
    this.oilCount = this.role === 'traffic' || this.role === 'police' ? 0 : CONFIG.INITIAL_OIL;
    this.missileCount = this.role === 'traffic' || this.role === 'police' ? 0 : CONFIG.INITIAL_MISSILES;
    this.oilCooldown = 0;
    this.missileCooldown = 0;
    this.turboTimer = 0;
    this.spinoutTimer = 0;
    this.spinoutDir = 1;
    this.oilSlipTimer = 0;
    this.oilImmunityTimer = 0;

    // Surface & road rules state
    this.onRoad = true;
    this.onBridge = false;
    this.streetName = 'Joensuu';
    this.speedLimit = 50;

    // Police siren state
    this.sirenActive = false;
    this.sirenClock = Math.random() * 10;

    // Race progress
    this.lap = 1;
    this.nextCheckpoint = 1;
    this.totalProgress = 0;
    this.finished = false;
    this.finishTime = 0;
    this.lapStartTime = 0;
    this.bestLapTime = Infinity;

    // Drift combo scoring
    this.driftComboScore = 0;
    this.driftComboTimer = 0;
    this.totalDriftScore = 0;
    this.bestDriftCombo = 0;

    this.prevRearLeft = null;
    this.prevRearRight = null;

    // AI / traffic / police metadata
    this.skill = opts.skill || 0.9;
    this.aiSpeedFactor = 1.0;
    this.aiWaypointIdx = 0;
    this.aiStuckTimer = 0;
    this.aiReverseTimer = 0;
    this.trafficEdge = null;
    this.trafficForward = true;
    this.trafficPtIdx = 1;
    this.trafficTargetSpeed = 12 + Math.random() * 6;
  }

  getRearWheels() {
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    const back = -CONFIG.CAR_LENGTH * 0.34;
    const halfW = CONFIG.CAR_WIDTH * 0.42;
    return {
      left: {
        x: this.x + cos * back - sin * halfW,
        y: this.y + sin * back + cos * halfW,
      },
      right: {
        x: this.x + cos * back + sin * halfW,
        y: this.y + sin * back - cos * halfW,
      },
    };
  }

  triggerOilSlip(dir = null) {
    if (this.oilSlipTimer > 0.15 || this.spinoutTimer > 0.15) return;
    const kickDir = dir || (this.lateralSpeed >= 0 ? 1 : -1);
    this.oilSlipTimer = CONFIG.OIL_SLIP_DURATION;
    this.angVel = kickDir * 5.2;
    const perpX = -Math.sin(this.angle) * kickDir;
    const perpY = Math.cos(this.angle) * kickDir;
    this.vx += perpX * 6.0;
    this.vy += perpY * 6.0;
  }

  triggerSpinout(duration = CONFIG.SPINOUT_MISSILE_DURATION, dir = null) {
    if (this.spinoutTimer > 0.2) return;
    this.spinoutTimer = duration;
    this.spinoutDir = dir || (Math.random() < 0.5 ? 1 : -1);
    this.angVel = this.spinoutDir * 8.0;
    this.driftComboScore = 0;
    this.driftComboTimer = 0;
  }

  triggerTurbo(duration = CONFIG.TURBO_DURATION) {
    this.turboTimer = Math.max(this.turboTimer, duration);
  }

  update(dt, world, particles) {
    if (this.oilCooldown > 0) this.oilCooldown -= dt;
    if (this.missileCooldown > 0) this.missileCooldown -= dt;
    if (this.oilImmunityTimer > 0) this.oilImmunityTimer -= dt;
    if (this.turboTimer > 0) this.turboTimer -= dt;
    if (this.oilSlipTimer > 0) this.oilSlipTimer = Math.max(0, this.oilSlipTimer - dt);
    if (this.role === 'police') this.sirenClock += dt * 9.5;

    const surf = world.sampleRoad(this.x, this.y);
    this.onRoad = surf.onRoad;
    this.onBridge = surf.onBridge;
    if (surf.streetName) this.streetName = surf.streetName;
    if (surf.speedLimit) this.speedLimit = surf.speedLimit;

    const isSpinning = this.spinoutTimer > 0;
    const isOilSlip = this.oilSlipTimer > 0;

    if (isSpinning) {
      this.spinoutTimer = Math.max(0, this.spinoutTimer - dt);
      this.angVel *= Math.max(0, 1 - 2.6 * dt);
      this.angle += this.angVel * dt;
      this.vx *= Math.max(0, 1 - 1.5 * dt);
      this.vy *= Math.max(0, 1 - 1.5 * dt);
    } else {
      const { throttle, steer, drift } = this.input;
      const isTraffic = this.role === 'traffic';
      const isPolice = this.role === 'police';
      const maxSpd = isTraffic
        ? this.trafficTargetSpeed
        : isPolice
        ? (this.sirenActive ? CONFIG.MAX_SPEED * this.aiSpeedFactor : 15)
        : this.turboTimer > 0
        ? CONFIG.TURBO_MAX_SPEED
        : CONFIG.MAX_SPEED * (this.role === 'ai' ? this.aiSpeedFactor : 1.0);

      const cos0 = Math.cos(this.angle);
      const sin0 = Math.sin(this.angle);
      let vFwd = this.vx * cos0 + this.vy * sin0;
      let vLat = -this.vx * sin0 + this.vy * cos0;
      const speedNow = Math.hypot(this.vx, this.vy);

      const absSlip = Math.abs(vLat);
      if (drift && speedNow > 10) {
        this.driftHoldTimer = CONFIG.DRIFT_HOLD_TIME;
      } else if (this.driftHoldTimer > 0) {
        if (throttle > 0.2 && absSlip > 4.0 && speedNow > 13) {
          this.driftHoldTimer = Math.max(this.driftHoldTimer - dt * 0.42, 0.22);
        } else {
          this.driftHoldTimer = Math.max(0, this.driftHoldTimer - dt);
        }
      }

      const activeDrift =
        !isTraffic && (drift || this.driftHoldTimer > 0 || (absSlip > 6.4 && speedNow > 16));

      const speedFactor = Math.min(1, speedNow / 7.5);
      const reverseSign = vFwd >= -0.8 ? 1 : -1;
      const maxSteerRate = activeDrift ? CONFIG.DRIFT_STEER_RATE : CONFIG.STEER_RATE;

      let velSlip = 0;
      if (speedNow > 4) {
        const velAngle = Math.atan2(this.vy, this.vx);
        velSlip = angleDiff(this.angle, velAngle);
      }

      if (isOilSlip) {
        const playerCorrection = steer * 4.2 * dt;
        this.angVel = this.angVel * Math.max(0, 1 - 3.6 * dt) + playerCorrection;
        this.angle += this.angVel * dt;
      } else {
        let targetAngVel = steer * maxSteerRate * speedFactor * reverseSign;
        const alignStrength = drift ? 0.55 : activeDrift ? 1.35 : CONFIG.ALIGN_TORQUE;
        const clampedSlip = Math.max(-1.05, Math.min(1.05, velSlip));
        const alignPull = clampedSlip * alignStrength * speedFactor;

        if (activeDrift && Math.abs(velSlip) > 0.85 && Math.sign(steer) === -Math.sign(velSlip)) {
          targetAngVel *= 0.35;
        }

        const desiredAngVel = targetAngVel + alignPull;
        const blend = Math.min(1, CONFIG.ANG_ACCEL * dt);
        this.angVel += (desiredAngVel - this.angVel) * blend;
        this.angle += this.angVel * dt;
      }

      const cos = Math.cos(this.angle);
      const sin = Math.sin(this.angle);
      vFwd = this.vx * cos + this.vy * sin;
      vLat = -this.vx * sin + this.vy * cos;

      const accel = isTraffic
        ? 18
        : isPolice
        ? (this.sirenActive ? CONFIG.ACCEL * 1.1 : 18)
        : CONFIG.ACCEL *
          (this.turboTimer > 0 ? 1.52 : activeDrift ? CONFIG.DRIFT_THRUST_BOOST : 1.0);

      if (throttle > 0) {
        if (vFwd < -1) vFwd += CONFIG.BRAKE_DECEL * dt;
        else vFwd += throttle * accel * dt;
      } else if (throttle < 0) {
        if (vFwd > 1) vFwd -= CONFIG.BRAKE_DECEL * dt;
        else vFwd += throttle * (accel * 0.65) * dt;
      }

      if (this.turboTimer > 0 && !isTraffic) {
        vFwd += 20 * dt;
      }

      const baseDrag = this.onRoad ? CONFIG.COAST_DRAG : CONFIG.OFFROAD_DRAG;
      const driftDrag = drift && throttle <= 0 ? 0.85 : drift ? CONFIG.DRIFT_SPEED_KEEP : 0;
      vFwd *= Math.max(0, 1 - (baseDrag + driftDrag) * dt);

      if (vFwd > maxSpd) {
        vFwd += (maxSpd - vFwd) * Math.min(1, 5 * dt);
      } else if (vFwd < -CONFIG.REVERSE_MAX_SPEED) {
        vFwd = -CONFIG.REVERSE_MAX_SPEED;
      }

      let latGrip = CONFIG.GRIP_LATERAL;
      if (isOilSlip) {
        latGrip = 0.75;
      } else if (drift && speedNow > 8) {
        latGrip = CONFIG.DRIFT_ENTRY_LATERAL;
      } else if (activeDrift) {
        latGrip = CONFIG.DRIFT_LATERAL;
      } else if (Math.abs(steer) > 0.6 && speedNow > 24 && !isTraffic) {
        latGrip = CONFIG.GRIP_LATERAL * 0.5;
      }
      if (!this.onRoad) latGrip *= 0.62;

      vLat *= Math.max(0, 1 - latGrip * dt);

      this.vx = vFwd * cos - vLat * sin;
      this.vy = vFwd * sin + vLat * cos;

      if (activeDrift && Math.abs(vLat) > 4.5 && speedNow > 14) {
        this.wasDrifting = true;
        this.driftDuration += dt;
      } else {
        if (this.wasDrifting && this.driftDuration > 1.1 && this.role === 'player' && !isOilSlip) {
          this.triggerTurbo(Math.min(0.8, 0.32 + this.driftDuration * 0.14));
        }
        this.wasDrifting = false;
        this.driftDuration = 0;
      }
    }

    const fCos = Math.cos(this.angle);
    const fSin = Math.sin(this.angle);
    this.forwardSpeed = this.vx * fCos + this.vy * fSin;
    this.lateralSpeed = -this.vx * fSin + this.vy * fCos;
    this.speed = Math.hypot(this.vx, this.vy);
    this.slipAngle = this.speed > 2 ? Math.atan2(this.lateralSpeed, Math.abs(this.forwardSpeed) + 0.1) : 0;

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    const slip = Math.abs(this.lateralSpeed);
    this.driftAmount =
      this.speed > 7 ? Math.min(1, Math.max(0, (slip - 2.6) / 11.0)) : 0;
    if ((isSpinning || isOilSlip) && this.speed > 5) this.driftAmount = Math.max(this.driftAmount, 0.9);

    if (this.role === 'player') {
      if (this.driftAmount > 0.22 && !isSpinning && !isOilSlip && this.speed > 11) {
        const pts = Math.round(this.driftAmount * this.speed * 5.0 * dt);
        this.driftComboScore += pts;
        this.driftComboTimer = 1.25;
      } else if (this.driftComboTimer > 0) {
        this.driftComboTimer -= dt;
        if (this.driftComboTimer <= 0 && this.driftComboScore > 0) {
          this.totalDriftScore += this.driftComboScore;
          if (this.driftComboScore > this.bestDriftCombo) {
            this.bestDriftCombo = this.driftComboScore;
          }
          this.driftComboScore = 0;
        }
      }
    }

    const wheels = this.getRearWheels();
    if (this.driftAmount > 0.2 && this.prevRearLeft && this.prevRearRight) {
      const dist = Math.hypot(
        wheels.left.x - this.prevRearLeft.x,
        wheels.left.y - this.prevRearLeft.y
      );
      if (dist > 0.22 && dist < 8) {
        const skidColor = isOilSlip ? '#05070a' : this.onRoad ? '#0b0e13' : '#2a2216';
        const alpha = 0.22 + this.driftAmount * 0.44;
        particles.addSkid(this.prevRearLeft.x, this.prevRearLeft.y, wheels.left.x, wheels.left.y, alpha, skidColor);
        particles.addSkid(this.prevRearRight.x, this.prevRearRight.y, wheels.right.x, wheels.right.y, alpha, skidColor);
      }
      if (Math.random() < this.driftAmount * 0.72) {
        const w = Math.random() < 0.5 ? wheels.left : wheels.right;
        particles.spawnSmoke(
          w.x,
          w.y,
          -this.vx * 0.14,
          -this.vy * 0.14,
          0.65 + this.driftAmount * 0.65,
          this.onRoad ? 'rgba(226, 232, 240, 0.48)' : 'rgba(130, 110, 75, 0.45)'
        );
      }
    }

    if (this.turboTimer > 0 && Math.random() < 0.85) {
      const bx = this.x - fCos * (CONFIG.CAR_LENGTH * 0.52);
      const by = this.y - fSin * (CONFIG.CAR_LENGTH * 0.52);
      particles.spawnFlame(bx, by, -this.vx * 0.25, -this.vy * 0.25);
    }

    this.prevRearLeft = wheels.left;
    this.prevRearRight = wheels.right;
  }

  draw(ctx) {
    const L = CONFIG.CAR_LENGTH;
    const W = CONFIG.CAR_WIDTH;
    const isPolice = this.role === 'police';

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    // Drop shadow
    ctx.save();
    ctx.translate(0.55, 0.72);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    this._roundRect(ctx, -L * 0.5, -W * 0.5, L, W, 0.58);
    ctx.fill();
    ctx.restore();

    // Tires (front wheels visibly steer!)
    ctx.fillStyle = '#0f172a';
    const steerVis = this.input.steer * 0.38;
    for (const wy of [-W * 0.48, W * 0.48]) {
      ctx.save();
      ctx.translate(L * 0.28, wy);
      ctx.rotate(steerVis);
      ctx.fillRect(-0.46, -0.17, 0.92, 0.34);
      ctx.restore();
    }
    ctx.fillRect(-L * 0.38, -W * 0.55, 0.96, 0.32);
    ctx.fillRect(-L * 0.38, W * 0.23, 0.96, 0.32);

    // Chassis
    ctx.fillStyle = this.color.body;
    this._roundRect(ctx, -L * 0.5, -W * 0.5, L, W, 0.6);
    ctx.fill();
    ctx.strokeStyle = this.color.dark;
    ctx.lineWidth = 0.2;
    ctx.stroke();

    if (isPolice) {
      // Authentic Finnish POLIISI livery: blue hood/trunk stripes + side bands!
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(-L * 0.48, -W * 0.48, L * 0.25, W * 0.96);
      ctx.fillRect(L * 0.22, -W * 0.48, L * 0.26, W * 0.96);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-L * 0.24, -W * 0.48, L * 0.48, W * 0.96);
      // Blue side pinstripe
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(-L * 0.45, -W * 0.48, L * 0.9, 0.22);
      ctx.fillRect(-L * 0.45, W * 0.48 - 0.22, L * 0.9, 0.22);
    } else if (this.role !== 'traffic') {
      ctx.fillStyle = this.color.stripe;
      ctx.fillRect(-L * 0.48, -W * 0.12, L * 0.96, W * 0.24);
    }

    // Cabin / roof
    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    this._roundRect(ctx, -L * 0.25, -W * 0.38, L * 0.52, W * 0.76, 0.3);
    ctx.fill();

    ctx.fillStyle = isPolice ? '#f8fafc' : this.color.body;
    this._roundRect(ctx, -L * 0.16, -W * 0.3, L * 0.28, W * 0.6, 0.2);
    ctx.fill();

    // Police lightbar on roof + flashing blue/red glow!
    if (isPolice) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-0.22, -W * 0.34, 0.44, W * 0.68);
      const flashBlue = Math.sin(this.sirenClock) > 0;
      const blueAlpha = this.sirenActive ? (flashBlue ? 1 : 0.3) : 0.45;
      const redAlpha = this.sirenActive ? (!flashBlue ? 1 : 0.3) : 0.35;

      ctx.fillStyle = `rgba(56, 189, 248, ${blueAlpha})`;
      ctx.fillRect(-0.18, -W * 0.32, 0.36, W * 0.3);
      ctx.fillStyle = `rgba(239, 68, 68, ${redAlpha})`;
      ctx.fillRect(-0.18, 0.02, 0.36, W * 0.3);

      if (this.sirenActive) {
        const glowColor = flashBlue ? 'rgba(37, 99, 235, 0.45)' : 'rgba(239, 68, 68, 0.45)';
        const grad = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 10.5);
        grad.addColorStop(0, glowColor);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Windshield reflection
    ctx.fillStyle = 'rgba(148, 210, 255, 0.44)';
    ctx.fillRect(L * 0.11, -W * 0.32, L * 0.12, W * 0.64);

    // Headlights
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(L * 0.44, -W * 0.38, 0.25, 0.44);
    ctx.fillRect(L * 0.44, W * 0.38 - 0.44, 0.25, 0.44);

    // Brake lights
    const braking = this.input.throttle < 0 || this.input.drift;
    ctx.fillStyle = braking ? '#ff2d20' : '#7f1d1d';
    ctx.fillRect(-L * 0.5, -W * 0.38, 0.18, 0.42);
    ctx.fillRect(-L * 0.5, W * 0.38 - 0.42, 0.18, 0.42);

    // Headlight beams
    ctx.fillStyle = 'rgba(254, 249, 195, 0.08)';
    ctx.beginPath();
    ctx.moveTo(L * 0.5, -W * 0.35);
    ctx.lineTo(L * 0.5 + 9.0, -W * 1.4);
    ctx.lineTo(L * 0.5 + 9.0, W * 1.4);
    ctx.lineTo(L * 0.5, W * 0.35);
    ctx.closePath();
    ctx.fill();

    if (this.turboTimer > 0) {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.75)';
      ctx.lineWidth = 0.26;
      this._roundRect(ctx, -L * 0.56, -W * 0.56, L * 1.12, W * 1.12, 0.75);
      ctx.stroke();
    }

    ctx.restore();

    if (this.spinoutTimer > 0 || this.oilSlipTimer > 0) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.strokeStyle = this.spinoutTimer > 0 ? '#ff4d4d' : '#a855f7';
      ctx.lineWidth = 0.25;
      ctx.beginPath();
      ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
