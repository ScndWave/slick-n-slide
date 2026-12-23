import { CONFIG } from './config.js';
import { isInsidePilkkoLot } from './stunt.js';
import { isInsideAirportTarmac } from './landmarks3d.js';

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
    this.bodyType = opts.bodyType || (this.role === 'police' ? 'police_van' : 'mini');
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
    this.upgrades = opts.upgrades || null;
    this.impactKeepMult = this.upgrades ? this.upgrades.impactKeepMult : 0.85;
    this.onDriftBank = opts.onDriftBank || null;

    const bonusOil = this.upgrades ? this.upgrades.bonusOil : 0;
    const bonusMissiles = this.upgrades ? this.upgrades.bonusMissiles : 0;
    this.oilCount = this.role === 'traffic' || this.role === 'police' ? 0 : CONFIG.INITIAL_OIL + bonusOil;
    this.missileCount = this.role === 'traffic' || this.role === 'police' ? 0 : CONFIG.INITIAL_MISSILES + bonusMissiles;
    this.oilCooldown = 0;
    this.missileCooldown = 0;
    this.turboTimer = 0;
    this.spinoutTimer = 0;
    this.spinoutDir = 1;
    this.oilSlipTimer = 0;
    this.oilImmunityTimer = 0;

    // Water, Bridge Fall, Stunt Jump 3D Air & Vehicle Damage (GTA!)
    this.hazardState = null; // null | 'water' | 'bridge_fall'
    this.hazardTimer = 0;
    this.fallZ = 0;          // negative when falling off bridge
    this.fallVz = 0;
    this.jumpZ = 0;          // positive when soaring off a Stunt Ramp!
    this.jumpVz = 0;
    this.hp = 100;
    this.maxHp = 100;
    this.flatTireTimer = 0;
    this.wasOnBridge = false;
    this.safeSaveTimer = 0;
    this.respawnGraceTimer = 0;
    this.lastSafePos = { x: this.x, y: this.y, angle: this.angle };

    // Surface & road rules state (2-Layer Overpass / Underpass elevation!)
    this.onRoad = true;
    this.onGroundRoad = true;
    this.onBridge = false;
    this.underBridge = false;
    this.nearBridgePortal = false;
    this.bridgeZ = 0;
    this._elevInit = false;
    this.onGravel = false;
    this.forceGravel = false;
    this.weather = 'clear'; // 'clear' | 'rain' | 'snow'
    this.brakeStopHold = 0;
    this.streetName = 'Joensuu';
    this.speedLimit = 50;

    // Police siren state
    this.sirenActive = false;
    this.sirenClock = Math.random() * 10;

    // Race progress
    this.lap = 1;
    this.nextCheckpoint = 1;
    this.lapProgress = 0;
    this.totalProgress = 0;
    this.finished = false;
    this.finishTime = 0;
    this.lapStartTime = 0;
    this.bestLapTime = Infinity;

    // Drift combo scoring + Risk/Reward Multiplier (x1 -> x5!)
    this.driftComboScore = 0;
    this.driftComboTimer = 0;
    this.comboMult = 1;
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
    this.trafficTargetSpeed = 10 + Math.random() * 5;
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

  enterWater(particles, sound, onEvent) {
    if (this.hazardState || this.respawnGraceTimer > 0) return;
    this.hazardState = 'water';
    this.hazardTimer = CONFIG.HAZARD_RESPAWN_TIME;
    this.fallZ = -0.55;
    this.fallVz = 0;
    this.driftComboScore = 0;
    this.driftComboTimer = 0;
    particles.spawnWaterSplash(this.x, this.y);
    if (this.role === 'player') {
      sound.playSplash();
      onEvent?.('🌊 VEDESSÄ! Palautetaan takaisin tielle...', 0.4);
    }
  }

  enterBridgeFall(particles, sound, onEvent) {
    if (this.hazardState || this.respawnGraceTimer > 0) return;
    this.hazardState = 'bridge_fall';
    this.hazardTimer = CONFIG.HAZARD_RESPAWN_TIME;
    this.fallZ = this.bridgeZ || 0;
    this.bridgeZ = 0;
    this.onBridge = false;
    this.underBridge = false;
    this.fallVz = -3.5;
    this.angVel = (Math.random() < 0.5 ? 1 : -1) * 4.5;
    this.driftComboScore = 0;
    this.driftComboTimer = 0;
    if (this.role === 'player') {
      sound.playCollision(0.6);
      onEvent?.('🌉 PUTOSIT SILLALTA! Palautetaan takaisin tielle...', 0.55);
    }
  }

  _respawnToRoad(world) {
    const safe = this.lastSafePos || world.getNearestRoadSpawn(this.x, this.y);
    this.x = safe.x;
    this.y = safe.y;
    this.angle = safe.angle;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.angVel = 0;
    this.hazardState = null;
    this.hazardTimer = 0;
    this.fallZ = 0;
    this.fallVz = 0;
    this.bridgeZ = 0;
    this.wasOnBridge = false;
    this.onBridge = false;
    this.underBridge = false;
    this.onGroundRoad = true;
    this.nearBridgePortal = false;
    this._elevInit = true;
    this.onRoad = true;
    this.spinoutTimer = 0;
    this.oilSlipTimer = 0;
    this.respawnGraceTimer = 1.8;
    this.prevRearLeft = null;
    this.prevRearRight = null;
  }

  triggerOilSlip(dir = null) {
    if (this.oilSlipTimer > 0.15 || this.spinoutTimer > 0.15 || this.hazardState) return;
    const kickDir = dir || (this.lateralSpeed >= 0 ? 1 : -1);
    this.oilSlipTimer = CONFIG.OIL_SLIP_DURATION;
    this.angVel = kickDir * 5.2;
    const perpX = -Math.sin(this.angle) * kickDir;
    const perpY = Math.cos(this.angle) * kickDir;
    this.vx += perpX * 5.2;
    this.vy += perpY * 5.2;
  }

  triggerSpinout(duration = CONFIG.SPINOUT_MISSILE_DURATION, dir = null) {
    if (this.spinoutTimer > 0.2 || this.hazardState) return;
    this.spinoutTimer = duration;
    this.spinoutDir = dir || (Math.random() < 0.5 ? 1 : -1);
    this.angVel = this.spinoutDir * 7.8;
    this.driftComboScore = 0;
    this.driftComboTimer = 0;
  }

  triggerTurbo(duration = CONFIG.TURBO_DURATION) {
    this.turboTimer = Math.max(this.turboTimer, duration);
  }

  boostCombo(pts = 80) {
    this.driftComboScore += pts;
    this.comboMult = Math.min(5, this.comboMult + 1);
    this.driftComboTimer = 2.0;
  }

  breakCombo() {
    const lost = this.driftComboScore * this.comboMult;
    this.driftComboScore = 0;
    this.driftComboTimer = 0;
    this.comboMult = 1;
    return lost;
  }

  takeDamage(rawAmount) {
    if (this.role !== 'player' || this.hp <= 0) return 0;
    const armLv = this.upgrades?.levels?.armor || 0;
    const mult = Math.max(0.45, 1.0 - armLv * 0.11);
    const dmg = Math.max(1, Math.round(rawAmount * mult));
    this.hp = Math.max(0, this.hp - dmg);
    return dmg;
  }

  update(dt, world, particles, sound) {
    if (this.oilCooldown > 0) this.oilCooldown -= dt;
    if (this.missileCooldown > 0) this.missileCooldown -= dt;
    if (this.oilImmunityTimer > 0) this.oilImmunityTimer -= dt;
    if (this.turboTimer > 0) this.turboTimer -= dt;
    if (this.oilSlipTimer > 0) this.oilSlipTimer = Math.max(0, this.oilSlipTimer - dt);
    if (this.respawnGraceTimer > 0) this.respawnGraceTimer = Math.max(0, this.respawnGraceTimer - dt);
    if (this.flatTireTimer > 0) this.flatTireTimer = Math.max(0, this.flatTireTimer - dt);
    if (this.role === 'police') this.sirenClock += dt * 9.5;

    // 3D Stunt Jump arc physics (soaring over Joensuu streets, canals & roadblocks!)
    if (this.jumpZ > 0 || this.jumpVz > 0) {
      this.jumpVz -= 26.0 * dt;
      this.jumpZ += this.jumpVz * dt;
      if (this.jumpZ <= 0) {
        this.jumpZ = 0;
        this.jumpVz = 0;
      }
    }

    // Handle active Water Splash or Bridge Fall countdown -> auto-respawn back to road!
    if (this.hazardState) {
      this.hazardTimer -= dt;
      if (this.hazardState === 'bridge_fall') {
        const prevZ = this.fallZ;
        this.fallVz -= 19.5 * dt;
        this.fallZ = Math.max(-11.0, this.fallZ + this.fallVz * dt);
        this.angle += this.angVel * dt;
        this.vx *= Math.max(0, 1 - 1.4 * dt);
        this.vy *= Math.max(0, 1 - 1.4 * dt);
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        if (prevZ > -7.0 && this.fallZ <= -7.0) {
          particles.spawnWaterSplash(this.x, this.y);
          if (this.role === 'player' && sound) sound.playSplash();
        }
      } else {
        // Sinking/bobbing in water
        this.vx *= Math.max(0, 1 - 4.5 * dt);
        this.vy *= Math.max(0, 1 - 4.5 * dt);
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.fallZ = -0.65 - (CONFIG.HAZARD_RESPAWN_TIME - this.hazardTimer) * 0.38;
        if (Math.random() < 4 * dt) {
          particles.spawnWaterSplash(this.x, this.y);
        }
      }
      this.speed = Math.hypot(this.vx, this.vy);
      this.driftAmount = 0;
      if (this.hazardTimer <= 0) {
        this._respawnToRoad(world);
      }
      return;
    }

    const surf = world.sampleRoad(this.x, this.y, this._elevInit ? this.onBridge : null);
    this._elevInit = true;
    const inPilkko = isInsidePilkkoLot(this.x, this.y);
    const inAirport = isInsideAirportTarmac(this.x, this.y);
    this.wasOnBridge = this.onBridge;
    this.onRoad = surf.onRoad || inPilkko || inAirport;
    this.onGroundRoad = surf.onGroundRoad || inPilkko || inAirport;
    this.onBridge = surf.onBridge;
    this.underBridge = surf.underBridge;
    this.nearBridgePortal = surf.nearBridgePortal;
    const targetBridgeZ = this.onBridge ? (surf.bridgeHeight || 0) : 0;
    this.bridgeZ += (targetBridgeZ - this.bridgeZ) * Math.min(1, 14 * dt);
    this.onGravel = !inPilkko && !inAirport && !this.onBridge && (this.forceGravel || !!surf.onGravel);
    if (inPilkko) {
      this.streetName = 'Pilkon Ostoskeskus (Parkki)';
      this.speedLimit = 40;
    } else if (inAirport) {
      this.streetName = 'Joensuun Lentoasema (EFJO)';
      this.speedLimit = 100;
    } else {
      if (surf.streetName) this.streetName = surf.streetName;
      if (surf.speedLimit) this.speedLimit = surf.speedLimit;
    }

    // Save last safe road position (not on a bridge or right underneath an overpass!) for automatic water/bridge respawn
    this.safeSaveTimer -= dt;
    if (this.onRoad && !this.onBridge && !this.underBridge && this.safeSaveTimer <= 0 && !world.isInWater(this.x, this.y)) {
      this.safeSaveTimer = 0.4;
      this.lastSafePos = { x: this.x, y: this.y, angle: this.angle };
    }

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
      const u = this.upgrades;
      const isTraffic = this.role === 'traffic' && !this.streetRacing;
      const isPolice = this.role === 'police';
      const flatMult = this.flatTireTimer > 0 ? 0.68 : 1.0;
      const maxSpd = (isTraffic
        ? this.trafficTargetSpeed
        : isPolice
        ? this.sirenActive
          ? CONFIG.MAX_SPEED * this.aiSpeedFactor
          : 12.5
        : this.turboTimer > 0
        ? CONFIG.TURBO_MAX_SPEED * (u ? u.turboSpeedMult : 1.0)
        : CONFIG.MAX_SPEED *
          (this.role === 'ai' || this.streetRacing ? this.aiSpeedFactor : u ? u.speedMult : 1.0)) * flatMult;

      const cos0 = Math.cos(this.angle);
      const sin0 = Math.sin(this.angle);
      let vFwd = this.vx * cos0 + this.vy * sin0;
      let vLat = -this.vx * sin0 + this.vy * cos0;
      const speedNow = Math.hypot(this.vx, this.vy);

      const isHandbrakeTurn =
        !isTraffic && throttle < -0.1 && vFwd > 5.5 && Math.abs(steer) > 0.15;
      const absSlip = Math.abs(vLat);
      if ((drift || isHandbrakeTurn) && speedNow > 8) {
        this.driftHoldTimer = isHandbrakeTurn ? Math.max(this.driftHoldTimer, 0.28) : CONFIG.DRIFT_HOLD_TIME;
      } else if (this.driftHoldTimer > 0) {
        if (throttle > 0.2 && absSlip > 3.2 && speedNow > 10) {
          this.driftHoldTimer = Math.max(this.driftHoldTimer - dt * 0.42, 0.22);
        } else {
          this.driftHoldTimer = Math.max(0, this.driftHoldTimer - dt);
        }
      }

      const activeDrift =
        !isTraffic && (drift || isHandbrakeTurn || this.driftHoldTimer > 0 || (absSlip > 5.0 && speedNow > 13));

      const speedFactor = Math.min(1, speedNow / 5.2);
      const reverseSign = isHandbrakeTurn ? 1 : vFwd >= -0.8 ? 1 : -1;
      const isSnow = this.weather === 'snow';
      const isRain = this.weather === 'rain';
      const surfSteerBoost = this.onGravel || isSnow ? 1.1 : 1.0;
      const suspMult = u?.steerMult || 1.0;
      const baseSteerRate = activeDrift
        ? CONFIG.DRIFT_STEER_RATE * (u ? u.driftSteerMult : 1.0) * suspMult * surfSteerBoost
        : CONFIG.STEER_RATE * suspMult * surfSteerBoost;
      const maxSteerRate = isHandbrakeTurn
        ? baseSteerRate * (CONFIG.HANDBRAKE_STEER_MULT || 1.48)
        : baseSteerRate;

      let velSlip = 0;
      if (speedNow > 3.5) {
        const velAngle = Math.atan2(this.vy, this.vx);
        velSlip = angleDiff(this.angle, velAngle);
      }

      if (isOilSlip) {
        const playerCorrection = steer * 4.2 * dt;
        this.angVel = this.angVel * Math.max(0, 1 - 3.6 * dt) + playerCorrection;
        this.angle += this.angVel * dt;
      } else {
        let targetAngVel = steer * maxSteerRate * speedFactor * reverseSign;
        const alignSurf = isSnow ? 0.62 : this.onGravel ? 0.78 : isRain ? 0.85 : 1.0;
        const alignStrength =
          (isHandbrakeTurn ? 0.22 : drift ? 0.58 : activeDrift ? 1.45 : CONFIG.ALIGN_TORQUE) * alignSurf;
        const clampedSlip = Math.max(-1.05, Math.min(1.05, velSlip));
        const alignPull = clampedSlip * alignStrength * speedFactor;

        if (activeDrift && !isHandbrakeTurn && Math.abs(velSlip) > 0.88 && Math.sign(steer) === -Math.sign(velSlip)) {
          targetAngVel *= 0.42;
        }

        const desiredAngVel = targetAngVel + alignPull;
        const blend = Math.min(1, (isHandbrakeTurn ? CONFIG.ANG_ACCEL * 1.45 : CONFIG.ANG_ACCEL) * dt);
        this.angVel += (desiredAngVel - this.angVel) * blend;
        this.angle += this.angVel * dt;
      }

      const cos = Math.cos(this.angle);
      const sin = Math.sin(this.angle);
      vFwd = this.vx * cos + this.vy * sin;
      vLat = -this.vx * sin + this.vy * cos;

      const surfaceAccelMult = isSnow ? 0.86 : this.onGravel ? 0.94 : 1.0;
      const accel = (isTraffic
        ? 15
        : isPolice
        ? this.sirenActive
          ? CONFIG.ACCEL * 1.08
          : 15
        : CONFIG.ACCEL *
          (u ? u.accelMult : 1.0) *
          (this.turboTimer > 0 ? 1.48 : activeDrift ? CONFIG.DRIFT_THRUST_BOOST : 1.0)) * surfaceAccelMult;
      const surfaceBrakeMult = isSnow ? 0.58 : isRain ? 0.76 : this.onGravel ? 0.78 : 1.0;
      const brakeMult = (u?.brakeMult || 1.0) * surfaceBrakeMult;

      if (throttle > 0) {
        this.brakeStopHold = 0;
        if (vFwd < -0.6) vFwd = Math.min(0, vFwd + CONFIG.BRAKE_DECEL * brakeMult * dt);
        else vFwd += throttle * accel * dt;
      } else if (throttle < 0) {
        if (vFwd > 0.6) {
          // Smooth, jitter-free braking straight down to 0 (handbrake-style rear lock while steering at speed!)
          const decel = CONFIG.BRAKE_DECEL * brakeMult * (isHandbrakeTurn ? 0.78 : 1.08);
          vFwd = Math.max(0, vFwd - decel * dt);
          this.brakeStopHold = 0;
        } else if (vFwd >= -0.6 && this.brakeStopHold < 0.22) {
          // Crisp dead-stop pause before smoothly engaging reverse — eliminates ALL brake jerking!
          vFwd = 0;
          vLat *= Math.max(0, 1 - 14 * dt);
          this.brakeStopHold += dt;
        } else {
          // Smooth reverse after coming to a full stop
          vFwd += throttle * (accel * 0.62) * dt;
        }
      } else {
        this.brakeStopHold = 0;
      }

      if (this.turboTimer > 0 && !isTraffic) {
        vFwd += 15 * dt;
      }

      const baseDrag = this.onRoad
        ? this.onGravel
          ? CONFIG.COAST_DRAG * 1.22
          : CONFIG.COAST_DRAG
        : CONFIG.OFFROAD_DRAG;
      const keepSpeed = Math.max(0.02, CONFIG.DRIFT_SPEED_KEEP - (u ? u.driftKeepBonus : 0));
      const driftDrag = drift && throttle <= 0 ? 0.85 : drift ? keepSpeed : 0;
      vFwd *= Math.max(0, 1 - (baseDrag + driftDrag) * dt);

      if (vFwd > maxSpd) {
        vFwd += (maxSpd - vFwd) * Math.min(1, 5 * dt);
      } else if (vFwd < -CONFIG.REVERSE_MAX_SPEED) {
        vFwd = -CONFIG.REVERSE_MAX_SPEED;
      }

      let latGrip = CONFIG.GRIP_LATERAL;
      if (isOilSlip) {
        latGrip = 0.75;
      } else if (isHandbrakeTurn) {
        latGrip = CONFIG.HANDBRAKE_LATERAL || 2.15;
      } else if (drift && speedNow > 6.5) {
        latGrip = CONFIG.DRIFT_ENTRY_LATERAL;
      } else if (activeDrift) {
        latGrip = CONFIG.DRIFT_LATERAL;
      } else if (Math.abs(steer) > 0.6 && speedNow > 22 && !isTraffic) {
        latGrip = CONFIG.GRIP_LATERAL * 0.78;
      }
      if (!this.onRoad) latGrip *= 0.55;
      else if (this.weather === 'snow') latGrip *= 0.38;
      else if (this.onGravel && this.weather === 'rain') latGrip *= 0.42;
      else if (this.onGravel) latGrip *= 0.50;
      else if (this.weather === 'rain') latGrip *= 0.62;

      vLat *= Math.max(0, 1 - latGrip * dt);

      // Subtle inner-arc carving assist during drift when steering into the corner so slides stay tight & controllable!
      if (activeDrift && Math.abs(steer) > 0.2 && vFwd > 8) {
        const carve = Math.min(0.22, 0.14 * dt * 60 * 0.016);
        vFwd += Math.abs(vLat) * carve * 0.25;
        vLat *= 1 - carve * 0.28;
      }

      this.vx = vFwd * cos - vLat * sin;
      this.vy = vFwd * sin + vLat * cos;

      if (activeDrift && Math.abs(vLat) > 3.5 && speedNow > 11) {
        this.wasDrifting = true;
        this.driftDuration += dt;
      } else {
        const chargeNeed = u ? u.driftChargeTime : 1.1;
        if (this.wasDrifting && this.driftDuration > chargeNeed && this.role === 'player' && !isOilSlip) {
          const dur = Math.min(0.85, 0.32 + this.driftDuration * 0.13) * (u ? u.turboDurMult : 1.0);
          this.triggerTurbo(dur);
          sound?.playTurboBoost?.();
          if (particles) {
            const ex = this.x - cos * (CONFIG.CAR_LENGTH * 0.54);
            const ey = this.y - sin * (CONFIG.CAR_LENGTH * 0.54);
            particles.spawnFlame(ex, ey, -cos * 14, -sin * 14);
            particles.spawnFlame(ex, ey, -cos * 10, -sin * 10);
          }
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
      this.speed > 5.5 ? Math.min(1, Math.max(0, (slip - 2.1) / 8.5)) : 0;
    if ((isSpinning || isOilSlip) && this.speed > 4) this.driftAmount = Math.max(this.driftAmount, 0.9);

    if (this.role === 'player') {
      if (this.driftAmount > 0.22 && !isSpinning && !isOilSlip && this.speed > 8.5) {
        const pts = Math.round(this.driftAmount * this.speed * 6.5 * dt);
        this.driftComboScore += pts;
        this.driftComboTimer = 1.65;
        // Escalate combo multiplier naturally on long sustained slides!
        if (this.driftComboScore > 900) this.comboMult = Math.max(this.comboMult, 4);
        else if (this.driftComboScore > 480) this.comboMult = Math.max(this.comboMult, 3);
        else if (this.driftComboScore > 220) this.comboMult = Math.max(this.comboMult, 2);
      } else if (this.driftComboTimer > 0) {
        this.driftComboTimer -= dt;
        if (this.driftComboTimer <= 0 && this.driftComboScore > 0) {
          const mult = this.comboMult;
          const banked = Math.round(this.driftComboScore * mult);
          this.totalDriftScore += banked;
          if (banked > this.bestDriftCombo) {
            this.bestDriftCombo = banked;
          }
          this.driftComboScore = 0;
          this.comboMult = 1;
          if (banked >= 120) {
            this.onDriftBank?.(banked, this.x, this.y, mult);
          }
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
        const skidColor = isOilSlip
          ? '#05070a'
          : this.weather === 'snow'
          ? '#94a3b8'
          : this.onGravel || !this.onRoad
          ? '#4a3826'
          : '#0b0e13';
        const alpha = 0.22 + this.driftAmount * 0.44;
        particles.addSkid(this.prevRearLeft.x, this.prevRearLeft.y, wheels.left.x, wheels.left.y, alpha, skidColor);
        particles.addSkid(this.prevRearRight.x, this.prevRearRight.y, wheels.right.x, wheels.right.y, alpha, skidColor);
      }
      if (Math.random() < this.driftAmount * 0.82) {
        const w = Math.random() < 0.5 ? wheels.left : wheels.right;
        const plumeColor =
          this.weather === 'snow'
            ? 'rgba(241, 245, 249, 0.72)'
            : this.weather === 'rain'
            ? 'rgba(186, 230, 253, 0.52)'
            : this.onGravel || !this.onRoad
            ? 'rgba(176, 142, 102, 0.64)'
            : 'rgba(226, 232, 240, 0.48)';
        particles.spawnSmoke(
          w.x,
          w.y,
          -this.vx * 0.14,
          -this.vy * 0.14,
          0.7 + this.driftAmount * 0.7,
          plumeColor
        );
      }
    } else if ((this.onGravel || this.weather === 'snow' || this.weather === 'rain') && this.speed > 9 && Math.random() < 0.52) {
      // Rooster-tail gravel dust, snow powder, or rain spray behind tires!
      const w = Math.random() < 0.5 ? wheels.left : wheels.right;
      const sprayCol =
        this.weather === 'snow'
          ? 'rgba(241, 245, 249, 0.62)'
          : this.weather === 'rain'
          ? 'rgba(186, 230, 253, 0.44)'
          : 'rgba(168, 134, 96, 0.55)';
      particles.spawnSmoke(w.x, w.y, -this.vx * 0.12, -this.vy * 0.12, 0.8, sprayCol);
    }

    if (this.turboTimer > 0 && Math.random() < 0.85) {
      const bx = this.x - fCos * (CONFIG.CAR_LENGTH * 0.52);
      const by = this.y - fSin * (CONFIG.CAR_LENGTH * 0.52);
      particles.spawnFlame(bx, by, -this.vx * 0.25, -this.vy * 0.25);
    }

    this.prevRearLeft = wheels.left;
    this.prevRearRight = wheels.right;
  }

  /**
   * 2D Top-Down Mini Cooper rendering (stubby hatchback, twin bonnet stripes,
   * round chrome headlights, contrast white/black floating Mini roof!).
   */
  draw(ctx) {
    const L = CONFIG.CAR_LENGTH;
    const W = CONFIG.CAR_WIDTH;
    const isPolice = this.role === 'police';
    const roofCol = this.color.roof || '#f8fafc';
    const scaleFall =
      this.hazardState === 'bridge_fall'
        ? Math.max(0.45, 1 + this.fallZ * 0.05)
        : this.jumpZ > 0
        ? 1 + Math.min(0.45, this.jumpZ * 0.045)
        : 1;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(scaleFall, scaleFall);
    ctx.rotate(this.angle);

    if (this.hazardState === 'water') ctx.globalAlpha = 0.7;

    // Drop shadow
    ctx.save();
    ctx.translate(0.5, 0.68);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    this._roundRect(ctx, -L * 0.5, -W * 0.5, L, W, 0.72);
    ctx.fill();
    ctx.restore();

    // Mini bulldog corner wheels
    ctx.fillStyle = '#0f172a';
    const steerVis = this.input.steer * 0.38;
    for (const wy of [-W * 0.48, W * 0.48]) {
      ctx.save();
      ctx.translate(L * 0.3, wy);
      ctx.rotate(steerVis);
      ctx.fillRect(-0.44, -0.17, 0.88, 0.34);
      ctx.restore();
    }
    ctx.fillRect(-L * 0.36, -W * 0.55, 0.9, 0.32);
    ctx.fillRect(-L * 0.36, W * 0.23, 0.9, 0.32);

    // Stubby Mini Cooper rounded chassis
    ctx.fillStyle = this.color.body;
    this._roundRect(ctx, -L * 0.5, -W * 0.5, L, W, 0.78);
    ctx.fill();
    ctx.strokeStyle = this.color.dark;
    ctx.lineWidth = 0.22;
    ctx.stroke();

    if (isPolice) {
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(-L * 0.46, -W * 0.46, L * 0.24, W * 0.92);
      ctx.fillRect(L * 0.2, -W * 0.46, L * 0.26, W * 0.92);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-L * 0.22, -W * 0.46, L * 0.44, W * 0.92);
    } else if (this.role !== 'traffic') {
      // Classic TWIN Mini Cooper bonnet racing stripes!
      ctx.fillStyle = this.color.stripe;
      ctx.fillRect(L * 0.12, -W * 0.26, L * 0.35, W * 0.14);
      ctx.fillRect(L * 0.12, W * 0.12, L * 0.35, W * 0.14);
    }

    // Wraparound black Mini greenhouse glass
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    this._roundRect(ctx, -L * 0.4, -W * 0.4, L * 0.62, W * 0.8, 0.36);
    ctx.fill();

    // Iconic CONTRAST FLOATING MINI ROOF (White or Black!)
    ctx.fillStyle = isPolice ? '#f8fafc' : roofCol;
    this._roundRect(ctx, -L * 0.33, -W * 0.34, L * 0.44, W * 0.68, 0.28);
    ctx.fill();

    // Front windshield reflection
    ctx.fillStyle = 'rgba(148, 210, 255, 0.48)';
    ctx.fillRect(L * 0.1, -W * 0.34, L * 0.11, W * 0.68);

    // Police lightbar
    if (isPolice) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-0.22, -W * 0.34, 0.44, W * 0.68);
      const flashBlue = Math.sin(this.sirenClock) > 0;
      ctx.fillStyle = this.sirenActive ? (flashBlue ? '#38bdf8' : 'rgba(56,189,248,0.3)') : '#38bdf8';
      ctx.fillRect(-0.18, -W * 0.32, 0.36, W * 0.3);
      ctx.fillStyle = this.sirenActive ? (!flashBlue ? '#ef4444' : 'rgba(239,68,68,0.3)') : '#ef4444';
      ctx.fillRect(-0.18, 0.02, 0.36, W * 0.3);
    }

    // Iconic ROUND Mini Cooper headlights!
    ctx.fillStyle = '#fef9c3';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 0.12;
    ctx.beginPath();
    ctx.arc(L * 0.44, -W * 0.3, 0.24, 0, Math.PI * 2);
    ctx.arc(L * 0.44, W * 0.3, 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Brake lights
    const braking = this.input.throttle < 0 || this.input.drift;
    ctx.fillStyle = braking ? '#ff2d20' : '#7f1d1d';
    ctx.fillRect(-L * 0.5, -W * 0.38, 0.18, 0.42);
    ctx.fillRect(-L * 0.5, W * 0.38 - 0.42, 0.18, 0.42);

    ctx.restore();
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
