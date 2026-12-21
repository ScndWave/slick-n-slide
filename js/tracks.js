/**
 * Geo-coordinate Race Track builder on the unified Dynamic Joensuu World!
 * Each track specifies real (x, y) coordinates in Joensuu meters (origin = Tori)
 * so circuits work reliably across streamed sectors in Keskusta, Marjala, Noljakka, etc.
 */

export const TRACK_DEFS = [
  {
    id: 'torikierros',
    name: 'Torikierros',
    district: 'Keskusta • Asvaltti',
    subtitle: 'Klassikkorata Joensuun Torin ympäri',
    difficulty: 'Helppo • ~850 m',
    surface: 'asphalt',
    unlockCost: 0,
    prizeMult: 1.0,
    center: [40, 10],
    coords: [
      [55, -158],
      [155, -116],
      [32, 171],
      [-65, 130],
      [55, -158],
    ],
  },
  {
    id: 'marjala-sprint',
    name: 'Marjalan Aurinkokierros',
    district: 'Marjala • Asvaltti',
    subtitle: 'Marjalan sydän: Aurinkokatu & Marjalantie',
    difficulty: 'Helppo • ~1,2 km',
    surface: 'asphalt',
    unlockCost: 0,
    prizeMult: 1.05,
    center: [-5020, -3430],
    autoLoop: true,
    targetLength: 1200,
  },
  {
    id: 'ruutukaava',
    name: 'Ruutukaava GP',
    district: 'Keskusta • Asvaltti',
    subtitle: 'Tekninen keskustakierros (Rantakatu – Suvantokatu)',
    difficulty: 'Keskitaso • ~1,8 km',
    surface: 'asphalt',
    unlockCost: 400,
    prizeMult: 1.2,
    center: [-100, 0],
    coords: [
      [55, -158],
      [155, -116],
      [32, 171],
      [-129, 281],
      [-330, 195],
      [-371, 0],
      [-247, -288],
      [55, -158],
    ],
  },
  {
    id: 'onttola-gravel',
    name: '🌲 Onttolan Metsäralli',
    district: 'Maaseutu • SORA & METSÄ',
    subtitle: 'Pöllyävä rallisoratie Onttolan mäntymetsissä!',
    difficulty: 'Sora • ~1,4 km',
    surface: 'gravel',
    unlockCost: 650,
    prizeMult: 1.32,
    center: [-5800, -4700],
    autoLoop: true,
    targetLength: 1400,
  },
  {
    id: 'noljakka-gp',
    name: 'Noljakan Vauhtilenkki',
    district: 'Noljakka • Asvaltti',
    subtitle: 'Vauhdikas sladirata Noljakan ja Marjalantien kaduilla',
    difficulty: 'Keskitaso • ~1,4 km',
    surface: 'asphalt',
    unlockCost: 900,
    prizeMult: 1.38,
    center: [-2850, -1780],
    autoLoop: true,
    targetLength: 1400,
  },
  {
    id: 'utra-forest',
    name: '🌲 Utran Harjupolku',
    district: 'Utra • SORA & METSÄ',
    subtitle: 'Kapeaa metsäsoraa & pitkiä rallisladeja Itä-Joensuussa!',
    difficulty: 'Sora • ~1,5 km',
    surface: 'gravel',
    unlockCost: 1200,
    prizeMult: 1.48,
    center: [3150, -1850],
    autoLoop: true,
    targetLength: 1450,
  },
  {
    id: 'sillaralli',
    name: 'Pielisjoen Sillaralli',
    district: 'Keskusta / Sillat • Asvaltti',
    subtitle: 'Huippunopea siltakisa: Sirkkalan silta → Suvantosilta',
    difficulty: 'Haastava • ~2,5 km',
    surface: 'asphalt',
    unlockCost: 1600,
    prizeMult: 1.62,
    center: [280, 150],
    coords: [
      [32, 171],
      [155, -116],
      [424, -174],
      [557, 235],
      [378, 555],
      [127, 439],
      [32, 171],
    ],
  },
  {
    id: 'niinivaara-gp',
    name: 'Niinivaaran Mäkiralli',
    district: 'Niinivaara • Asvaltti',
    subtitle: 'Tekninen itäpuolen katukisa Niinivaaralla',
    difficulty: 'Haastava • ~1,3 km',
    surface: 'asphalt',
    unlockCost: 2000,
    prizeMult: 1.72,
    center: [1610, 550],
    autoLoop: true,
    targetLength: 1300,
  },
  {
    id: 'efjo-gravel',
    name: '🌲 Lentoaseman Sorapätkä',
    district: 'EFJO Maaseutu • SORA & METSÄ',
    subtitle: 'Nopea soratie Joensuun lentokentän metsäreunassa!',
    difficulty: 'Pro Sora • ~1,7 km',
    surface: 'gravel',
    weather: 'clear',
    unlockCost: 2600,
    prizeMult: 1.88,
    center: [-7100, -5600],
    autoLoop: true,
    targetLength: 1650,
  },
  {
    id: 'pielisjoki-rain',
    name: '🌧️ Pielisjoen Sadegp',
    district: 'Keskusta • SADEKELI',
    subtitle: 'Liukas märkä asvaltti & kaatosade jokirannassa!',
    difficulty: 'Sade • ~1,5 km',
    surface: 'asphalt',
    weather: 'rain',
    unlockCost: 1450,
    prizeMult: 1.65,
    center: [-100, 0],
    autoLoop: true,
    targetLength: 1500,
  },
  {
    id: 'rantakyla-rain',
    name: '🌧️ Rantakylän Saderalli',
    district: 'Rantakylä • MÄRKÄ SORA',
    subtitle: 'Mutainen saderalli Itä-Joensuun hiekkateillä!',
    difficulty: 'Sade & Sora • ~1,6 km',
    surface: 'gravel',
    weather: 'rain',
    unlockCost: 2250,
    prizeMult: 1.92,
    center: [2780, -2110],
    autoLoop: true,
    targetLength: 1550,
  },
  {
    id: 'marjala-winter',
    name: '❄️ Talviralli Marjala',
    district: 'Marjala • LUMI & JÄÄ',
    subtitle: 'Jäiset tiet, lumipyry & hurjat talvisladit!',
    difficulty: 'Talvi • ~1,5 km',
    surface: 'snow',
    weather: 'snow',
    unlockCost: 3100,
    prizeMult: 2.25,
    center: [-5020, -3430],
    autoLoop: true,
    targetLength: 1500,
  },
  {
    id: 'hoytiainen-rally',
    name: '❄️ Höytiäisen Jäärata',
    district: 'Pohjois-Maaseutu • TALVI PRO',
    subtitle: 'Liukas jäinen metsäerikoiskoe täydessä talvikelissä!',
    difficulty: 'Talvi Pro • ~2,0 km',
    surface: 'snow',
    weather: 'snow',
    unlockCost: 4200,
    prizeMult: 2.6,
    center: [-3950, -4550],
    autoLoop: true,
    targetLength: 1900,
  },
];

