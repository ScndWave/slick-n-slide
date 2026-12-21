import { CONFIG } from './config.js';

/**
 * Recognizable custom 3D Joensuu Landmarks + Joensuu Airport (EFJO) Apron,
 * Open Security Gate, Control Tower, Runway 10/28 & Parked 3D Airplanes!
 *
 * Every landmark sits on its real OpenStreetMap / WGS84 coordinates relative to
 * Joensuun Tori (62.6010° N, 29.7636° E).
 */

export const CUSTOM_LANDMARK_ZONES = [
  { x: 123, y: 100, r: 24 },       // Joensuun Kaupungintalo
  { x: -53.6, y: 7.5, r: 22 },     // Joensuun Kauppahalli
  { x: -533, y: 691, r: 24 },      // Joensuun ev.-lut. kirkko
  { x: 251, y: -769, r: 20 },      // Ortodoksinen kirkko
  { x: -263.6, y: -37.9, r: 22 },  // Joensuun Taidemuseo Onni
  { x: 646.4, y: 135.9, r: 24 },   // Joensuun Rautatieasema (VR)
  { x: -1158, y: 83, r: 52 },      // Mehtimäen Jäähalli (PKS Areena)
  { x: -1271, y: 54, r: 30 },      // Mehtimäen Harjoitusjäähalli
  { x: -1089, y: -53, r: 50 },     // Joensuu Areena
  { x: -1163, y: -182, r: 32 },    // Bolt Stadion (Pesäpallostadion)
  { x: -1051, y: 323, r: 48 },     // Joensuun Tiedepuisto (Länsikatu 15)
  { x: -998, y: -328, r: 46 },     // Itä-Suomen yliopisto (UEF Carelia)
  { x: -2023, y: -187, r: 26 },    // Botania
];

export function isInsideCustomLandmark(x, y) {
  for (let i = 0; i < CUSTOM_LANDMARK_ZONES.length; i++) {
    const z = CUSTOM_LANDMARK_ZONES[i];
    const dx = x - z.x;
    const dy = y - z.y;
    if (dx * dx + dy * dy <= z.r * z.r) return true;
  }
  return false;
}

/**
 * Exact solid 2D collision footprints (OBBs & Circles) for every solid 3D Joensuu landmark!
 * Open areas (Tori square, Bolt Stadion field, Tiedepuisto elevated skybridge, ABC fuel canopy,
 * and the wide EFJO open airport gate) remain cleanly drivable.
 */
let _landmarkColliders = null;

function _getLandmarkColliders() {
  if (_landmarkColliders) return _landmarkColliders;
  const cols = [];
  const addBox = (cx, cy, hw, hh, ang = 0) => {
    cols.push({ kind: 'box', cx, cy, hw, hh, c: Math.cos(ang), s: Math.sin(ang), bound: Math.hypot(hw, hh) + 6 });
  };
  const addCircle = (cx, cy, r) => {
    cols.push({ kind: 'circle', cx, cy, r, bound: r + 6 });
  };

  // 1. Kaupungintalo
  addBox(123, 100, 13, 9, -0.4);
  // 2. Tori: Kauppahalli, Torilava stage & 4 market stalls (open cobblestone plaza stays drivable!)
  addBox(-53.6, 7.5, 14.5, 9.5, -0.4);
  addBox(-66, -34, 8.5, 5.5, -0.4);
  for (const [sx, sy] of [[-34, -38], [-25, -34], [-42, -22], [-32, -18]]) {
    addBox(sx, sy, 2.8, 2.2, -0.4);
  }
  // 3. Ev.-lut. kirkko
  addBox(-533, 691, 12, 7.5, -0.4);
  // 4. Ortodoksinen kirkko
  addBox(251, -769, 9.5, 7.5, -0.4);
  // 5. Taidemuseo Onni
  addBox(-263.6, -37.9, 14, 11.5, -0.4);
  // 6. Ilosaari Kerubi & stage pavilion
  addBox(342, 222, 15, 10, -0.2);
  addBox(316, 238, 7.5, 5.5, 0.2);
  // 7. Rautatieasema (VR) & parked 3-car VR InterCity train
  addBox(646.4, 135.9, 9.5, 16, -0.36);
  const trC = Math.cos(-0.36), trS = Math.sin(-0.36);
  for (let carIdx = -1; carIdx <= 1; carIdx++) {
    addBox(678 - carIdx * 24 * trS, 136 + carIdx * 24 * trC, 2.2, 10.5, -0.36);
  }
  // 9. Mehtimäen Jäähalli (PKS Areena) + Harjoitusjäähalli
  addBox(-1158, 83, 42, 31, -0.25);
  addBox(-1271, 54, 24, 21, -0.25);
  // 10. Joensuu Areena (circular wooden dome)
  addCircle(-1089, -53, 41);
  // 11. Bolt Stadion grandstand (sand field remains open!)
  addBox(-1163, -182, 13, 27, 0.28);
  // 12. Tiedepuisto West & East wings (elevated glass skybridge stays drivable underneath!)
  addBox(-1069, 317, 17, 26, -0.18);
  addBox(-1031, 329, 16, 22, -0.18);
  // 13. UEF Carelia
  addBox(-998, -328, 38, 26, -0.25);
  // 14. Botania glass dome
  addCircle(-2023, -187, 18);
  // 15. Pilkon K-Citymarket store building (parking lot remains 100% open!)
  const lot = CONFIG.PILKKO_LOT;
  const lc = Math.cos(lot.angle), ls = Math.sin(lot.angle);
  addBox(lot.x + (-lot.w * 0.5 - 18) * lc, lot.y + (-lot.w * 0.5 - 18) * ls, 16, 68, lot.angle);
  // 16. ABC Marjala main building & roadside totem pylon (fuel canopy stays drivable underneath!)
  addBox(-4770, -3872, 16, 10, 0.3);
  addBox(-4792, -3850, 2.0, 2.0, 0.3);
  // 17. Joensuu Airport (EFJO): Terminal, Control Tower, Gate side pillars & 4 Parked 3D Airplanes!
  const ap = CONFIG.AIRPORT;
  addBox(ap.gateX - 13, ap.gateY - 5, 1.4, 1.4, ap.angle);
  addBox(ap.gateX + 13, ap.gateY + 5, 1.4, 1.4, ap.angle);
  const term = airportToWorld(48, 36);
  addBox(term.x, term.y, 22, 11, ap.angle);
  const tw = airportToWorld(64, -22);
  addBox(tw.x, tw.y, 4.2, 4.2, ap.angle);
  for (const pl of AIRPORT_PLANES) {
    const pos = airportToWorld(pl.ox, pl.oy);
    const isAirliner = pl.kind === 'airliner';
    addBox(pos.x, pos.y, isAirliner ? 11.5 : 4.6, isAirliner ? 1.8 : 1.0, ap.angle + pl.angle);
  }

  _landmarkColliders = cols;
  return cols;
}

