import { CONFIG } from './config.js';
import { Car } from './car.js';
import { updateTrafficAI } from './ai.js';

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Progressive, fair, escapable GTA-style Finnish Police System:
 * - Gradual escalation: 1★ = 1 slow patrol car asking you to pull over (small ticket OR easy escape!).
 * - Real stopping tactics: side-pinning, cut-off brake-checking, and active arrest lock (not blind head-on ramming!).
 * - Truly escapable: player top speed & turbo always beat police; once out of sight, no magic spawns block your escape!
 */
export class PoliceSystem {
  constructor() {
    this.enabled = true;
    this.wantedLevel = 0;       // 0..5 stars
    this.heatScore = 0;         // continuous heat 0..500
    this.escapeTimer = 0;       // counts down when player breaks sight range
    this.isEscaping = false;
    this.bustedProgress = 0;    // 0..1 while being pulled over / boxed in
    this.speedingTimer = 0;
    this.stopViolationCooldown = 0;
    this.offenseCooldown = 0;
    this.spawnCheckTimer = 0;
    this.policeCars = [];
    this.sirenProximity = 0;
  }

  reset() {
    this.wantedLevel = 0;
    this.heatScore = 0;
    this.escapeTimer = 0;
    this.isEscaping = false;
    this.bustedProgress = 0;
    this.speedingTimer = 0;
    this.stopViolationCooldown = 0;
    this.offenseCooldown = 0;
    this.spawnCheckTimer = 0;
    this.policeCars = [];
    this.sirenProximity = 0;
  }

  getStarSpec() {
    if (this.wantedLevel <= 0) return null;
    return CONFIG.POLICE_STAR_SPECS[Math.min(CONFIG.POLICE_MAX_STARS, this.wantedLevel)];
  }

  /**
   * Report an offense. Interest starts gentle (1★) and grows gradually with repeated offenses!
   */
  reportOffense(reason, severity, sound, onEvent, playerCar, forceImmediate = false) {
    if (!this.enabled) return;
    if (!forceImmediate && this.offenseCooldown > 0 && this.wantedLevel > 0) return;

    const prevStars = this.wantedLevel;
    // Gradual heat growth: never jump straight from 0★ to 3★!
    const cappedSeverity = prevStars === 0 ? Math.min(85, severity) : Math.min(75, severity);
    this.heatScore = Math.min(500, this.heatScore + cappedSeverity);
    this.offenseCooldown = 2.6;

    // Star thresholds: 1★ at 65, 2★ at 155, 3★ at 255, 4★ at 355, 5★ at 440
    let targetStars = 0;
    if (this.heatScore >= 440) targetStars = 5;
    else if (this.heatScore >= 355) targetStars = 4;
    else if (this.heatScore >= 255) targetStars = 3;
    else if (this.heatScore >= 155) targetStars = 2;
    else if (this.heatScore >= 65) targetStars = 1;

    // Step up at most +1 star per single event
    if (targetStars > prevStars) {
      this.wantedLevel = Math.min(CONFIG.POLICE_MAX_STARS, prevStars + 1);
      this.escapeTimer = CONFIG.POLICE_ESCAPE_TIME;
      this.isEscaping = false;
      sound.playPoliceAlert();

      const spec = this.getStarSpec();
      const starsStr = '★'.repeat(this.wantedLevel);
      if (this.wantedLevel === 1) {
        onEvent?.(`🚓 ${reason} — Poliisi pysäyttää! ${starsStr}`, 0.2);
      } else {
        onEvent?.(`🚓 ${reason} — ${spec.label}! ${starsStr}`, 0.3);
      }

      if (playerCar) {
        // Wake up ONLY up to spec.maxCruisers nearest patrols
        const sorted = [...this.policeCars].sort(
          (a, b) =>
            Math.hypot(a.x - playerCar.x, a.y - playerCar.y) -
            Math.hypot(b.x - playerCar.x, b.y - playerCar.y)
        );
        for (let i = 0; i < sorted.length; i++) {
          sorted[i].sirenActive = i < spec.maxCruisers;
        }
      }
    } else if (this.wantedLevel > 0) {
      this.escapeTimer = CONFIG.POLICE_ESCAPE_TIME;
      this.isEscaping = false;
    }
  }