export function dijkstraPath(world, src, dst, blockedEdge = -1, maxDist = 4500) {
  const n = world.graphNodes.length;
  if (src < 0 || dst < 0 || src >= n || dst >= n) return null;
  if (src === dst) return [];

  const dist = new Float64Array(n).fill(Infinity);
  const prevNode = new Int32Array(n).fill(-1);
  const prevEdge = new Int32Array(n).fill(-1);
  const visited = new Uint8Array(n);

  // Fast binary min-heap of [d, node]
  const heap = [[0, src]];
  dist[src] = 0;

  const push = (d, node) => {
    heap.push([d, node]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      const tmp = heap[p];
      heap[p] = heap[i];
      heap[i] = tmp;
      i = p;
    }
  };

  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      const len = heap.length;
      while (true) {
        const l = i * 2 + 1;
        const r = l + 1;
        let sm = i;
        if (l < len && heap[l][0] < heap[sm][0]) sm = l;
        if (r < len && heap[r][0] < heap[sm][0]) sm = r;
        if (sm === i) break;
        const tmp = heap[i];
        heap[i] = heap[sm];
        heap[sm] = tmp;
        i = sm;
      }
    }
    return top;
  };

  let expansions = 0;
  while (heap.length > 0 && expansions < 3500) {
    const [cd, u] = pop();
    if (visited[u]) continue;
    visited[u] = 1;
    expansions++;
    if (u === dst) break;
    if (cd > maxDist) break;

    const nbs = world.adj[u];
    for (let i = 0; i < nbs.length; i++) {
      const nb = nbs[i];
      if (nb.edgeIdx === blockedEdge || visited[nb.to]) continue;
      const nd = cd + nb.len;
      if (nd < dist[nb.to] && nd <= maxDist) {
        dist[nb.to] = nd;
        prevNode[nb.to] = u;
        prevEdge[nb.to] = nb.edgeIdx;
        push(nd, nb.to);
      }
    }
  }

  if (prevNode[dst] === -1) return null;
  const steps = [];
  let cur = dst;
  let guard = 0;
  while (cur !== src && cur !== -1 && guard++ < 2000) {
    steps.push({ from: prevNode[cur], to: cur, edgeIdx: prevEdge[cur] });
    cur = prevNode[cur];
  }
  return steps.reverse();
}