/**
 * Resolves solid collisions between a vehicle circle (x, y, radius) and all custom 3D Joensuu Landmarks!
 */
export function resolveLandmarkCollision(x, y, radius) {
  const cols = _getLandmarkColliders();
  let cx = x;
  let cy = y;
  let hit = false;
  let bestNx = 0;
  let bestNy = 0;

  for (let i = 0; i < cols.length; i++) {
    const col = cols[i];
    const dx = cx - col.cx;
    const dy = cy - col.cy;
    if (Math.abs(dx) > col.bound + radius || Math.abs(dy) > col.bound + radius) continue;

    if (col.kind === 'circle') {
      const minD = col.r + radius;
      const dSq = dx * dx + dy * dy;
      if (dSq < minD * minD) {
        const d = Math.sqrt(dSq) || 0.001;
        const nx = dx / d;
        const ny = dy / d;
        const push = minD - d;
        cx += nx * push;
        cy += ny * push;
        hit = true;
        bestNx = nx;
        bestNy = ny;
      }
    } else {
      // Oriented Bounding Box (OBB) closest-point push-out
      const lx = dx * col.c + dy * col.s;
      const ly = -dx * col.s + dy * col.c;
      const clampX = Math.max(-col.hw, Math.min(col.hw, lx));
      const clampY = Math.max(-col.hh, Math.min(col.hh, ly));
      const ex = lx - clampX;
      const ey = ly - clampY;
      const dSq = ex * ex + ey * ey;

      if (dSq < radius * radius) {
        let lnx = 0, lny = 0, push = 0;
        if (dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          lnx = ex / d;
          lny = ey / d;
          push = radius - d;
        } else {
          // Center is inside box -> push out via nearest edge
          const penX = col.hw - Math.abs(lx);
          const penY = col.hh - Math.abs(ly);
          if (penX < penY) {
            lnx = lx >= 0 ? 1 : -1;
            push = penX + radius;
          } else {
            lny = ly >= 0 ? 1 : -1;
            push = penY + radius;
          }
        }
        const nx = lnx * col.c - lny * col.s;
        const ny = lnx * col.s + lny * col.c;
        cx += nx * push;
        cy += ny * push;
        hit = true;
        bestNx = nx;
        bestNy = ny;
      }
    }
  }

  return hit ? { hit: true, x: cx, y: cy, nx: bestNx, ny: bestNy } : { hit: false };
}

const AIRPORT_PLANES = [
  // Two Finnair-style white/navy regional airliners parked right on the real EFJO apron!
  { kind: 'airliner', ox: -18, oy: -12, angle: -0.35, label: 'OH-ATE' },
  { kind: 'airliner', ox: 34, oy: -22, angle: -0.5, label: 'OH-ATF' },
  // Two crisp white/red Cessna light prop planes on general aviation ramp
  { kind: 'cessna', ox: -62, oy: 12, angle: 0.25, label: 'OH-JOE' },
  { kind: 'cessna', ox: -40, oy: 28, angle: 0.15, label: 'OH-KAR' },
];

function airportToWorld(ox, oy) {
  const ap = CONFIG.AIRPORT;
  const c = Math.cos(ap.angle);
  const s = Math.sin(ap.angle);
  return {
    x: ap.apronX + ox * c - oy * s,
    y: ap.apronY + ox * s + oy * c,
  };
}

export function isInsideAirportTarmac(x, y) {
  const ap = CONFIG.AIRPORT;
  const dApron = Math.hypot(x - ap.apronX, y - ap.apronY);
  if (dApron < 145) return true;
  const dGate = Math.hypot(x - ap.gateX, y - ap.gateY);
  if (dGate < 75) return true;
  return false;
}

/**
 * Ground-layer custom markings for iconic Joensuu landmarks:
 * - Joensuun Tori cobblestone plaza + compass star
 * - Mehtimäki Bolt Stadion pesäpallo diamond
 * - Ilosaari sandy Laguuni beach
 * - Joensuu VR railway tracks
 */
