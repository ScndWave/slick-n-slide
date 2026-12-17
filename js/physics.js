import { CONFIG } from './config.js';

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
  onPlayerCarHit
) {
  const r = CONFIG.CAR_RADIUS;

  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];
    const prevX = car.x;
    const prevY = car.y;

    // 1. Shrunk building collisions (exact real-world spots, plenty of wide street clearance!)
    const bHit = world.resolveBuildingCollision(car.x, car.y, r);
    if (bHit.hit) {
      car.x = bHit.x;
      car.y = bHit.y;
      const vn = car.vx * bHit.nx + car.vy * bHit.ny;
      if (vn < 0) {
        const impact = Math.abs(vn);
        car.vx -= 1.35 * vn * bHit.nx;
        car.vy -= 1.35 * vn * bHit.ny;
        car.vx *= 0.85;
        car.vy *= 0.85;
        if (impact > 7) {
          particles.spawnSparks(car.x - bHit.nx * r, car.y - bHit.ny * r, 7);
          if (car.role === 'player') {
            sound.playCollision(Math.min(1, impact / 28));
            onPlayerImpact?.(Math.min(0.85, impact / 30));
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
            if (impact > 6) {
              particles.spawnSparks(car.x - hit.nx * r, car.y - hit.ny * r, 6);
              if (car.role === 'player') {
                sound.playCollision(Math.min(1, impact / 25));
                onPlayerImpact?.(Math.min(0.75, impact / 28));
              }
            }
          }
        }
      }
    }

    // 3. Water riverbank guard (if NOT on a bridge!)
    if (!car.onBridge && world.isInWater(car.x, car.y)) {
      const dx = prevX - car.x;
      const dy = prevY - car.y;
      const d = Math.hypot(dx, dy) || 1;
      car.x = prevX + (dx / d) * 1.3;
      car.y = prevY + (dy / d) * 1.3;
      car.vx = -car.vx * 0.45;
      car.vy = -car.vy * 0.45;
      if (car.role === 'player') sound.playCollision(0.45);
    }
  }

  // 4. Car-to-car arcade collisions
  const minDist = r * 2.02;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const c = cars[j];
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
            const other = a.role === 'player' ? c : a;
            sound.playCollision(Math.min(1, impact / 24));
            onPlayerImpact?.(Math.min(0.85, impact / 25));
            onPlayerCarHit?.(other, impact);
          }
        }
      }
    }
  }
}