/**
 * Automatically finds a clean, real closed street loop near (cx, cy) in ANY Joensuu district!
 */
function findAutoLoopSteps(world, cx, cy, targetLen = 1250) {
  let bestSteps = null;
  let bestScore = Infinity;

  const cands = [];
  for (let i = 0; i < world.roadEdges.length; i++) {
    const e = world.roadEdges[i];
    const d = Math.hypot(e.cx - cx, e.cy - cy);
    if (d < 650 && e.len >= 22) {
      cands.push({ idx: i, d });
    }
  }
  cands.sort((a, b) => a.d - b.d);

  const maxTests = Math.min(24, cands.length);
  for (let t = 0; t < maxTests; t++) {
    const ei = cands[t].idx;
    const e = world.roadEdges[ei];
    const alt = dijkstraPath(world, e.b, e.a, ei, 2400);
    if (!alt || alt.length < 3) continue;

    let totalLen = e.len;
    for (const s of alt) totalLen += world.roadEdges[s.edgeIdx].len;
    if (totalLen < 550 || totalLen > 2400) continue;

    const score = Math.abs(totalLen - targetLen) + cands[t].d * 0.35;
    if (score < bestScore) {
      bestScore = score;
      bestSteps = [{ from: e.a, to: e.b, edgeIdx: ei }, ...alt];
    }
  }
  return bestSteps;
}

function resampleClosedLoop(rawPts, spacing = 5.5) {
  const pts = [];
  for (let i = 0; i < rawPts.length; i++) {
    const a = rawPts[i];
    const b = rawPts[(i + 1) % rawPts.length];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (segLen < 0.2) continue;
    const steps = Math.max(1, Math.round(segLen / spacing));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      pts.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t });
    }
  }

  const smooth = pts.map((p) => ({ ...p }));
  for (let iter = 0; iter < 2; iter++) {
    for (let i = 0; i < smooth.length; i++) {
      const prev = smooth[(i - 1 + smooth.length) % smooth.length];
      const curr = smooth[i];
      const next = smooth[(i + 1) % smooth.length];
      curr.x = curr.x * 0.65 + (prev.x + next.x) * 0.175;
      curr.y = curr.y * 0.65 + (prev.y + next.y) * 0.175;
    }
  }

  let totalDist = 0;
  for (let i = 0; i < smooth.length; i++) {
    const p = smooth[i];
    const next = smooth[(i + 1) % smooth.length];
    p.dist = totalDist;
    const dx = next.x - p.x;
    const dy = next.y - p.y;
    p.angle = Math.atan2(dy, dx);
    totalDist += Math.hypot(dx, dy);
  }
  return { points: smooth, totalLength: totalDist };
}

