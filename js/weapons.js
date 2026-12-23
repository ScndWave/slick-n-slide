import { CONFIG } from './config.js';

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class WeaponSystem {
  constructor() {
    this.oils = [];
    this.missiles = [];
    this.pickups = [];
  }

  clear() {
    this.oils.length = 0;
    this.missiles.length = 0;
    this.pickups.length = 0;
  }

  spawnPickups(spawns) {
    this.pickups = spawns.map((s, idx) => ({
      id: idx,
      x: s.x,
      y: s.y,
      kind: s.kind,
      active: true,
      respawnTimer: 0,
      phase: idx * 0.9,
    }));
  }

  dropOil(car, sound) {
    if (car.oilCount <= 0 || car.oilCooldown > 0 || car.spinoutTimer > 0) return false;
    car.oilCount--;
    car.oilCooldown = CONFIG.OIL_COOLDOWN;
    car.oilImmunityTimer = 0.85;

    const backX = car.x - Math.cos(car.angle) * 3.8;
    const backY = car.y - Math.sin(car.angle) * 3.8;

    this.oils.push({
      x: backX,
      y: backY,
      onBridge: !!car.onBridge,
      ownerId: car.id,
      age: 0,
      maxAge: CONFIG.OIL_LIFETIME,
      radius: CONFIG.OIL_RADIUS,
      seed: Math.random() * 100,
    });

    if (car.role === 'player') sound.playOilDrop();
    return true;
  }

  fireMissile(car, sound) {
    if (car.missileCount <= 0 || car.missileCooldown > 0 || car.spinoutTimer > 0) return false;
    car.missileCount--;
    car.missileCooldown = CONFIG.MISSILE_COOLDOWN;

    const fwdX = car.x + Math.cos(car.angle) * 3.2;
    const fwdY = car.y + Math.sin(car.angle) * 3.2;

    this.missiles.push({
      x: fwdX,
      y: fwdY,
      onBridge: !!car.onBridge,
      angle: car.angle,
      speed: Math.max(CONFIG.MISSILE_SPEED, car.speed + 26),
      ownerId: car.id,
      age: 0,
      maxAge: CONFIG.MISSILE_LIFETIME,
    });

    if (car.role === 'player') sound.playMissileLaunch();
    return true;
  }

  update(dt, cars, cityMap, track, particles, sound, onEvent) {
    // 1. Oil Slicks — quick, tactical fishtail slip (~0.55s) instead of long dead spin!
    for (let i = this.oils.length - 1; i >= 0; i--) {
      const oil = this.oils[i];
      oil.age += dt;
      if (oil.age >= oil.maxAge) {
        this.oils.splice(i, 1);
        continue;
      }

      for (let c = 0; c < cars.length; c++) {
        const car = cars[c];
        if (!!car.onBridge !== !!oil.onBridge) continue;
        if (car.id === oil.ownerId && car.oilImmunityTimer > 0) continue;
        if (car.oilSlipTimer > 0.1 || car.spinoutTimer > 0.1) continue;
        const d = Math.hypot(car.x - oil.x, car.y - oil.y);
        if (d < oil.radius + CONFIG.CAR_RADIUS * 0.72) {
          car.triggerOilSlip();
          particles.spawnSmoke(car.x, car.y, 0, 0, 1.3, 'rgba(30, 35, 45, 0.6)');
          if (car.role === 'player') {
            sound.playCollision(0.5);
            onEvent?.(`🛢️ ${car.name}: ÖLJYLÄIKKÄ!`, 0.35);
          } else if (oil.ownerId === 'player' || oil.ownerId === 'player2') {
            onEvent?.(`🛢️ ${car.name} liukastui öljyläikkään!`, 0.15);
          }
          // Slick gets worn away faster after being hit
          oil.age += 9;
          break;
        }
      }
    }

    // 2. Missiles
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.age += dt;
      if (m.age >= m.maxAge) {
        particles.spawnExplosion(m.x, m.y);
        this.missiles.splice(i, 1);
        continue;
      }

      let bestTarget = null;
      let bestScore = Infinity;
      for (let c = 0; c < cars.length; c++) {
        const car = cars[c];
        if (car.id === m.ownerId) continue;
        const dx = car.x - m.x;
        const dy = car.y - m.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 68 || dist < 1) continue;
        const toTarget = Math.atan2(dy, dx);
        const diff = Math.abs(angleDiff(m.angle, toTarget));
        if (diff < 0.72) {
          const score = dist + diff * 30;
          if (score < bestScore) {
            bestScore = score;
            bestTarget = car;
          }
        }
      }

      if (bestTarget) {
        const desired = Math.atan2(bestTarget.y - m.y, bestTarget.x - m.x);
        const diff = angleDiff(m.angle, desired);
        const maxTurn = CONFIG.MISSILE_TURN_RATE * dt;
        m.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
      }

      m.x += Math.cos(m.angle) * m.speed * dt;
      m.y += Math.sin(m.angle) * m.speed * dt;

      particles.spawnFlame(
        m.x - Math.cos(m.angle) * 1.4,
        m.y - Math.sin(m.angle) * 1.4,
        -Math.cos(m.angle) * 8,
        -Math.sin(m.angle) * 8
      );
      if (Math.random() < 0.65) {
        particles.spawnSmoke(
          m.x - Math.cos(m.angle) * 1.8,
          m.y - Math.sin(m.angle) * 1.8,
          0,
          0,
          0.65,
          'rgba(203, 213, 225, 0.5)'
        );
      }

      let exploded = false;
      let hitCar = null;
      for (let c = 0; c < cars.length; c++) {
        const car = cars[c];
        if (!!car.onBridge !== !!m.onBridge) continue;
        if (car.id === m.ownerId && m.age < 0.25) continue;
        if (Math.hypot(car.x - m.x, car.y - m.y) < CONFIG.CAR_RADIUS + 1.15) {
          exploded = true;
          hitCar = car;
          break;
        }
      }

      if (!exploded) {
        const bHit = cityMap.resolveBuildingCollision(m.x, m.y, 0.7);
        if (bHit.hit) exploded = true;
      }

      if (exploded) {
        particles.spawnExplosion(m.x, m.y);
        const players = cars.filter((c) => c.role === 'player');
        const distToPlayer = players.length
          ? Math.min(...players.map((pl) => Math.hypot(pl.x - m.x, pl.y - m.y)))
          : 999;
        if (distToPlayer < 140) {
          sound.playExplosion();
        }
        for (let c = 0; c < cars.length; c++) {
          const car = cars[c];
          const d = Math.hypot(car.x - m.x, car.y - m.y);
          if (d < CONFIG.MISSILE_BLAST_RADIUS) {
            car.triggerSpinout(CONFIG.SPINOUT_MISSILE_DURATION);
            car.vx *= 0.55;
            car.vy *= 0.55;
            const pushAng = Math.atan2(car.y - m.y, car.x - m.x);
            car.vx += Math.cos(pushAng) * 8.5;
            car.vy += Math.sin(pushAng) * 8.5;
            if (car.role === 'player') {
              onEvent?.(`💥 ${car.name} sai ohjusosuman!`, 0.85);
            } else if ((m.ownerId === 'player' || m.ownerId === 'player2') && car === hitCar) {
              onEvent?.(`🚀 NAPAKYMPPI! ${car.name} sai osuman!`, 0.4);
            }
          }
        }
        this.missiles.splice(i, 1);
      }
    }

    // 3. Pickup Crates
    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      p.phase += dt * 3.2;
      if (!p.active) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) p.active = true;
        continue;
      }

      for (let c = 0; c < cars.length; c++) {
        const car = cars[c];
        if (car.role === 'traffic') continue;
        if (Math.hypot(car.x - p.x, car.y - p.y) < 3.9) {
          p.active = false;
          p.respawnTimer = CONFIG.PICKUP_RESPAWN;
          if (p.kind === 'oil') {
            car.oilCount = Math.min(CONFIG.MAX_OIL, car.oilCount + 2);
            if (car.role === 'player') {
              sound.playPickup();
              onEvent?.('🛢️ +2 Öljyläikkää!', 0);
            }
          } else if (p.kind === 'missile') {
            car.missileCount = Math.min(CONFIG.MAX_MISSILES, car.missileCount + 2);
            if (car.role === 'player') {
              sound.playPickup();
              onEvent?.('🚀 +2 Ohjusta!', 0);
            }
          } else if (p.kind === 'turbo') {
            car.triggerTurbo(CONFIG.TURBO_DURATION);
            if (car.role === 'player') {
              sound.playPickup();
              onEvent?.('⚡ TURBO BOOST!', 0.15);
            }
          }
          break;
        }
      }
    }
  }

  draw(ctx) {
    // 1. Oil slicks
    for (let i = 0; i < this.oils.length; i++) {
      const o = this.oils[i];
      const fade = Math.min(1, (o.maxAge - o.age) / 2.5);
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.globalAlpha = 0.88 * fade;

      ctx.fillStyle = '#090b10';
      ctx.beginPath();
      ctx.ellipse(0, 0, o.radius, o.radius * 0.78, o.seed, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(
        o.radius * 0.45,
        -o.radius * 0.25,
        o.radius * 0.55,
        o.radius * 0.42,
        o.seed + 1,
        0,
        Math.PI * 2
      );
      ctx.fill();

      const grad = ctx.createLinearGradient(-o.radius, -o.radius, o.radius, o.radius);
      grad.addColorStop(0, 'rgba(34, 211, 238, 0.35)');
      grad.addColorStop(0.5, 'rgba(168, 85, 247, 0.35)');
      grad.addColorStop(1, 'rgba(250, 204, 21, 0.25)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(
        -o.radius * 0.15,
        -o.radius * 0.1,
        o.radius * 0.62,
        o.radius * 0.38,
        o.seed + 0.5,
        0,
        Math.PI * 2
      );
      ctx.fill();

      ctx.restore();
    }

    // 2. Pickup Crates
    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      if (!p.active) continue;
      const bob = Math.sin(p.phase) * 0.25;
      const pulse = 1 + Math.sin(p.phase * 1.5) * 0.08;
      ctx.save();
      ctx.translate(p.x, p.y + bob);
      ctx.scale(pulse, pulse);

      const color =
        p.kind === 'missile' ? '#ff4d4d' : p.kind === 'oil' ? '#a855f7' : '#22d3ee';

      ctx.fillStyle = color;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.arc(0, 0, 2.7, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 1;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.38;
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(-1.6, -1.6, 3.2, 3.2, 0.6);
      } else {
        ctx.rect(-1.6, -1.6, 3.2, 3.2);
      }
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff';
      ctx.font = '800 1.9px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.kind === 'missile' ? '🚀' : p.kind === 'oil' ? '🛢' : '⚡', 0, 0.1);
      ctx.restore();
    }

    // 3. Missiles
    for (let i = 0; i < this.missiles.length; i++) {
      const m = this.missiles[i];
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.angle);

      ctx.fillStyle = 'rgba(255, 120, 0, 0.35)';
      ctx.beginPath();
      ctx.arc(0, 0, 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-1.3, -0.42, 2.2, 0.84);
      ctx.fillStyle = '#ff3b30';
      ctx.beginPath();
      ctx.moveTo(0.9, -0.45);
      ctx.lineTo(1.85, 0);
      ctx.lineTo(0.9, 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd60a';
      ctx.fillRect(-1.55, -0.75, 0.55, 1.5);

      ctx.restore();
    }
  }
}
