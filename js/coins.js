import { CONFIG } from './config.js';

/**
 * Collectible Joensuu Road Coins (+5 €) + Rare Diamond Coins (+25 €) + Rising Floating Popups!
 * Balanced economy so earning upgrades feels genuinely rewarding.
 */

export class CoinManager {
  constructor() {
    this.coins = [];
    this.popups = [];
    this.comboStep = 0;
    this.comboResetTimer = 0;
    this.maintainTimer = 0;
  }

  clear() {
    this.coins.length = 0;
    this.popups.length = 0;
    this.comboStep = 0;
    this.comboResetTimer = 0;
    this.maintainTimer = 0;
  }

  addPopup(x, y, text, color = '#fde047') {
    // Keep floating popups uncluttered (max 4 visible, staggered Z height so text never overlaps!)
    if (this.popups.length >= 4) this.popups.shift();
    const zStagger = 2.8 + (this.popups.length % 3) * 1.65;
    this.popups.push({
      x,
      y,
      z: zStagger,
      text,
      color,
      life: 0,
      maxLife: 1.05,
    });
  }

  /**
   * Spawns balanced coin arcs along a Race track!
   */
  spawnForTrack(track) {
    this.clear();
    if (!track || !track.points || track.points.length < 8) return;
    const pts = track.points;
    for (let i = 8; i < pts.length; i += 22) {
      const isBig = i % 66 === 0;
      const count = isBig ? 1 : 3;
      for (let k = 0; k < count; k++) {
        const pt = pts[(i + k) % pts.length];
        if (!pt) continue;
        this.coins.push({
          x: pt.x,
          y: pt.y,
          value: isBig ? 25 : 5,
          diamond: isBig,
          phase: (i + k) * 0.4,
          respawn: 0,
        });
      }
    }
  }

  /**
   * Spawns bonus coins through Pilkon Citymarket stunt gates!
   */
  spawnForStunt(stunt) {
    this.clear();
    if (!stunt || !stunt.gates) return;
    for (let i = 0; i < stunt.gates.length; i++) {
      const g = stunt.gates[i];
      this.coins.push({
        x: g.x,
        y: g.y,
        value: g.isFinish ? 25 : 8,
        diamond: !!g.isFinish,
        phase: i * 0.5,
        respawn: 0,
      });
    }
  }

  /**
   * Maintains spaced-out ribbons of collectible golden coins along Joensuu streets around the player!
   */
  maintainFreemode(world, playerCar, dt) {
    if (!playerCar || !world.roadEdges.length) return;
    this.maintainTimer -= dt;
    if (this.maintainTimer > 0) return;
    this.maintainTimer = 1.05;

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      if (Math.hypot(c.x - playerCar.x, c.y - playerCar.y) > 460) {
        this.coins.splice(i, 1);
      }
    }

    // Keep ~26 coins scattered across nearby Joensuu streets (meaningful pickup, not flooding!)
    let attempts = 0;
    while (this.coins.length < 26 && attempts < 12) {
      attempts++;
      const edgeIdx = world.getRandomNearbyRoadEdge(playerCar.x, playerCar.y, 55, 380);
      if (edgeIdx === -1) break;
      const edge = world.roadEdges[edgeIdx];
      if (!edge || !edge.pts || edge.pts.length < 2) continue;

      const midPt = edge.pts[Math.floor(edge.pts.length * 0.5)];
      if (this.coins.some((c) => Math.hypot(c.x - midPt[0], c.y - midPt[1]) < 56)) continue;

      const isDiamond = Math.random() < 0.09;
      if (isDiamond) {
        this.coins.push({
          x: midPt[0],
          y: midPt[1],
          value: 25,
          diamond: true,
          phase: Math.random() * 6,
          respawn: 0,
        });
      } else {
        const a = edge.pts[0];
        const b = edge.pts[edge.pts.length - 1];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = Math.hypot(dx, dy);
        if (len < 22) continue;
        const count = Math.min(4, Math.max(2, Math.floor(len / 20)));
        for (let k = 0; k < count; k++) {
          const t = (k + 1) / (count + 1);
          this.coins.push({
            x: a[0] + dx * t,
            y: a[1] + dy * t,
            value: 5,
            diamond: false,
            phase: k * 0.55,
            respawn: 0,
          });
        }
      }
    }