export function buildTrack(world, trackDef) {
  const usedEdgeSet = new Set();
  const trackNodeSet = new Set();
  let allSteps = [];

  if (trackDef.autoLoop) {
    allSteps = findAutoLoopSteps(world, trackDef.center[0], trackDef.center[1], trackDef.targetLength || 1200) || [];
  } else if (trackDef.coords) {
    const wps = trackDef.coords.map(([x, y]) => world.findNearestGraphNode(x, y));
    for (let i = 0; i < wps.length - 1; i++) {
      const steps = dijkstraPath(world, wps[i], wps[i + 1]);
      if (steps) allSteps.push(...steps);
    }
  }

  // Fallback to auto-loop near center if coords couldn't connect
  if (allSteps.length < 3) {
    allSteps = findAutoLoopSteps(world, trackDef.center[0], trackDef.center[1], 1000) || [];
  }

  const rawPts = [];
  for (const st of allSteps) {
    usedEdgeSet.add(st.edgeIdx);
    trackNodeSet.add(st.from);
    trackNodeSet.add(st.to);
    const edge = world.roadEdges[st.edgeIdx];
    let ePts = edge.pts;
    if (edge.a !== st.from) ePts = [...ePts].reverse();
    for (let k = 0; k < ePts.length - 1; k++) {
      rawPts.push(ePts[k]);
    }
  }

  if (rawPts.length < 4) return null;

  const { points, totalLength } = resampleClosedLoop(rawPts, 5.5);

  let startIdx = 0;
  for (let i = 0; i < points.length; i++) {
    const a0 = points[i].angle;
    const a1 = points[(i + 6) % points.length].angle;
    let diff = Math.abs(a1 - a0);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < 0.08) {
      startIdx = i;
      break;
    }
  }

  const rotatedPoints = points.slice(startIdx).concat(points.slice(0, startIdx));
  let cum = 0;
  for (let i = 0; i < rotatedPoints.length; i++) {
    rotatedPoints[i].dist = cum;
    const next = rotatedPoints[(i + 1) % rotatedPoints.length];
    cum += Math.hypot(next.x - rotatedPoints[i].x, next.y - rotatedPoints[i].y);
  }

  const numCheckpoints = Math.max(7, Math.round(totalLength / 85));
  const checkpoints = [];
  for (let i = 0; i < numCheckpoints; i++) {
    const idx = Math.floor((i / numCheckpoints) * rotatedPoints.length);
    const pt = rotatedPoints[idx];
    checkpoints.push({
      index: i,
      x: pt.x,
      y: pt.y,
      angle: pt.angle,
      radius: 36, // Forgiving wide gate so wide drifts NEVER miss a checkpoint or trigger an extra lap!
      pointIdx: idx,
    });
  }

  const startGrid = [];
  for (let slot = 0; slot < 12; slot++) {
    const backSteps = 2 + Math.floor(slot / 2) * 2;
    const idx = (rotatedPoints.length - backSteps + rotatedPoints.length * 4) % rotatedPoints.length;
    const pt = rotatedPoints[idx];
    const side = slot % 2 === 0 ? -3.4 : 3.4;
    startGrid.push({
      x: pt.x - Math.sin(pt.angle) * side,
      y: pt.y + Math.cos(pt.angle) * side,
      angle: pt.angle,
    });
  }

  // Side-street racing barricades pushed out cleanly for extra-wide streets!
  const barriers = [];
  for (const nid of trackNodeSet) {
    for (const nb of world.adj[nid]) {
      if (usedEdgeSet.has(nb.edgeIdx)) continue;
      const edge = world.roadEdges[nb.edgeIdx];
      let ePts = edge.pts;
      if (edge.a !== nid) ePts = [...ePts].reverse();
      if (ePts.length < 2) continue;

      let targetDist = 18.0;
      let walked = 0;
      let bx = ePts[1][0];
      let by = ePts[1][1];
      let ang = Math.atan2(ePts[1][1] - ePts[0][1], ePts[1][0] - ePts[0][0]);

      for (let k = 0; k < ePts.length - 1; k++) {
        const dx = ePts[k + 1][0] - ePts[k][0];
        const dy = ePts[k + 1][1] - ePts[k][1];
        const segLen = Math.hypot(dx, dy);
        if (walked + segLen >= targetDist) {
          const t = (targetDist - walked) / Math.max(0.001, segLen);
          bx = ePts[k][0] + dx * t;
          by = ePts[k][1] + dy * t;
          ang = Math.atan2(dy, dx);
          break;
        }
        walked += segLen;
        bx = ePts[k + 1][0];
        by = ePts[k + 1][1];
        ang = Math.atan2(dy, dx);
      }

      let tooClose = false;
      for (let p = 0; p < rotatedPoints.length; p += 2) {
        if (Math.hypot(rotatedPoints[p].x - bx, rotatedPoints[p].y - by) < 14.0) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const halfLen = Math.max(9.0, edge.w * 1.05);
      const px = -Math.sin(ang) * halfLen;
      const py = Math.cos(ang) * halfLen;
      barriers.push({
        ax: bx - px,
        ay: by - py,
        bx: bx + px,
        by: by + py,
        cx: bx,
        cy: by,
        angle: ang + Math.PI / 2,
        len: halfLen * 2,
      });
    }
  }

  const pickupSpawns = [];
  const numPickups = Math.max(5, Math.floor(totalLength / 150));
  const kinds = ['missile', 'oil', 'turbo'];
  for (let i = 0; i < numPickups; i++) {
    const idx = Math.floor(((i + 0.5) / numPickups) * rotatedPoints.length);
    const pt = rotatedPoints[idx];
    const offset = i % 2 === 0 ? -3.2 : 3.2;
    pickupSpawns.push({
      x: pt.x - Math.sin(pt.angle) * offset,
      y: pt.y + Math.cos(pt.angle) * offset,
      kind: kinds[i % kinds.length],
    });
  }

  // Generate lush Karelian spruce/pine forest trees lining gravel & winter rally tracks!
  const forestTrees = [];
  const isWooded = trackDef.surface === 'gravel' || trackDef.surface === 'snow';
  if (isWooded) {
    for (let i = 0; i < rotatedPoints.length; i += 4) {
      const pt = rotatedPoints[i];
      const nx = -Math.sin(pt.angle);
      const ny = Math.cos(pt.angle);
      for (const side of [-1, 1]) {
        const distOut = 15.5 + ((i * 7 + (side > 0 ? 5 : 2)) % 12);
        const tx = pt.x + nx * side * distOut;
        const ty = pt.y + ny * side * distOut;
        // Skip trees that would sit on another road or water
        if (world.isInWater(tx, ty)) continue;
        const sr = world.sampleRoad(tx, ty);
        if (sr.onRoad) continue;
        forestTrees.push({
          x: tx,
          y: ty,
          h: 6.5 + ((i * 13 + (side > 0 ? 3 : 7)) % 7),
          r: 2.6 + ((i * 5) % 4) * 0.45,
          shade: (i + (side > 0 ? 1 : 0)) % 3,
          snowy: trackDef.weather === 'snow',
        });
      }
    }
  }

  return {
    def: trackDef,
    surface: trackDef.surface || 'asphalt',
    weather: trackDef.weather || 'clear',
    points: rotatedPoints,
    totalLength,
    checkpoints,
    startGrid,
    barriers,
    pickupSpawns,
    forestTrees,
    usedEdgeSet,
  };
}