export function drawSpecialLandmarksGround(ctx, minX, minY, maxX, maxY) {
  const inView = (x, y, pad = 140) =>
    x >= minX - pad && x <= maxX + pad && y >= minY - pad && y <= maxY + pad;

  // 1. JOENSUUN TORI — Warm Nordic cobblestone square + central golden star!
  if (inView(-48, -32, 110)) {
    ctx.save();
    ctx.translate(-48, -32);
    ctx.rotate(-0.4);
    ctx.fillStyle = '#47433c';
    ctx.fillRect(-34, -22, 68, 44);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-32, -20, 64, 40);
    // Cobblestone tile rings in center of Tori
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
    ctx.font = '900 4.6px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('JOENSUUN TORI', 0, 14.5);
    ctx.restore();
  }

  // 2. MEHTIMÄEN PESÄPALLOSTADION (Bolt Stadion / JoMa) — Terracotta sand diamond!
  if (inView(-1115, -182, 130)) {
    ctx.save();
    ctx.translate(-1115, -182);
    ctx.rotate(0.28);
    // Outfield sand
    ctx.fillStyle = '#9a5b3b';
    ctx.beginPath();
    ctx.moveTo(-28, 0);
    ctx.lineTo(36, -34);
    ctx.lineTo(44, 0);
    ctx.lineTo(36, 34);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    // Home plate & bases
    ctx.fillStyle = '#f8fafc';
    for (const [bx, by] of [[-24, 0], [0, -16], [16, 16], [28, -14]]) {
      ctx.beginPath();
      ctx.arc(bx, by, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. ILOSAARI LAGUUNI — Golden sandy swimming beach on the southern shore of Ilosaari!
  if (inView(342, 245, 130)) {
    ctx.save();
    ctx.translate(342, 260);
    ctx.rotate(-0.2);
    ctx.fillStyle = '#d4b483';
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  // 4. JOENSUUN RAUTATIEASEMA (VR) — Twin railway tracks running along the east side of the station!
  if (inView(685, 136, 200)) {
    ctx.save();
    ctx.translate(682, 136);
    ctx.rotate(-0.36);
    // Gravel ballast bed
    ctx.fillStyle = '#3b3936';
    ctx.fillRect(-10, -150, 20, 300);
    // Wooden sleepers
    ctx.strokeStyle = '#5c4d3c';
    ctx.lineWidth = 1.1;
    for (let y = -146; y <= 146; y += 3.2) {
      ctx.beginPath();
      ctx.moveTo(-8, y);
      ctx.lineTo(-2, y);
      ctx.moveTo(2, y);
      ctx.lineTo(8, y);
      ctx.stroke();
    }
    // Gleaming steel rails
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 0.55;
    for (const rx of [-6.8, -3.2, 3.2, 6.8]) {
      ctx.beginPath();
      ctx.moveTo(rx, -150);
      ctx.lineTo(rx, 150);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * Ground markings for Joensuu Airport (EFJO):
 * Adds crisp open-gate tarmac driveway connecting real OSM Lentoasemantie -> Real OSM Apron -> Runway 10/28!
 */
export function drawAirportGround(ctx, minX, minY, maxX, maxY) {
  const ap = CONFIG.AIRPORT;
  if (maxX < ap.apronX - 300 || minX > ap.apronX + 300 || maxY < ap.apronY - 300 || minY > ap.apronY + 300) {
    return;
  }

  ctx.save();
  // Open driveway tarmac connecting Lentoasemantie (-7700,-6260) straight through the Gate (-7680,-6345) onto the Apron (-7610,-6415)!
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#333b46';
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.moveTo(-7700, -6260);
  ctx.lineTo(ap.gateX, ap.gateY);
  ctx.lineTo(ap.apronX, ap.apronY);
  ctx.stroke();

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 0.8;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(-7700, -6260);
  ctx.lineTo(ap.gateX, ap.gateY);
  ctx.lineTo(ap.apronX, ap.apronY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Apron painted bay lines & EFJO tarmac markings
  ctx.translate(ap.apronX, ap.apronY);
  ctx.rotate(ap.angle);
  ctx.fillStyle = '#2d3540';
  ctx.fillRect(-88, -56, 158, 108);
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
  ctx.lineWidth = 1.1;
  ctx.strokeRect(-86, -54, 154, 104);

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-75, 10);
  ctx.lineTo(58, 10);
  ctx.moveTo(-18, 10);
  ctx.lineTo(-18, -22);
  ctx.moveTo(34, 10);
  ctx.lineTo(34, -26);
  ctx.stroke();

  ctx.fillStyle = 'rgba(250, 204, 21, 0.52)';
  ctx.font = '900 10px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('JOENSUU EFJO • LENTOASEMA', -6, 36);

  ctx.restore();
}

/**
 * Helper to draw a 3D prism in screen space via Renderer's _worldToScreen(wx, wy, wz, proj).
 */
function drawWorldPrism(ctx, worldToScreen, proj, cornersWorld, z0, z1, wallColors, topColor, stroke = 'rgba(15,23,42,0.5)') {
  const n = cornersWorld.length;
  const bot = cornersWorld.map(([x, y]) => worldToScreen(x, y, z0, proj));
  const top = cornersWorld.map(([x, y]) => worldToScreen(x, y, z1, proj));

  const faces = [];
  for (let k = 0; k < n; k++) {
    const nk = (k + 1) % n;
    faces.push({ k, nk, avgY: (bot[k].y + bot[nk].y) * 0.5 });
  }
  faces.sort((a, b) => a.avgY - b.avgY);

  for (const f of faces) {
    ctx.beginPath();
    ctx.moveTo(bot[f.k].x, bot[f.k].y);
    ctx.lineTo(bot[f.nk].x, bot[f.nk].y);
    ctx.lineTo(top[f.nk].x, top[f.nk].y);
    ctx.lineTo(top[f.k].x, top[f.k].y);
    ctx.closePath();
    ctx.fillStyle = wallColors[f.k % wallColors.length];
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  }

  ctx.beginPath();
  ctx.moveTo(top[0].x, top[0].y);
  for (let k = 1; k < n; k++) ctx.lineTo(top[k].x, top[k].y);
  ctx.closePath();
  ctx.fillStyle = topColor;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
}

function drawWorldPyramid(ctx, worldToScreen, proj, cornersWorld, zBase, zTip, cx, cy, faceColors) {
  const n = cornersWorld.length;
  const bot = cornersWorld.map(([x, y]) => worldToScreen(x, y, zBase, proj));
  const tip = worldToScreen(cx, cy, zTip, proj);
  const faces = [];
  for (let k = 0; k < n; k++) {
    const nk = (k + 1) % n;
    faces.push({ k, nk, avgY: (bot[k].y + bot[nk].y) * 0.5 });
  }
  faces.sort((a, b) => a.avgY - b.avgY);
  for (const f of faces) {
    ctx.beginPath();
    ctx.moveTo(bot[f.k].x, bot[f.k].y);
    ctx.lineTo(bot[f.nk].x, bot[f.nk].y);
    ctx.lineTo(tip.x, tip.y);
    ctx.closePath();
    ctx.fillStyle = faceColors[f.k % faceColors.length];
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.4)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
}

function rectWorld(cx, cy, hw, hh, ang = 0) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([lx, ly]) => [cx + lx * c - ly * s, cy + lx * s + ly * c]);
}

function polyRingWorld(cx, cy, rx, ry, sides = 12, ang = 0) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const lx = Math.cos(a) * rx;
    const ly = Math.sin(a) * ry;
    pts.push([cx + lx * c - ly * s, cy + lx * s + ly * c]);
  }
  return pts;
}

/**
 * Renders 16+ iconic recognizable 3D Joensuu Landmarks + Joensuu Airport Gate, Control Tower & Parked 3D Airplanes!
 */
export function drawSpecialLandmarks3D(ctx, worldToScreen, proj, minX, minY, maxX, maxY, timeSec) {
  const inView = (x, y, pad = 110) =>
    x >= minX - pad && x <= maxX + pad && y >= minY - pad && y <= maxY + pad;

  // =========================================================================
  // 1. JOENSUUN KAUPUNGINTALO (Eliel Saarinen's iconic clock tower & copper spire!)
  // =========================================================================
  if (inView(123, 100, 80)) {
    const cx = 123, cy = 100;
    const base = rectWorld(cx, cy, 13, 9, -0.4);
    drawWorldPrism(ctx, worldToScreen, proj, base, 0, 14, ['#9a5b44', '#7c4734', '#6b3b2a', '#b56c52'], '#7c4734');
    const tower = rectWorld(cx + 3, cy - 2, 4.2, 4.2, -0.4);
    drawWorldPrism(ctx, worldToScreen, proj, tower, 14, 30, ['#b56c52', '#8c513c', '#74402e', '#c77a5e'], '#3d8b72');
    drawWorldPyramid(ctx, worldToScreen, proj, tower, 30, 41, cx + 3, cy - 2, ['#3b8c72', '#2d6e59', '#49a386', '#245847']);
    const clk = worldToScreen(cx + 3, cy - 2, 24.5, proj);
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(clk.x, clk.y, Math.max(3.5, proj.zoom * 0.55), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const lbl = worldToScreen(cx, cy, 43.5, proj);
    _drawLandmarkBadge(ctx, lbl.x, lbl.y, 'KAUPUNGINTALO', '#fde047');
  }

  // =========================================================================
  // 2. JOENSUUN TORI — Torilava, Uusi Kauppahalli & Värikkäät Torikojut!
  // =========================================================================
  if (inView(-48, -18, 110)) {
    // 2a. Uusi Joensuun Kauppahalli (modern warm Nordic timber & glass hall at -53.6, 7.5)
    const kh = rectWorld(-53.6, 7.5, 14.5, 9.5, -0.4);
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      kh,
      0,
      7.5,
      ['#b47b49', '#38bdf8', '#966236', '#7dd3fc'],
      '#334155'
    );
    const khLbl = worldToScreen(-53.6, 7.5, 10.5, proj);
    _drawLandmarkBadge(ctx, khLbl.x, khLbl.y, 'KAUPPAHALLI', '#fcd34d');

    // 2b. Iconic curved wooden Torilava stage canopy at (-66, -34)
    const stageBase = rectWorld(-66, -34, 8.5, 5.5, -0.4);
    drawWorldPrism(ctx, worldToScreen, proj, stageBase, 0, 1.8, ['#78350f', '#451a03', '#78350f', '#92400e'], '#d97706');
    const canopy = rectWorld(-66, -34, 9.5, 6.2, -0.4);
    drawWorldPrism(ctx, worldToScreen, proj, canopy, 5.8, 7.2, ['#d97706', '#b45309', '#92400e', '#f59e0b'], '#fbbf24');

    // 2c. Colorful striped Finnish market stalls (Torikojut) on the square!
    const stalls = [
      { x: -34, y: -38, col: '#ef4444' },
      { x: -25, y: -34, col: '#3b82f6' },
      { x: -42, y: -22, col: '#f97316' },
      { x: -32, y: -18, col: '#22c55e' },
    ];
    for (const st of stalls) {
      const r = rectWorld(st.x, st.y, 2.8, 2.2, -0.4);
      drawWorldPrism(ctx, worldToScreen, proj, r, 0, 3.2, ['#f8fafc', '#cbd5e1', '#e2e8f0', '#f1f5f9'], st.col);
    }

    const toriLbl = worldToScreen(-48, -32, 12, proj);
    _drawLandmarkBadge(ctx, toriLbl.x, toriLbl.y, 'JOENSUUN TORI & LAVA', '#fde047');
  }

  // =========================================================================
  // 3. JOENSUUN EV.-LUT. KIRKKO (Red-brick Neo-Gothic spire!)
  // =========================================================================
  if (inView(-533, 691, 90)) {
    const cx = -533, cy = 691;
    const nave = rectWorld(cx, cy, 12, 7.5, -0.4);
    drawWorldPrism(ctx, worldToScreen, proj, nave, 0, 12, ['#9f3a38', '#7f2c2a', '#682220', '#b84845'], '#356b5a');
    const stp = rectWorld(cx + 5, cy - 2, 4.0, 4.0, -0.4);
    drawWorldPrism(ctx, worldToScreen, proj, stp, 12, 26, ['#b84845', '#8e3230', '#752725', '#c85451'], '#2f6a58');
    drawWorldPyramid(ctx, worldToScreen, proj, stp, 26, 42, cx + 5, cy - 2, ['#3b8c72', '#2b6b56', '#4aa386', '#215443']);
    const lbl = worldToScreen(cx, cy, 44.5, proj);
    _drawLandmarkBadge(ctx, lbl.x, lbl.y, 'JOENSUUN KIRKKO', '#fca5a5');
  }

  // =========================================================================
  // 4. PYHÄN NIKOLAOKSEN ORTODOKSINEN KIRKKO (Cream wood & onion domes!)
  // =========================================================================
  if (inView(251, -769, 90)) {
    const cx = 251, cy = -769;
    const body = rectWorld(cx, cy, 9.5, 7.5, -0.4);
    drawWorldPrism(ctx, worldToScreen, proj, body, 0, 11, ['#e7e5d8', '#cbc8b8', '#b5b19f', '#f5f3e8'], '#2f7358');
    const domePos = worldToScreen(cx, cy, 17, proj);
    const domeR = Math.max(5.5, proj.zoom * 0.9);
    ctx.fillStyle = '#2f7358';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(domePos.x, domePos.y, domeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(domePos.x, domePos.y - domeR * 1.15, domeR * 0.36, 0, Math.PI * 2);
    ctx.fill();

    const lbl = worldToScreen(cx, cy, 24, proj);
    _drawLandmarkBadge(ctx, lbl.x, lbl.y, 'ORTODOKSINEN KIRKKO', '#86efac');
  }

  // =========================================================================
  // 5. JOENSUUN TAIDEMUSEO ONNI (Historic yellow Neo-Renaissance Lyseo!)
  // =========================================================================
  if (inView(-263.6, -37.9, 90)) {
    const cx = -263.6, cy = -37.9;
    const base = rectWorld(cx, cy, 14, 11.5, -0.4);
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      base,
      0,
      13.5,
      ['#e5c063', '#c9a246', '#b08b36', '#f2d079'],
      '#355c50'
    );
    // Classical peaked copper roof crest
    drawWorldPyramid(ctx, worldToScreen, proj, rectWorld(cx, cy, 12, 9.5, -0.4), 13.5, 19.5, cx, cy, [
      '#3a6e5e',
      '#2c5749',
      '#468270',
      '#24483d',
    ]);
    const lbl = worldToScreen(cx, cy, 22.5, proj);
    _drawLandmarkBadge(ctx, lbl.x, lbl.y, '🎨 TAIDEMUSEO ONNI', '#fde68a');
  }

  // =========================================================================
  // 6. ILOSAARI & RAVINTOLA KERUBI (Music Pavilion & Ilosaarirock vibes!)
  // =========================================================================
  if (inView(342, 222, 130)) {
    const cx = 342, cy = 222;
    const pav = rectWorld(cx, cy, 15, 10, -0.2);
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      pav,
      0,
      9.5,
      ['#9a3412', '#7c2d12', '#431407', '#c2410c'],
      '#1e293b'
    );
    // Warm stage lighting bar pulsing along Kerubi's veranda
    const glow = 0.65 + 0.35 * Math.sin(timeSec * 4.2);
    const lightP = worldToScreen(cx, cy + 8, 6.2, proj);
    ctx.fillStyle = `rgba(251, 146, 60, ${glow})`;
    ctx.beginPath();
    ctx.arc(lightP.x, lightP.y, Math.max(4.5, proj.zoom * 0.7), 0, Math.PI * 2);
    ctx.fill();

    // Small rock stage pavilion near the sandy Laguuni
    const stg = rectWorld(cx - 26, cy + 16, 7.5, 5.5, 0.2);
    drawWorldPrism(ctx, worldToScreen, proj, stg, 0, 6.0, ['#be123c', '#9f1239', '#881337', '#e11d48'], '#f43f5e');

    const lbl = worldToScreen(cx, cy, 14, proj);
    _drawLandmarkBadge(ctx, lbl.x, lbl.y, '🎸 ILOSAARI • KERUBI', '#fb923c');
  }

  // =========================================================================
  // 7. JOENSUUN RAUTATIEASEMA (VR) + Green-and-White VR InterCity Train!
  // =========================================================================
  if (inView(646.4, 135.9, 140)) {
    const cx = 646.4, cy = 135.9;
    const st = rectWorld(cx, cy, 9.5, 16, -0.36);
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      st,
      0,
      10,
      ['#e2b857', '#c79b3e', '#a88130', '#f0cc75'],
      '#334155'
    );
    drawWorldPyramid(ctx, worldToScreen, proj, rectWorld(cx, cy, 8.8, 15, -0.36), 10, 15, cx, cy, [
      '#475569',
      '#334155',
      '#64748b',
      '#1e293b',
    ]);

    // Sleek VR green-and-white InterCity train parked on the platform tracks!
    const trAng = -0.36;
    const tc = Math.cos(trAng), ts = Math.sin(trAng);
    for (let carIdx = -1; carIdx <= 1; carIdx++) {
      const tx = 678 - carIdx * 24 * ts;
      const ty = 136 + carIdx * 24 * tc;
      const coach = rectWorld(tx, ty, 2.2, 10.5, trAng);
      drawWorldPrism(
        ctx,
        worldToScreen,
        proj,
        coach,
        0.5,
        4.6,
        ['#16a34a', '#f8fafc', '#15803d', '#e2e8f0'],
        '#f8fafc'
      );
    }

    const lbl = worldToScreen(cx, cy, 18.5, proj);
    _drawLandmarkBadge(ctx, lbl.x, lbl.y, '🚆 RAUTATIEASEMA (VR)', '#4ade80');
  }

  // =========================================================================
  // 8. YLISOUTAJAN SILTA — Iconic White Curved Steel Arch Bridge over Pielisjoki!
  // =========================================================================
  if (inView(-132, 777, 190)) {
    const ax = -255, ay = 744;
    const bx = -12, by = 810;
    const deckSteps = 12;
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;

    // Elevated white-grey pedestrian bridge deck
    const deckPts = [];
    for (let i = 0; i <= deckSteps; i++) {
      const t = i / deckSteps;
      const wx = ax + (bx - ax) * t;
      const wy = ay + (by - ay) * t;
      const wz = 4.2 + Math.sin(t * Math.PI) * 3.8;
      deckPts.push(worldToScreen(wx, wy, wz, proj));
    }
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
    ctx.lineWidth = Math.max(6, proj.zoom * 1.15);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= deckSteps; i++) {
      if (i === 0) ctx.moveTo(deckPts[i].x, deckPts[i].y);
      else ctx.lineTo(deckPts[i].x, deckPts[i].y);
    }
    ctx.stroke();

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = Math.max(4, proj.zoom * 0.8);
    ctx.stroke();

    // Soaring white parabolic steel arch & suspension hanger cables!
    const archPts = [];
    for (let i = 0; i <= deckSteps; i++) {
      const t = i / deckSteps;
      const wx = ax + (bx - ax) * t;
      const wy = ay + (by - ay) * t;
      const wz = 4.2 + Math.sin(t * Math.PI) * 26.0;
      archPts.push(worldToScreen(wx, wy, wz, proj));
    }
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
    ctx.lineWidth = 1.1;
    for (let i = 2; i < deckSteps - 1; i++) {
      ctx.beginPath();
      ctx.moveTo(deckPts[i].x, deckPts[i].y);
      ctx.lineTo(archPts[i].x, archPts[i].y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = Math.max(3.2, proj.zoom * 0.55);
    ctx.beginPath();
    for (let i = 0; i <= deckSteps; i++) {
      if (i === 0) ctx.moveTo(archPts[i].x, archPts[i].y);
      else ctx.lineTo(archPts[i].x, archPts[i].y);
    }
    ctx.stroke();

    const lbl = worldToScreen(mx, my, 33, proj);
    _drawLandmarkBadge(ctx, lbl.x, lbl.y, '🌉 YLISOUTAJAN SILTA', '#e2e8f0');
  }

  // =========================================================================
  // 9. MEHTIMÄEN JÄÄHALLI (PKS Areena — JoKP!) + Harjoitusjäähalli!
  // =========================================================================
  if (inView(-1185, 76, 170)) {
    // 9a. Main PKS Areena / Kilpajäähalli (-1158, 83)
    const cx = -1158, cy = 83;
    const base = rectWorld(cx, cy, 42, 31, -0.25);
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      base,
      0,
      13.5,
      ['#1e293b', '#334155', '#0f172a', '#475569'],
      '#64748b'
    );
    // Iconic arched vaulted arena roof (layered silver/ice-blue dome ribs!)
    const vault1 = rectWorld(cx, cy, 38, 22, -0.25);
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      vault1,
      13.5,
      18.5,
      ['#94a3b8', '#64748b', '#475569', '#cbd5e1'],
      '#cbd5e1'
    );
    const vault2 = rectWorld(cx, cy, 34, 11, -0.25);
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      vault2,
      18.5,
      21.5,
      ['#e2e8f0', '#94a3b8', '#cbd5e1', '#f8fafc'],
      '#e2e8f0'
    );
    // JoKP Red-Black entrance fascia stripe on the south/east side
    const entry = rectWorld(cx + 22, cy + 25, 16, 4.5, -0.25);
    drawWorldPrism(ctx, worldToScreen, proj, entry, 0, 7.5, ['#dc2626', '#111827', '#b91c1c', '#ef4444'], '#dc2626');

    const lbl = worldToScreen(cx, cy, 26, proj);
    _drawLandmarkBadge(ctx, lbl.x, lbl.y, '🏒 MEHTIMÄEN JÄÄHALLI (PKS AREENA)', '#f87171');

    // 9b. Harjoitusjäähalli right beside it (-1271, 54)
    const hx = -1271, hy = 54;
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      rectWorld(hx, hy, 24, 21, -0.25),
      0,
      11,
      ['#334155', '#1e293b', '#475569', '#64748b'],
      '#94a3b8'
    );
  }

  // =========================================================================
  // 10. JOENSUU AREENA (Finland's iconic giant circular wooden dome!)
  // =========================================================================
  if (inView(-1089, -53, 150)) {
    const cx = -1089, cy = -53;
    const outerRing = polyRingWorld(cx, cy, 43, 39, 14, 0.2);
    // Lower glass & concrete drum
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      outerRing,
      0,
      11.5,
      ['#38bdf8', '#475569', '#0284c7', '#64748b'],
      '#b47b49'
    );
    // Upper stepped timber dome (warm Karelian glulam wood!)
    const midRing = polyRingWorld(cx, cy, 34, 31, 14, 0.2);
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      midRing,
      11.5,
      19.5,
      ['#c2854f', '#9c6638', '#d49a62', '#87562d'],
      '#d49a62'
    );
    drawWorldPyramid(ctx, worldToScreen, proj, midRing, 19.5, 28, cx, cy, [
      '#d49a62',
      '#b47b49',
      '#e3ad76',
      '#9c6638',
    ]);
    const lbl = worldToScreen(cx, cy, 31.5, proj);
    _drawLandmarkBadge(ctx, lbl.x, lbl.y, '🏟️ JOENSUU AREENA', '#fbbf24');
  }

  // =========================================================================
  // 11. BOLT STADION / MEHTIMÄEN PESÄPALLOSTADION (JoMa!)
  // =========================================================================
  if (inView(-1163, -182, 140)) {
    const cx = -1163, cy = -182;
    const stand = rectWorld(cx, cy, 13, 27, 0.28);
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      stand,
      0,
      12.5,
      ['#dc2626', '#1e293b', '#991b1b', '#f8fafc'],
      '#e2e8f0'
    );
    const lbl = worldToScreen(cx, cy, 17, proj);
    _drawLandmarkBadge(ctx, lbl.x, lbl.y, '⚾ BOLT STADION (JoMa)', '#fca5a5');
  }

  // =========================================================================
  // 12. JOENSUUN TIEDEPUISTO (Länsikatu 15 — 6-story glass & terracotta tech hub!)
  // =========================================================================
  if (inView(-1051, 323, 150)) {
    const cx = -1051, cy = 323;
    // West main glass-and-brick 6-story tower
    const wingW = rectWorld(cx - 18, cy - 6, 17, 26, -0.18);
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      wingW,
      0,
      25,
      ['#0ea5e9', '#9a5b44', '#0284c7', '#b56c52'],
      '#334155'
    );
    // East stepped modern wing
    const wingE = rectWorld(cx + 20, cy + 6, 16, 22, -0.18);
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      wingE,
      0,
      21,
      ['#38bdf8', '#64748b', '#0ea5e9', '#475569'],
      '#1e293b'
    );
    // Iconic elevated glass skybridge linking the two Tiedepuisto wings!
    const bridge = rectWorld(cx + 1, cy, 14, 5.5, -0.18);
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      bridge,
      10,
      16.5,
      ['#7dd3fc', '#38bdf8', '#0284c7', '#bae6fd'],
      '#e0f2fe'
    );
    const lbl = worldToScreen(cx, cy, 29, proj);
    _drawLandmarkBadge(ctx, lbl.x, lbl.y, '💡 JOENSUUN TIEDEPUISTO', '#38bdf8');
  }

  // =========================================================================
  // 13. ITÄ-SUOMEN YLIOPISTO — UEF CARELIA (Yliopistokatu 4!)
  // =========================================================================
  if (inView(-998, -328, 150)) {
    const cx = -998, cy = -328;
    const hall = rectWorld(cx, cy, 38, 26, -0.25);
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      hall,
      0,
      15.5,
      ['#cbd5e1', '#10b981', '#94a3b8', '#e2e8f0'],
      '#475569'
    );
    // Elevated glass auditorium atrium roof
    const atr = rectWorld(cx + 6, cy + 4, 18, 14, -0.25);
    drawWorldPrism(ctx, worldToScreen, proj, atr, 15.5, 20, ['#34d399', '#059669', '#6ee7b7', '#047857'], '#38bdf8');
    const lbl = worldToScreen(cx, cy, 24, proj);
    _drawLandmarkBadge(ctx, lbl.x, lbl.y, '🎓 UEF CARELIA • YLIOPISTO', '#6ee7b7');
  }

  // =========================================================================
  // 14. BOTANIA — Trooppinen perhospuutarha (Sparkling glass dome!)
  // =========================================================================
  if (inView(-2023, -187, 120)) {
    const cx = -2023, cy = -187;
    const ring = polyRingWorld(cx, cy, 18, 18, 10, 0);
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      ring,
      0,
      8.5,
      ['rgba(56,189,248,0.78)', 'rgba(16,185,129,0.72)', 'rgba(125,211,252,0.78)', 'rgba(5,150,105,0.75)'],
      'rgba(186,230,253,0.85)'
    );
    drawWorldPyramid(ctx, worldToScreen, proj, ring, 8.5, 19.5, cx, cy, [
      'rgba(125,211,252,0.82)',
      'rgba(52,211,153,0.75)',
      'rgba(186,230,253,0.85)',
      'rgba(16,185,129,0.75)',
    ]);
    const lbl = worldToScreen(cx, cy, 23, proj);
    _drawLandmarkBadge(ctx, lbl.x, lbl.y, '🦋 BOTANIA', '#34d399');
  }

  // =========================================================================
  // 15. PILKON K-CITYMARKET (Orange storefront fascia beside Stunt Parking Lot!)
  // =========================================================================
  const lot = CONFIG.PILKKO_LOT;
  if (inView(lot.x, lot.y, 260)) {
    const c = Math.cos(lot.angle), s = Math.sin(lot.angle);
    const storeCx = lot.x + (-lot.w * 0.5 - 18) * c;
    const storeCy = lot.y + (-lot.w * 0.5 - 18) * s;
    const storeBase = rectWorld(storeCx, storeCy, 16, 68, lot.angle);
    drawWorldPrism(
      ctx,
      worldToScreen,
      proj,
      storeBase,
      0,
      9.5,
      ['#f97316', '#ea580c', '#475569', '#fb923c'],
      '#cbd5e1'
    );
    const lbl = worldToScreen(storeCx, storeCy, 12.5, proj);
    _drawLandmarkBadge(ctx, lbl.x, lbl.y, 'K-CITYMARKET PILKKO', '#fb923c');
  }

  // =========================================================================
  // 16. ABC MARJALA (Iconic yellow/red/blue roadside station & totem!)
  // =========================================================================
  if (inView(-4770, -3860, 140)) {
    const cx = -4770, cy = -3860;
    // Main ABC restaurant/shop building
    const shop = rectWorld(cx, cy - 12, 16, 10, 0.3);
    drawWorldPrism(ctx, worldToScreen, proj, shop, 0, 7.5, ['#facc15', '#ef4444', '#1d4ed8', '#fde047'], '#e2e8f0');
    // Fuel pump canopy
    const canopy = rectWorld(cx + 8, cy + 12, 14, 7, 0.3);
    drawWorldPrism(ctx, worldToScreen, proj, canopy, 4.5, 6.4, ['#ef4444', '#facc15', '#2563eb', '#ef4444'], '#f8fafc');
    // Tall roadside ABC totem pylon
    const pylon = rectWorld(cx - 22, cy + 10, 2.0, 2.0, 0.3);
    drawWorldPrism(ctx, worldToScreen, proj, pylon, 0, 18, ['#facc15', '#ef4444', '#2563eb', '#facc15'], '#facc15');
    const lbl = worldToScreen(cx, cy, 21, proj);
    _drawLandmarkBadge(ctx, lbl.x, lbl.y, '⛽ ABC MARJALA', '#fde047');
  }

  // =========================================================================
  // 17. JOENSUUN LENTOASEMA (EFJO) — Open Gate, Control Tower & 4 3D Airplanes!
  // =========================================================================
  const ap = CONFIG.AIRPORT;
  if (inView(ap.apronX, ap.apronY, 280)) {
    // 17a. Open Security Gate right on the entrance road from Lentoasemantie!
    const gL = { x: ap.gateX - 13, y: ap.gateY - 5 };
    const gR = { x: ap.gateX + 13, y: ap.gateY + 5 };
    drawWorldPrism(ctx, worldToScreen, proj, rectWorld(gL.x, gL.y, 1.4, 1.4, ap.angle), 0, 5.2, ['#facc15', '#111827', '#facc15', '#111827'], '#facc15');
    drawWorldPrism(ctx, worldToScreen, proj, rectWorld(gR.x, gR.y, 1.4, 1.4, ap.angle), 0, 5.2, ['#facc15', '#111827', '#facc15', '#111827'], '#facc15');
    const armBase = worldToScreen(gL.x, gL.y, 2.2, proj);
    const armTip = worldToScreen(gL.x, gL.y, 11.5, proj);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = Math.max(2.5, proj.zoom * 0.35);
    ctx.beginPath();
    ctx.moveTo(armBase.x, armBase.y);
    ctx.lineTo(armTip.x + 8, armTip.y);
    ctx.stroke();
    const gMid = worldToScreen(ap.gateX, ap.gateY, 7.8, proj);
    _drawLandmarkBadge(ctx, gMid.x, gMid.y, '✈️ LENTOASEMAN PORTTI (AUKI)', '#4ade80');

    // 17b. Airport Terminal & Air Traffic Control Tower (EFJO)
    const term = airportToWorld(48, 36);
    drawWorldPrism(ctx, worldToScreen, proj, rectWorld(term.x, term.y, 22, 11, ap.angle), 0, 8.5, ['#38bdf8', '#334155', '#1e293b', '#64748b'], '#94a3b8');

    const tw = airportToWorld(64, -22);
    drawWorldPrism(ctx, worldToScreen, proj, rectWorld(tw.x, tw.y, 4.2, 4.2, ap.angle), 0, 21, ['#cbd5e1', '#94a3b8', '#64748b', '#e2e8f0'], '#334155');
    drawWorldPrism(ctx, worldToScreen, proj, rectWorld(tw.x, tw.y, 5.8, 5.8, ap.angle), 21, 26, ['#38bdf8', '#0284c7', '#0369a1', '#7dd3fc'], '#1e293b');
    const radPos = worldToScreen(tw.x, tw.y, 28, proj);
    const radW = Math.max(6, proj.zoom * 1.1) * Math.cos(timeSec * 2.2);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(radPos.x - radW, radPos.y);
    ctx.lineTo(radPos.x + radW, radPos.y);
    ctx.stroke();
    _drawLandmarkBadge(ctx, radPos.x, radPos.y - 14, 'EFJO LENNONJOHTO', '#38bdf8');

    // 17c. 4 Parked 3D Airplanes (2 Finnair Regional Airliners + 2 Cessnas!)
    for (const pl of AIRPORT_PLANES) {
      const pos = airportToWorld(pl.ox, pl.oy);
      const pAng = ap.angle + pl.angle;
      _drawAirplane3D(ctx, worldToScreen, proj, pos.x, pos.y, pAng, pl.kind, timeSec);
    }
  }
}

