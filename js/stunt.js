import { CONFIG } from './config.js';

/**
 * Pilkon K-Citymarketin Temppurata (Cone Slalom / Gymkhana Mode).
 * Positioned directly at real Pilkon Citymarket parking lot (Linjatie, Joensuu).
 */

export const STUNT_COURSES = [
  {
    id: 'pujottelu',
    name: 'Laaja Pujottelu (Slalom)',
    subtitle: 'Avara, vauhdikas kartiopujottelu ja pitkä neulansilmä — tilaa kunnon sladeille!',
    goldTime: 26,
    silverTime: 35,
  },
  {
    id: 'kahdeksikko',
    name: 'Iso Kahdeksikko (Drift 8)',
    subtitle: 'Kaksi avaraa sladikierrosta isojen kääntösaarekkeiden ympäri — puhdasta driftausta!',
    goldTime: 28,
    silverTime: 38,
  },
  {
    id: 'gymkhana',
    name: 'Gymkhana Pro (Avoin)',
    subtitle: 'Vauhdikas S-mutka, iso 360° donitsikierros ja leveä shikaanimaali!',
    goldTime: 34,
    silverTime: 45,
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

  // Authentic white parking bay markings along far north & south edges
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 0.5;
  for (let bx = -hw + 18; bx <= hw - 18; bx += 11) {
    ctx.beginPath();
    ctx.moveTo(bx, -hh + 3);
    ctx.lineTo(bx, -hh + 15);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx, hh - 3);
    ctx.lineTo(bx, hh - 15);
    ctx.stroke();
  }

  // Wide central dashed drift lanes
  ctx.setLineDash([6, 8]);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  ctx.moveTo(-hw + 16, -34);
  ctx.lineTo(hw - 16, -34);
  ctx.moveTo(-hw + 16, 34);
  ctx.lineTo(hw - 16, 34);
  ctx.stroke();
  ctx.setLineDash([]);

  // Storefront pedestrian zebra crossing on the west entrance
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  for (let z = -34; z <= 34; z += 5.2) {
    ctx.fillRect(-hw + 4, z, 9.0, 2.4);
  }

  // Iconic orange Citymarket painted lot emblem
  ctx.fillStyle = 'rgba(249, 115, 22, 0.22)';
  ctx.fillRect(-58, -hh + 2, 116, 11);
  ctx.font = '900 7.0px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 237, 213, 0.78)';
  ctx.fillText('K-CITYMARKET PILKKO • SLADIPARKKI', 0, -hh + 7.5);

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
   * Populates Pilkon K-Citymarket parking lot with spacious, wide-drift slalom cones
   * during Freemode too — plenty of room for huge sideways Mini Cooper slides!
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

    // Wide, uncluttered 6-cone slalom row down the center (42m between cones — huge drift room!)
    for (let x = -105; x <= 105; x += 42) {
      addCone(x, 0);
    }

    // Two wide open drift-donut apex clusters on north & south sides
    for (const [cx, cy] of [[-55, -52], [55, 52]]) {
      addCone(cx, cy);
      addCone(cx + 8, cy);
      addCone(cx - 8, cy);
    }

    // Sparse corner markers so the 310x200m drift pad feels wide open
    for (const x of [-135, 0, 135]) {
      addCone(x, -86);
      addCone(x, 86);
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

    const addGate = (lx, ly, dirAngleLocal, width = 25, isFinish = false) => {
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
        radius: half + 3.5,
        isFinish,
        passed: false,
      });
    };

    // Just 4 subtle corner markers — ZERO cluttered perimeter walls so you can slide wide!
    addCone(-142, -88);
    addCone(142, -88);
    addCone(-142, 88);
    addCone(142, 88);

    if (def.id === 'pujottelu') {
      // Wide Sweeping Slalom: huge 50m+ spacing & 25m-wide gates built for real sideways drifting!
      const sp = lotToWorld(-128, 42);
      this.startSpawn = { x: sp.x, y: sp.y, angle: CONFIG.PILKKO_LOT.angle };

      // Outbound wide sweeping slalom east
      addGate(-82, 42, 0, 24);
      addCone(-52, 42);
      addGate(-26, 18, 0, 25);
      addCone(4, 42);
      addGate(32, 62, 0, 25);
      addCone(62, 42);
      addGate(92, 22, -0.45, 26);

      // Massive sweeping east hairpin around single central apex cone
      addCone(112, 0);
      addGate(126, -4, -Math.PI * 0.5, 28);

      // Fast sweeping return drift west
      addGate(82, -46, Math.PI, 26);
      addCone(46, -46);
      addGate(16, -24, Math.PI, 25);
      addCone(-20, -46);
      addGate(-52, -62, Math.PI, 25);
      addGate(-106, -42, Math.PI, 26, true);
    } else if (def.id === 'kahdeksikko') {
      // Huge Figure-8 Drift Arena around two widely spaced islands (-62, 0) & (+62, 0)!
      const sp = lotToWorld(-126, 0);
      this.startSpawn = { x: sp.x, y: sp.y, angle: CONFIG.PILKKO_LOT.angle };

      // Clean 4-cone islands (far fewer cones, tons of room to hold a full-lock slide!)
      for (const cx of [-62, 62]) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI * 0.5) {
          addCone(cx + Math.cos(a) * 14, Math.sin(a) * 14);
        }
      }

      // Sweeping Figure-8 gates (27m wide!)
      addGate(-62, 48, 0, 27);
      addGate(0, 0, -0.65, 28);
      addGate(62, -48, 0, 27);
      addGate(112, 0, Math.PI * 0.5, 28);
      addGate(62, 48, Math.PI, 27);
      addGate(0, 0, Math.PI + 0.65, 28);
      addGate(-62, -48, Math.PI, 27);
      addGate(-112, 0, Math.PI * 0.5, 28);
      // Finish sweep
      addGate(-62, 48, 0, 27);
      addGate(0, 0, -0.65, 28, true);
    } else {
      // Gymkhana Pro (Wide Open): Fast S-bend + Huge 360° Donut + Sweeping Finish!
      const sp = lotToWorld(-128, -46);
      this.startSpawn = { x: sp.x, y: sp.y, angle: CONFIG.PILKKO_LOT.angle };

      // Fast opening drift sweep
      addGate(-82, -46, 0, 25);
      addCone(-48, -46);
      addGate(-22, -24, 0, 25);

      // Huge open central 360° drift circle at (22, 0) — just 4 cones in center!
      for (let a = 0; a < Math.PI * 2; a += Math.PI * 0.5) {
        addCone(22 + Math.cos(a) * 11, Math.sin(a) * 11);
      }
      addGate(22, -48, 0, 27);
      addGate(70, 0, Math.PI * 0.5, 27);
      addGate(22, 48, Math.PI, 27);
      addGate(-26, 0, -Math.PI * 0.5, 27);

      // Sweeping east hairpin
      addGate(34, -52, 0, 26);
      addGate(118, -10, Math.PI * 0.5, 28);
      addGate(96, 56, Math.PI, 26);

      // Wide sweeping finish slalom
      addCone(42, 52);
      addGate(12, 32, Math.PI, 25);
      addCone(-26, 52);
      addGate(-60, 62, Math.PI, 25);
      addGate(-112, 42, Math.PI, 26, true);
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
