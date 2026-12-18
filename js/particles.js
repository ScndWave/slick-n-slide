/**
 * Particle & skid mark system for tire marks, drift smoke, flames, explosions, sparks.
 */
export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.skids = [];
    this.maxSkids = 900;
    this.maxParticles = 450;
  }

  clear() {
    this.particles.length = 0;
    this.skids.length = 0;
  }

  addSkid(x1, y1, x2, y2, alpha = 0.45, color = '#0a0d12', width = 0.55) {
    if (this.skids.length >= this.maxSkids) {
      this.skids.shift();
    }
    this.skids.push({ x1, y1, x2, y2, alpha, color, width, age: 0, maxAge: 18 });
  }

  spawnSmoke(x, y, vx = 0, vy = 0, size = 0.9, color = 'rgba(226, 232, 240, 0.5)') {
    if (this.particles.length >= this.maxParticles) return;
    this.particles.push({
      x,
      y,
      vx: vx + (Math.random() - 0.5) * 2.5,
      vy: vy + (Math.random() - 0.5) * 2.5,
      size,
      grow: 2.6,
      life: 0,
      maxLife: 0.45 + Math.random() * 0.35,
      color,
      kind: 'smoke',
    });
  }

  spawnFlame(x, y, vx, vy) {
    if (this.particles.length >= this.maxParticles) return;
    const colors = ['#ffd60a', '#ff7b00', '#ff3b30'];
    this.particles.push({
      x,
      y,
      vx: vx + (Math.random() - 0.5) * 3,
      vy: vy + (Math.random() - 0.5) * 3,
      size: 0.7 + Math.random() * 0.5,
      grow: -1.4,
      life: 0,
      maxLife: 0.22 + Math.random() * 0.14,
      color: colors[Math.floor(Math.random() * colors.length)],
      kind: 'glow',
    });
  }

  spawnSparks(x, y, count = 10) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const a = Math.random() * Math.PI * 2;
      const spd = 6 + Math.random() * 14;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 0.35 + Math.random() * 0.25,
        grow: -0.5,
        life: 0,
        maxLife: 0.22 + Math.random() * 0.18,
        color: i % 2 === 0 ? '#ffd60a' : '#fff7cc',
        kind: 'spark',
      });
    }
  }

  spawnExplosion(x, y) {
    // Shockwave ring
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 1.2,
      grow: 26,
      life: 0,
      maxLife: 0.36,
      color: '#ffd60a',
      kind: 'ring',
    });
    // Fireballs
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 16;
      const palette = ['#fff7cc', '#ffd60a', '#ff6b00', '#ff3b30', '#475569'];
      this.particles.push({
        x: x + (Math.random() - 0.5) * 1.4,
        y: y + (Math.random() - 0.5) * 1.4,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 1.0 + Math.random() * 1.3,
        grow: 3.0,
        life: 0,
        maxLife: 0.4 + Math.random() * 0.45,
        color: palette[Math.floor(Math.random() * palette.length)],
        kind: 'smoke',
      });
    }
    this.spawnSparks(x, y, 16);
  }

  spawnWaterSplash(x, y) {
    // Expanding white/cyan water ripple rings
    for (let r = 0; r < 2; r++) {
      this.particles.push({
        x,
        y,
        vx: 0,
        vy: 0,
        size: 1.4 + r * 1.1,
        grow: 14 + r * 5,
        life: 0,
        maxLife: 0.75 + r * 0.25,
        color: r === 0 ? '#e0f2fe' : '#38bdf8',
        kind: 'ring',
      });
    }
    // Splash droplets
    for (let i = 0; i < 20; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const a = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 11;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 1.2,
        y: y + (Math.random() - 0.5) * 1.2,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 0.55 + Math.random() * 0.7,
        grow: 0.6,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        color: i % 2 === 0 ? '#bae6fd' : '#ffffff',
        kind: 'smoke',
      });
    }
  }

  update(dt) {
    for (let i = this.skids.length - 1; i >= 0; i--) {
      const s = this.skids[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        this.skids.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.max(0, 1 - 3.2 * dt);
      p.vy *= Math.max(0, 1 - 3.2 * dt);
      p.size = Math.max(0.1, p.size + p.grow * dt);
    }
  }

  drawSkids(ctx) {
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < this.skids.length; i++) {
      const s = this.skids[i];
      const fade = 1 - s.age / s.maxAge;
      ctx.globalAlpha = s.alpha * fade;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawParticles(ctx) {
    ctx.save();
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const t = 1 - p.life / p.maxLife;
      ctx.globalAlpha = Math.max(0, t);
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 0.65 * t + 0.15;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
