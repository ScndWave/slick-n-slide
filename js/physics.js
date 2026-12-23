import { CONFIG } from './config.js';
import { resolveLandmarkCollision } from './landmarks3d.js';

function segmentPush(px, py, ax, ay, bx, by, radius) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 0.0001) {
    t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  const ex = px - cx;
  const ey = py - cy;
  const dist = Math.hypot(ex, ey);
  if (dist < radius && dist > 1e-5) {
    const nx = ex / dist;
    const ny = ey / dist;
    return { hit: true, nx, ny, push: radius - dist };
  }
  return { hit: false };
}

/**
 * Resolve world collisions in the unbounded Dynamic Joensuu World!
 * Reports player-vs-car hits via onPlayerCarHit so PoliceSystem reacts to collisions!
 */
export function resolveWorldCollisions(
  cars,
  world,
  track,
  particles,
  sound,
  onPlayerImpact,
  onPlayerCarHit,
  onHazardEvent,
  damageEnabled = false
) {
  const r = CONFIG.CAR_RADIUS;

  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];
    if (car.hazardState || car.jumpZ > 1.8) continue;

    // 1. Shrunk OSM building collisions + Solid 3D Joensuu Landmark collisions!
    const bHit = world.resolveBuildingCollision(car.x, car.y, r);
    const lHit = !bHit.hit ? resolveLandmarkCollision(car.x, car.y, r) : { hit: false };
    const wallHit = bHit.hit ? bHit : lHit;
    if (wallHit.hit) {
      car.x = wallHit.x;
      car.y = wallHit.y;
      const vn = car.vx * wallHit.nx + car.vy * wallHit.ny;
      if (vn < 0) {
        const impact = Math.abs(vn);
        const keep = car.impactKeepMult || 0.85;
        car.vx -= 1.35 * vn * wallHit.nx;
        car.vy -= 1.35 * vn * wallHit.ny;
        car.vx *= keep;
        car.vy *= keep;
        if (impact > 6) {
          particles.spawnSparks(car.x - wallHit.nx * r, car.y - wallHit.ny * r, 7);
          if (car.role === 'player') {
            if (damageEnabled && impact > 9.5) {
              car.takeDamage((impact - 7.5) * 1.4);
            }
            sound.playCollision(Math.min(1, impact / 22));
            onPlayerImpact?.(Math.min(0.85, impact / 24));
          }
        }
      }
    }

    // 2. Race track side-street barricades (Race mode only)
    if (track && track.barriers) {
      for (let k = 0; k < track.barriers.length; k++) {
        const bar = track.barriers[k];
        if (Math.abs(car.x - bar.cx) > bar.len + 6 || Math.abs(car.y - bar.cy) > bar.len + 6) {
          continue;
        }
        const hit = segmentPush(car.x, car.y, bar.ax, bar.ay, bar.bx, bar.by, r + 0.55);
        if (hit.hit) {
          car.x += hit.nx * hit.push;
          car.y += hit.ny * hit.push;
          const vn = car.vx * hit.nx + car.vy * hit.ny;
          if (vn < 0) {
            const impact = Math.abs(vn);
            car.vx -= 1.45 * vn * hit.nx;
            car.vy -= 1.45 * vn * hit.ny;
            car.vx *= 0.82;
            car.vy *= 0.82;
            if (impact > 5.5) {
              particles.spawnSparks(car.x - hit.nx * r, car.y - hit.ny * r, 6);
              if (car.role === 'player') {
                sound.playCollision(Math.min(1, impact / 22));
                onPlayerImpact?.(Math.min(0.75, impact / 24));
              }
            }
          }
        }
      }
    }

    // 3. Bridge drop-off (falling off the SIDE of an elevated bridge — NEVER triggered by safe portal exits or underpasses!) & Water splash
    const safePortalExit = car.onGroundRoad && car.nearBridgePortal;
    if (car.wasOnBridge && !car.onBridge && !safePortalExit) {
      car.enterBridgeFall(particles, sound, onHazardEvent);
    } else if (!car.onBridge && world.isInWater(car.x, car.y)) {
      car.enterWater(particles, sound, onHazardEvent);
    }
  }

  // 4. Car-to-car arcade collisions (layer-aware: cars on a bridge pass cleanly over cars on an underpass below!)
  const minDist = r * 2.02;
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    if (a.hazardState || a.jumpZ > 1.8) continue;
    for (let j = i + 1; j < cars.length; j++) {
      const c = cars[j];
      if (c.hazardState || c.jumpZ > 1.8) continue;
      if (Math.abs((a.bridgeZ || 0) - (c.bridgeZ || 0)) > 1.1) continue;
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDist * minDist || distSq < 1e-6) continue;

      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) * 0.52;

      a.x -= nx * overlap;
      a.y -= ny * overlap;
      c.x += nx * overlap;
      c.y += ny * overlap;

      const rvx = c.vx - a.vx;
      const rvy = c.vy - a.vy;
      const velAlongNormal = rvx * nx + rvy * ny;
      if (velAlongNormal < 0) {
        const impulse = -velAlongNormal * 0.72;
        a.vx -= nx * impulse;
        a.vy -= ny * impulse;
        c.vx += nx * impulse;
        c.vy += ny * impulse;

        const impact = Math.abs(velAlongNormal);
        if (impact > 5) {
          particles.spawnSparks((a.x + c.x) * 0.5, (a.y + c.y) * 0.5, 8);
          if (a.role === 'player' || c.role === 'player') {
            const pCar = a.role === 'player' ? a : c;
            const other = a.role === 'player' ? c : a;
            if (damageEnabled && impact > 9.0) {
              pCar.takeDamage((impact - 7.0) * (other.role === 'police' ? 1.5 : 1.1));
            }
            sound.playCollision(Math.min(1, impact / 24));
            onPlayerImpact?.(Math.min(0.85, impact / 25));
            onPlayerCarHit?.(other, impact);
          }
        }
      }
    }
  }
}
