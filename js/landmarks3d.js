import { CONFIG } from './config.js';

/**
 * Recognizable custom 3D Joensuu Landmarks + Joensuu Airport (EFJO) Apron,
 * Open Security Gate, Control Tower, Runway 10/28 & Parked 3D Airplanes!
 */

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

/**
 * Renders iconic recognizable 3D Joensuu Landmarks + Joensuu Airport Gate, Control Tower & Parked 3D Airplanes!
 */
export function drawSpecialLandmarks3D(ctx, worldToScreen, proj, minX, minY, maxX, maxY, timeSec) {
  const inView = (x, y, pad = 90) =>
    x >= minX - pad && x <= maxX + pad && y >= minY - pad && y <= maxY + pad;

  // 1. JOENSUUN KAUPUNGINTALO (Eliel Saarinen's iconic clock tower & green copper spire!)
  if (inView(123, 100, 70)) {
    const cx = 123, cy = 100;
    const base = rectWorld(cx, cy, 13, 9, -0.4);
    drawWorldPrism(ctx, worldToScreen, proj, base, 0, 14, ['#9a5b44', '#7c4734', '#6b3b2a', '#b56c52'], '#7c4734');
    // Tall square clock tower rising high above the hall!
    const tower = rectWorld(cx + 3, cy - 2, 4.2, 4.2, -0.4);
    drawWorldPrism(ctx, worldToScreen, proj, tower, 14, 30, ['#b56c52', '#8c513c', '#74402e', '#c77a5e'], '#3d8b72');
    // Patinated green copper spire!
    drawWorldPyramid(ctx, worldToScreen, proj, tower, 30, 41, cx + 3, cy - 2, ['#3b8c72', '#2d6e59', '#49a386', '#245847']);
    // Golden glowing clock face!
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

  // 2. JOENSUUN EV.-LUT. KIRKKO (Red-brick Neo-Gothic spire!)
  if (inView(-533, 691, 80)) {
    const cx = -533, cy = 691;
    const nave = rectWorld(cx, cy, 12, 7.5, -0.4);
    drawWorldPrism(ctx, worldToScreen, proj, nave, 0, 12, ['#9f3a38', '#7f2c2a', '#682220', '#b84845'], '#356b5a');
    const stp = rectWorld(cx + 5, cy - 2, 4.0, 4.0, -0.4);
    drawWorldPrism(ctx, worldToScreen, proj, stp, 12, 26, ['#b84845', '#8e3230', '#752725', '#c85451'], '#2f6a58');
    drawWorldPyramid(ctx, worldToScreen, proj, stp, 26, 42, cx + 5, cy - 2, ['#3b8c72', '#2b6b56', '#4aa386', '#215443']);
    const lbl = worldToScreen(cx, cy, 44.5, proj);
    _drawLandmarkBadge(ctx, lbl.x, lbl.y, 'JOENSUUN KIRKKO', '#fca5a5');
  }

  // 3. PYHÄN NIKOLAOKSEN ORTODOKSINEN KIRKKO (Cream wood & green/gold onion domes!)
  if (inView(251, -769, 80)) {
    const cx = 251, cy = -769;
    const body = rectWorld(cx, cy, 9.5, 7.5, -0.4);
    drawWorldPrism(ctx, worldToScreen, proj, body, 0, 11, ['#e7e5d8', '#cbc8b8', '#b5b19f', '#f5f3e8'], '#2f7358');
    // Onion dome + gold cross sphere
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

  // 4. PILKON K-CITYMARKET (Orange storefront fascia beside the Stunt Parking Lot!)
  const lot = CONFIG.PILKKO_LOT;
  if (inView(lot.x, lot.y, 160)) {
    const c = Math.cos(lot.angle), s = Math.sin(lot.angle);
    const storeCx = lot.x + (-lot.w * 0.5 - 16) * c;
    const storeCy = lot.y + (-lot.w * 0.5 - 16) * s;
    const storeBase = rectWorld(storeCx, storeCy, 14, 46, lot.angle);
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

  // 5. JOENSUUN LENTOASEMA (EFJO) — Open Gate on Lentoasemantie, Control Tower & 4 Parked 3D Airplanes!
  const ap = CONFIG.AIRPORT;
  if (inView(ap.apronX, ap.apronY, 280)) {
    // 5a. Open Security Gate right on the entrance road from Lentoasemantie!
    const gL = { x: ap.gateX - 13, y: ap.gateY - 5 };
    const gR = { x: ap.gateX + 13, y: ap.gateY + 5 };
    drawWorldPrism(ctx, worldToScreen, proj, rectWorld(gL.x, gL.y, 1.4, 1.4, ap.angle), 0, 5.2, ['#facc15', '#111827', '#facc15', '#111827'], '#facc15');
    drawWorldPrism(ctx, worldToScreen, proj, rectWorld(gR.x, gR.y, 1.4, 1.4, ap.angle), 0, 5.2, ['#facc15', '#111827', '#facc15', '#111827'], '#facc15');
    // Raised open boom arm angling up into the sky!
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

    // 5b. Airport Terminal & Air Traffic Control Tower (EFJO)
    const term = airportToWorld(48, 36);
    drawWorldPrism(ctx, worldToScreen, proj, rectWorld(term.x, term.y, 22, 11, ap.angle), 0, 8.5, ['#38bdf8', '#334155', '#1e293b', '#64748b'], '#94a3b8');

    const tw = airportToWorld(64, -22);
    drawWorldPrism(ctx, worldToScreen, proj, rectWorld(tw.x, tw.y, 4.2, 4.2, ap.angle), 0, 21, ['#cbd5e1', '#94a3b8', '#64748b', '#e2e8f0'], '#334155');
    drawWorldPrism(ctx, worldToScreen, proj, rectWorld(tw.x, tw.y, 5.8, 5.8, ap.angle), 21, 26, ['#38bdf8', '#0284c7', '#0369a1', '#7dd3fc'], '#1e293b');
    // Rotating radar dish on top of tower!
    const radPos = worldToScreen(tw.x, tw.y, 28, proj);
    const radW = Math.max(6, proj.zoom * 1.1) * Math.cos(timeSec * 2.2);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(radPos.x - radW, radPos.y);
    ctx.lineTo(radPos.x + radW, radPos.y);
    ctx.stroke();
    _drawLandmarkBadge(ctx, radPos.x, radPos.y - 14, 'EFJO LENNONJOHTO', '#38bdf8');

    // 5c. 4 Parked 3D Airplanes (2 Finnair Regional Airliners + 2 Cessnas!)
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

  // Swept 3D Wings (at elevation z = 2.0m for airliner, 1.5m for Cessna)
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

  // 3D Fuselage prism (white with Finnair navy blue cheatline or Cessna red trim!)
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

  // Tall Vertical Tail Fin (Finnair navy blue / Cessna red!)
  const finPts = [
    pt(-len * 0.32, 0, isAirliner ? 3.7 : 2.0),
    pt(-len * 0.48, 0, isAirliner ? 3.7 : 2.0),
    pt(-len * 0.52, 0, isAirliner ? 9.2 : 4.6),
    pt(-len * 0.42, 0, isAirliner ? 9.2 : 4.6),
  ];
  drawPoly(finPts, accentCol, '#f8fafc');

  // Blinking wingtip navigation beacons (red left, green right, white strobe!)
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
