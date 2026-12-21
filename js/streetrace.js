import { CONFIG } from './config.js';
import { dijkstraPath } from './tracks.js';

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

const RACER_NAMES = [
  'Sami GT',
  'Noora RS',
  'Kari Turbo',
  'Mika Sport',
  'Veera Drift',
  'Olli Rally',
  'Joni Works',
  'Emmi Nitro',
];

const RACER_TIERS = [
  { tier: 1, stars: '★', title: 'Katukuski', pace: 0.96, reward: 100, turboCd: 9.0 },
  { tier: 2, stars: '★★', title: 'Rallimestari', pace: 1.03, reward: 165, turboCd: 6.5 },
  { tier: 3, stars: '★★★', title: 'Joensuun Kunkku', pace: 1.09, reward: 240, turboCd: 4.8 },
];

export function assignSportRacerMeta(car) {
  car.isSportRacer = true;
  car.name = RACER_NAMES[Math.floor(Math.random() * RACER_NAMES.length)];
}

/**
 * Freemode Impromptu Street Racing System ("Katukisa"):
 * - Sporty traffic Mini Coopers cruising Joensuu periodically challenge the player to a sprint!
 * - Also triggers when you pull up fast alongside a sporty 🏁 traffic car!
 * - Builds a real drivable Joensuu street route (450-900m) via world.dijkstraPath with
 *   a glowing road ribbon, finish arch, live lead indicator, and bonus points on victory.
 */
export class StreetRaceManager {
  constructor() {
    this.active = false;
    this.pendingInvite = null;
    this.challenger = null;
    this.routePts = [];
    this.finish = null;
    this.aiWpIdx = 1;
    this.elapsed = 0;
    this.cooldown = 26;       // Calm grace period after session start
    this.autoTriggerTimer = 48;
    this.wins = 0;
    this.currentTier = RACER_TIERS[0];
    this.rivalTurboTimer = 4.0;
    this.playerDistToFinish = 0;
    this.rivalDistToFinish = 0;
    this.isPlayerLeading = true;
    this.awayTimer = 0;
  }

  reset() {
    if (this.challenger) {
      this.challenger.streetRacing = false;
    }
    this.active = false;
    this.pendingInvite = null;
    this.challenger = null;
    this.routePts = [];
    this.finish = null;
    this.aiWpIdx = 1;
    this.elapsed = 0;
    this.cooldown = 26;
    this.autoTriggerTimer = 48;
    this.awayTimer = 0;
  }

  acceptInvite(playerCar, world, sound, onEvent) {
    const inv = this.pendingInvite;
    this.pendingInvite = null;
    if (!inv || !inv.car || inv.car.hazardState || !playerCar) return false;
    const started = this._startChallenge(inv.car, playerCar, world, sound, onEvent, inv.tier);
    if (!started) {
      this.cooldown = 12;
      onEvent?.('🏁 Haastaja kääntyi pois — uusi kisa myöhemmin!');
    }
    return started;
  }

  declineInvite(onEvent) {
    if (!this.pendingInvite) return;
    this.pendingInvite = null;
    this.cooldown = 38 + Math.random() * 14;
    this.autoTriggerTimer = 54 + Math.random() * 18;
    onEvent?.('🏁 Katukisa hylätty — jatka rauhassa ajoa!');
  }

  cancelActiveRace(onEvent) {
    if (!this.active) return;
    this._cancelRace(onEvent);
  }