  spawnInitialPatrols(world, playerCar, allCars) {
    this.policeCars = [];
    if (!this.enabled || !playerCar) return;
    for (let i = 0; i < 2; i++) {
      this._spawnCruiserNear(world, playerCar, allCars, false);
    }
  }

  _spawnCruiserNear(world, playerCar, allCars, chasing = false) {
    const edgeIdx = world.getRandomNearbyRoadEdge(
      playerCar.x,
      playerCar.y,
      chasing ? 115 : 130,
      chasing ? 230 : 380
    );
    if (edgeIdx === -1) return null;
    const edge = world.roadEdges[edgeIdx];
    const p0 = edge.pts[0];
    const p1 = edge.pts[Math.min(1, edge.pts.length - 1)];
    const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);

    const cruiser = new Car({
      id: `police_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      name: 'POLIISI',
      role: 'police',
      x: p0[0],
      y: p0[1],
      angle: ang,
      skill: 0.9,
    });
    cruiser.trafficEdge = edgeIdx;
    cruiser.trafficForward = true;
    cruiser.trafficPtIdx = 1;
    cruiser.sirenActive = chasing;
    this.policeCars.push(cruiser);
    allCars.push(cruiser);
    return cruiser;
  }

  update(dt, playerCar, world, allCars, sound, onEvent, onCoinReward = null) {
    if (!this.enabled || !playerCar) {
      this.sirenProximity = 0;
      return;
    }

    if (this.stopViolationCooldown > 0) this.stopViolationCooldown -= dt;
    if (this.offenseCooldown > 0) this.offenseCooldown -= dt;

    // Slowly decay ambient heat when wantedLevel === 0
    if (this.wantedLevel === 0 && this.heatScore > 0) {
      this.heatScore = Math.max(0, this.heatScore - dt * 10);
    }

    let spec = this.getStarSpec();
    let sightRange = spec ? spec.sightRange : 115;

    // 1. Measure distances & despawn distant patrols
    let nearestPoliceDist = Infinity;
    let nearestChaserDist = Infinity;
    let nearestSameLayerChaserDist = Infinity;
    let activeChasers = 0;

    for (let i = this.policeCars.length - 1; i >= 0; i--) {
      const p = this.policeCars[i];
      const d = Math.hypot(p.x - playerCar.x, p.y - playerCar.y);
      if (d > 620) {
        this.policeCars.splice(i, 1);
        const idx = allCars.indexOf(p);
        if (idx !== -1) allCars.splice(idx, 1);
        continue;
      }
      if (d < nearestPoliceDist) nearestPoliceDist = d;
      if (p.sirenActive) {
        activeChasers++;
        if (d < nearestChaserDist) nearestChaserDist = d;
        const sameLayer = Math.abs((p.bridgeZ || 0) - (playerCar.bridgeZ || 0)) <= 1.1;
        if (sameLayer && d < nearestSameLayerChaserDist) nearestSameLayerChaserDist = d;
      }
    }

    // 2. Spawn patrols ONLY when NOT actively escaping (so you can genuinely outrun them!)
    this.spawnCheckTimer -= dt;
    if (this.spawnCheckTimer <= 0) {
      this.spawnCheckTimer = 2.2;
      if (this.wantedLevel === 0) {
        if (this.policeCars.length < 2) {
          this._spawnCruiserNear(world, playerCar, allCars, false);
        }
      } else if (!this.isEscaping && activeChasers < spec.maxCruisers) {
        // First activate an existing calm patrol if one is close
        const idle = this.policeCars.find((p) => !p.sirenActive);
        if (idle) {
          idle.sirenActive = true;
        } else {
          this._spawnCruiserNear(world, playerCar, allCars, true);
        }
      }
    }

    // 3. Traffic Law Monitoring (uses calibrated speedometer km/h so HUD & police match!)
    const kmh = playerCar.speed * CONFIG.SPEED_TO_KMH;
    const limit = playerCar.speedLimit || 50;
    const over = kmh - limit;

    if (over > CONFIG.POLICE_SPEED_GRACE_KMH && playerCar.onRoad) {
      const nearPatrol = nearestPoliceDist < 110;
      const rate = nearPatrol ? 1.15 : over > CONFIG.POLICE_EXTREME_SPEED_GRACE ? 0.28 : 0;
      this.speedingTimer += dt * rate;
      if (this.speedingTimer > 1.8) {
        this.speedingTimer = 0;
        this.reportOffense(
          `YLINOPEUS (${Math.round(kmh)}/${limit} km/h)`,
          70,
          sound,
          onEvent,
          playerCar
        );
      }
    } else {
      this.speedingTimer = Math.max(0, this.speedingTimer - dt * 1.4);
    }

    // STOP-sign check (needs noticeable speed > 52 km/h)
    if (kmh > CONFIG.STOP_SIGN_VIOLATION_KMH && this.stopViolationCooldown <= 0) {
      const stops = world.getNearbyStopSigns(playerCar.x, playerCar.y, 16);
      if (stops.length > 0) {
        this.stopViolationCooldown = 5.0;
        this.reportOffense('STOP-RIKKOMUS', 68, sound, onEvent, playerCar);
      }
    }

    // Refresh spec & sightRange in case reportOffense just escalated wantedLevel from 0 -> 1!
    spec = this.getStarSpec();
    sightRange = spec ? spec.sightRange : 115;

    // 4. Police Car AI: Calm Patrol vs Smart Intercept / Pull-Over Tactics!
    let chaserSlot = 0;
    for (let i = 0; i < this.policeCars.length; i++) {
      const cop = this.policeCars[i];
      if (this.wantedLevel > 0 && spec && cop.sirenActive) {
        this._updateInterceptAI(cop, dt, playerCar, chaserSlot, spec);
        chaserSlot++;
      } else {
        cop.sirenActive = false;
        updateTrafficAI(cop, dt, world, allCars);
      }
    }

    // 5. Escape & Real Pull-Over / Arrest Stop Mechanism
    if (this.wantedLevel > 0) {
      if (nearestChaserDist > sightRange) {
        // Player broke out of police radar/sight range!
        this.isEscaping = true;
        this.escapeTimer -= dt;
        if (this.escapeTimer <= 0) {
          const starsEscaped = this.wantedLevel;
          const bonus = starsEscaped * 400;
          const coinBonus = starsEscaped * 45;
          playerCar.totalDriftScore += bonus;
          this.wantedLevel = 0;
          this.heatScore = 0;
          this.bustedProgress = 0;
          this.isEscaping = false;
          for (const p of this.policeCars) p.sirenActive = false;
          sound.playCashRegister();
          onCoinReward?.(coinBonus, playerCar.x, playerCar.y, `POLIISIPAKO +${coinBonus} €`);
          onEvent?.(`✅ KARATTU POLIISEILTA! +${coinBonus} € & +${bonus} p!`, 0);
        }
      } else {
        this.isEscaping = false;
        this.escapeTimer = CONFIG.POLICE_ESCAPE_TIME;
      }

      // Real stopping/arrest lock when police box you in on the SAME elevation layer!
      if (nearestSameLayerChaserDist < 15.0 && kmh < 28) {
        // Gentle pull-over slowdown drag if player isn't flooring throttle + turbo
        if (kmh < 18 && playerCar.turboTimer <= 0 && playerCar.input.throttle <= 0) {
          playerCar.vx *= Math.max(0, 1 - 2.5 * dt);
          playerCar.vy *= Math.max(0, 1 - 2.5 * dt);
        }
        const rate = kmh < 12 ? 1.25 : 0.72;
        this.bustedProgress += (dt * rate) / CONFIG.POLICE_BUST_TIME;

        if (this.bustedProgress >= 1) {
          const fine = this.wantedLevel === 1 ? 50 : this.wantedLevel * 150;
          const wasTicket = this.wantedLevel === 1;
          this.bustedProgress = 0;
          this.wantedLevel = 0;
          this.heatScore = 0;
          this.escapeTimer = 0;
          this.isEscaping = false;
          playerCar.vx = 0;
          playerCar.vy = 0;
          playerCar.totalDriftScore = Math.max(0, playerCar.totalDriftScore - fine);
          for (const p of this.policeCars) p.sirenActive = false;
          sound.playCollision(0.7);
          onEvent?.(
            wasTicket
              ? `🚓 PYSÄYTETTY! Pikavoitto -${fine}p — aja ihmisiksi!`
              : `🚨 PIDÄTETTY! Sakko -${fine}p — vapaa jatkamaan!`,
            0.45
          );
        }
      } else {
        this.bustedProgress = Math.max(0, this.bustedProgress - dt * 0.85);
      }
    } else {
      this.bustedProgress = 0;
      this.isEscaping = false;
    }

    // Siren audio fades smoothly with distance
    if (this.wantedLevel > 0 && nearestChaserDist < 220) {
      this.sirenProximity = Math.max(0, 1 - nearestChaserDist / 220);
    } else {
      this.sirenProximity = 0;
    }
  }

  /**
   * Smart Intercept & Pull-Over AI (replaces blind head-on ramming!):
   * - Slot 0: Pulls alongside player's door and matches speed to box/pin you to a stop!
   * - Slot 1: Aims ahead of player's bumper to cut across and brake-check!
   * - Slot 2+: Rear pursuit & opposite-side box-in!
   */
  _updateInterceptAI(cop, dt, player, slot, spec) {
    if (!spec) return;
    cop.aiSpeedFactor = spec.speedMult + (slot === 1 ? 0.03 : 0);

    // Stuck recovery
    if (cop.speed < 2.0 && cop.spinoutTimer <= 0) {
      cop.aiStuckTimer += dt;
      if (cop.aiStuckTimer > 0.9) {
        cop.aiReverseTimer = 0.6;
        cop.aiStuckTimer = 0;
      }
    } else {
      cop.aiStuckTimer = Math.max(0, cop.aiStuckTimer - dt * 2);
    }

    if (cop.aiReverseTimer > 0) {
      cop.aiReverseTimer -= dt;
      cop.input.throttle = -1;
      cop.input.steer = slot % 2 === 0 ? 1 : -1;
      cop.input.drift = false;
      return;
    }

    const dx = player.x - cop.x;
    const dy = player.y - cop.y;
    const dist = Math.hypot(dx, dy);

    const pCos = Math.cos(player.angle);
    const pSin = Math.sin(player.angle);

    let tx = player.x;
    let ty = player.y;
    let matchStop = false;

    if (slot === 0) {
      // Side-by-side Pull-Over / Pin tactic: aims smoothly beside player's door!
      const side = 4.6;
      const ahead = dist < 24 ? 1.5 : 5.0;
      tx = player.x + pCos * ahead - pSin * side;
      ty = player.y + pSin * ahead + pCos * side;
      if (dist < 14 && player.speed < 10) matchStop = true;
    } else if (slot === 1) {
      // Cut-off / Roadblock tactic: gets ahead of player's nose to brake-check!
      const ahead = Math.min(18, 8 + player.speed * 0.35);
      tx = player.x + pCos * ahead;
      ty = player.y + pSin * ahead;
      if (dist < 13 && player.speed < 9) matchStop = true;
    } else {
      // Opposite-flank box-in & rear tail
      const side = slot % 2 === 0 ? -4.8 : 4.8;
      const back = -5.5;
      tx = player.x + pCos * back - pSin * side;
      ty = player.y + pSin * back + pCos * side;
      if (dist < 14 && player.speed < 10) matchStop = true;
    }

    const desired = Math.atan2(ty - cop.y, tx - cop.x);
    const diff = angleDiff(cop.angle, desired);

    cop.input.steer = Math.max(-1, Math.min(1, diff * 2.2));
    cop.input.drift = Math.abs(diff) > 0.72 && cop.speed > 18;

    if (matchStop) {
      // Match stop smoothly right next to player instead of slamming them!
      cop.input.throttle = cop.speed > 2.5 ? -0.8 : 0;
    } else if (dist < 15 && cop.speed > player.speed + 5) {
      // Ease throttle when closing in fast to avoid wild head-on rebounds
      cop.input.throttle = 0.25;
    } else if (Math.abs(diff) > 1.35 && cop.speed > 12) {
      cop.input.throttle = -0.3;
    } else {
      cop.input.throttle = 1.0;
    }
  }
}