function _drawAirplane3D(ctx, worldToScreen, proj, x, y, angle, kind, timeSec) {
  const isAirliner = kind === 'airliner';
  const len = isAirliner ? 24 : 9.5;
  const wingSpan = isAirliner ? 25 : 11.5;
  const fuseW = isAirliner ? 2.6 : 1.3;
  const c = Math.cos(angle), s = Math.sin(angle);

  const pt = (lx, ly, lz) =>
    worldToScreen(x + lx * c - ly * s, y + lx * s + ly * c, lz, proj);

  const drawPoly = (pts, fill, stroke = 'rgba(15,23,42,0.45)') => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }
  };

  // Ground shadow
  const sh = [
    pt(len * 0.5, 0, 0),
    pt(1, wingSpan * 0.5, 0),
    pt(-4, wingSpan * 0.5, 0),
    pt(-len * 0.45, fuseW, 0),
    pt(-len * 0.5, 0, 0),
    pt(-len * 0.45, -fuseW, 0),
    pt(-4, -wingSpan * 0.5, 0),
    pt(1, -wingSpan * 0.5, 0),
  ];
  drawPoly(sh, 'rgba(0, 0, 0, 0.38)', null);

  // Swept 3D Wings
  const wz = isAirliner ? 2.1 : 1.5;
  const wingPts = [
    pt(len * 0.14, -fuseW * 0.5, wz),
    pt(-len * 0.06, -wingSpan * 0.5, wz + 0.3),
    pt(-len * 0.18, -wingSpan * 0.5, wz + 0.3),
    pt(-len * 0.14, -fuseW * 0.5, wz),
    pt(-len * 0.14, fuseW * 0.5, wz),
    pt(-len * 0.18, wingSpan * 0.5, wz + 0.3),
    pt(-len * 0.06, wingSpan * 0.5, wz + 0.3),
    pt(len * 0.14, fuseW * 0.5, wz),
  ];
  drawPoly(wingPts, isAirliner ? '#e2e8f0' : '#f8fafc');

  // Horizontal tail stabilizers
  const hTail = [
    pt(-len * 0.36, -fuseW * 0.3, wz + 0.6),
    pt(-len * 0.44, -wingSpan * 0.19, wz + 0.6),
    pt(-len * 0.5, -wingSpan * 0.19, wz + 0.6),
    pt(-len * 0.5, wingSpan * 0.19, wz + 0.6),
    pt(-len * 0.44, wingSpan * 0.19, wz + 0.6),
    pt(-len * 0.36, fuseW * 0.3, wz + 0.6),
  ];
  drawPoly(hTail, '#cbd5e1');

  // 3D Fuselage prism
  const fuseCorners = rectWorld(x, y, len * 0.48, fuseW * 0.5, angle);
  const sideCol = isAirliner ? '#f8fafc' : '#f1f5f9';
  const accentCol = isAirliner ? '#1e3a8a' : '#dc2626';
  drawWorldPrism(
    ctx,
    worldToScreen,
    proj,
    fuseCorners,
    isAirliner ? 1.1 : 0.7,
    isAirliner ? 3.8 : 2.1,
    [accentCol, sideCol, '#cbd5e1', sideCol],
    '#ffffff'
  );

  // Dark cockpit windshield near nose
  drawPoly(
    [
      pt(len * 0.46, -fuseW * 0.35, isAirliner ? 3.85 : 2.15),
      pt(len * 0.46, fuseW * 0.35, isAirliner ? 3.85 : 2.15),
      pt(len * 0.34, fuseW * 0.42, isAirliner ? 3.85 : 2.15),
      pt(len * 0.34, -fuseW * 0.42, isAirliner ? 3.85 : 2.15),
    ],
    '#0f172a',
    null
  );

  // Tall Vertical Tail Fin
  const finPts = [
    pt(-len * 0.32, 0, isAirliner ? 3.7 : 2.0),
    pt(-len * 0.48, 0, isAirliner ? 3.7 : 2.0),
    pt(-len * 0.52, 0, isAirliner ? 9.2 : 4.6),
    pt(-len * 0.42, 0, isAirliner ? 9.2 : 4.6),
  ];
  drawPoly(finPts, accentCol, '#f8fafc');

  // Blinking wingtip navigation beacons
  const blink = Math.sin(timeSec * 6) > 0.4;
  if (blink) {
    const leftTip = pt(-len * 0.12, -wingSpan * 0.5, wz + 0.35);
    const rightTip = pt(-len * 0.12, wingSpan * 0.5, wz + 0.35);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(leftTip.x, leftTip.y, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(rightTip.x, rightTip.y, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function _drawLandmarkBadge(ctx, x, y, text, color) {
  ctx.save();
  ctx.font = '900 10px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = 'rgba(10, 14, 22, 0.82)';
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x - w * 0.5, y - 9, w, 18, 6) : ctx.rect(x - w * 0.5, y - 9, w, 18);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}