  update(dt, playerCar, world, allCars, sound, onEvent, onCoinReward = null, busyWithOtherEvent = false) {
    if (!playerCar || playerCar.hazardState) return;

    if (!this.active) {
      // Strictly one Freemode event at a time: NEVER offer a Street Race during a Taxi Gig or ANY Police chase!
      if (busyWithOtherEvent) {
        this.pendingInvite = null;
        this.cooldown = Math.max(this.cooldown, 20);
        return;
      }

      // Handle open challenge invite (player can Accept OR Decline — auto-expires gently after 9s!)
      if (this.pendingInvite) {
        this.pendingInvite.timer -= dt;
        const c = this.pendingInvite.car;
        const tooFar = !c || !allCars.includes(c) || c.hazardState || Math.hypot(c.x - playerCar.x, c.y - playerCar.y) > 260;
        if (this.pendingInvite.timer <= 0 || tooFar) {
          this.pendingInvite = null;
          this.cooldown = 30 + Math.random() * 10;
          this.autoTriggerTimer = 46 + Math.random() * 14;
        }
        return;
      }

      if (this.cooldown > 0) {
        this.cooldown -= dt;
        return;
      }

      this.autoTriggerTimer -= dt;

      // 1. Check if player pulls up fast alongside a sporty traffic car!
      let candidate = null;
      let bestDist = Infinity;
      for (let i = 0; i < allCars.length; i++) {
        const c = allCars[i];
        if (c.role !== 'traffic' || c.hazardState || c.spinoutTimer > 0) continue;
        const d = Math.hypot(c.x - playerCar.x, c.y - playerCar.y);
        if (c.isSportRacer && d < 32 && playerCar.speed > 9 && d < bestDist) {
          bestDist = d;
          candidate = c;
        }
      }

      // 2. Or periodically offer a challenge from a nearby traffic car while cruising Joensuu!
      if (!candidate && this.autoTriggerTimer <= 0 && playerCar.speed > 7 && playerCar.onRoad) {
        for (let i = 0; i < allCars.length; i++) {
          const c = allCars[i];
          if (c.role !== 'traffic' || c.hazardState) continue;
          const d = Math.hypot(c.x - playerCar.x, c.y - playerCar.y);
          if (d >= 16 && d <= 95 && d < bestDist) {
            bestDist = d;
            candidate = c;
          }
        }
        if (!candidate) {
          this.autoTriggerTimer = 10;
        }
      }

      if (candidate) {
        this._offerChallenge(candidate, playerCar, sound);
      }
      return;
    }

    // Active street race update!
    this.elapsed += dt;
    const rival = this.challenger;
    if (!rival || !allCars.includes(rival) || rival.hazardState) {
      this._endRace(true, playerCar, sound, onEvent, onCoinReward, 'Vastustaja keskeytti — VOITTO! +120 €');
      return;
    }

    this._driveChallenger(rival, playerCar, dt);

    const pDist = Math.hypot(this.finish.x - playerCar.x, this.finish.y - playerCar.y);
    const rDist = Math.hypot(this.finish.x - rival.x, this.finish.y - rival.y);
    this.playerDistToFinish = pDist;
    this.rivalDistToFinish = rDist;
    this.isPlayerLeading = pDist <= rDist;

    // Check finish!
    if (pDist < 24) {
      this._endRace(true, playerCar, sound, onEvent, onCoinReward);
      return;
    }
    if (rDist < 20) {
      this._endRace(false, playerCar, sound, onEvent, onCoinReward);
      return;
    }

    // Auto-cancel if player drives far away from the race for too long
    if (pDist > 1350 || this.elapsed > 75) {
      this._cancelRace(onEvent);
    }
  }

  _offerChallenge(car, playerCar, sound) {
    if (!car.isSportRacer) assignSportRacerMeta(car);
    const engLv = playerCar.upgrades?.levels?.engine || 0;
    const tierIdx = Math.min(2, Math.floor((this.wins + Math.floor(engLv / 2)) / 2) + (Math.random() < 0.35 ? 1 : 0));
    const tier = RACER_TIERS[Math.min(2, tierIdx)];
    this.pendingInvite = {
      car,
      tier,
      name: car.name,
      timer: 9.0,
    };
    sound?.playPickup?.();
  }

