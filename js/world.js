import { CONFIG } from './config.js';
import { isInsidePilkkoLot } from './stunt.js';
import { isInsideAirportTarmac, isInsideCustomLandmark } from './landmarks3d.js';

const METERS_PER_DEG_LAT = 111450.0;
const METERS_PER_DEG_LON = 111320.0 * Math.cos((CONFIG.WORLD_ORIGIN_LAT * Math.PI) / 180);

function projectLatLon(lat, lon) {
  return [
    Math.round((lon - CONFIG.WORLD_ORIGIN_LON) * METERS_PER_DEG_LON * 10) / 10,
    Math.round(-(lat - CONFIG.WORLD_ORIGIN_LAT) * METERS_PER_DEG_LAT * 10) / 10,
  ];
}

function unprojectXY(x, y) {
  return {
    lat: CONFIG.WORLD_ORIGIN_LAT - y / METERS_PER_DEG_LAT,
    lon: CONFIG.WORLD_ORIGIN_LON + x / METERS_PER_DEG_LON,
  };
}

function distToSegmentSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 0.00001) {
    t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  const ex = px - cx;
  const ey = py - cy;
  return { distSq: ex * ex + ey * ey, cx, cy };
}

function pointInPolygon(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function shrinkPolygon(pts, scale) {
  if (pts.length < 3) return pts;
  let cx = 0, cy = 0;
  for (const p of pts) { cx += p[0]; cy += p[1]; }
  cx /= pts.length;
  cy /= pts.length;
  return pts.map((p) => [
    Math.round((cx + (p[0] - cx) * scale) * 10) / 10,
    Math.round((cy + (p[1] - cy) * scale) * 10) / 10,
  ]);
}

const LIVE_HIGHWAYS = {
  trunk: [14.0, 80],
  trunk_link: [11.0, 60],
  primary: [13.0, 60],
  primary_link: [10.5, 50],
  secondary: [12.0, 50],
  secondary_link: [10.0, 50],
  tertiary: [11.0, 50],
  tertiary_link: [9.5, 40],
  residential: [10.0, 40],
  unclassified: [10.0, 40],
  living_street: [9.0, 30],
};

/**
 * Unified Dynamic Joensuu World Manager:
 * Streams pre-baked 1800m x 1800m sectors from data/sectors/s_<gx>_<gy>.json
 * AND automatically streams live OpenStreetMap sectors from Overpass API
 * if the player drives anywhere outside pre-baked areas!
 */
export class DynamicCityWorld {
  constructor() {
    this.sectorSize = CONFIG.SECTOR_SIZE;
    this.prebakedSet = new Set();
    this.loadedSectors = new Map();   // key -> sectorData
    this.loadingSectors = new Set();  // keys currently fetching
    this.failedLiveSectors = new Map(); // key -> timestamp retry cooldown
    this.landmarks = [];
    this.isStreamingLive = false;

    // Unified spatial hash grids (48m cells)
    this.cellSize = 48;
    this.buildingGrid = new Map();
    this.roadGrid = new Map();
    this.signGrid = new Map();

    // Unified arrays for fast rendering & navigation
    this.waters = [];
    this.canals = [];
    this.parks = [];
    this.plazas = [];
    this.roads = [];
    this.bridgeRoads = [];   // deduplicated elevated bridge polylines
    this.bridgePortals = []; // true ground<->bridge transition portals
    this.BRIDGE_DECK_Z = 2.8;
    this.signs = [];
    this.roadEdges = []; // flattened navigable edges with global coords

    // Unified stitched navigation graph (nodes quantized to 1.5m so sector borders stitch cleanly!)
    this.graphNodes = [];
    this.graphNodeLookup = new Map();
    this.adj = [];

    // Ground tile cache (240m x 240m chunks, 768px for fast 2P split-screen + iPhone memory)
    this.chunkWorldSize = 240;
    this.chunkPixelSize = 768;
    this.chunks = new Map();
    this.chunksBuiltThisFrame = 0;
  }

  beginFrame() {
    this.chunksBuiltThisFrame = 0;
  }

  async init() {
    try {
      const resp = await fetch('./data/sectors/manifest.json');
      if (resp.ok) {
        const mf = await resp.json();
        this.sectorSize = mf.sectorSize || CONFIG.SECTOR_SIZE;
        this.landmarks = mf.landmarks || [];
        for (const [gx, gy] of mf.prebaked || []) {
          this.prebakedSet.add(`${gx},${gy}`);
        }
      }
    } catch {
      // Manifest optional; live fallback still works
    }
    if (!this.landmarks.length) {
      this.landmarks = CONFIG.SPAWN_ZONES.map((z) => ({
        name: z.name,
        x: z.x,
        y: z.y,
        kind: 'plaza',
      }));
    }
  }

  worldToSector(x, y) {
    return {
      gx: Math.round(x / this.sectorSize),
      gy: Math.round(y / this.sectorSize),
    };
  }

  sectorKey(gx, gy) {
    return `${gx},${gy}`;
  }

  /**
   * Ensures the sector containing (x, y) is loaded immediately (awaited),
   * and triggers non-blocking background streaming for adjacent sectors!
   */
  async ensureAreaReady(x, y) {
    const { gx, gy } = this.worldToSector(x, y);
    await this.loadSector(gx, gy);
    this.streamAround(x, y);
  }

  /**
   * Non-blocking background streamer called during gameplay as player drives around Joensuu.
   */
  streamAround(x, y) {
    const { gx, gy } = this.worldToSector(x, y);
    const half = this.sectorSize * 0.5;
    const localX = x - gx * this.sectorSize;
    const localY = y - gy * this.sectorSize;

    // Always ensure current sector
    this.loadSector(gx, gy);

    // Preload neighbors when within 620m of a sector border!
    const trigger = half - 620;
    const dxList = [0];
    const dyList = [0];
    if (localX > trigger) dxList.push(1);
    if (localX < -trigger) dxList.push(-1);
    if (localY > trigger) dyList.push(1);
    if (localY < -trigger) dyList.push(-1);

    for (const dx of dxList) {
      for (const dy of dyList) {
        if (dx === 0 && dy === 0) continue;
        this.loadSector(gx + dx, gy + dy);
      }
    }
  }

  async loadSector(gx, gy) {
    const key = this.sectorKey(gx, gy);
    if (this.loadedSectors.has(key) || this.loadingSectors.has(key)) {
      return this.loadedSectors.get(key) || null;
    }

    // Cooldown failed live fetches for 25s
    const lastFail = this.failedLiveSectors.get(key);
    if (lastFail && performance.now() - lastFail < 25000) return null;

    this.loadingSectors.add(key);
    try {
      let data = null;
      // 1. Try pre-baked local sector file first (instant, offline-safe!)
      if (this.prebakedSet.has(key) || this.prebakedSet.size === 0) {
        try {
          const resp = await fetch(`./data/sectors/s_${gx}_${gy}.json`);
          if (resp.ok) {
            data = await resp.json();
          }
        } catch {
          // fall through to live Overpass
        }
      }

      // 2. Fallback to legacy Keskusta map for (0,0) if pre-baked sector missing
      if (!data && gx === 0 && gy === 0) {
        try {
          const resp = await fetch('./data/joensuu-keskusta.json');
          if (resp.ok) {
            data = this._convertLegacyMapToSector(await resp.json(), 0, 0);
          }
        } catch {
          // fall through
        }
      }

      // 3. Dynamic Live OpenStreetMap Streaming for ANY other area in Joensuu!
      if (!data) {
        this.isStreamingLive = true;
        data = await this._fetchLiveOverpassSector(gx, gy);
        this.isStreamingLive = false;
      }

      if (data) {
        this._ingestSector(key, data);
      } else {
        this.failedLiveSectors.set(key, performance.now());
      }
      return data;
    } catch {
      this.isStreamingLive = false;
      this.failedLiveSectors.set(key, performance.now());
      return null;
    } finally {
      this.loadingSectors.delete(key);
    }
  }

  _convertLegacyMapToSector(legacy, gx, gy) {
    const buildings = (legacy.buildings || []).map((b) => ({
      pts: shrinkPolygon(b.pts, CONFIG.BUILDING_SHRINK),
      h: b.h || 2,
      t: b.t || 'yes',
    }));
    const roads = (legacy.roads || []).map((r) => ({
      ...r,
      ms: r.t === 'primary' || r.t === 'trunk' ? 60 : r.t === 'secondary' || r.t === 'tertiary' ? 50 : 40,
    }));
    return {
      gx,
      gy,
      bounds: legacy.meta?.bounds || { minX: -900, maxX: 900, minY: -900, maxY: 900 },
      roads,
      plazas: legacy.plazas || [],
      buildings,
      waters: legacy.waters || [],
      canals: legacy.canals || [],
      parks: legacy.parks || [],
      signs: [],
      graph: legacy.graph || { nodes: [], edges: [] },
    };
  }

  async _fetchLiveOverpassSector(gx, gy) {
    const half = this.sectorSize * 0.5;
    const minX = gx * this.sectorSize - half;
    const maxX = gx * this.sectorSize + half;
    const minY = gy * this.sectorSize - half;
    const maxY = gy * this.sectorSize + half;
    const sw = unprojectXY(minX, maxY);
    const ne = unprojectXY(maxX, minY);

    const b = `${(sw.lat - 0.0004).toFixed(5)},${(sw.lon - 0.0008).toFixed(5)},${(ne.lat + 0.0004).toFixed(5)},${(ne.lon + 0.0008).toFixed(5)}`;
    const query = `[out:json][timeout:25];(way["highway"~"^(trunk|primary|secondary|tertiary|residential|unclassified|living_street)$"](${b});way["building"](${b});way["natural"="water"](${b});way["leisure"="park"](${b}););out body;>;out skel qt;`;

    const endpoints = [
      'https://overpass-api.de/api/interpreter',
      'https://lz4.overpass-api.de/api/interpreter',
    ];

    for (const url of endpoints) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6500);
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `data=${encodeURIComponent(query)}`,
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!resp.ok) continue;
        const osm = await resp.json();
        return this._parseLiveOsmSector(osm, gx, gy, { minX, maxX, minY, maxY });
      } catch {
        clearTimeout(timer);
      }
    }
    return null;
  }

  _parseLiveOsmSector(osm, gx, gy, bounds) {
    const nodes = new Map();
    const ways = [];
    for (const el of osm.elements || []) {
      if (el.type === 'node') nodes.set(el.id, el);
      else if (el.type === 'way') ways.push(el);
    }

    const roads = [];
    const buildings = [];
    const waters = [];
    const parks = [];
    const signs = [];
    const gNodes = [];
    const gNodeMap = new Map();
    const gEdges = [];

    const getGNode = (nid) => {
      if (gNodeMap.has(nid)) return gNodeMap.get(nid);
      const n = nodes.get(nid);
      const pt = projectLatLon(n.lat, n.lon);
      const idx = gNodes.length;
      gNodes.push(pt);
      gNodeMap.set(nid, idx);
      return idx;
    };

    for (const w of ways) {
      const tags = w.tags || {};
      const nids = (w.nodes || []).filter((id) => nodes.has(id));
      if (nids.length < 2) continue;
      const pts = nids.map((id) => {
        const n = nodes.get(id);
        return projectLatLon(n.lat, n.lon);
      });

      const hw = tags.highway;
      if (hw && LIVE_HIGHWAYS[hw]) {
        const [width, defSpd] = LIVE_HIGHWAYS[hw];
        const ms = parseInt(tags.maxspeed, 10) || defSpd;
        const br = tags.bridge === 'yes' ? 1 : 0;
        const name = tags.name || '';
        roads.push({ pts, w: width, t: hw, n: name, ms, br });

        const a = getGNode(nids[0]);
        const b = getGNode(nids[nids.length - 1]);
        let len = 0;
        for (let i = 0; i < pts.length - 1; i++) {
          len += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        }
        gEdges.push({ a, b, pts, len: Math.round(len), w: width, n: name, ms, t: hw, br });

        if (len > 65 && !br) {
          const ang = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]);
          signs.push({
            x: Math.round((pts[0][0] + Math.cos(ang) * 24 - Math.sin(ang) * 12) * 10) / 10,
            y: Math.round((pts[0][1] + Math.sin(ang) * 24 + Math.cos(ang) * 12) * 10) / 10,
            k: 'speed',
            v: ms,
            a: Math.round(ang * 100) / 100,
          });
        }
      } else if (tags.building && nids[0] === nids[nids.length - 1] && pts.length >= 4) {
        const ring = pts.slice(0, -1);
        let cx = 0, cy = 0;
        for (const p of ring) { cx += p[0]; cy += p[1]; }
        cx /= ring.length; cy /= ring.length;
        if (cx < bounds.minX || cx >= bounds.maxX || cy < bounds.minY || cy >= bounds.maxY) continue;
        const h = parseInt(tags['building:levels'], 10) || 2;
        buildings.push({ pts: shrinkPolygon(ring, CONFIG.BUILDING_SHRINK), h: Math.min(8, Math.max(1, h)), t: tags.building });
      } else if (tags.natural === 'water' && nids[0] === nids[nids.length - 1] && pts.length >= 4) {
        waters.push({ outer: pts, inners: [] });
      } else if (tags.leisure === 'park' && nids[0] === nids[nids.length - 1] && pts.length >= 4) {
        parks.push({ outer: pts, inners: [] });
      }
    }

    return {
      gx,
      gy,
      bounds,
      roads,
      plazas: [],
      buildings,
      waters,
      canals: [],
      parks,
      signs,
      graph: { nodes: gNodes, edges: gEdges },
    };
  }

  _ingestSector(key, sec) {
    this.loadedSectors.set(key, sec);

    // 1. Water, canals, parks, plazas
    if (sec.waters) this.waters.push(...sec.waters);
    if (sec.canals) this.canals.push(...sec.canals);
    if (sec.parks) this.parks.push(...sec.parks);
    if (sec.plazas) this.plazas.push(...sec.plazas);

    // 2. Ingest ROADS FIRST so buildings & signs can be cleanly cleared off the widened asphalt!
    for (const r of sec.roads || []) {
      r._gravel = this._isGravelRoad(r);
      this.roads.push(r);
      const roadW = this._getRoadWidth(r);
      const halfW = roadW * 0.5;
      const ms = r.ms || 50;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const a = r.pts[i];
        const b = r.pts[i + 1];
        const seg = {
          road: r,
          ax: a[0],
          ay: a[1],
          bx: b[0],
          by: b[1],
          halfW,
          name: r.n || '',
          speedLimit: ms,
          bridge: !!r.br,
          gravel: r._gravel,
        };
        const pad = halfW + 2;
        this._insertGrid(
          this.roadGrid,
          Math.min(a[0], b[0]) - pad,
          Math.min(a[1], b[1]) - pad,
          Math.max(a[0], b[0]) + pad,
          Math.max(a[1], b[1]) + pad,
          seg
        );
      }
    }

    // 3. Buildings -> clear off widened road asphalt so ZERO houses ever sit on any street!
    const baseIdx = this.buildingGrid.size;
    for (let i = 0; i < (sec.buildings || []).length; i++) {
      const rawB = sec.buildings[i];
      const clearedPts = this._clearBuildingFromRoads(rawB.pts);
      if (!clearedPts) continue;

      const b = { pts: clearedPts, h: rawB.h || 2, t: rawB.t || 'yes' };
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      let sumX = 0, sumY = 0;
      for (const [x, y] of b.pts) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        sumX += x;
        sumY += y;
      }
      const n = b.pts.length || 1;
      const meta = {
        idx: baseIdx + i,
        b,
        minX,
        minY,
        maxX,
        maxY,
        cx: sumX / n,
        cy: sumY / n,
      };
      this._insertGrid(this.buildingGrid, minX, minY, maxX, maxY, meta);
    }

    // 4. Finnish Traffic Signs -> push neatly onto the outer curb of widened streets!
    for (const rawS of sec.signs || []) {
      const s = this._placeSignAtCurb(rawS);
      if (!s) continue;
      this.signs.push(s);
      this._insertGrid(this.signGrid, s.x - 4, s.y - 4, s.x + 4, s.y + 4, s);
    }

    // 5. Stitch road graph seamlessly across sector boundaries!
    const localToGlobal = new Int32Array((sec.graph?.nodes || []).length);
    for (let i = 0; i < localToGlobal.length; i++) {
      const [nx, ny] = sec.graph.nodes[i];
      const qk = `${Math.round(nx / 2)},${Math.round(ny / 2)}`;
      let gid = this.graphNodeLookup.get(qk);
      if (gid === undefined) {
        gid = this.graphNodes.length;
        this.graphNodes.push([nx, ny]);
        this.adj.push([]);
        this.graphNodeLookup.set(qk, gid);
      }
      localToGlobal[i] = gid;
    }

    for (const e of sec.graph?.edges || []) {
      const ga = localToGlobal[e.a];
      const gb = localToGlobal[e.b];
      if (ga === undefined || gb === undefined || ga === gb) continue;
      // Avoid duplicate edge between same global nodes
      if (this.adj[ga].some((nb) => nb.to === gb && Math.abs(nb.len - e.len) < 6)) {
        continue;
      }
      const edgeIdx = this.roadEdges.length;
      const gEdge = {
        a: ga,
        b: gb,
        pts: e.pts,
        len: e.len,
        w: e.w,
        n: e.n || '',
        ms: e.ms || 50,
        t: e.t || 'residential',
        br: !!e.br,
        cx: (e.pts[0][0] + e.pts[e.pts.length - 1][0]) * 0.5,
        cy: (e.pts[0][1] + e.pts[e.pts.length - 1][1]) * 0.5,
      };
      this.roadEdges.push(gEdge);
      this.adj[ga].push({ to: gb, edgeIdx, len: e.len });
      this.adj[gb].push({ to: ga, edgeIdx, len: e.len });
    }

    // 5b. Rebuild deduplicated elevated bridge list & true ground<->bridge portals!
    this._rebuildBridgePortals();

    // 6. Invalidate any cached ground chunks overlapping this newly streamed sector
    const b = sec.bounds;
    const cs = this.chunkWorldSize;
    const cx0 = Math.floor((b.minX - 60) / cs);
    const cy0 = Math.floor((b.minY - 60) / cs);
    const cx1 = Math.floor((b.maxX + 60) / cs);
    const cy1 = Math.floor((b.maxY + 60) / cs);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        this.chunks.delete(`${cx},${cy}`);
      }
    }
  }

  _clearBuildingFromRoads(rawPts) {
    if (!rawPts || rawPts.length < 3) return null;
    let pts = rawPts.map((p) => [p[0], p[1]]);
    let cx = 0, cy = 0;
    for (const p of pts) { cx += p[0]; cy += p[1]; }
    cx /= pts.length;
    cy /= pts.length;

    // Keep Pilkon Citymarket Stunt Parking Lot, Joensuu Airport & custom 3D landmarks clear of generic OSM boxes!
    if (isInsidePilkkoLot(cx, cy) || isInsideAirportTarmac(cx, cy) || isInsideCustomLandmark(cx, cy)) {
      return null;
    }

    const segs = this._queryGrid(this.roadGrid, cx, cy, 38);
    if (!segs.length) return pts;

    const maxShift = 14.0;
    let totalShiftX = 0;
    let totalShiftY = 0;

    // Iteratively push building gently back behind widened road curbs
    for (let iter = 0; iter < 3; iter++) {
      let maxPen = 0;
      let pushX = 0;
      let pushY = 0;

      // Test centroid + every vertex + edge midpoints
      const samples = [[cx, cy]];
      for (let k = 0; k < pts.length; k++) {
        const a = pts[k];
        const b = pts[(k + 1) % pts.length];
        samples.push(a);
        samples.push([(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5]);
      }

      for (let si = 0; si < segs.length; si++) {
        const s = segs[si];
        const needDist = s.halfW + 1.8;
        for (let pi = 0; pi < samples.length; pi++) {
          const pt = samples[pi];
          const res = distToSegmentSq(pt[0], pt[1], s.ax, s.ay, s.bx, s.by);
          if (res.distSq < needDist * needDist) {
            const dist = Math.sqrt(res.distSq);
            const pen = needDist - dist;
            if (pen > maxPen) {
              maxPen = pen;
              // Push outward in the direction from closest road point toward building centroid
              let nx = cx - res.cx;
              let ny = cy - res.cy;
              let nLen = Math.hypot(nx, ny);
              if (nLen < 0.01) {
                nx = pt[0] - res.cx;
                ny = pt[1] - res.cy;
                nLen = Math.hypot(nx, ny) || 1;
              }
              pushX = (nx / nLen) * (pen + 0.4);
              pushY = (ny / nLen) * (pen + 0.4);
            }
          }
        }
      }

      if (maxPen <= 0.05) break;

      const nextSX = totalShiftX + pushX;
      const nextSY = totalShiftY + pushY;
      if (Math.hypot(nextSX, nextSY) > maxShift) {
        // Too close to intersection / pinched between streets -> shrink slightly toward center
        pts = shrinkPolygon(pts, 0.72);
        break;
      }
      totalShiftX = nextSX;
      totalShiftY = nextSY;
      cx += pushX;
      cy += pushY;
      for (let k = 0; k < pts.length; k++) {
        pts[k][0] += pushX;
        pts[k][1] += pushY;
      }
    }

    // Final strict verification: NEVER allow any building vertex or center on road asphalt!
    const finalSegs = this._queryGrid(this.roadGrid, cx, cy, 34);
    for (let si = 0; si < finalSegs.length; si++) {
      const s = finalSegs[si];
      const minClearSq = (s.halfW + 0.7) * (s.halfW + 0.7);
      if (distToSegmentSq(cx, cy, s.ax, s.ay, s.bx, s.by).distSq < minClearSq) {
        return null;
      }
      for (let k = 0; k < pts.length; k++) {
        const a = pts[k];
        const b = pts[(k + 1) % pts.length];
        if (distToSegmentSq(a[0], a[1], s.ax, s.ay, s.bx, s.by).distSq < minClearSq) {
          return null;
        }
        if (distToSegmentSq((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, s.ax, s.ay, s.bx, s.by).distSq < minClearSq) {
          return null;
        }
      }
    }

    return pts.map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
  }

  _placeSignAtCurb(rawS) {
    const segs = this._queryGrid(this.roadGrid, rawS.x, rawS.y, 26);
    if (!segs.length) return rawS;
    let bestSeg = null;
    let bestRes = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const res = distToSegmentSq(rawS.x, rawS.y, s.ax, s.ay, s.bx, s.by);
      if (res.distSq < bestDistSq) {
        bestDistSq = res.distSq;
        bestSeg = s;
        bestRes = res;
      }
    }
    if (!bestSeg) return rawS;
    const dist = Math.sqrt(bestDistSq);
    const targetDist = bestSeg.halfW + 1.8;
    let sx = rawS.x;
    let sy = rawS.y;
    if (dist < targetDist) {
      let nx = rawS.x - bestRes.cx;
      let ny = rawS.y - bestRes.cy;
      let len = Math.hypot(nx, ny);
      if (len < 0.01) {
        // Fallback perpendicular to segment
        const dx = bestSeg.bx - bestSeg.ax;
        const dy = bestSeg.by - bestSeg.ay;
        const sl = Math.hypot(dx, dy) || 1;
        nx = -dy / sl;
        ny = dx / sl;
      } else {
        nx /= len;
        ny /= len;
      }
      sx = bestRes.cx + nx * targetDist;
      sy = bestRes.cy + ny * targetDist;
    }
    // Check it didn't get pushed onto a cross-street's asphalt
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (s === bestSeg) continue;
      const res = distToSegmentSq(sx, sy, s.ax, s.ay, s.bx, s.by);
      if (res.distSq < (s.halfW + 0.5) * (s.halfW + 0.5)) {
        return null;
      }
    }
    return { ...rawS, x: Math.round(sx * 10) / 10, y: Math.round(sy * 10) / 10 };
  }

  _gridKey(cx, cy) {
    return `${cx},${cy}`;
  }

  _insertGrid(grid, minX, minY, maxX, maxY, item) {
    const x0 = Math.floor(minX / this.cellSize);
    const y0 = Math.floor(minY / this.cellSize);
    const x1 = Math.floor(maxX / this.cellSize);
    const y1 = Math.floor(maxY / this.cellSize);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const key = this._gridKey(cx, cy);
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push(item);
      }
    }
  }

  _queryGrid(grid, x, y, radius = 0) {
    const x0 = Math.floor((x - radius) / this.cellSize);
    const y0 = Math.floor((y - radius) / this.cellSize);
    const x1 = Math.floor((x + radius) / this.cellSize);
    const y1 = Math.floor((y + radius) / this.cellSize);
    if (x0 === x1 && y0 === y1) {
      return grid.get(this._gridKey(x0, y0)) || [];
    }
    const seen = new Set();
    const out = [];
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const bucket = grid.get(this._gridKey(cx, cy));
        if (!bucket) continue;
        for (const item of bucket) {
          if (!seen.has(item)) {
            seen.add(item);
            out.push(item);
          }
        }
      }
    }
    return out;
  }

  getVisibleBuildings(minX, minY, maxX, maxY) {
    const x0 = Math.floor(minX / this.cellSize);
    const y0 = Math.floor(minY / this.cellSize);
    const x1 = Math.floor(maxX / this.cellSize);
    const y1 = Math.floor(maxY / this.cellSize);
    const seen = new Set();
    const out = [];
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const bucket = this.buildingGrid.get(this._gridKey(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const m = bucket[i];
          if (seen.has(m)) continue;
          if (m.maxX < minX || m.minX > maxX || m.maxY < minY || m.minY > maxY) continue;
          seen.add(m);
          out.push(m);
        }
      }
    }
    return out;
  }

  getVisibleSigns(minX, minY, maxX, maxY) {
    const x0 = Math.floor(minX / this.cellSize);
    const y0 = Math.floor(minY / this.cellSize);
    const x1 = Math.floor(maxX / this.cellSize);
    const y1 = Math.floor(maxY / this.cellSize);
    const seen = new Set();
    const out = [];
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const bucket = this.signGrid.get(this._gridKey(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const s = bucket[i];
          if (seen.has(s)) continue;
          if (s.x < minX || s.x > maxX || s.y < minY || s.y > maxY) continue;
          seen.add(s);
          out.push(s);
        }
      }
    }
    return out;
  }

  getNearbyStopSigns(x, y, radius = 18) {
    const cands = this._queryGrid(this.signGrid, x, y, radius);
    return cands.filter((s) => s.k === 'stop' && Math.hypot(s.x - x, s.y - y) <= radius);
  }

  _isGravelRoad(r) {
    if (!r || r.br || r.t === 'runway' || r.t === 'taxiway' || !r.pts || !r.pts.length) return false;
    const p0 = r.pts[0];
    const distCenter = Math.hypot(p0[0], p0[1]);
    if (r.t === 'track' || r.t === 'unclassified') return distCenter > 1500;
    if ((r.t === 'residential' || r.t === 'service') && distCenter > 3300 && (r.w || 10) <= 10.2) return true;
    return false;
  }

  /**
   * Builds deduplicated elevated bridge polylines and detects every true ground<->bridge portal
   * (outer ends of bridge chains where a bridge meets a ground approach road — NOT mid-span underpasses!).
   */
  _rebuildBridgePortals() {
    const seen = new Set();
    const uniq = [];
    for (let i = 0; i < this.roads.length; i++) {
      const r = this.roads[i];
      if (!r.br || !r.pts || r.pts.length < 2) continue;
      const p0 = r.pts[0];
      const p1 = r.pts[r.pts.length - 1];
      const k1 = `${Math.round(p0[0])},${Math.round(p0[1])}_${Math.round(p1[0])},${Math.round(p1[1])}`;
      const k2 = `${Math.round(p1[0])},${Math.round(p1[1])}_${Math.round(p0[0])},${Math.round(p0[1])}`;
      if (seen.has(k1) || seen.has(k2)) continue;
      seen.add(k1);
      uniq.push(r);
    }
    this.bridgeRoads = uniq;

    const portals = [];
    for (let i = 0; i < uniq.length; i++) {
      const br = uniq[i];
      const pts = br.pts;
      const halfW = this._getRoadWidth(br) * 0.5;
      const ends = [
        { p: pts[0], next: pts[1] },
        { p: pts[pts.length - 1], next: pts[pts.length - 2] },
      ];
      for (let e = 0; e < 2; e++) {
        const { p, next } = ends[e];
        let touchesOtherBridge = false;
        for (let j = 0; j < uniq.length; j++) {
          if (j === i) continue;
          const ob = uniq[j].pts;
          const d0 = Math.hypot(ob[0][0] - p[0], ob[0][1] - p[1]);
          const d1 = Math.hypot(ob[ob.length - 1][0] - p[0], ob[ob.length - 1][1] - p[1]);
          if (d0 < 4.5 || d1 < 4.5) {
            touchesOtherBridge = true;
            break;
          }
        }
        if (touchesOtherBridge) continue;
        const dx = next[0] - p[0];
        const dy = next[1] - p[1];
        const len = Math.hypot(dx, dy) || 1;
        portals.push({
          x: p[0],
          y: p[1],
          dirX: dx / len, // unit vector pointing INTO the bridge
          dirY: dy / len,
          halfW,
          road: br,
        });
      }
    }
    this.bridgePortals = portals;
  }

  getNearestBridgePortal(x, y) {
    let best = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < this.bridgePortals.length; i++) {
      const p = this.bridgePortals[i];
      const dx = x - p.x;
      const dy = y - p.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = p;
      }
    }
    if (!best) return { portal: null, dist: Infinity, along: -999 };
    const along = (x - best.x) * best.dirX + (y - best.y) * best.dirY;
    return { portal: best, dist: Math.sqrt(bestDistSq), along };
  }

  distToNearestBridgePortal(x, y) {
    return this.getNearestBridgePortal(x, y).dist;
  }

  /**
   * Smooth 3D bridge deck elevation height (0m flush at portals -> 2.8m elevated over rivers & underpasses!).
   */
  getBridgeHeightAt(x, y) {
    const dPortal = this.distToNearestBridgePortal(x, y);
    const rampLen = 22.0;
    if (dPortal >= rampLen) return this.BRIDGE_DECK_Z;
    const t = Math.max(0, Math.min(1, dPortal / rampLen));
    return this.BRIDGE_DECK_Z * (t * t * (3 - 2 * t));
  }

  /**
   * Returns true if (x, y) lies on a ground-level road (used to keep 3D bridge piers off underpass lanes!).
   */
  isPointOnGroundRoad(x, y, pad = 1.6) {
    const segs = this._queryGrid(this.roadGrid, x, y, 12);
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (s.bridge) continue;
      const { distSq } = distToSegmentSq(x, y, s.ax, s.ay, s.bx, s.by);
      const lim = s.halfW + pad;
      if (distSq < lim * lim) return true;
    }
    return false;
  }

  /**
   * Returns true if placing an elevated bridge guardrail at (x, y) would collide with an adjacent
   * bridge lane or a portal ground approach — ground underpass roads BELOW the bridge do NOT erase rails!
   */
  isBridgeRailBlocked(x, y, ownerRoad) {
    const nearPortal = this.distToNearestBridgePortal(x, y) < 16.0;
    const segs = this._queryGrid(this.roadGrid, x, y, 8);
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (s.road === ownerRoad) continue;
      if (!s.bridge && !nearPortal) continue;
      const { distSq } = distToSegmentSq(x, y, s.ax, s.ay, s.bx, s.by);
      const lim = s.halfW + 1.4;
      if (distSq < lim * lim) return true;
    }
    return false;
  }

  /**
   * 2-Layer Road & Bridge Sampler:
   * - currentOnBridge = false (ground): stays underneath bridges when driving on underpass roads;
   *   climbs onto a bridge ONLY through a real Bridge Portal!
   * - currentOnBridge = true (bridge): stays on the elevated deck over rivers & underpasses;
   *   descends safely back to ground ONLY through a Bridge Portal (going off the side triggers bridge fall!).
   * - currentOnBridge = null (initial spawn): resolves from surface automatically.
   */
  sampleRoad(x, y, currentOnBridge = null) {
    const segs = this._queryGrid(this.roadGrid, x, y, 28);
    let bestGroundDistSq = Infinity;
    let bestBridgeDistSq = Infinity;
    let onGroundRoad = false;
    let onGroundGravel = false;
    let onBridgeStrict = false;
    let onBridgeDeck = false;
    let groundName = '';
    let groundLimit = 50;
    let bridgeName = '';
    let bridgeLimit = 50;

    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const { distSq } = distToSegmentSq(x, y, s.ax, s.ay, s.bx, s.by);
      if (s.bridge) {
        if (distSq <= s.halfW * s.halfW) {
          onBridgeStrict = true;
          onBridgeDeck = true;
        } else if (distSq <= (s.halfW + 1.0) * (s.halfW + 1.0)) {
          onBridgeDeck = true;
        }
        if (distSq < bestBridgeDistSq) {
          bestBridgeDistSq = distSq;
          if (s.name) bridgeName = s.name;
          if (s.speedLimit) bridgeLimit = s.speedLimit;
        }
      } else {
        if (distSq <= s.halfW * s.halfW) {
          onGroundRoad = true;
          if (s.gravel) onGroundGravel = true;
        }
        if (distSq < bestGroundDistSq) {
          bestGroundDistSq = distSq;
          if (s.name) groundName = s.name;
          if (s.speedLimit) groundLimit = s.speedLimit;
        }
      }
    }

    const pInfo = this.getNearestBridgePortal(x, y);
    const nearBridgePortal = pInfo.dist <= 18.0;

    let onBridge = false;
    if (currentOnBridge === true) {
      if (onBridgeDeck) {
        // Stay on bridge unless exiting through a portal onto the connecting ground road
        if (nearBridgePortal && onGroundRoad && (!onBridgeStrict || pInfo.along < -1.0)) {
          onBridge = false;
        } else {
          onBridge = true;
        }
      } else {
        onBridge = false;
      }
    } else if (currentOnBridge === false) {
      // Only climb onto a bridge at a true Bridge Portal (NEVER when passing underneath an overpass!)
      if (nearBridgePortal && onBridgeDeck && (pInfo.along >= 0.2 || !onGroundRoad)) {
        onBridge = true;
      } else {
        onBridge = false;
      }
    } else {
      onBridge = onBridgeStrict && !onGroundRoad;
    }

    const onRoad = onBridge ? onBridgeDeck : onGroundRoad;
    const underBridge = !onBridge && onBridgeDeck;
    const bestDistSq = onBridge
      ? bestBridgeDistSq
      : Math.min(bestGroundDistSq, bestBridgeDistSq);

    return {
      onRoad,
      onGroundRoad,
      onBridge,
      underBridge,
      nearBridgePortal,
      bridgeHeight: onBridge ? this.getBridgeHeightAt(x, y) : 0,
      onGravel: onBridge ? false : onGroundGravel,
      streetName: (onBridge ? bridgeName || groundName : groundName || bridgeName) || 'Joensuu',
      speedLimit: onBridge ? bridgeLimit : groundLimit,
      distToRoad: Math.sqrt(bestDistSq),
    };
  }

  findNearestGraphNode(x, y) {
    let bestIdx = -1;
    let bestDistSq = Infinity;
    for (let i = 0; i < this.graphNodes.length; i++) {
      const n = this.graphNodes[i];
      const dSq = (n[0] - x) ** 2 + (n[1] - y) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  getNearestRoadSpawn(x, y) {
    const nid = this.findNearestGraphNode(x, y);
    if (nid === -1) return { x, y, angle: 0 };
    const pt = this.graphNodes[nid];
    const nbs = this.adj[nid];
    let ang = 0;
    if (nbs && nbs.length > 0) {
      const other = this.graphNodes[nbs[0].to];
      ang = Math.atan2(other[1] - pt[1], other[0] - pt[0]);
    }
    return { x: pt[0], y: pt[1], angle: ang };
  }

  getRandomNearbyRoadEdge(x, y, minDist = 70, maxDist = 420) {
    const minSq = minDist * minDist;
    const maxSq = maxDist * maxDist;
    const cands = [];
    for (let i = 0; i < this.roadEdges.length; i++) {
      const e = this.roadEdges[i];
      if (e.len < 16) continue;
      const dSq = (e.cx - x) ** 2 + (e.cy - y) ** 2;
      if (dSq >= minSq && dSq <= maxSq) {
        cands.push(i);
      }
    }
    if (!cands.length) return -1;
    return cands[Math.floor(Math.random() * cands.length)];
  }

  isInWater(x, y) {
    for (let i = 0; i < this.waters.length; i++) {
      const w = this.waters[i];
      if (!pointInPolygon(x, y, w.outer)) continue;
      let inIsland = false;
      for (let j = 0; j < (w.inners || []).length; j++) {
        if (pointInPolygon(x, y, w.inners[j])) {
          inIsland = true;
          break;
        }
      }
      if (!inIsland) return true;
    }
    return false;
  }

  resolveBuildingCollision(x, y, radius) {
    const cands = this._queryGrid(this.buildingGrid, x, y, radius + 2);
    let hit = false;
    let outX = x;
    let outY = y;
    let totalNx = 0;
    let totalNy = 0;

    for (let i = 0; i < cands.length; i++) {
      const m = cands[i];
      if (
        outX + radius < m.minX ||
        outX - radius > m.maxX ||
        outY + radius < m.minY ||
        outY - radius > m.maxY
      ) {
        continue;
      }
      const pts = m.b.pts;
      let minDistSq = Infinity;
      let closestX = outX;
      let closestY = outY;

      for (let j = 0; j < pts.length; j++) {
        const a = pts[j];
        const b = pts[(j + 1) % pts.length];
        const res = distToSegmentSq(outX, outY, a[0], a[1], b[0], b[1]);
        if (res.distSq < minDistSq) {
          minDistSq = res.distSq;
          closestX = res.cx;
          closestY = res.cy;
        }
      }

      const inside = pointInPolygon(outX, outY, pts);
      const dist = Math.sqrt(minDistSq);

      if (inside || dist < radius) {
        let nx = outX - closestX;
        let ny = outY - closestY;
        const nLen = Math.hypot(nx, ny);
        if (nLen < 1e-5) { nx = 1; ny = 0; }
        else { nx /= nLen; ny /= nLen; }
        if (inside) {
          nx = -nx; ny = -ny;
          const push = dist + radius + 0.1;
          outX += nx * push;
          outY += ny * push;
        } else {
          const push = radius - dist + 0.05;
          outX += nx * push;
          outY += ny * push;
        }
        totalNx += nx;
        totalNy += ny;
        hit = true;
      }
    }

    if (hit) {
      const len = Math.hypot(totalNx, totalNy) || 1;
      return { hit: true, x: outX, y: outY, nx: totalNx / len, ny: totalNy / len };
    }
    return { hit: false, x, y, nx: 0, ny: 0 };
  }

  drawVisibleGround(ctx, viewMinX, viewMinY, viewMaxX, viewMaxY) {
    if (!isFinite(viewMinX) || !isFinite(viewMinY) || !isFinite(viewMaxX) || !isFinite(viewMaxY)) {
      return;
    }
    const cs = this.chunkWorldSize;
    const cx0 = Math.floor(viewMinX / cs);
    const cy0 = Math.floor(viewMinY / cs);
    const cx1 = Math.floor(viewMaxX / cs);
    const cy1 = Math.floor(viewMaxY / cs);
    // Hard safety cap so an anomalous zoom/NaN can NEVER loop infinitely!
    if (cx1 - cx0 > 26 || cy1 - cy0 > 26) return;

    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        const chunkCanvas = this._getOrRenderChunk(cx, cy);
        if (chunkCanvas) {
          ctx.drawImage(chunkCanvas, cx * cs, cy * cs, cs, cs);
        }
      }
    }
  }

  _getOrRenderChunk(cx, cy) {
    const key = `${cx},${cy}`;
    let canvas = this.chunks.get(key);
    if (canvas) return canvas;

    // Budget max 5 newly built chunks per frame (handles wide zoom-out & 2P smoothly!)
    if (this.chunksBuiltThisFrame >= 5) return null;
    this.chunksBuiltThisFrame++;

    if (this.chunks.size > 160) {
      const oldestKey = this.chunks.keys().next().value;
      this.chunks.delete(oldestKey);
    }

    canvas = document.createElement('canvas');
    canvas.width = this.chunkPixelSize;
    canvas.height = this.chunkPixelSize;
    const ctx = canvas.getContext('2d');
    const cs = this.chunkWorldSize;
    const scale = this.chunkPixelSize / cs;
    const wx0 = cx * cs;
    const wy0 = cy * cs;
    const wx1 = wx0 + cs;
    const wy1 = wy0 + cs;
    const pad = 42;

    const P = CONFIG.PALETTE;
    ctx.fillStyle = P.ground;
    ctx.fillRect(0, 0, this.chunkPixelSize, this.chunkPixelSize);

    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(-wx0, -wy0);

    // Subtle ground grid
    ctx.strokeStyle = 'rgba(255,255,255,0.024)';
    ctx.lineWidth = 0.5;
    for (let gx = Math.floor(wx0 / 24) * 24; gx <= wx1; gx += 24) {
      ctx.beginPath(); ctx.moveTo(gx, wy0); ctx.lineTo(gx, wy1); ctx.stroke();
    }
    for (let gy = Math.floor(wy0 / 24) * 24; gy <= wy1; gy += 24) {
      ctx.beginPath(); ctx.moveTo(wx0, gy); ctx.lineTo(wx1, gy); ctx.stroke();
    }

    // 1. Parks
    for (const p of this.parks) {
      if (!this._polyNearBox(p.outer, wx0 - pad, wy0 - pad, wx1 + pad, wy1 + pad)) continue;
      this._tracePolyWithHoles(ctx, p.outer, p.inners);
      ctx.fillStyle = P.park;
      ctx.fill('evenodd');
      ctx.strokeStyle = P.parkBorder;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // 2. Waters & canals
    for (const w of this.waters) {
      if (!this._polyNearBox(w.outer, wx0 - pad, wy0 - pad, wx1 + pad, wy1 + pad)) continue;
      this._tracePolyWithHoles(ctx, w.outer, w.inners);
      ctx.fillStyle = P.water;
      ctx.fill('evenodd');
      ctx.strokeStyle = P.waterEdge;
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
    if (this.canals.length) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const c of this.canals) {
        if (!this._polyNearBox(c.pts, wx0 - pad, wy0 - pad, wx1 + pad, wy1 + pad)) continue;
        this._tracePolyline(ctx, c.pts);
        ctx.strokeStyle = P.waterEdge;
        ctx.lineWidth = (c.w || 16) + 3;
        ctx.stroke();
        ctx.strokeStyle = P.water;
        ctx.lineWidth = c.w || 16;
        ctx.stroke();
      }
    }

    // 3. Plazas
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const pl of this.plazas) {
      if (!this._polyNearBox(pl.pts, wx0 - pad, wy0 - pad, wx1 + pad, wy1 + pad)) continue;
      if (pl.line) {
        ctx.strokeStyle = P.plaza;
        ctx.lineWidth = 8.5;
        this._tracePolyline(ctx, pl.pts);
        ctx.stroke();
      } else {
        this._tracePolyline(ctx, pl.pts);
        ctx.closePath();
        ctx.fillStyle = P.plaza;
        ctx.fill();
      }
    }

    // 4. Extra-Wide Drivable Roads!
    const nonBridgeRoads = [];
    const bridgeRoads = [];
    for (const r of this.roads) {
      if (!this._polyNearBox(r.pts, wx0 - pad, wy0 - pad, wx1 + pad, wy1 + pad)) continue;
      if (r.br) bridgeRoads.push(r);
      else nonBridgeRoads.push(r);
    }

    this._drawRoadBatch(ctx, nonBridgeRoads, false);

    // 5. Soft underpass shadow cast onto ground roads & Pielisjoki below bridges!
    // (Elevated bridge decks themselves are rendered dynamically ABOVE ground cars in renderer.js so cars visibly drive UNDERNEATH!)
    if (bridgeRoads.length) {
      ctx.save();
      ctx.translate(4.5, 6.2);
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'miter';
      for (const r of bridgeRoads) {
        const w = this._getRoadWidth(r);
        this._tracePolyline(ctx, r.pts);
        ctx.strokeStyle = 'rgba(2, 10, 22, 0.44)';
        ctx.lineWidth = w + 5.0;
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
    this.chunks.set(key, canvas);
    return canvas;
  }

  _polyNearBox(pts, minX, minY, maxX, maxY) {
    if (!pts || !pts.length) return false;
    let b = pts._bbox;
    if (!b) {
      let pMinX = Infinity, pMinY = Infinity, pMaxX = -Infinity, pMaxY = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const x = pts[i][0], y = pts[i][1];
        if (x < pMinX) pMinX = x;
        if (y < pMinY) pMinY = y;
        if (x > pMaxX) pMaxX = x;
        if (y > pMaxY) pMaxY = y;
      }
      b = [pMinX, pMinY, pMaxX, pMaxY];
      pts._bbox = b;
    }
    return !(b[2] < minX || b[0] > maxX || b[3] < minY || b[1] > maxY);
  }

  _getRoadWidth(r) {
    if (r.t === 'runway') return 42.0;
    if (r.t === 'taxiway') return 18.0;
    return Math.max(CONFIG.MIN_ROAD_WIDTH, r.w) * CONFIG.ROAD_WIDTH_SCALE;
  }

  _drawBridgeDeckBatch(ctx, list) {
    const P = CONFIG.PALETTE;
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';

    // 1. Wide concrete sidewalk / deck apron (flat butt ends -> NO ugly round rings!)
    for (const r of list) {
      const w = this._getRoadWidth(r);
      this._tracePolyline(ctx, r.pts);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = w + 4.2;
      ctx.stroke();
    }

    // 2. Crisp elevated bridge road asphalt
    for (const r of list) {
      const w = this._getRoadWidth(r);
      this._tracePolyline(ctx, r.pts);
      ctx.strokeStyle = '#3b4454';
      ctx.lineWidth = w;
      ctx.stroke();
    }

    // 3. Bridge lane divider lines
    ctx.setLineDash([5.0, 5.5]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.lineWidth = 0.6;
    for (const r of list) {
      if (r.w < 9.5) continue;
      this._tracePolyline(ctx, r.pts);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 4. Crisp steel guardrails ONLY along the LEFT & RIGHT bridge sides + steel expansion joints at ends!
    for (const r of list) {
      const pts = r.pts;
      if (!pts || pts.length < 2) continue;
      const half = this._getRoadWidth(r) * 0.5 + 1.9;

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = Math.hypot(dx, dy);
        if (len < 0.5) continue;
        const nx = -dy / len;
        const ny = dx / len;

        // Left & right steel side-rail beams (ONLY on outer bridge edges — NEVER across adjacent lanes or intersections!)
        for (const side of [-1, 1]) {
          const rx1 = a[0] + nx * half * side;
          const ry1 = a[1] + ny * half * side;
          const rx2 = b[0] + nx * half * side;
          const ry2 = b[1] + ny * half * side;
          const mx = (rx1 + rx2) * 0.5;
          const my = (ry1 + ry2) * 0.5;
          if (this.isBridgeRailBlocked(mx, my, r) || this.isBridgeRailBlocked(rx1, ry1, r) || this.isBridgeRailBlocked(rx2, ry2, r)) {
            continue;
          }
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 1.05;
          ctx.beginPath();
          ctx.moveTo(rx1, ry1);
          ctx.lineTo(rx2, ry2);
          ctx.stroke();

          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 0.55;
          ctx.beginPath();
          ctx.moveTo(a[0] + nx * (half + 0.6) * side, a[1] + ny * (half + 0.6) * side);
          ctx.lineTo(b[0] + nx * (half + 0.6) * side, b[1] + ny * (half + 0.6) * side);
          ctx.stroke();
        }

        // Steel expansion joints at bridge deck transitions (gives unmistakable bridge feel!)
        if (i === 0 || i === pts.length - 2) {
          const ex = i === 0 ? a : b;
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(ex[0] + nx * (half - 1.2), ex[1] + ny * (half - 1.2));
          ctx.lineTo(ex[0] - nx * (half - 1.2), ex[1] - ny * (half - 1.2));
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  _drawRoadBatch(ctx, list, isBridge) {
    const P = CONFIG.PALETTE;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const r of list) {
      const w = this._getRoadWidth(r);
      this._tracePolyline(ctx, r.pts);
      ctx.strokeStyle = isBridge
        ? P.bridgeRail
        : r.t === 'runway'
        ? '#64748b'
        : r._gravel
        ? '#53412f'
        : P.roadEdge;
      ctx.lineWidth = w + (isBridge ? 3.2 : 2.6);
      ctx.stroke();
    }
    for (const r of list) {
      const w = this._getRoadWidth(r);
      this._tracePolyline(ctx, r.pts);
      ctx.strokeStyle = isBridge
        ? P.bridgeDeck
        : r.t === 'runway'
        ? '#252b36'
        : r._gravel
        ? '#7d654a'
        : P.roadAsphalt;
      ctx.lineWidth = w;
      ctx.stroke();
    }
    // Crisp lane divider lines (asphalt streets only — gravel roads get subtle earthy center crown!)
    ctx.save();
    ctx.setLineDash([5.0, 6.0]);
    ctx.strokeStyle = P.roadCenterLine;
    ctx.lineWidth = 0.55;
    for (const r of list) {
      if (r._gravel || r.w < 9.5 || r.t === 'runway' || r.t === 'taxiway') continue;
      this._tracePolyline(ctx, r.pts);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(214, 185, 146, 0.28)';
    ctx.lineWidth = 2.0;
    for (const r of list) {
      if (!r._gravel) continue;
      this._tracePolyline(ctx, r.pts);
      ctx.stroke();
    }
    ctx.restore();

    // Airport runway centerline dashes (EFJO 10/28) & yellow taxiway centerlines
    ctx.save();
    ctx.setLineDash([16.0, 14.0]);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
    ctx.lineWidth = 1.25;
    for (const r of list) {
      if (r.t !== 'runway') continue;
      this._tracePolyline(ctx, r.pts);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.lineWidth = 0.65;
    for (const r of list) {
      if (r.t !== 'taxiway') continue;
      this._tracePolyline(ctx, r.pts);
      ctx.stroke();
    }
    ctx.restore();
  }

  _tracePolyline(ctx, pts) {
    if (!pts || pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  }

  _tracePolyWithHoles(ctx, outer, inners) {
    ctx.beginPath();
    if (outer && outer.length >= 3) {
      ctx.moveTo(outer[0][0], outer[0][1]);
      for (let i = 1; i < outer.length; i++) ctx.lineTo(outer[i][0], outer[i][1]);
      ctx.closePath();
    }
    if (inners) {
      for (const ring of inners) {
        if (ring.length < 3) continue;
        ctx.moveTo(ring[0][0], ring[0][1]);
        for (let i = 1; i < ring.length; i++) ctx.lineTo(ring[i][0], ring[i][1]);
        ctx.closePath();
      }
    }
  }
}
