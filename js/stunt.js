import { CONFIG } from './config.js';

/**
 * Pilkon K-Citymarketin Temppurata (Cone Slalom / Gymkhana Mode).
 * Positioned directly at real Pilkon Citymarket parking lot (Linjatie, Joensuu).
 */

export const STUNT_COURSES = [
  {
    id: 'pujottelu',
    name: 'Pujottelu (Slalom)',
    subtitle: 'Rytmikäs kartiopujottelu ja tiukka neulansilmä Citymarketin parkkipaikalla',
    goldTime: 24,
    silverTime: 32,
  },
  {
    id: 'kahdeksikko',
    name: 'Kahdeksikko (Drift 8)',
    subtitle: 'Kaksi isoa sladikierrosta kartiosaarekkeiden ympäri — puhdasta Mini-driftausta!',
    goldTime: 26,
    silverTime: 35,
  },
  {
    id: 'gymkhana',
    name: 'Gymkhana Pro',
    subtitle: 'Pujottelu, 360° donitsikierros keskitornin ympäri ja shikaanimaali!',
    goldTime: 32,
    silverTime: 42,
  },
];

function lotToWorld(lx, ly) {
  const lot = CONFIG.PILKKO_LOT;
  const c = Math.cos(lot.angle);
  const s = Math.sin(lot.angle);
  return {
    x: lot.x + lx * c - ly * s,
    y: lot.y + lx * s + ly * c,
  };
}

export function isInsidePilkkoLot(x, y) {
  const lot = CONFIG.PILKKO_LOT;
  const dx = x - lot.x;
  const dy = y - lot.y;
  const c = Math.cos(-lot.angle);
  const s = Math.sin(-lot.angle);
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) <= lot.w * 0.54 && Math.abs(ly) <= lot.h * 0.54;
}

/**
 * Draws the realistic paved Pilkon K-Citymarket parking lot (asphalt pad, white parking bays,
 * driving lanes, zebra crossing, cart shelter lines) onto the ground layer.
 */
export function drawPilkkoLotGround(ctx) {
  const lot = CONFIG.PILKKO_LOT;
  const hw = lot.w * 0.5;
  const hh = lot.h * 0.5;

  ctx.save();
  ctx.translate(lot.x, lot.y);
  ctx.rotate(lot.angle);

  // Outer curb & wide clean parking asphalt
  ctx.fillStyle = '#1c222b';
  ctx.fillRect(-hw - 3, -hh - 3, lot.w + 6, lot.h + 6);

  ctx.fillStyle = '#333b46';
  ctx.fillRect(-hw, -hh, lot.w, lot.h);

  // Subtle asphalt perimeter border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 0.7;
  ctx.strokeRect(-hw + 1.5, -hh + 1.5, lot.w - 3, lot.h - 3);

  // Authentic white parking bay markings along north & south edges
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = 0.42;
  for (let bx = -hw + 12; bx <= hw - 12; bx += 7.5) {
    // Top row bays
    ctx.beginPath();
    ctx.moveTo(bx, -hh + 3);
    ctx.lineTo(bx, -hh + 13);
    ctx.stroke();
    // Bottom row bays
    ctx.beginPath();
    ctx.moveTo(bx, hh - 3);
    ctx.lineTo(bx, hh - 13);
    ctx.stroke();
  }

  // Central dashed parking aisles
  ctx.setLineDash([4, 5]);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.beginPath();
  ctx.moveTo(-hw + 10, -18);
  ctx.lineTo(hw - 10, -18);
  ctx.moveTo(-hw + 10, 18);
  ctx.lineTo(hw - 10, 18);
  ctx.stroke();
  ctx.setLineDash([]);

  // Storefront pedestrian zebra crossing on the west/north entrance
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  for (let z = -22; z <= 22; z += 4.2) {
    ctx.fillRect(-hw + 4, z, 7.5, 2.0);
  }

  // Iconic orange Citymarket painted lot emblem
  ctx.fillStyle = 'rgba(249, 115, 22, 0.22)';
  ctx.fillRect(-38, -hh + 1, 76, 8);
  ctx.font = '900 5.2px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 237, 213, 0.75)';
  ctx.fillText('K-CITYMARKET PILKKO • TEMPPUPARKKI', 0, -hh + 5);

  ctx.restore();
}

export class StuntManager {
  constructor() {
    this.active = false;
    this.freePlay = false;
    this.course = null;
    this.cones = [];
    this.gates = [];
    this.nextGateIdx = 0;
    this.elapsed = 0;
    this.knockedCount = 0;
    this.finished = false;
    this.finalTime = 0;
    this.startSpawn = null;
  }

  reset() {
    this.active = false;
    this.freePlay = false;
    this.course = null;
    this.cones = [];
    this.gates = [];
    this.nextGateIdx = 0;
    this.elapsed = 0;
    this.knockedCount = 0;
    this.finished = false;
    this.finalTime = 0;
    this.startSpawn = null;
  }