  _startChallenge(car, playerCar, world, sound, onEvent, forcedTier = null) {
    if (!world.graphNodes || world.graphNodes.length < 15) return false;

    const startNode = world.findNearestGraphNode(car.x, car.y);
    if (startNode === -1) return false;

    const fwdX = Math.cos(playerCar.angle);
    const fwdY = Math.sin(playerCar.angle);

    // Pick a real road destination 450m - 880m roughly ahead of player!
    let bestTarget = -1;
    let bestScore = -Infinity;
    const step = Math.max(1, Math.floor(world.graphNodes.length / 260));
    for (let i = 0; i < world.graphNodes.length; i += step) {
      const n = world.graphNodes[i];
      const dx = n[0] - playerCar.x;
      const dy = n[1] - playerCar.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 430 || dist > 920) continue;
      const dot = (dx * fwdX + dy * fwdY) / dist;
      const score = dot * 120 - Math.abs(dist - 660) * 0.15 + Math.random() * 28;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = i;
      }
    }
    if (bestTarget === -1) return false;

    const steps = dijkstraPath(world, startNode, bestTarget, -1, 1800);
    if (!steps || steps.length < 2) return false;

    // Flatten road edge polylines in traversal order
    const rawPts = [];
    for (let i = 0; i < steps.length; i++) {
      const st = steps[i];
      const edge = world.roadEdges[st.edgeIdx];
      if (!edge || !edge.pts || !edge.pts.length) continue;
      const ePts = edge.a === st.from ? edge.pts : [...edge.pts].reverse();
      for (let k = 0; k < ePts.length; k++) {
        rawPts.push(ePts[k]);
      }
    }
    if (rawPts.length < 4) return false;

    // Simplify & store route points
    const pts = [];
    for (let i = 0; i < rawPts.length; i++) {
      const p = rawPts[i];
      if (!pts.length || Math.hypot(p[0] - pts[pts.length - 1].x, p[1] - pts[pts.length - 1].y) >= 8) {
        pts.push({ x: p[0], y: p[1] });
      }
    }
    const last = rawPts[rawPts.length - 1];
    pts.push({ x: last[0], y: last[1] });

    if (!car.isSportRacer) assignSportRacerMeta(car);
    car.streetRacing = true;

    // Pick a tough rival tier based on player win streak & garage engine upgrades!
    const engLv = playerCar.upgrades?.levels?.engine || 0;
    const tierIdx = Math.min(2, Math.floor((this.wins + Math.floor(engLv / 2)) / 2) + (Math.random() < 0.35 ? 1 : 0));
    this.currentTier = forcedTier || RACER_TIERS[Math.min(2, tierIdx)];
    this.rivalTurboTimer = 3.2;

    car.triggerTurbo(1.4);

    this.active = true;
    this.challenger = car;
    this.routePts = pts;
    this.aiWpIdx = 1;
    this.elapsed = 0;
    this.finish = {
      x: last[0],
      y: last[1],
      dist: Math.round(Math.hypot(last[0] - playerCar.x, last[1] - playerCar.y)),
    };
    this.playerDistToFinish = this.finish.dist;
    this.rivalDistToFinish = Math.hypot(last[0] - car.x, last[1] - car.y);
    this.isPlayerLeading = this.playerDistToFinish <= this.rivalDistToFinish;

    sound.playBeep(true);
    onEvent?.(
      `🏁 KATUKISA (${this.currentTier.stars} ${this.currentTier.title})! ${car.name} haastoi — potti ${this.currentTier.reward} € (${this.finish.dist} m)!`,
      0.24
    );
    return true;
  }

  _driveChallenger(car, playerCar, dt) {
    if (car.spinoutTimer > 0) return;
    const pts = this.routePts;
    if (!pts.length) return;

    while (this.aiWpIdx < pts.length - 1) {
      const wp = pts[this.aiWpIdx];
      if (Math.hypot(wp.x - car.x, wp.y - car.y) < 22) {
        this.aiWpIdx++;
      } else {
        break;
      }
    }

    const lookIdx = Math.min(pts.length - 1, this.aiWpIdx + 2);
    const target = pts[lookIdx];
    const desired = Math.atan2(target.y - car.y, target.x - car.x);
    const diff = angleDiff(car.angle, desired);

    car.input.steer = Math.max(-1, Math.min(1, diff * 2.8));
    car.input.drift = Math.abs(diff) > 0.48 && car.speed > 20;

    // Genuine competitive street-racer pace! Scales with player's engine upgrades & NEVER slows down to let you win!
    const playerSpeedMult = playerCar.upgrades?.speedMult || 1.0;
    const tier = this.currentTier || RACER_TIERS[0];
    const pDist = Math.hypot(this.finish.x - playerCar.x, this.finish.y - playerCar.y);
    const rDist = Math.hypot(this.finish.x - car.x, this.finish.y - car.y);
    const behindPlayer = rDist - pDist; // positive => challenger is behind

    let paceMult = tier.pace * playerSpeedMult;
    if (behindPlayer > 45) {
      // Challenger pushes harder with nitro to catch back up!
      paceMult *= 1.07;
    }

    // Periodic straightaway nitro bursts!
    this.rivalTurboTimer -= dt;
    if (this.rivalTurboTimer <= 0 && Math.abs(diff) < 0.25 && car.speed > 18) {
      this.rivalTurboTimer = tier.turboCd;
      car.triggerTurbo(1.25);
    }

    car.aiSpeedFactor = paceMult;
    car.input.throttle = Math.abs(diff) > 1.05 && car.speed > 20 ? 0.55 : 1.0;

    // Fast recovery if clipped by traffic or wall
    if (car.speed < 2.8) {
      car.aiStuckTimer += dt;
      if (car.aiStuckTimer > 1.2) {
        car.input.throttle = -1;
        car.input.steer = -car.input.steer || 0.85;
        if (car.aiStuckTimer > 1.9) car.aiStuckTimer = 0;
      }
    } else {
      car.aiStuckTimer = Math.max(0, car.aiStuckTimer - dt * 2.5);
    }
  }

  _endRace(playerWon, playerCar, sound, onEvent, onCoinReward = null, customMsg = null) {
    const rivalName = this.challenger?.name || 'Vastustaja';
    const tier = this.currentTier || RACER_TIERS[0];
    if (this.challenger) {
      this.challenger.streetRacing = false;
      this.challenger.aiSpeedFactor = 1.0;
    }
    this.active = false;
    this.pendingInvite = null;
    this.challenger = null;
    this.routePts = [];
    this.finish = null;
    this.cooldown = 36 + Math.random() * 14;
    this.autoTriggerTimer = 50 + Math.random() * 18;

    if (playerWon) {
      this.wins++;
      const bonus = 1500;
      const coinBonus = tier.reward;
      playerCar.totalDriftScore += bonus;
      sound.playLapFanfare(true);
      onCoinReward?.(coinBonus, playerCar.x, playerCar.y, `KATUKISA +${coinBonus} €`, true);
      onEvent?.(
        customMsg || `🏆 VOITIT KATUKISAN (${rivalName} ${tier.stars})! +${coinBonus} € • Voittoputki: ${this.wins}`,
        0.28
      );
    } else {
      this.wins = 0;
      sound.playBeep(false);
      onEvent?.(`💨 HÄVISIT! ${rivalName} (${tier.stars}) karkasi maaliin — viritä autoa Autotallissa!`, 0.2);
    }
  }

  _cancelRace(onEvent) {
    if (this.challenger) {
      this.challenger.streetRacing = false;
      this.challenger.aiSpeedFactor = 1.0;
    }
    this.active = false;
    this.pendingInvite = null;
    this.challenger = null;
    this.routePts = [];
    this.finish = null;
    this.cooldown = 30 + Math.random() * 10;
    this.autoTriggerTimer = 46 + Math.random() * 16;
    onEvent?.('🏁 Katukisa päättyi — ajoit pois reitiltä.');
  }
}