    // Bonus diamond coins on Pilkon parking lot & Joensuu Airport runway when nearby!
    const specials = [
      { x: CONFIG.PILKKO_LOT.x, y: CONFIG.PILKKO_LOT.y },
      { x: CONFIG.AIRPORT.apronX, y: CONFIG.AIRPORT.apronY },
      { x: CONFIG.AIRPORT.runwayX, y: CONFIG.AIRPORT.runwayY },
    ];
    for (const sp of specials) {
      if (Math.hypot(sp.x - playerCar.x, sp.y - playerCar.y) < 320) {
        if (!this.coins.some((c) => Math.hypot(c.x - sp.x, c.y - sp.y) < 32)) {
          this.coins.push({
            x: sp.x,
            y: sp.y,
            value: 25,
            diamond: true,
            phase: 0,
            respawn: 0,
          });
        }
      }
    }
  }

  update(dt, playerCar, garage, sound, respawnInPlace = false, onCoinPicked = null) {
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life += dt;
      p.z += dt * 4.8;
      if (p.life >= p.maxLife) {
        this.popups.splice(i, 1);
      }
    }

    if (!playerCar || playerCar.hazardState) return;

    const pickupR = CONFIG.CAR_RADIUS + 2.8;
    const magnetR = CONFIG.CAR_RADIUS + 6.0;

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      if (c.respawn > 0) {
        c.respawn -= dt;
        continue;
      }

      const dx = playerCar.x - c.x;
      const dy = playerCar.y - c.y;
      const dist = Math.hypot(dx, dy);

      if (dist < magnetR && dist > 0.1) {
        const pull = Math.min(1, dt * 10);
        c.x += dx * pull;
        c.y += dy * pull;
      }

      if (dist < pickupR) {
        const gained = garage.addCoins(c.value);
        this.comboStep = Math.min(8, this.comboStep + 1);
        this.comboResetTimer = 1.6;
        sound.playCoin(c.diamond ? 8 : this.comboStep);
        onCoinPicked?.(gained, c.diamond);
        this.addPopup(
          c.x,
          c.y,
          c.diamond ? `💎 +${gained} €` : `+${gained} €`,
          c.diamond ? '#38bdf8' : '#fde047'
        );

        if (respawnInPlace) {
          c.respawn = 24;
        } else {
          this.coins.splice(i, 1);
        }
      }
    }
  }

  draw3D(ctx, worldToScreen, proj, minX, minY, maxX, maxY, timeSec) {
    const vp = proj.vp;

    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (c.respawn > 0) continue;
      if (c.x < minX - 10 || c.x > maxX + 10 || c.y < minY - 10 || c.y > maxY + 10) continue;

      const bob = 1.15 + Math.sin(timeSec * 4.5 + c.phase) * 0.32;
      const sh = worldToScreen(c.x, c.y, 0.05, proj);
      if (sh.x < vp.x - 24 || sh.x > vp.x + vp.w + 24 || sh.y < vp.y - 24 || sh.y > vp.y + vp.h + 24) {
        continue;
      }
      const pos = worldToScreen(c.x, c.y, proj.isChase ? bob : 0.4, proj);
      const r = Math.max(c.diamond ? 7.5 : 5.4, proj.zoom * (c.diamond ? 1.15 : 0.78));
      const spinW = Math.max(0.24, Math.abs(Math.cos(timeSec * 3.8 + c.phase)));

      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.ellipse(sh.x, sh.y, r * 0.9, r * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      if (c.diamond) {
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.scale(spinW, 1);
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.15);
        ctx.lineTo(r * 0.95, 0);
        ctx.lineTo(0, r * 1.15);
        ctx.lineTo(-r * 0.95, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.scale(spinW, 1);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    for (let i = 0; i < this.popups.length; i++) {
      const p = this.popups[i];
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      const scr = worldToScreen(p.x, p.y, p.z, proj);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 13px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(8, 12, 20, 0.9)';
      ctx.fillText(p.text, scr.x + 1.2, scr.y + 1.2);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, scr.x, scr.y);
      ctx.restore();
    }
  }
}