  /**
   * Populates Pilkon K-Citymarket parking lot with interactive knockable slalom & drift cones
   * during Freemode too, so visiting Pilkko in open-world always has traffic cones to weave through!
   */
  setupFreePlayCones() {
    this.reset();
    this.active = true;
    this.freePlay = true;

    const addCone = (lx, ly) => {
      const p = lotToWorld(lx, ly);
      this.cones.push({
        x: p.x,
        y: p.y,
        vx: 0,
        vy: 0,
        knocked: false,
        tilt: 0,
        spin: 0,
        rot: Math.random() * Math.PI * 2,
      });
    };

    // Border safety cones around the parking lot
    for (let x = -72; x <= 72; x += 20) {
      addCone(x, -46);
      addCone(x, 46);
    }

    // Center slalom row along the main aisle (fun straight weave!)
    for (let x = -54; x <= 54; x += 13.5) {
      addCone(x, 0);
    }

    // North & south chicane pairs
    for (let x = -46; x <= 46; x += 23) {
      addCone(x, -22);
      addCone(x + 8, -30);
      addCone(x, 22);
      addCone(x + 8, 30);
    }

    // Two circular drift-donut cone rings on the east & west sides
    for (const cx of [-34, 34]) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 3) {
        addCone(cx + Math.cos(a) * 8.5, Math.sin(a) * 8.5 + (cx < 0 ? 18 : -18));
      }
    }
  }

  startCourse(courseId) {
    this.reset();
    const def = STUNT_COURSES.find((c) => c.id === courseId) || STUNT_COURSES[0];
    this.course = def;
    this.active = true;

    const addCone = (lx, ly) => {
      const p = lotToWorld(lx, ly);
      this.cones.push({
        x: p.x,
        y: p.y,
        vx: 0,
        vy: 0,
        knocked: false,
        tilt: 0,
        spin: 0,
        rot: Math.random() * Math.PI * 2,
      });
    };

    const addGate = (lx, ly, dirAngleLocal, width = 13.5, isFinish = false) => {
      const center = lotToWorld(lx, ly);
      const worldAngle = CONFIG.PILKKO_LOT.angle + dirAngleLocal;
      const half = width * 0.5;
      const px = -Math.sin(dirAngleLocal) * half;
      const py = Math.cos(dirAngleLocal) * half;
      addCone(lx + px, ly + py);
      addCone(lx - px, ly - py);
      this.gates.push({
        x: center.x,
        y: center.y,
        angle: worldAngle,
        width,
        radius: half + 2.5,
        isFinish,
        passed: false,
      });
    };

    // Border safety cones along the parking lot edges
    for (let x = -72; x <= 72; x += 18) {
      addCone(x, -46);
      addCone(x, 46);
    }

    if (def.id === 'pujottelu') {
      // Slalom Sprint: start west -> rhythmic zig-zag slalom east -> sweeping hairpin -> return slalom west!
      const sp = lotToWorld(-68, 22);
      this.startSpawn = { x: sp.x, y: sp.y, angle: CONFIG.PILKKO_LOT.angle };

      // Outbound slalom cones down center line + alternating gates
      addGate(-42, 22, 0, 14);
      addCone(-26, 22);
      addGate(-14, 12, 0, 14);
      addCone(0, 22);
      addGate(14, 30, 0, 14);
      addCone(28, 22);
      addGate(44, 14, -0.35, 15);
      // Sweeping east hairpin around triple-cone island
      addCone(56, 0);
      addCone(56, 5);
      addCone(56, -5);
      addGate(64, -2, -Math.PI * 0.5, 16);
      // Return lane west with high-speed drift chicane
      addGate(42, -24, Math.PI, 15);
      addCone(24, -24);
      addGate(10, -14, Math.PI, 14);
      addCone(-6, -24);
      addGate(-22, -30, Math.PI, 14);
      addGate(-52, -22, Math.PI, 15, true);
    } else if (def.id === 'kahdeksikko') {
      // Figure-8 Drift Arena around two big cone islands!
      const sp = lotToWorld(-66, 0);
      this.startSpawn = { x: sp.x, y: sp.y, angle: CONFIG.PILKKO_LOT.angle };

      // Left island (-28, 0) & Right island (+28, 0)
      for (const cx of [-28, 28]) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
          addCone(cx + Math.cos(a) * 10.5, Math.sin(a) * 10.5);
        }
      }

      // Figure-8 gate sequence
      addGate(-28, 24, 0, 16);
      addGate(0, 0, -0.7, 16);
      addGate(28, -24, 0, 16);
      addGate(52, 0, Math.PI * 0.5, 16);
      addGate(28, 24, Math.PI, 16);
      addGate(0, 0, Math.PI + 0.7, 16);
      addGate(-28, -24, Math.PI, 16);
      addGate(-52, 0, Math.PI * 0.5, 16);
      // Second sweep finish
      addGate(-28, 24, 0, 16);
      addGate(0, 0, -0.7, 16, true);
    } else {
      // Gymkhana Pro: Slalom + 360° Donut Ring + Tight Finish Chicane!
      const sp = lotToWorld(-68, -24);
      this.startSpawn = { x: sp.x, y: sp.y, angle: CONFIG.PILKKO_LOT.angle };

      // Opening fast slalom
      addGate(-44, -24, 0, 13.5);
      addCone(-28, -24);
      addGate(-14, -14, 0, 13.5);
      // Central 360° donut tower at (14, 0)
      addCone(14, 0);
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 3) {
        addCone(14 + Math.cos(a) * 6.5, Math.sin(a) * 6.5);
      }
      addGate(14, -22, 0, 15);
      addGate(36, 0, Math.PI * 0.5, 15);
      addGate(14, 24, Math.PI, 15);
      addGate(-8, 0, -Math.PI * 0.5, 15);
      // Exit into east hairpin
      addGate(18, -24, 0, 15);
      addGate(58, -8, Math.PI * 0.5, 16);
      addGate(48, 28, Math.PI, 15);
      // Final slalom weave to checkered gate
      addCone(20, 26);
      addGate(4, 18, Math.PI, 13.5);
      addCone(-14, 26);
      addGate(-32, 30, Math.PI, 13.5);
      addGate(-58, 20, Math.PI, 15, true);
    }
  }

  update(dt, players, sound, onEvent, onFinish) {
    if (!this.active || this.finished) return;
    if (!this.freePlay) this.elapsed += dt;

    // 1. Update cone physics & collisions against cars!
    for (let i = 0; i < this.cones.length; i++) {
      const cone = this.cones[i];
      if (cone.vx !== 0 || cone.vy !== 0) {
        cone.x += cone.vx * dt;
        cone.y += cone.vy * dt;
        cone.vx *= Math.max(0, 1 - 4.2 * dt);
        cone.vy *= Math.max(0, 1 - 4.2 * dt);
        cone.rot += cone.spin * dt;
        cone.spin *= Math.max(0, 1 - 3.5 * dt);
        if (Math.hypot(cone.vx, cone.vy) < 0.15) {
          cone.vx = 0;
          cone.vy = 0;
        }
      }

      for (let p = 0; p < players.length; p++) {
        const car = players[p];
        const dx = cone.x - car.x;
        const dy = cone.y - car.y;
        const dist = Math.hypot(dx, dy);
        if (dist < CONFIG.CAR_RADIUS + 0.75) {
          const nx = dist > 0.01 ? dx / dist : Math.cos(car.angle);
          const ny = dist > 0.01 ? dy / dist : Math.sin(car.angle);
          const kick = Math.max(9, car.speed * 1.25);
          cone.vx = car.vx * 0.8 + nx * kick;
          cone.vy = car.vy * 0.8 + ny * kick;
          cone.spin = (Math.random() < 0.5 ? 1 : -1) * (8 + Math.random() * 8);
          cone.tilt = 1;
          if (!cone.knocked) {
            cone.knocked = true;
            this.knockedCount++;
            sound.playConeHit();
            if (!this.freePlay) {
              onEvent?.(`⚠️ Kartio kaatui! (+1.5s sakko)`, 0.12);
            }
          }
        }
      }
    }

    if (this.freePlay) return;

    // 2. Check active gate passage
    const gate = this.gates[this.nextGateIdx];
    if (!gate) return;
    for (let p = 0; p < players.length; p++) {
      const car = players[p];
      if (Math.hypot(car.x - gate.x, car.y - gate.y) < gate.radius) {
        gate.passed = true;
        this.nextGateIdx++;
        if (gate.isFinish || this.nextGateIdx >= this.gates.length) {
          this.finished = true;
          this.finalTime = this.elapsed + this.knockedCount * 1.5;
          sound.playLapFanfare(true);
          onFinish?.(this.getSummary(players[0]));
        } else {
          sound.playPickup();
        }
        break;
      }
    }
  }

  getSummary(playerCar) {
    const rawTime = this.elapsed;
    const penalty = this.knockedCount * 1.5;
    const total = rawTime + penalty;
    const medal =
      total <= this.course.goldTime
        ? '🥇 KULTA!'
        : total <= this.course.silverTime
        ? '🥈 HOPEA!'
        : '🥉 PRONSSI!';
    return {
      courseName: this.course.name,
      rawTime,
      penalty,
      totalTime: total,
      knocked: this.knockedCount,
      driftScore: playerCar ? playerCar.totalDriftScore + playerCar.driftComboScore : 0,
      medal,
    };
  }
}
