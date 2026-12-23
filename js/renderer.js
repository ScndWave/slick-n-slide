import { CONFIG } from './config.js';
import { drawPilkkoLotGround } from './stunt.js';
import { drawAirportGround, drawSpecialLandmarksGround, drawSpecialLandmarks3D } from './landmarks3d.js';

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function createCamState(defaultZoom) {
  return {
    x: 0,
    y: 0,
    chaseAngle: -Math.PI * 0.5,
    chaseAngVel: 0,
    mapAngle: -Math.PI * 0.5,
    currentZoom: defaultZoom,
    shake: 0,
  };
}

const BUILDING_STYLES = [
  { walls: ['#b44a3e', '#8f362c', '#64241d'], roof: '#39414f', roofIn: '#2c3340', trim: '#e2d5c3', plinth: '#475569', warm: 'rgba(254, 240, 138, 0.78)', cool: 'rgba(186, 230, 253, 0.45)', glass: false },
  { walls: ['#d4a653', '#b08438', '#7d5c24'], roof: '#7c2d27', roofIn: '#62221d', trim: '#fef3c7', plinth: '#4b5563', warm: 'rgba(253, 230, 138, 0.78)', cool: 'rgba(203, 213, 225, 0.42)', glass: false },
  { walls: ['#cfd4d0', '#a3aba6', '#727b76'], roof: '#3d4654', roofIn: '#303845', trim: '#f1f5f9', plinth: '#52525b', warm: 'rgba(254, 240, 138, 0.72)', cool: 'rgba(147, 197, 253, 0.48)', glass: false },
  { walls: ['#64829c', '#4b657d', '#33485c'], roof: '#2e3748', roofIn: '#222a38', trim: '#e2e8f0', plinth: '#3f4857', warm: 'rgba(253, 230, 138, 0.76)', cool: 'rgba(186, 230, 253, 0.46)', glass: false },
  { walls: ['#c48e70', '#9c6c52', '#6e4936'], roof: '#34544c', roofIn: '#28423b', trim: '#f5e6d3', plinth: '#4b5563', warm: 'rgba(254, 240, 138, 0.75)', cool: 'rgba(165, 243, 252, 0.45)', glass: false },
  { walls: ['#547b96', '#3d5e75', '#274154'], roof: '#2b3847', roofIn: '#1e293b', trim: '#bae6fd', plinth: '#1e293b', warm: 'rgba(224, 242, 254, 0.68)', cool: 'rgba(56, 189, 248, 0.52)', glass: true },
  { walls: ['#d6d3cb', '#aba69c', '#7a756c'], roof: '#2f5b4e', roofIn: '#23463c', trim: '#ffffff', plinth: '#57534e', warm: 'rgba(253, 230, 138, 0.74)', cool: 'rgba(186, 230, 253, 0.44)', glass: false },
];

export class Renderer {
  constructor(canvas, minimapCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimapCanvas = minimapCanvas;
    this.miniCtx = minimapCanvas.getContext('2d');

    this.zoomIdx = CONFIG.DEFAULT_ZOOM_INDEX;
    const defZ = CONFIG.ZOOM_LEVELS[this.zoomIdx];
    this.cams = [createCamState(defZ), createCamState(defZ)];

    // Camera modes: 'chase3d' (Takaviisto 3D) | 'topdown' (Ylhäältä 2.5D)
    this.cameraMode = 'chase3d';

    this._handleResize();
    window.addEventListener('resize', () => this._handleResize());
  }

  _handleResize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.viewW = w;
    this.viewH = h;
  }

  cycleZoom() {
    this.zoomIdx = (this.zoomIdx + 1) % CONFIG.ZOOM_LEVELS.length;
    return { idx: this.zoomIdx, label: CONFIG.ZOOM_LABELS?.[this.zoomIdx] || '' };
  }

  zoomOut() {
    this.zoomIdx = Math.max(0, this.zoomIdx - 1);
    return { idx: this.zoomIdx, label: CONFIG.ZOOM_LABELS?.[this.zoomIdx] || '' };
  }

  zoomIn() {
    this.zoomIdx = Math.min(CONFIG.ZOOM_LEVELS.length - 1, this.zoomIdx + 1);
    return { idx: this.zoomIdx, label: CONFIG.ZOOM_LABELS?.[this.zoomIdx] || '' };
  }

  toggleCameraMode() {
    this.cameraMode = this.cameraMode === 'chase3d' ? 'topdown' : 'chase3d';
    return this.cameraMode;
  }

  setCameraMode(mode) {
    this.cameraMode = mode === 'topdown' ? 'topdown' : 'chase3d';
  }

  addShake(amount, camIdx = 0) {
    const c = this.cams[camIdx] || this.cams[0];
    c.shake = Math.min(1.2, Math.max(c.shake, amount));
  }

  snapCamera(x, y, angle = -Math.PI * 0.5, camIdx = 0) {
    const c = this.cams[camIdx] || this.cams[0];
    c.x = x;
    c.y = y;
    c.chaseAngle = angle;
    c.chaseAngVel = 0;
    c.mapAngle = angle;
  }

  updateCamera(dt, targetCar, camIdx = 0, isSplit = false) {
    if (!targetCar) return;
    const cam = this.cams[camIdx] || this.cams[0];

    const vpW = isSplit ? this.viewW * 0.5 : this.viewW;
    const mobileScale = Math.min(1, Math.min(vpW, this.viewH) / 680);
    const splitZoomMult = isSplit ? 0.84 : 1.0;
    const baseZoom = CONFIG.ZOOM_LEVELS[this.zoomIdx] * (0.8 + 0.2 * mobileScale) * splitZoomMult;
    const speedFactor = Math.min(1, targetCar.speed / CONFIG.MAX_SPEED);
    const modeZoomMult = this.cameraMode === 'chase3d' ? 1.18 : 1.0;
    const desiredZoom = baseZoom * modeZoomMult * (1 - speedFactor * 0.16);
    cam.currentZoom += (desiredZoom - cam.currentZoom) * Math.min(1, 4.2 * dt);

    cam.mapAngle += angleDiff(cam.mapAngle, targetCar.angle) * Math.min(1, 5.5 * dt);

    if (this.cameraMode === 'chase3d') {
      // Calm, cinematic critically-damped spring chase camera
      if (targetCar.forwardSpeed > 3.2 && targetCar.spinoutTimer <= 0) {
        let targetHeading = targetCar.angle;
        if (targetCar.speed > 7) {
          const velAng = Math.atan2(targetCar.vy, targetCar.vx);
          targetHeading = targetCar.angle + angleDiff(targetCar.angle, velAng) * 0.72;
        }
        const err = angleDiff(cam.chaseAngle, targetHeading);
        const deadzone = 0.085;
        const activeErr = Math.abs(err) < deadzone ? 0 : err - Math.sign(err) * deadzone;

        const stiffness = 6.2;
        const damping = 5.2;
        cam.chaseAngVel += (activeErr * stiffness - cam.chaseAngVel * damping) * dt;
        cam.chaseAngVel = Math.max(-1.85, Math.min(1.85, cam.chaseAngVel));
        cam.chaseAngle += cam.chaseAngVel * dt;
      } else {
        cam.chaseAngVel *= Math.max(0, 1 - 6.0 * dt);
        cam.chaseAngle += cam.chaseAngVel * dt;
      }

      const lookAhead = 7.5 + targetCar.speed * 0.28;
      const desiredX = targetCar.x + Math.cos(cam.chaseAngle) * lookAhead;
      const desiredY = targetCar.y + Math.sin(cam.chaseAngle) * lookAhead;
      cam.x += (desiredX - cam.x) * Math.min(1, 6.2 * dt);
      cam.y += (desiredY - cam.y) * Math.min(1, 6.2 * dt);
    } else {
      const lookX = targetCar.x + targetCar.vx * 0.44;
      const lookY = targetCar.y + targetCar.vy * 0.44;
      cam.x += (lookX - cam.x) * Math.min(1, 6.8 * dt);
      cam.y += (lookY - cam.y) * Math.min(1, 6.8 * dt);
    }

    if (cam.shake > 0) {
      cam.shake = Math.max(0, cam.shake - dt * 2.8);
    }
  }

  /**
   * Renders either full-screen 1-Player view OR side-by-side Split-Screen 2-Player view!
   */
  renderWorld(world, track, cars, weapons, particles, players, timeSec, bustedProgress = 0, stunt = null, streetRace = null, coinMgr = null, gta = null) {
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    const isTwoPlayer = players && players.length >= 2;

    if (!isTwoPlayer) {
      const p1 = players && players[0] ? players[0] : null;
      this._renderViewport(
        ctx,
        { x: 0, y: 0, w, h },
        this.cams[0],
        world,
        track,
        cars,
        weapons,
        particles,
        p1,
        timeSec,
        bustedProgress,
        false,
        stunt,
        streetRace,
        coinMgr,
        gta
      );
      return;
    }

    // 2-PLAYER SPLIT-SCREEN (Left = P1 WASD, Right = P2 Arrows)
    const halfW = Math.floor(w * 0.5);
    this._renderViewport(
      ctx,
      { x: 0, y: 0, w: halfW, h },
      this.cams[0],
      world,
      track,
      cars,
      weapons,
      particles,
      players[0],
      timeSec,
      bustedProgress,
      true,
      stunt,
      streetRace,
      coinMgr,
      gta
    );
    this._renderViewport(
      ctx,
      { x: halfW, y: 0, w: w - halfW, h },
      this.cams[1],
      world,
      track,
      cars,
      weapons,
      particles,
      players[1],
      timeSec,
      0,
      true,
      stunt,
      streetRace,
      coinMgr,
      gta
    );

    // Crisp glowing center divider between P1 and P2 screens
    ctx.save();
    ctx.fillStyle = '#0b1018';
    ctx.fillRect(halfW - 2, 0, 4, h);
    ctx.fillStyle = 'rgba(34, 211, 238, 0.55)';
    ctx.fillRect(halfW - 0.75, 0, 1.5, h);
    ctx.restore();
  }

  _renderViewport(
    ctx,
    vp,
    cam,
    world,
    track,
    cars,
    weapons,
    particles,
    focusCar,
    timeSec,
    bustedProgress,
    isSplit,
    stunt = null,
    streetRace = null,
    coinMgr = null,
    gta = null
  ) {
    const zoom = cam.currentZoom;
    const isChase = this.cameraMode === 'chase3d';

    ctx.save();
    ctx.beginPath();
    ctx.rect(vp.x, vp.y, vp.w, vp.h);
    ctx.clip();

    ctx.fillStyle = CONFIG.PALETTE.ground;
    ctx.fillRect(vp.x, vp.y, vp.w, vp.h);

    const sx = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 14 : 0;
    const sy = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 14 : 0;

    const anchorX = vp.x + vp.w * 0.5 + sx;
    // On short landscape phone screens, place car slightly higher so bottom corner controls never clip it!
    const chaseYRatio = vp.h < 500 ? 0.61 : 0.65;
    const anchorY = vp.y + (isChase ? vp.h * chaseYRatio : vp.h * 0.5) + sy;
    const tiltY = isChase ? 0.55 : 1.0;
    const rot = isChase ? -(cam.chaseAngle + Math.PI * 0.5) : 0;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);

    const diagRadius = (Math.hypot(vp.w, vp.h / tiltY) / zoom) * 0.68 + 42;
    const minX = cam.x - diagRadius;
    const minY = cam.y - diagRadius;
    const maxX = cam.x + diagRadius;
    const maxY = cam.y + diagRadius;

    // --- PASS 1: GROUND PLANE ---
    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.scale(zoom, zoom * tiltY);
    if (rot !== 0) ctx.rotate(rot);
    ctx.translate(-cam.x, -cam.y);

    world.drawVisibleGround(ctx, minX, minY, maxX, maxY);

    // Custom high-detail Pilkon Citymarket parking lot, Joensuu Landmarks ground & Airport apron/driveway!
    const lot = CONFIG.PILKKO_LOT;
    if (maxX >= lot.x - 260 && minX <= lot.x + 260 && maxY >= lot.y - 260 && minY <= lot.y + 260) {
      drawPilkkoLotGround(ctx);
    }
    drawSpecialLandmarksGround(ctx, minX, minY, maxX, maxY);
    drawAirportGround(ctx, minX, minY, maxX, maxY);

    if (track) {
      this._drawTrackOverlay(ctx, track, focusCar, timeSec);
    }
    if (stunt && stunt.active && !stunt.freePlay) {
      this._drawStuntGroundOverlay(ctx, stunt, timeSec);
    }
    if (streetRace && streetRace.active) {
      this._drawStreetRaceGroundOverlay(ctx, streetRace, timeSec);
    }
    if (gta) {
      gta.drawGround(ctx, minX, minY, maxX, maxY, timeSec);
    }

    particles.drawSkids(ctx);
    weapons.draw(ctx);

    if (focusCar && bustedProgress > 0.04) {
      const flashBlue = Math.sin(timeSec * 16) > 0;
      ctx.save();
      ctx.translate(focusCar.x, focusCar.y);
      ctx.strokeStyle = flashBlue ? '#38bdf8' : '#ef4444';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.arc(0, 0, 5.2 + Math.sin(timeSec * 10) * 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (!isChase) {
      // 2.5D Top-Down 2-Layer Overpass Rendering:
      // 1) Ground-level cars drive UNDERNEATH bridges
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        if (c.onBridge) continue;
        if (c.x < minX - 20 || c.x > maxX + 20 || c.y < minY - 20 || c.y > maxY + 20) continue;
        if (c !== focusCar) c.draw(ctx);
      }
      if (focusCar && !focusCar.onBridge) focusCar.draw(ctx);

      // 2) Elevated bridge decks rendered ABOVE ground cars (fading gently when player drives underneath!)
      this._drawBridgeDecks2D(ctx, world, minX, minY, maxX, maxY, focusCar);

      // 3) Bridge-level cars drive ON TOP of bridge decks
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        if (!c.onBridge) continue;
        if (c.x < minX - 20 || c.x > maxX + 20 || c.y < minY - 20 || c.y > maxY + 20) continue;
        if (c !== focusCar) c.draw(ctx);
      }
      if (focusCar && focusCar.onBridge) focusCar.draw(ctx);
    }

    particles.drawParticles(ctx);
    ctx.restore();

    // --- PASS 2: DEPTH-SORTED 3D SCENE (Ground Cars & Buildings -> Elevated 3D Bridges -> Bridge Cars -> Bridge Rails!) ---
    const proj = {
      vp,
      anchorX,
      anchorY,
      zoom,
      tiltY,
      cosR,
      sinR,
      rot,
      camX: cam.x,
      camY: cam.y,
      isChase,
      isSplit,
    };

    if (track && track.forestTrees && track.forestTrees.length) {
      this._drawForestTrees3D(ctx, track.forestTrees, minX, minY, maxX, maxY, proj);
    }
    const groundCars = isChase ? cars.filter((c) => !c.onBridge) : cars;
    const bridgeCars = isChase ? cars.filter((c) => c.onBridge) : [];

    // 2A. Buildings + Ground-Level 3D Cars (visibly passing UNDERNEATH elevated bridges!)
    this._drawScene3D(ctx, world, groundCars, minX, minY, maxX, maxY, proj, focusCar, timeSec);

    // 2B. Elevated 3D Bridge Piers, Concrete Side Beams & Bridge Asphalt Deck (ramping smoothly from 0 -> 2.8m!)
    if (isChase) {
      this._drawBridgesDeck3D(ctx, world, minX, minY, maxX, maxY, proj, focusCar);
    }

    // 2C. Elevated Bridge-Level 3D Cars driving ON TOP of the bridge deck!
    if (isChase && bridgeCars.length) {
      const sortedBridgeCars = bridgeCars
        .map((c) => {
          const dx = c.x - proj.camX;
          const dy = c.y - proj.camY;
          return { car: c, ry: dx * proj.sinR + dy * proj.cosR };
        })
        .sort((a, b) => a.ry - b.ry);
      for (let i = 0; i < sortedBridgeCars.length; i++) {
        this._drawCar3D(ctx, sortedBridgeCars[i].car, proj, timeSec);
      }
    }

    // 2D. Crisp 3D Steel Bridge Guardrails & Glowing Bridge Streetlamps raised on top of the elevated deck!
    if (isChase) {
      this._drawBridgesRails3D(ctx, world, minX, minY, maxX, maxY, proj, focusCar);
    }
    drawSpecialLandmarks3D(
      ctx,
      (wx, wy, wz, p) => this._worldToScreen(wx, wy, wz, p),
      proj,
      minX,
      minY,
      maxX,
      maxY,
      timeSec
    );
    if (stunt && stunt.active) {
      this._drawStuntCones3D(ctx, stunt, proj, minX, minY, maxX, maxY);
    }
    if (coinMgr) {
      coinMgr.draw3D(
        ctx,
        (wx, wy, wz, p) => this._worldToScreen(wx, wy, wz, p),
        proj,
        minX,
        minY,
        maxX,
        maxY,
        timeSec
      );
    }
    if (gta) {
      gta.draw3D(
        ctx,
        (wx, wy, wz, p) => this._worldToScreen(wx, wy, wz, p),
        proj,
        minX,
        minY,
        maxX,
        maxY,
        timeSec
      );
    }
    this._drawTrafficSigns3D(ctx, world, minX, minY, maxX, maxY, proj);

    if (isChase) {
      const skyGrad = ctx.createLinearGradient(0, vp.y, 0, vp.y + vp.h * 0.22);
      skyGrad.addColorStop(0, 'rgba(11, 17, 28, 0.72)');
      skyGrad.addColorStop(1, 'rgba(11, 17, 28, 0)');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(vp.x, vp.y, vp.w, vp.h * 0.22);
    }

    // Dynamic Rain / Winter Snow Weather Overlay!
    if (track && (track.weather === 'rain' || track.weather === 'snow')) {
      this._drawWeatherOverlay(ctx, vp, track.weather, timeSec);
    }

    // Directional checkpoint, stunt-gate, street-race finish, or GTA Taxi Gig arrow!
    const guideTarget =
      track && focusCar && !focusCar.finished
        ? track.checkpoints[focusCar.nextCheckpoint]
        : stunt && stunt.active && !stunt.freePlay && !stunt.finished && focusCar
        ? stunt.gates[stunt.nextGateIdx]
        : streetRace && streetRace.active && streetRace.finish && focusCar
        ? streetRace.finish
        : gta && gta.activeGig && focusCar
        ? gta.activeGig
        : null;

    if (guideTarget && focusCar) {
      const dist = Math.hypot(guideTarget.x - focusCar.x, guideTarget.y - focusCar.y);
      if (dist > 14) {
        const ang = Math.atan2(guideTarget.y - focusCar.y, guideTarget.x - focusCar.x);
        const pScr = this._worldToScreen(
          focusCar.x + Math.cos(ang) * 7.4,
          focusCar.y + Math.sin(ang) * 7.4,
          (focusCar.bridgeZ || 0) + 1.4,
          proj
        );
        const scrAng = ang + rot;
        ctx.save();
        ctx.translate(pScr.x, pScr.y);
        ctx.rotate(scrAng);
        ctx.fillStyle = focusCar.id === 'player2' ? 'rgba(34, 211, 238, 0.94)' : 'rgba(255, 214, 10, 0.92)';
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(13, 0);
        ctx.lineTo(-7, -9);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-7, 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  _worldToScreen(wx, wy, wz, proj) {
    const dx = wx - proj.camX;
    const dy = wy - proj.camY;
    const rx = dx * proj.cosR - dy * proj.sinR;
    const ry = dx * proj.sinR + dy * proj.cosR;
    if (proj.isChase) {
      return {
        x: proj.anchorX + rx * proj.zoom,
        y: proj.anchorY + ry * proj.zoom * proj.tiltY - wz * proj.zoom * 0.9,
        depth: ry,
      };
    }
    const extrude = wz * 0.011;
    return {
      x: proj.anchorX + (rx + rx * extrude) * proj.zoom,
      y: proj.anchorY + (ry + ry * extrude) * proj.zoom,
      depth: -(rx * rx + ry * ry),
    };
  }

  /**
   * 2.5D Top-Down elevated bridge decks drawn ABOVE ground cars & BELOW bridge cars!
   * Fades softly to translucent when the player car drives underneath so you never lose sight of your car.
   */
  _drawBridgeDecks2D(ctx, world, minX, minY, maxX, maxY, focusCar) {
    const list = world.bridgeRoads || [];
    if (!list.length) return;
    const visible = [];
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (!r.pts || r.pts.length < 2) continue;
      if (!world._polyNearBox(r.pts, minX - 24, minY - 24, maxX + 24, maxY + 24)) continue;
      visible.push(r);
    }
    if (!visible.length) return;

    const fadeUnder = !!(focusCar && focusCar.underBridge);
    ctx.save();
    for (let i = 0; i < visible.length; i++) {
      const r = visible[i];
      let alpha = 1.0;
      if (fadeUnder && world._polyNearBox(r.pts, focusCar.x - 28, focusCar.y - 28, focusCar.x + 28, focusCar.y + 28)) {
        alpha = 0.44;
      }
      ctx.globalAlpha = alpha;
      world._drawBridgeDeckBatch(ctx, [r]);
    }
    ctx.restore();
  }

  /**
   * Helper: subdivides a bridge polyline into <= 16m spans so ramps curve smoothly 0 -> 2.8m
   * and translucent underpass fade stays tightly localized over the player car!
   */
  _iterBridgeSubSegments(pts, cb) {
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k];
      const b = pts[k + 1];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const segLen = Math.hypot(dx, dy);
      if (segLen < 0.8) continue;
      const nx = -dy / segLen;
      const ny = dx / segLen;
      const nSub = Math.max(1, Math.ceil(segLen / 16));
      for (let s = 0; s < nSub; s++) {
        const t0 = s / nSub;
        const t1 = (s + 1) / nSub;
        const ax = a[0] + dx * t0;
        const ay = a[1] + dy * t0;
        const bx = a[0] + dx * t1;
        const by = a[1] + dy * t1;
        cb(ax, ay, bx, by, nx, ny, segLen / nSub, k === 0 && s === 0, k === pts.length - 2 && s === nSub - 1);
      }
    }
  }

  /**
   * Draws TRUE 3D elevated concrete bridge piers, deck side beams/fascia, and bridge asphalt decks
   * ABOVE ground cars so cars on Jokikatu / Penttilänkatu / underpasses visibly drive UNDERNEATH!
   */
  _drawBridgesDeck3D(ctx, world, minX, minY, maxX, maxY, proj, focusCar) {
    const vp = proj.vp;
    const list = world.bridgeRoads || [];
    const fadeUnder = !!(focusCar && focusCar.underBridge);
    ctx.save();

    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (!r.pts || r.pts.length < 2) continue;
      if (!world._polyNearBox(r.pts, minX - 24, minY - 24, maxX + 24, maxY + 24)) continue;

      const roadW = world._getRoadWidth(r);
      const halfRoad = roadW * 0.5;
      const halfApron = halfRoad + 2.1;
      let pierAccum = 10;

      this._iterBridgeSubSegments(r.pts, (ax, ay, bx, by, nx, ny, subLen, isFirst, isLast) => {
        const mx = (ax + bx) * 0.5;
        const my = (ay + by) * 0.5;
        const mScr = this._worldToScreen(mx, my, 1.4, proj);
        if (
          mScr.x < vp.x - 160 ||
          mScr.x > vp.x + vp.w + 160 ||
          mScr.y < vp.y - 160 ||
          mScr.y > vp.y + vp.h + 180
        ) {
          pierAccum += subLen;
          return;
        }

        const zA = world.getBridgeHeightAt(ax, ay);
        const zB = world.getBridgeHeightAt(bx, by);
        const zMid = (zA + zB) * 0.5;

        let alpha = 1.0;
        if (fadeUnder && Math.hypot(mx - focusCar.x, my - focusCar.y) < 34) {
          alpha = 0.42;
        }
        ctx.globalAlpha = alpha;

        // 1. Concrete bridge support piers (placed ONLY off ground roads so underpass lanes stay 100% open!)
        if (pierAccum >= 26 && zMid > 1.35) {
          pierAccum = 0;
          const pierTopZ = Math.max(0.2, zMid - 0.55);
          for (const side of [-1, 1]) {
            const px = mx + nx * (halfRoad * 0.68) * side;
            const py = my + ny * (halfRoad * 0.68) * side;
            if (world.isPointOnGroundRoad(px, py, 2.2)) continue;
            const pBot = this._worldToScreen(px, py, 0, proj);
            const pTop = this._worldToScreen(px, py, pierTopZ, proj);
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = Math.max(4.5, proj.zoom * 1.15);
            ctx.lineCap = 'butt';
            ctx.beginPath();
            ctx.moveTo(pBot.x, pBot.y);
            ctx.lineTo(pTop.x, pTop.y);
            ctx.stroke();

            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = Math.max(2.0, proj.zoom * 0.45);
            ctx.beginPath();
            ctx.moveTo(pBot.x - 1, pBot.y);
            ctx.lineTo(pTop.x - 1, pTop.y);
            ctx.stroke();
          }
        }
        pierAccum += subLen;

        // 2. Concrete bridge deck side fascia / girders (gives solid 3D elevated bridge thickness!)
        const zAUnder = Math.max(0, zA - 0.65);
        const zBUnder = Math.max(0, zB - 0.65);
        if (zMid > 0.25) {
          for (const side of [-1, 1]) {
            const ex1 = ax + nx * halfApron * side;
            const ey1 = ay + ny * halfApron * side;
            const ex2 = bx + nx * halfApron * side;
            const ey2 = by + ny * halfApron * side;
            const p0 = this._worldToScreen(ex1, ey1, zAUnder, proj);
            const p1 = this._worldToScreen(ex2, ey2, zBUnder, proj);
            const p2 = this._worldToScreen(ex2, ey2, zB, proj);
            const p3 = this._worldToScreen(ex1, ey1, zA, proj);
            ctx.fillStyle = side > 0 ? '#475569' : '#334155';
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineTo(p3.x, p3.y);
            ctx.closePath();
            ctx.fill();
          }
        }

        // 3. Elevated concrete sidewalk apron quad
        const aL = this._worldToScreen(ax - nx * halfApron, ay - ny * halfApron, zA, proj);
        const aR = this._worldToScreen(ax + nx * halfApron, ay + ny * halfApron, zA, proj);
        const bR = this._worldToScreen(bx + nx * halfApron, by + ny * halfApron, zB, proj);
        const bL = this._worldToScreen(bx - nx * halfApron, by - ny * halfApron, zB, proj);
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.moveTo(aL.x, aL.y);
        ctx.lineTo(aR.x, aR.y);
        ctx.lineTo(bR.x, bR.y);
        ctx.lineTo(bL.x, bL.y);
        ctx.closePath();
        ctx.fill();

        // 4. Elevated bridge asphalt quad
        const rAL = this._worldToScreen(ax - nx * halfRoad, ay - ny * halfRoad, zA + 0.02, proj);
        const rAR = this._worldToScreen(ax + nx * halfRoad, ay + ny * halfRoad, zA + 0.02, proj);
        const rBR = this._worldToScreen(bx + nx * halfRoad, by + ny * halfRoad, zB + 0.02, proj);
        const rBL = this._worldToScreen(bx - nx * halfRoad, by - ny * halfRoad, zB + 0.02, proj);
        ctx.fillStyle = '#3b4454';
        ctx.beginPath();
        ctx.moveTo(rAL.x, rAL.y);
        ctx.lineTo(rAR.x, rAR.y);
        ctx.lineTo(rBR.x, rBR.y);
        ctx.lineTo(rBL.x, rBL.y);
        ctx.closePath();
        ctx.fill();

        // 5. Crisp dashed white lane divider on bridge deck
        if (r.w >= 9.5) {
          const cA = this._worldToScreen(ax, ay, zA + 0.05, proj);
          const cB = this._worldToScreen(bx, by, zB + 0.05, proj);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
          ctx.lineWidth = Math.max(1.2, proj.zoom * 0.14);
          ctx.setLineDash([Math.max(4, proj.zoom * 1.1), Math.max(4, proj.zoom * 1.2)]);
          ctx.beginPath();
          ctx.moveTo(cA.x, cA.y);
          ctx.lineTo(cB.x, cB.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // 6. Steel expansion joints at bridge deck transitions
        if (isFirst || isLast) {
          const jL = isFirst ? rAL : rBL;
          const jR = isFirst ? rAR : rBR;
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = Math.max(1.8, proj.zoom * 0.24);
          ctx.beginPath();
          ctx.moveTo(jL.x, jL.y);
          ctx.lineTo(jR.x, jR.y);
          ctx.stroke();
        }
      });
    }
    ctx.restore();
  }

  /**
   * Draws unmistakable 3D raised steel bridge guardrails, stanchion posts & glowing bridge streetlamps
   * sitting ON TOP of every elevated Joensuu bridge deck!
   */
  _drawBridgesRails3D(ctx, world, minX, minY, maxX, maxY, proj, focusCar) {
    if (!proj.isChase) return;
    const vp = proj.vp;
    const list = world.bridgeRoads || [];
    const fadeUnder = !!(focusCar && focusCar.underBridge);
    ctx.save();

    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (!r.pts || r.pts.length < 2) continue;
      if (!world._polyNearBox(r.pts, minX - 20, minY - 20, maxX + 20, maxY + 20)) continue;

      const half = world._getRoadWidth(r) * 0.5 + 1.9;
      let accum = 0;

      this._iterBridgeSubSegments(r.pts, (a0x, a0y, b0x, b0y, nx, ny, segLen) => {
        const zA = world.getBridgeHeightAt(a0x, a0y);
        const zB = world.getBridgeHeightAt(b0x, b0y);
        const cmx = (a0x + b0x) * 0.5;
        const cmy = (a0y + b0y) * 0.5;
        ctx.globalAlpha = fadeUnder && Math.hypot(cmx - focusCar.x, cmy - focusCar.y) < 34 ? 0.45 : 1.0;

        for (const side of [-1, 1]) {
          const ax = a0x + nx * half * side;
          const ay = a0y + ny * half * side;
          const bx = b0x + nx * half * side;
          const by = b0y + ny * half * side;

          // NEVER draw a 3D bridge guardrail across an adjacent dual-carriageway bridge lane or portal!
          const mx = (ax + bx) * 0.5;
          const my = (ay + by) * 0.5;
          if (
            world.isBridgeRailBlocked(mx, my, r) ||
            world.isBridgeRailBlocked(ax, ay, r) ||
            world.isBridgeRailBlocked(bx, by, r)
          ) {
            continue;
          }

          const aBot = this._worldToScreen(ax, ay, zA, proj);
          const bBot = this._worldToScreen(bx, by, zB, proj);
          if (
            Math.max(aBot.x, bBot.x) < vp.x - 40 ||
            Math.min(aBot.x, bBot.x) > vp.x + vp.w + 40 ||
            Math.max(aBot.y, bBot.y) < vp.y - 40 ||
            Math.min(aBot.y, bBot.y) > vp.y + vp.h + 40
          ) {
            continue;
          }

          const aTop = this._worldToScreen(ax, ay, zA + 1.85, proj);
          const bTop = this._worldToScreen(bx, by, zB + 1.85, proj);
          const aMid = this._worldToScreen(ax, ay, zA + 0.95, proj);
          const bMid = this._worldToScreen(bx, by, zB + 0.95, proj);

          // Translucent steel railing panel shadow
          ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
          ctx.beginPath();
          ctx.moveTo(aBot.x, aBot.y);
          ctx.lineTo(bBot.x, bBot.y);
          ctx.lineTo(bTop.x, bTop.y);
          ctx.lineTo(aTop.x, aTop.y);
          ctx.closePath();
          ctx.fill();

          // Crisp silver-white top & mid bridge guardrails!
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = Math.max(1.8, proj.zoom * 0.24);
          ctx.beginPath();
          ctx.moveTo(aTop.x, aTop.y);
          ctx.lineTo(bTop.x, bTop.y);
          ctx.stroke();

          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = Math.max(1.1, proj.zoom * 0.14);
          ctx.beginPath();
          ctx.moveTo(aMid.x, aMid.y);
          ctx.lineTo(bMid.x, bMid.y);
          ctx.stroke();

          // Vertical steel railing posts every ~10m + tall glowing yellow bridge streetlamps every ~36m!
          const steps = Math.max(1, Math.floor(segLen / 10));
          for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const px = ax + (bx - ax) * t;
            const py = ay + (by - ay) * t;
            const pz = zA + (zB - zA) * t;
            const pBot = this._worldToScreen(px, py, pz, proj);
            const pTop = this._worldToScreen(px, py, pz + 1.9, proj);
            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(pBot.x, pBot.y);
            ctx.lineTo(pTop.x, pTop.y);
            ctx.stroke();

            // Glowing bridge streetlamp on alternating posts!
            if ((Math.floor((accum + segLen * t) / 36) + (side > 0 ? 1 : 0)) % 2 === 0 && s === 0) {
              const lampTop = this._worldToScreen(px, py, pz + 6.8, proj);
              ctx.strokeStyle = '#94a3b8';
              ctx.lineWidth = 1.8;
              ctx.beginPath();
              ctx.moveTo(pTop.x, pTop.y);
              ctx.lineTo(lampTop.x, lampTop.y);
              ctx.stroke();
              ctx.fillStyle = '#fef08a';
              ctx.beginPath();
              ctx.arc(lampTop.x, lampTop.y, Math.max(2.4, proj.zoom * 0.34), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        accum += segLen;
      });
    }
    ctx.restore();
  }

  /**
   * Lush 3D Finnish spruce/pine forest trees lining countryside gravel rally tracks!
   */
  _drawForestTrees3D(ctx, trees, minX, minY, maxX, maxY, proj) {
    const vp = proj.vp;
    const treeShades = [
      ['#14532d', '#166534', '#22c55e'],
      ['#1e4620', '#2d5a27', '#3f7d36'],
      ['#0f3d2e', '#155e42', '#1f7a57'],
    ];
    for (let i = 0; i < trees.length; i++) {
      const tr = trees[i];
      if (tr.x < minX - 24 || tr.x > maxX + 24 || tr.y < minY - 24 || tr.y > maxY + 24) continue;
      const base = this._worldToScreen(tr.x, tr.y, 0, proj);
      if (base.x < vp.x - 40 || base.x > vp.x + vp.w + 40 || base.y < vp.y - 40 || base.y > vp.y + vp.h + 50) continue;

      const rad = Math.max(4.5, tr.r * proj.zoom);
      const pal = treeShades[tr.shade % treeShades.length];

      // Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(base.x + rad * 0.45, base.y + rad * 0.3, rad * 1.05, rad * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();

      if (!proj.isChase) {
        ctx.fillStyle = pal[1];
        ctx.beginPath();
        ctx.arc(base.x, base.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pal[2];
        ctx.beginPath();
        ctx.arc(base.x - rad * 0.2, base.y - rad * 0.2, rad * 0.55, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      // Brown trunk + 3 tiered evergreen spruce cones!
      const trunkTop = this._worldToScreen(tr.x, tr.y, tr.h * 0.28, proj);
      ctx.strokeStyle = '#5c3a21';
      ctx.lineWidth = Math.max(2.2, proj.zoom * 0.35);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(trunkTop.x, trunkTop.y);
      ctx.stroke();

      const tiers = [
        { z0: tr.h * 0.2, z1: tr.h * 0.62, w: rad * 1.15, col: tr.snowy ? '#1e4038' : pal[0] },
        { z0: tr.h * 0.44, z1: tr.h * 0.84, w: rad * 0.86, col: tr.snowy ? '#cbd5e1' : pal[1] },
        { z0: tr.h * 0.68, z1: tr.h * 1.05, w: rad * 0.56, col: tr.snowy ? '#f8fafc' : pal[2] },
      ];
      for (const ti of tiers) {
        const bP = this._worldToScreen(tr.x, tr.y, ti.z0, proj);
        const tP = this._worldToScreen(tr.x, tr.y, ti.z1, proj);
        ctx.fillStyle = ti.col;
        ctx.beginPath();
        ctx.moveTo(bP.x - ti.w, bP.y);
        ctx.lineTo(tP.x, tP.y);
        ctx.lineTo(bP.x + ti.w, bP.y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  _drawScene3D(ctx, world, cars, minX, minY, maxX, maxY, proj, focusCar, timeSec) {
    const visibleBldgs = world.getVisibleBuildings(minX, minY, maxX, maxY);
    const isChase = proj.isChase;
    const vp = proj.vp;

    const renderList = [];

    for (let i = 0; i < visibleBldgs.length; i++) {
      const m = visibleBldgs[i];
      const dx = m.cx - proj.camX;
      const dy = m.cy - proj.camY;
      const rx = dx * proj.cosR - dy * proj.sinR;
      const ry = dx * proj.sinR + dy * proj.cosR;
      const sx = proj.anchorX + rx * proj.zoom;
      const sy = proj.anchorY + ry * proj.zoom * proj.tiltY;
      if (sx < vp.x - 220 || sx > vp.x + vp.w + 220 || sy < vp.y - 220 || sy > vp.y + vp.h + 300) continue;
      renderList.push({
        kind: 'bldg',
        m,
        sx,
        sy,
        sortKey: isChase ? ry : -(rx * rx + ry * ry),
      });
    }

    if (isChase) {
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        const dx = c.x - proj.camX;
        const dy = c.y - proj.camY;
        const rx = dx * proj.cosR - dy * proj.sinR;
        const ry = dx * proj.sinR + dy * proj.cosR;
        const sx = proj.anchorX + rx * proj.zoom;
        const sy = proj.anchorY + ry * proj.zoom * proj.tiltY;
        if (sx < vp.x - 120 || sx > vp.x + vp.w + 120 || sy < vp.y - 120 || sy > vp.y + vp.h + 160) continue;
        renderList.push({
          kind: 'car',
          car: c,
          sx,
          sy,
          sortKey: ry,
        });
      }
    }

    renderList.sort((a, b) => a.sortKey - b.sortKey);

    let focusScr = null;
    if (isChase && focusCar) {
      focusScr = this._worldToScreen(focusCar.x, focusCar.y, 0, proj);
    }

    for (let i = 0; i < renderList.length; i++) {
      const item = renderList[i];
      if (item.kind === 'bldg') {
        this._drawSingleBuilding3D(ctx, item.m, item.sx, item.sy, proj, focusScr);
      } else {
        this._drawCar3D(ctx, item.car, proj, timeSec);
      }
    }
  }

  /**
   * TRUE 3D MINI COOPER Renderer!
   * Iconic bulldog hatchback proportions, contrast floating White/Black flat Mini roof,
   * twin bonnet stripes, wide oval dark front grille, protruding ROUND chrome headlights,
   * upright rear hatch with twin center exhaust tips, and 3D bridge-fall Z support!
   */
  _drawCar3D(ctx, car, proj) {
    const bType = car.bodyType || (car.role === 'police' ? 'police_van' : 'mini');
    const isMini = bType === 'mini';
    const isPolice = car.role === 'police';
    // Distinct vehicle dimensions: traffic Sedans, Wagons, SUVs, Vans, Pickups & Finnish Police Vans look clearly different from your Mini!
    const L =
      bType === 'van' || bType === 'police_van'
        ? CONFIG.CAR_LENGTH * 1.26
        : bType === 'wagon' || bType === 'pickup'
        ? CONFIG.CAR_LENGTH * 1.2
        : bType === 'sedan'
        ? CONFIG.CAR_LENGTH * 1.16
        : bType === 'suv'
        ? CONFIG.CAR_LENGTH * 1.14
        : CONFIG.CAR_LENGTH;
    const W =
      bType === 'van' || bType === 'police_van' || bType === 'suv'
        ? CONFIG.CAR_WIDTH * 1.08
        : CONFIG.CAR_WIDTH;
    const cos = Math.cos(car.angle);
    const sin = Math.sin(car.angle);
    const braking = car.input.throttle < 0 || car.input.drift;
    const roofCol = isPolice ? '#f8fafc' : isMini ? car.color.roof || '#f8fafc' : car.color.body;
    const baseZ = car.bridgeZ || 0;
    const zOff = baseZ + (car.fallZ || 0) + (car.jumpZ || 0);

    const pt = (lx, ly, lz) => {
      const wx = car.x + lx * cos - ly * sin;
      const wy = car.y + lx * sin + ly * cos;
      return this._worldToScreen(wx, wy, lz + zOff, proj);
    };

    const drawQuad = (p0, p1, p2, p3, fill, stroke = null, lw = 0.8) => {
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    };

    const drawPrism = (cornersLocal, z0, z1, faceColors, topColor, strokeColor) => {
      const bot = cornersLocal.map(([lx, ly]) => pt(lx, ly, z0));
      const top = cornersLocal.map(([lx, ly]) => pt(lx, ly, z1));

      const faces = [];
      for (let k = 0; k < 4; k++) {
        const nk = (k + 1) % 4;
        faces.push({ k, nk, avgY: (bot[k].y + bot[nk].y) * 0.5 });
      }
      faces.sort((a, b) => a.avgY - b.avgY);

      for (const f of faces) {
        drawQuad(bot[f.k], bot[f.nk], top[f.nk], top[f.k], faceColors[f.k], strokeColor, 0.8);
      }
      drawQuad(top[0], top[1], top[2], top[3], topColor, strokeColor, 0.85);
    };

    ctx.save();
    if (car.hazardState === 'water') ctx.globalAlpha = 0.72;

    // 1. Contact shadow (sits right on elevated bridge deck when onBridge, hidden when plunging off a bridge)
    if ((car.fallZ || 0) > -1.2) {
      const shCorners = [
        [L * 0.52 + 0.45, -W * 0.52 + 0.52],
        [L * 0.52 + 0.45, W * 0.52 + 0.52],
        [-L * 0.52 + 0.45, W * 0.52 + 0.52],
        [-L * 0.52 + 0.45, -W * 0.52 + 0.52],
      ].map(([lx, ly]) => this._worldToScreen(car.x + lx * cos - ly * sin, car.y + lx * sin + ly * cos, baseZ + 0.03, proj));
      drawQuad(shCorners[0], shCorners[1], shCorners[2], shCorners[3], 'rgba(0,0,0,0.48)');
    }

    // 2. Headlight beams on asphalt
    if (!car.hazardState) {
      drawQuad(
        pt(L * 0.5, -W * 0.36, 0.05),
        pt(L * 0.5, W * 0.36, 0.05),
        pt(L * 0.5 + 9.5, W * 1.5, 0.05),
        pt(L * 0.5 + 9.5, -W * 1.5, 0.05),
        'rgba(254, 249, 195, 0.11)'
      );
    }

    // 3. Wide-stance Mini Cooper corner wheels (with custom tuned Rim accent color!)
    const rimAccent = car.upgrades?.tuning?.rim?.color || '#334155';
    for (const [wx, wy] of [
      [L * 0.33, -W * 0.49],
      [L * 0.33, W * 0.49],
      [-L * 0.34, -W * 0.49],
      [-L * 0.34, W * 0.49],
    ]) {
      drawPrism(
        [
          [wx + 0.5, wy - 0.2],
          [wx + 0.5, wy + 0.2],
          [wx - 0.5, wy + 0.2],
          [wx - 0.5, wy - 0.2],
        ],
        0.0,
        0.64,
        ['#111827', rimAccent, '#111827', rimAccent],
        '#1e293b',
        null
      );
    }

    // 4. Lower 3D Mini Cooper Body (chunky, bold bulldog chassis z = 0.28 -> 1.28)
    const bodyLocal = [
      [L * 0.5, -W * 0.48],
      [L * 0.5, W * 0.48],
      [-L * 0.5, W * 0.48],
      [-L * 0.5, -W * 0.48],
    ];
    const bodyCol = car.color.body;
    const darkCol = car.color.dark;
    const sideCol = isPolice ? '#e2e8f0' : bodyCol;
    const frontRearCol = isPolice ? '#1d4ed8' : darkCol;

    drawPrism(
      bodyLocal,
      0.28,
      1.28,
      [frontRearCol, sideCol, frontRearCol, sideCol],
      isPolice ? '#f8fafc' : bodyCol,
      'rgba(10, 15, 25, 0.55)'
    );

    // Classic Mini Cooper Bonnet Stripes / Center Viper Stripe / Hot-Rod Flames!
    const stripeStyle = car.upgrades?.tuning?.stripe || (car.role === 'ai' ? 'twin' : 'none');
    if (isPolice) {
      drawQuad(pt(L * 0.5, -W * 0.47, 1.29), pt(L * 0.5, W * 0.47, 1.29), pt(L * 0.2, W * 0.47, 1.29), pt(L * 0.2, -W * 0.47, 1.29), '#1d4ed8');
      drawQuad(pt(-L * 0.28, -W * 0.47, 1.29), pt(-L * 0.28, W * 0.47, 1.29), pt(-L * 0.5, W * 0.47, 1.29), pt(-L * 0.5, -W * 0.47, 1.29), '#1d4ed8');
    } else if (car.role !== 'traffic' || car.isSportRacer) {
      if (stripeStyle === 'twin' || stripeStyle === 'checkered') {
        drawQuad(pt(L * 0.48, -W * 0.28, 1.29), pt(L * 0.48, -W * 0.13, 1.29), pt(L * 0.16, -W * 0.13, 1.29), pt(L * 0.16, -W * 0.28, 1.29), car.color.stripe);
        drawQuad(pt(L * 0.48, W * 0.13, 1.29), pt(L * 0.48, W * 0.28, 1.29), pt(L * 0.16, W * 0.28, 1.29), pt(L * 0.16, W * 0.13, 1.29), car.color.stripe);
      } else if (stripeStyle === 'center') {
        drawQuad(pt(L * 0.49, -W * 0.14, 1.29), pt(L * 0.49, W * 0.14, 1.29), pt(L * 0.15, W * 0.14, 1.29), pt(L * 0.15, -W * 0.14, 1.29), car.color.stripe);
      } else if (stripeStyle === 'flames') {
        drawQuad(pt(L * 0.49, -W * 0.42, 1.29), pt(L * 0.49, W * 0.42, 1.29), pt(L * 0.26, W * 0.26, 1.29), pt(L * 0.26, -W * 0.26, 1.29), '#f97316');
        drawQuad(pt(L * 0.48, -W * 0.26, 1.3), pt(L * 0.48, W * 0.26, 1.3), pt(L * 0.34, W * 0.12, 1.3), pt(L * 0.34, -W * 0.12, 1.3), '#fde047');
      }
    }

    // Iconic wide dark Mini front grille + protruding ROUND Chrome Headlights!
    drawQuad(
      pt(L * 0.506, -W * 0.26, 0.48),
      pt(L * 0.506, W * 0.26, 0.48),
      pt(L * 0.506, W * 0.24, 0.94),
      pt(L * 0.506, -W * 0.24, 0.94),
      '#0f172a',
      '#cbd5e1',
      1.0
    );
    const hlR = Math.max(2.6, proj.zoom * 0.42);
    for (const sy of [-W * 0.34, W * 0.34]) {
      const hPos = pt(L * 0.51, sy, 1.0);
      ctx.fillStyle = '#fef9c3';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(hPos.x, hPos.y, hlR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Mini Cooper Rear Hatch: vertical oval Brake Lights + Twin Center Chrome Exhaust Tips!
    const tlColor = braking ? '#ff2d20' : '#991b1b';
    drawQuad(pt(-L * 0.506, -W * 0.42, 0.64), pt(-L * 0.506, -W * 0.22, 0.64), pt(-L * 0.506, -W * 0.22, 1.1), pt(-L * 0.506, -W * 0.42, 1.1), tlColor, '#cbd5e1', 0.7);
    drawQuad(pt(-L * 0.506, W * 0.22, 0.64), pt(-L * 0.506, W * 0.42, 0.64), pt(-L * 0.506, W * 0.42, 1.1), pt(-L * 0.506, W * 0.22, 1.1), tlColor, '#cbd5e1', 0.7);
    for (const ey of [-0.18, 0.18]) {
      const ex = pt(-L * 0.51, ey, 0.4);
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, Math.max(1.5, proj.zoom * 0.2), 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Distinct Greenhouse & Roof Silhouette per Vehicle Type (Mini vs Sedan / Wagon / SUV / Van / Pickup / Police Van!)
    const cabFrontBase = bType === 'van' || bType === 'police_van' ? L * 0.38 : L * 0.18;
    const cabFrontTop = bType === 'van' || bType === 'police_van' ? L * 0.28 : L * 0.04;
    const cabRearBase =
      bType === 'van' || bType === 'police_van'
        ? -L * 0.49
        : bType === 'wagon' || bType === 'suv'
        ? -L * 0.46
        : bType === 'pickup'
        ? -L * 0.08
        : bType === 'sedan'
        ? -L * 0.24
        : -L * 0.44;
    const cabRearTop =
      bType === 'van' || bType === 'police_van'
        ? -L * 0.47
        : bType === 'wagon' || bType === 'suv'
        ? -L * 0.41
        : bType === 'pickup'
        ? -L * 0.1
        : bType === 'sedan'
        ? -L * 0.2
        : -L * 0.36;
    const cabZTop =
      bType === 'van' || bType === 'police_van'
        ? 2.74
        : bType === 'suv'
        ? 2.52
        : bType === 'pickup'
        ? 2.36
        : 2.24;

    const cabBase = [
      [cabFrontBase, -W * 0.44],
      [cabFrontBase, W * 0.44],
      [cabRearBase, W * 0.44],
      [cabRearBase, -W * 0.44],
    ].map(([lx, ly]) => pt(lx, ly, 1.28));

    const cabTop = [
      [cabFrontTop, -W * 0.4],
      [cabFrontTop, W * 0.4],
      [cabRearTop, W * 0.4],
      [cabRearTop, -W * 0.4],
    ].map(([lx, ly]) => pt(lx, ly, cabZTop));

    const isBoxyVan = bType === 'van' || bType === 'police_van';
    const glassColors = isBoxyVan
      ? [
          'rgba(125, 211, 252, 0.78)',
          isPolice ? '#f8fafc' : bodyCol,
          isPolice ? '#1d4ed8' : darkCol,
          isPolice ? '#f8fafc' : bodyCol,
        ]
      : [
          'rgba(125, 211, 252, 0.74)',
          'rgba(15, 23, 42, 0.9)',
          'rgba(30, 41, 59, 0.88)',
          'rgba(15, 23, 42, 0.9)',
        ];
    const cabFaces = [];
    for (let k = 0; k < 4; k++) {
      const nk = (k + 1) % 4;
      cabFaces.push({ k, nk, avgY: (cabBase[k].y + cabBase[nk].y) * 0.5 });
    }
    cabFaces.sort((a, b) => a.avgY - b.avgY);
    for (const f of cabFaces) {
      drawQuad(cabBase[f.k], cabBase[f.nk], cabTop[f.nk], cabTop[f.k], glassColors[f.k], '#090d14', 0.95);
    }

    // Open dark cargo bed on Pickup trucks!
    if (bType === 'pickup') {
      drawQuad(
        pt(-L * 0.11, -W * 0.4, 1.3),
        pt(-L * 0.11, W * 0.4, 1.3),
        pt(-L * 0.47, W * 0.4, 1.3),
        pt(-L * 0.47, -W * 0.4, 1.3),
        '#111827',
        '#475569',
        1.0
      );
    }

    // Contrast FLAT FLOATING MINI ROOF (Solid, Checkered Flag Roof, or Viper Center Stripe!)
    drawQuad(cabTop[0], cabTop[1], cabTop[2], cabTop[3], roofCol, 'rgba(15, 23, 42, 0.45)', 1.1);
    if (!isPolice && isMini && stripeStyle === 'checkered') {
      // Iconic Mini Cooper Black & White Checkered Flag Roof!
      for (let rx = 0; rx < 3; rx++) {
        for (let ry = 0; ry < 3; ry++) {
          if ((rx + ry) % 2 !== 0) continue;
          const x0 = L * (0.03 - rx * 0.13);
          const x1 = L * (0.03 - (rx + 1) * 0.13);
          const y0 = W * (-0.36 + ry * 0.24);
          const y1 = W * (-0.36 + (ry + 1) * 0.24);
          drawQuad(pt(x0, y0, 2.26), pt(x0, y1, 2.26), pt(x1, y1, 2.26), pt(x1, y0, 2.26), '#0f172a');
        }
      }
    } else if (!isPolice && stripeStyle === 'center') {
      drawQuad(
        pt(L * 0.04, -W * 0.12, 2.26),
        pt(L * 0.04, W * 0.12, 2.26),
        pt(-L * 0.36, W * 0.12, 2.26),
        pt(-L * 0.36, -W * 0.12, 2.26),
        car.color.stripe
      );
    } else if (!isPolice && (car.role !== 'traffic' || car.isSportRacer)) {
      drawQuad(
        pt(L * 0.0, -W * 0.25, 2.25),
        pt(L * 0.0, W * 0.25, 2.25),
        pt(-L * 0.22, W * 0.25, 2.25),
        pt(-L * 0.22, -W * 0.25, 2.25),
        'rgba(15, 23, 42, 0.55)'
      );
    }

    // 5b. VISIBLE GARAGE UPGRADE PARTS ON THE 3D MINI COOPER IN-GAME!!
    const ulv = car.upgrades?.levels;
    if (ulv && !isPolice) {
      // ENGINE: Cooper S Hood Scoop (Lv1-2) -> Exposed Chrome Supercharger Blower (Lv3-5)!
      if (ulv.engine >= 3) {
        drawPrism(
          [
            [L * 0.44, -W * 0.14],
            [L * 0.44, W * 0.14],
            [L * 0.22, W * 0.14],
            [L * 0.22, -W * 0.14],
          ],
          1.28,
          ulv.engine >= 5 ? 1.82 : 1.62,
          ['#ef4444', '#cbd5e1', '#94a3b8', '#e2e8f0'],
          ulv.engine >= 5 ? '#dc2626' : '#f1f5f9',
          '#0f172a'
        );
      } else if (ulv.engine >= 1) {
        drawPrism(
          [
            [L * 0.42, -W * 0.14],
            [L * 0.42, W * 0.14],
            [L * 0.26, W * 0.14],
            [L * 0.26, -W * 0.14],
          ],
          1.28,
          1.45,
          ['#0f172a', '#cbd5e1', '#334155', '#cbd5e1'],
          '#e2e8f0',
          '#0f172a'
        );
      }

      // TURBO: Carbon GT Rear Wing rising behind the Mini roof (Lv1-2 lip, Lv3-5 tall GT wing!)
      if (ulv.turbo >= 1) {
        const wingZ = ulv.turbo >= 3 ? 2.68 : 2.38;
        const wingW = ulv.turbo >= 4 ? W * 0.54 : W * 0.46;
        drawPrism(
          [
            [-L * 0.36, -wingW],
            [-L * 0.36, wingW],
            [-L * 0.54, wingW],
            [-L * 0.54, -wingW],
          ],
          wingZ - 0.12,
          wingZ,
          ['#0f172a', ulv.turbo >= 5 ? '#38bdf8' : '#dc2626', '#0f172a', ulv.turbo >= 5 ? '#38bdf8' : '#dc2626'],
          '#1e293b',
          ulv.turbo >= 5 ? '#38bdf8' : '#ef4444'
        );
      }

      // ARMOR: Yellow Monte Carlo Rally Lights (Lv1+) + Steel Bullbar (Lv2+) + Roof Missile Pod (Lv4+)!
      if (ulv.armor >= 1) {
        const rlR = Math.max(2.0, proj.zoom * 0.32);
        for (const sy of [-W * 0.14, W * 0.14]) {
          const lp = pt(L * 0.54, sy, 0.85);
          ctx.fillStyle = '#facc15';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.arc(lp.x, lp.y, rlR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      if (ulv.armor >= 2) {
        drawPrism(
          [
            [L * 0.56, -W * 0.44],
            [L * 0.56, W * 0.44],
            [L * 0.51, W * 0.44],
            [L * 0.51, -W * 0.44],
          ],
          0.36,
          0.95,
          ['#cbd5e1', '#94a3b8', '#64748b', '#e2e8f0'],
          '#f1f5f9',
          '#0f172a'
        );
      }
      if (ulv.armor >= 4) {
        drawPrism(
          [
            [0.02, -W * 0.24],
            [0.02, W * 0.24],
            [-L * 0.26, W * 0.24],
            [-L * 0.26, -W * 0.24],
          ],
          2.24,
          ulv.armor >= 5 ? 2.66 : 2.48,
          ['#ef4444', '#334155', '#1e293b', '#334155'],
          ulv.armor >= 5 ? '#f97316' : '#475569',
          '#0f172a'
        );
      }
    }

    // 6. 3D Police Lightbar
    if (isPolice) {
      const flashBlue = Math.sin(car.sirenClock) > 0;
      drawPrism(
        [
          [-0.02, -W * 0.3],
          [-0.02, W * 0.3],
          [-0.36, W * 0.3],
          [-0.36, -W * 0.3],
        ],
        2.24,
        2.62,
        ['#1e293b', '#ef4444', '#1e293b', '#38bdf8'],
        flashBlue ? '#38bdf8' : '#ef4444',
        '#0f172a'
      );
      if (car.sirenActive) {
        const beacon = pt(-0.18, 0, 2.65);
        const haloR = Math.max(14, proj.zoom * 3.8);
        const grad = ctx.createRadialGradient(beacon.x, beacon.y, 1, beacon.x, beacon.y, haloR);
        grad.addColorStop(0, flashBlue ? 'rgba(56, 189, 248, 0.72)' : 'rgba(239, 68, 68, 0.72)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(beacon.x, beacon.y, haloR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (car.turboTimer > 0) {
      const pTop = pt(0, 0, 1.45);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(pTop.x, pTop.y, proj.zoom * 2.8, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    // Floating labels for Rivals, Police, Remote iPhone 2P Friend, Street Racers & Split-Screen!
    if (
      car.role === 'ai' ||
      car.role === 'remote' ||
      isPolice ||
      car.streetRacing ||
      car.isSportRacer ||
      (proj.isSplit && car.role === 'player')
    ) {
      const labelPos = pt(0, 0, 3.35);
      const labelTxt =
        car.role === 'remote'
          ? `📱 ${car.name}`
          : car.streetRacing
          ? `🏁 ${car.name}`
          : car.isSportRacer && car.role === 'traffic'
          ? '🏁'
          : car.name;
      ctx.save();
      ctx.font = '900 11px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(8, 12, 20, 0.88)';
      ctx.fillText(labelTxt, labelPos.x + 1, labelPos.y + 1);
      ctx.fillStyle = isPolice
        ? car.sirenActive
          ? '#38bdf8'
          : '#cbd5e1'
        : car.role === 'remote'
        ? '#22d3ee'
        : car.streetRacing
        ? '#fb923c'
        : car.id === 'player'
        ? '#ffd60a'
        : car.id === 'player2'
        ? '#22d3ee'
        : '#f8fafc';
      ctx.fillText(labelTxt, labelPos.x, labelPos.y);
      ctx.restore();
    }
  }

  _drawStreetRaceGroundOverlay(ctx, sr, timeSec) {
    if (!sr.routePts || sr.routePts.length < 2) return;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(sr.routePts[0].x, sr.routePts[0].y);
    for (let i = 1; i < sr.routePts.length; i++) {
      ctx.lineTo(sr.routePts[i].x, sr.routePts[i].y);
    }
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.28)';
    ctx.lineWidth = 14;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.setLineDash([8, 8]);
    ctx.lineDashOffset = -timeSec * 28;
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.setLineDash([]);

    if (sr.finish) {
      const f = sr.finish;
      const pulse = 1 + 0.16 * Math.sin(timeSec * 8);
      ctx.beginPath();
      ctx.arc(f.x, f.y, 18 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(249, 115, 22, 0.22)';
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(f.x, f.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.5)';
      ctx.fill();
    }
    ctx.restore();
  }

  _drawStuntGroundOverlay(ctx, stunt, timeSec) {
    for (let i = 0; i < stunt.gates.length; i++) {
      const g = stunt.gates[i];
      const isNext = i === stunt.nextGateIdx;
      const isUpcoming = i === stunt.nextGateIdx + 1;
      if (!isNext && !isUpcoming && !g.isFinish) continue;

      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.angle);
      const half = g.width * 0.5;

      if (g.isFinish) {
        const sq = 1.6;
        const rows = Math.round(g.width / sq);
        for (let r = 0; r < rows; r++) {
          ctx.fillStyle = r % 2 === 0 ? '#ffffff' : '#0f172a';
          ctx.fillRect(-sq * 0.5, -half + r * sq, sq, sq);
        }
      }

      if (isNext) {
        const pulse = 0.55 + Math.sin(timeSec * 8) * 0.25;
        ctx.strokeStyle = g.isFinish ? `rgba(255, 214, 10, ${pulse})` : `rgba(34, 211, 238, ${pulse})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(0, -half);
        ctx.lineTo(0, half);
        ctx.stroke();

        // Direction chevron inside active gate
        ctx.strokeStyle = '#ffd60a';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(-2.0, -2.5);
        ctx.lineTo(1.2, 0);
        ctx.lineTo(-2.0, 2.5);
        ctx.stroke();
      } else if (isUpcoming) {
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.24)';
        ctx.lineWidth = 1.0;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(0, -half);
        ctx.lineTo(0, half);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }
  }

  /**
   * Renders bold, highly visible 3D orange-and-white traffic cones on Pilkon Citymarket parking lot!
   */
  _drawStuntCones3D(ctx, stunt, proj, minX, minY, maxX, maxY) {
    const vp = proj.vp;
    const baseR = Math.max(5.5, proj.zoom * 0.85);

    for (let i = 0; i < stunt.cones.length; i++) {
      const c = stunt.cones[i];
      if (c.x < minX - 12 || c.x > maxX + 12 || c.y < minY - 12 || c.y > maxY + 12) continue;
      const bPos = this._worldToScreen(c.x, c.y, 0, proj);
      if (bPos.x < vp.x - 24 || bPos.x > vp.x + vp.w + 24 || bPos.y < vp.y - 24 || bPos.y > vp.y + vp.h + 24) {
        continue;
      }

      if (c.knocked) {
        // Knocked cone lying sideways & tumbling!
        ctx.save();
        ctx.translate(bPos.x, bPos.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-baseR * 1.15, -baseR * 0.58, baseR * 0.52, baseR * 1.16);
        ctx.fillStyle = '#ff6b00';
        ctx.beginPath();
        ctx.moveTo(-baseR * 0.65, -baseR * 0.58);
        ctx.lineTo(baseR * 1.5, 0);
        ctx.lineTo(-baseR * 0.65, baseR * 0.58);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.8, baseR * 0.3);
        ctx.beginPath();
        ctx.moveTo(baseR * 0.12, -baseR * 0.36);
        ctx.lineTo(baseR * 0.12, baseR * 0.36);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      // Soft ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.ellipse(bPos.x + baseR * 0.32, bPos.y + baseR * 0.25, baseR * 1.1, baseR * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();

      // Black heavy rubber base
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(bPos.x - baseR, bPos.y - baseR * 0.62, baseR * 2, baseR * 1.24);

      if (!proj.isChase) {
        // Crisp 2D top-down traffic cone (vibrant orange ring + white reflective collar + center dot)
        ctx.fillStyle = '#ff6b00';
        ctx.beginPath();
        ctx.arc(bPos.x, bPos.y, baseR * 0.82, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.6, baseR * 0.26);
        ctx.beginPath();
        ctx.arc(bPos.x, bPos.y, baseR * 0.46, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ff6b00';
        ctx.beginPath();
        ctx.arc(bPos.x, bPos.y, baseR * 0.22, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      // Upright 3D orange traffic cone!
      const tip = this._worldToScreen(c.x, c.y, 2.35, proj);
      const mid1 = this._worldToScreen(c.x, c.y, 1.55, proj);
      const mid2 = this._worldToScreen(c.x, c.y, 0.85, proj);

      // Vibrant orange cone body
      ctx.fillStyle = '#ff6b00';
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(bPos.x - baseR * 0.82, bPos.y + baseR * 0.08);
      ctx.lineTo(tip.x, tip.y);
      ctx.lineTo(bPos.x + baseR * 0.82, bPos.y + baseR * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Twin crisp white reflective bands
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.8, baseR * 0.34);
      ctx.beginPath();
      ctx.moveTo(mid1.x - baseR * 0.28, mid1.y);
      ctx.lineTo(mid1.x + baseR * 0.28, mid1.y);
      ctx.moveTo(mid2.x - baseR * 0.54, mid2.y);
      ctx.lineTo(mid2.x + baseR * 0.54, mid2.y);
      ctx.stroke();
    }
  }

  _drawSingleBuilding3D(ctx, m, sx, sy, proj, focusScr) {
    const P = CONFIG.PALETTE;
    const isChase = proj.isChase;
    const b = m.b;
    const pts = b.pts;
    const n = pts.length;
    if (n < 3) return;

    const zHeight = isChase ? 3.2 + b.h * 3.8 : 2.5 + b.h * 2.5;
    const basePts = new Array(n);
    const roofPts = new Array(n);
    let rCx = 0, rCy = 0;
    for (let k = 0; k < n; k++) {
      basePts[k] = this._worldToScreen(pts[k][0], pts[k][1], 0, proj);
      roofPts[k] = this._worldToScreen(pts[k][0], pts[k][1], zHeight, proj);
      rCx += roofPts[k].x;
      rCy += roofPts[k].y;
    }
    rCx /= n;
    rCy /= n;

    // Deterministic Finnish / Joensuu architectural facade style (stable across sector streaming!)
    const seed = Math.abs(Math.floor(m.cx * 0.17) * 31 + Math.floor(m.cy * 0.17) * 17 + (b.h || 1) * 7);
    const style = BUILDING_STYLES[seed % BUILDING_STYLES.length];

    let alpha = 1.0;
    if (focusScr && sy > focusScr.y - 10 && sy < focusScr.y + 150 && Math.abs(sx - focusScr.x) < 110) {
      alpha = 0.34;
    }

    ctx.save();
    if (alpha < 1.0) ctx.globalAlpha = alpha;

    // Ground drop shadow
    const shOff = (1.8 + b.h * 0.85) * proj.zoom * 0.45;
    ctx.fillStyle = P.buildingShadow;
    ctx.beginPath();
    ctx.moveTo(basePts[0].x + shOff, basePts[0].y + shOff * proj.tiltY);
    for (let k = 1; k < n; k++) ctx.lineTo(basePts[k].x + shOff, basePts[k].y + shOff * proj.tiltY);
    ctx.closePath();
    ctx.fill();

    // Facade walls with stone plinth, crisp windows & eave trim
    for (let k = 0; k < n; k++) {
      const next = (k + 1) % n;
      const bA = basePts[k], bB = basePts[next];
      const rA = roofPts[k], rB = roofPts[next];

      const wdx = pts[next][0] - pts[k][0];
      const wdy = pts[next][1] - pts[k][1];
      const wlen = Math.hypot(wdx, wdy) || 1;
      const nx = -wdy / wlen;
      const ny = wdx / wlen;
      const sun = nx * -0.7 + ny * -0.7;

      const wallFill =
        sun > 0.25 ? style.walls[0] : sun > -0.25 ? style.walls[1] : style.walls[2];

      ctx.fillStyle = wallFill;
      ctx.beginPath();
      ctx.moveTo(bA.x, bA.y);
      ctx.lineTo(bB.x, bB.y);
      ctx.lineTo(rB.x, rB.y);
      ctx.lineTo(rA.x, rA.y);
      ctx.closePath();
      ctx.fill();

      const scrEdgeLen = Math.hypot(bB.x - bA.x, bB.y - bA.y);

      if (isChase && scrEdgeLen > 12) {
        // 1. Stone foundation plinth / ground-floor band (bottom 20% of wall)
        const pT = b.h >= 3 ? 0.22 : 0.18;
        ctx.fillStyle = style.plinth;
        ctx.beginPath();
        ctx.moveTo(bA.x, bA.y);
        ctx.lineTo(bB.x, bB.y);
        ctx.lineTo(bB.x + (rB.x - bB.x) * pT, bB.y + (rB.y - bB.y) * pT);
        ctx.lineTo(bA.x + (rA.x - bA.x) * pT, bA.y + (rA.y - bA.y) * pT);
        ctx.closePath();
        ctx.fill();

        // 2. Crisp window rows (dark casement + warm lit & sky-reflected panes!)
        if (wlen > 4.0 && scrEdgeLen > 16) {
          const floors = Math.max(1, Math.min(5, b.h));
          const dashOn = Math.max(3.2, proj.zoom * (style.glass ? 1.15 : 0.72));
          const dashOff = Math.max(2.6, proj.zoom * (style.glass ? 0.35 : 0.62));
          const winThick = Math.max(1.8, Math.min(5.2, proj.zoom * (style.glass ? 0.42 : 0.32)));

          ctx.setLineDash([dashOn, dashOff]);
          for (let fl = 1; fl <= floors; fl++) {
            const t = pT + (fl / (floors + 0.55)) * (0.92 - pT);
            const x1 = bA.x + (rA.x - bA.x) * t;
            const y1 = bA.y + (rA.y - bA.y) * t;
            const x2 = bB.x + (rB.x - bB.x) * t;
            const y2 = bB.y + (rB.y - bB.y) * t;

            // Dark recessed window frame
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
            ctx.lineWidth = winThick + 1.1;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            // Lit warm apartment glow or cool reflective glass
            ctx.strokeStyle = (seed + k + fl) % 3 === 0 ? style.warm : style.cool;
            ctx.lineWidth = winThick * 0.72;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
          }
          ctx.setLineDash([]);

          // Warm ground-floor shopfront glow on tall city buildings!
          if (b.h >= 3 && scrEdgeLen > 24 && (seed + k) % 2 === 0) {
            const st = pT * 0.55;
            ctx.strokeStyle = 'rgba(254, 243, 199, 0.55)';
            ctx.lineWidth = Math.max(2.0, proj.zoom * 0.3);
            ctx.setLineDash([Math.max(5, proj.zoom * 1.4), Math.max(4, proj.zoom * 0.9)]);
            ctx.beginPath();
            ctx.moveTo(bA.x + (rA.x - bA.x) * st, bA.y + (rA.y - bA.y) * st);
            ctx.lineTo(bB.x + (rB.x - bB.x) * st, bB.y + (rB.y - bB.y) * st);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }

        // 3. Cornice / eave accent line at roofline
        ctx.strokeStyle = style.trim;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(rA.x, rA.y);
        ctx.lineTo(rB.x, rB.y);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.42)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(bA.x, bA.y);
      ctx.lineTo(bB.x, bB.y);
      ctx.lineTo(rB.x, rB.y);
      ctx.lineTo(rA.x, rA.y);
      ctx.closePath();
      ctx.stroke();
    }

    // Dressed Roof (parapet border, recessed roof deck / pitched ridge & rooftop mechanical unit!)
    const roofColor =
      b.t === 'church'
        ? P.buildingChurch
        : b.t === 'landmark'
        ? P.buildingLandmark
        : style.roof;

    ctx.beginPath();
    ctx.moveTo(roofPts[0].x, roofPts[0].y);
    for (let k = 1; k < n; k++) ctx.lineTo(roofPts[k].x, roofPts[k].y);
    ctx.closePath();
    ctx.fillStyle = roofColor;
    ctx.fill();
    ctx.strokeStyle = style.trim;
    ctx.lineWidth = 1.15;
    ctx.stroke();

    // Inset parapet roof deck or pitched house roof seam!
    const roofSpan = Math.hypot(roofPts[0].x - rCx, roofPts[0].y - rCy);
    if (roofSpan > 7) {
      if (b.h <= 2 && n >= 4) {
        // Classic Nordic pitched tin/tile roof ridge line + sunlit half-slope!
        const m0x = (roofPts[0].x + roofPts[1].x) * 0.5;
        const m0y = (roofPts[0].y + roofPts[1].y) * 0.5;
        const opp = Math.floor(n * 0.5);
        const m1x = (roofPts[opp].x + roofPts[(opp + 1) % n].x) * 0.5;
        const m1y = (roofPts[opp].y + roofPts[(opp + 1) % n].y) * 0.5;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(m0x, m0y);
        ctx.lineTo(m1x, m1y);
        ctx.stroke();
      } else {
        // Apartment/commercial recessed gravel roof deck + rooftop vent/penthouse box!
        ctx.fillStyle = style.roofIn;
        ctx.beginPath();
        for (let k = 0; k < n; k++) {
          const ix = rCx + (roofPts[k].x - rCx) * 0.78;
          const iy = rCy + (roofPts[k].y - rCy) * 0.78;
          if (k === 0) ctx.moveTo(ix, iy);
          else ctx.lineTo(ix, iy);
        }
        ctx.closePath();
        ctx.fill();

        if (roofSpan > 14 && (seed % 3 !== 0)) {
          const boxR = Math.min(7, roofSpan * 0.22);
          ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
          ctx.lineWidth = 0.9;
          ctx.fillRect(rCx - boxR, rCy - boxR * 0.7, boxR * 2, boxR * 1.4);
          ctx.strokeRect(rCx - boxR, rCy - boxR * 0.7, boxR * 2, boxR * 1.4);
        }
      }
    }

    ctx.restore();
  }

  _drawTrafficSigns3D(ctx, world, minX, minY, maxX, maxY, proj) {
    const signs = world.getVisibleSigns(minX, minY, maxX, maxY);
    if (!signs.length) return;

    const vp = proj.vp;
    const r = Math.max(6.0, Math.min(12.5, proj.zoom * 1.12));

    for (let i = 0; i < signs.length; i++) {
      const s = signs[i];
      const base = this._worldToScreen(s.x, s.y, 0, proj);
      if (base.x < vp.x - 30 || base.x > vp.x + vp.w + 30 || base.y < vp.y - 30 || base.y > vp.y + vp.h + 30) {
        continue;
      }
      const top = this._worldToScreen(s.x, s.y, proj.isChase ? 4.8 : 2.2, proj);

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(base.x + r * 0.7, base.y + r * 0.4);
      ctx.stroke();

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();

      ctx.save();
      ctx.translate(top.x, top.y);

      if (s.k === 'speed') {
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = Math.max(2, r * 0.25);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.font = `900 ${Math.round(r * 1.05)}px -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(s.v || 50), 0, 0.5);
      } else if (s.k === 'stop') {
        ctx.fillStyle = '#dc2626';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4 + Math.PI / 8;
          const px = Math.cos(a) * r * 1.08;
          const py = Math.sin(a) * r * 1.08;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.round(r * 0.62)}px -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('STOP', 0, 0.4);
      } else {
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = Math.max(2, r * 0.24);
        ctx.beginPath();
        ctx.moveTo(-r * 1.05, -r * 0.72);
        ctx.lineTo(r * 1.05, -r * 0.72);
        ctx.lineTo(0, r * 1.05);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawWeatherOverlay(ctx, vp, weather, timeSec) {
    ctx.save();
    if (weather === 'rain') {
      // Moody cool rain atmosphere + fast diagonal falling rain streaks!
      ctx.fillStyle = 'rgba(15, 28, 48, 0.22)';
      ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.46)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      const count = 88;
      for (let i = 0; i < count; i++) {
        const seedX = (i * 197.3) % 1000;
        const seedY = (i * 353.7) % 1000;
        const px = vp.x + (((seedX - timeSec * 140) % 1000 + 1000) % 1000) * (vp.w / 1000);
        const py = vp.y + (((seedY + timeSec * 820) % 1000 + 1000) % 1000) * (vp.h / 1000);
        ctx.moveTo(px, py);
        ctx.lineTo(px - 5, py + 22);
      }
      ctx.stroke();
    } else if (weather === 'snow') {
      // Crisp frosty Nordic winter tint + drifting snowflakes!
      ctx.fillStyle = 'rgba(224, 242, 254, 0.14)';
      ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
      ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
      const count = 85;
      for (let i = 0; i < count; i++) {
        const seedX = (i * 223.1) % 1000;
        const seedY = (i * 419.9) % 1000;
        const drift = Math.sin(timeSec * 1.8 + i) * 18;
        const px = vp.x + (((seedX + drift) % 1000 + 1000) % 1000) * (vp.w / 1000);
        const py = vp.y + (((seedY + timeSec * (110 + (i % 5) * 28)) % 1000 + 1000) % 1000) * (vp.h / 1000);
        const r = 1.5 + (i % 3) * 0.9;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawTrackOverlay(ctx, track, focusCar, timeSec) {
    const pts = track.points;
    if (!pts.length) return;
    const isGravel = track.surface === 'gravel';
    const isSnow = track.surface === 'snow' || track.weather === 'snow';
    const isRain = track.weather === 'rain';

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.lineJoin = 'round';

    if (isSnow) {
      // Winter snow-bank shoulders + frosted slippery ice/snow track deck!
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 24.5;
      ctx.stroke();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 19.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.42)';
      ctx.lineWidth = 10.0;
      ctx.stroke();
    } else if (isGravel) {
      // Authentic Finnish Gravel & Forest Rally road deck (darker muddy brown in rain!)
      ctx.strokeStyle = isRain ? '#3d2e20' : '#53412f';
      ctx.lineWidth = 22.5;
      ctx.stroke();
      ctx.strokeStyle = isRain ? '#624d38' : '#8a6f50';
      ctx.lineWidth = 19.0;
      ctx.stroke();
      ctx.strokeStyle = isRain ? 'rgba(147, 197, 253, 0.24)' : 'rgba(218, 190, 148, 0.35)';
      ctx.lineWidth = 4.5;
      ctx.stroke();
    } else if (isRain) {
      // Glossy dark wet rain-slicked asphalt!
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 20.5;
      ctx.stroke();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 17.5;
      ctx.stroke();
    } else {
      ctx.strokeStyle = CONFIG.PALETTE.trackGlow;
      ctx.lineWidth = 18.0;
      ctx.stroke();
    }

    const pulse = (timeSec * 2.5) % 1;
    ctx.strokeStyle = isSnow
      ? 'rgba(2, 132, 199, 0.78)'
      : isGravel
      ? 'rgba(250, 204, 21, 0.72)'
      : 'rgba(34, 211, 238, 0.58)';
    ctx.lineWidth = 0.85;
    for (let i = 4; i < pts.length; i += 10) {
      const pt = pts[i];
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.angle);
      ctx.beginPath();
      ctx.moveTo(-1.1 + pulse * 1.5, -2.0);
      ctx.lineTo(0.9 + pulse * 1.5, 0);
      ctx.lineTo(-1.1 + pulse * 1.5, 2.0);
      ctx.stroke();
      ctx.restore();
    }

    const sf = pts[0];
    ctx.save();
    ctx.translate(sf.x, sf.y);
    ctx.rotate(sf.angle);
    const cols = 2;
    const rows = 13;
    const sq = 1.9;
    const totalH = rows * sq;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#0f172a';
        ctx.fillRect(-sq + c * sq, -totalH * 0.5 + r * sq, sq, sq);
      }
    }
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 0.4;
    ctx.strokeRect(-sq, -totalH * 0.5, cols * sq, totalH);
    ctx.restore();

    if (focusCar && !focusCar.finished) {
      const cp = track.checkpoints[focusCar.nextCheckpoint];
      if (cp) {
        ctx.save();
        ctx.translate(cp.x, cp.y);
        ctx.strokeStyle = focusCar.id === 'player2' ? 'rgba(34, 211, 238, 0.65)' : 'rgba(255, 214, 10, 0.55)';
        ctx.lineWidth = 0.55;
        ctx.setLineDash([2.4, 2.4]);
        ctx.beginPath();
        ctx.arc(0, 0, 7.0 + Math.sin(timeSec * 6) * 0.7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    for (let i = 0; i < track.barriers.length; i++) {
      const bar = track.barriers[i];
      ctx.save();
      ctx.translate(bar.cx, bar.cy);
      ctx.rotate(bar.angle);
      const half = bar.len * 0.5;
      const thick = 1.6;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-half + 0.3, -thick * 0.5 + 0.4, bar.len, thick);
      const stripes = Math.max(4, Math.round(bar.len / 2.2));
      const sw = bar.len / stripes;
      for (let s = 0; s < stripes; s++) {
        ctx.fillStyle = s % 2 === 0 ? '#ef4444' : '#f8fafc';
        ctx.fillRect(-half + s * sw, -thick * 0.5, sw + 0.05, thick);
      }
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 0.25;
      ctx.strokeRect(-half, -thick * 0.5, bar.len, thick);
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * 1P mode: Rotating GPS radar with P1 fixed center pointing UP + orbiting N compass!
   * 2P mode: Shared dynamic minimap auto-framing BOTH P1 (gold) & P2 (cyan)!
   */
  renderMinimap(world, track, cars, players, mapSizeMode = 'normal', timeSec = 0, streetRace = null, gta = null) {
    const ctx = this.miniCtx;
    const cw = this.minimapCanvas.width;
    const ch = this.minimapCanvas.height;

    ctx.fillStyle = '#0b1018';
    ctx.fillRect(0, 0, cw, ch);

    const p1 = players && players[0] ? players[0] : null;
    const p2 = players && players[1] ? players[1] : null;
    const isTwoPlayer = !!p2;
    const isFull = mapSizeMode === 'full';
    const rotateMap = !isFull && !isTwoPlayer && !!p1;

    let centerX = p1 ? p1.x : 0;
    let centerY = p1 ? p1.y : 0;
    let span = mapSizeMode === 'normal' ? 1050 : mapSizeMode === 'large' ? 1950 : 9600;

    if (isTwoPlayer && !isFull) {
      centerX = (p1.x + p2.x) * 0.5;
      centerY = (p1.y + p2.y) * 0.5;
      const distBetween = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      span = Math.max(span, distBetween * 1.65 + 320);
    } else if (isFull) {
      centerX = p1 ? p1.x * 0.55 - 1600 : -2200;
      centerY = p1 ? p1.y * 0.55 - 1500 : -1900;
    }

    const scale = cw / span;
    const mapRot = rotateMap ? -(this.cams[0].mapAngle + Math.PI * 0.5) : 0;

    ctx.save();
    ctx.translate(cw * 0.5, ch * 0.5);
    if (mapRot !== 0) ctx.rotate(mapRot);
    ctx.scale(scale, scale);
    ctx.translate(-centerX, -centerY);

    const half = span * 0.78;
    const minX = centerX - half, maxX = centerX + half;
    const minY = centerY - half, maxY = centerY + half;

    ctx.fillStyle = '#143c5c';
    for (let i = 0; i < world.waters.length; i++) {
      const wt = world.waters[i];
      if (!world._polyNearBox(wt.outer, minX, minY, maxX, maxY)) continue;
      world._tracePolyWithHoles(ctx, wt.outer, wt.inners);
      ctx.fill('evenodd');
    }

    ctx.fillStyle = '#193a2b';
    for (let i = 0; i < world.parks.length; i++) {
      const pk = world.parks[i];
      if (!world._polyNearBox(pk.outer, minX, minY, maxX, maxY)) continue;
      world._tracePolyWithHoles(ctx, pk.outer, pk.inners);
      ctx.fill('evenodd');
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const roadLw = Math.max(8, span * 0.0095);
    for (let i = 0; i < world.roads.length; i++) {
      const r = world.roads[i];
      if (!world._polyNearBox(r.pts, minX, minY, maxX, maxY)) continue;
      world._tracePolyline(ctx, r.pts);
      ctx.strokeStyle = r.br ? '#cbd5e1' : r.w >= 12 ? '#808da0' : '#4d586b';
      ctx.lineWidth = r.w >= 12 ? roadLw * 1.4 : roadLw;
      ctx.stroke();
    }

    if (track && track.points.length) {
      ctx.beginPath();
      ctx.moveTo(track.points[0].x, track.points[0].y);
      for (let i = 1; i < track.points.length; i++) ctx.lineTo(track.points[i].x, track.points[i].y);
      ctx.closePath();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = roadLw * 2.2;
      ctx.stroke();
    }

    // Active Freemode Street Race route & finish beacon on minimap!
    if (streetRace && streetRace.active && streetRace.routePts.length > 1) {
      ctx.beginPath();
      ctx.moveTo(streetRace.routePts[0].x, streetRace.routePts[0].y);
      for (let i = 1; i < streetRace.routePts.length; i++) {
        ctx.lineTo(streetRace.routePts[i].x, streetRace.routePts[i].y);
      }
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = roadLw * 2.0;
      ctx.stroke();
      if (streetRace.finish) {
        const f = streetRace.finish;
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(4, span * 0.005);
        ctx.beginPath();
        ctx.arc(f.x, f.y, Math.max(22, span * 0.024), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // GTA Icons on GPS Minimap: Pay 'n' Spray (cyan), Repair (green), Taxi Gig (gold/green)!
    if (gta) {
      const mDot = Math.max(18, span * 0.02);
      // Repair & Pay 'n' Spray beacons
      if (gta.minimapStations) {
        for (const st of gta.minimapStations) {
          if (st.x < minX || st.x > maxX || st.y < minY || st.y > maxY) continue;
          ctx.fillStyle = st.kind === 'pns' ? '#22d3ee' : '#4ade80';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = mDot * 0.25;
          ctx.beginPath();
          ctx.arc(st.x, st.y, mDot * 0.95, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      // Active Taxi Pickup / Dropoff pulsing marker
      const gigT = gta.activeGig || gta.gigPickup;
      if (gigT) {
        ctx.fillStyle = gta.activeGig ? '#facc15' : '#22c55e';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = mDot * 0.28;
        ctx.beginPath();
        ctx.arc(gigT.x, gigT.y, mDot * (1.15 + 0.2 * Math.sin(timeSec * 8)), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    const fontSize = Math.round(span * (isFull ? 0.032 : 0.044));
    ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < world.landmarks.length; i++) {
      const lm = world.landmarks[i];
      if (lm.x < minX || lm.x > maxX || lm.y < minY || lm.y > maxY) continue;
      ctx.save();
      ctx.translate(lm.x, lm.y);
      if (mapRot !== 0) ctx.rotate(-mapRot);
      ctx.fillStyle = 'rgba(7, 11, 18, 0.88)';
      ctx.fillText(lm.name, fontSize * 0.07, fontSize * 0.07);
      ctx.fillStyle = lm.kind === 'river' ? '#7dd3fc' : lm.kind === 'plaza' ? '#fde047' : '#cbd5e1';
      ctx.fillText(lm.name, 0, 0);
      ctx.restore();
    }

    const flashBlue = Math.sin(timeSec * 14) > 0;
    const dotR = Math.max(12, span * 0.013);
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (c === p1 || c === p2) continue;
      if (c.x < minX || c.x > maxX || c.y < minY || c.y > maxY) continue;
      if (c.role === 'police') {
        ctx.fillStyle = c.sirenActive ? (flashBlue ? '#38bdf8' : '#ef4444') : '#60a5fa';
        ctx.beginPath();
        ctx.arc(c.x, c.y, dotR * 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = dotR * 0.35;
        ctx.stroke();
      } else if (c.role === 'remote') {
        // Remote iPhone friend -> colored arrow matching their Mini Cooper + crisp white rim!
        const arrow = Math.max(22, span * 0.025);
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.angle);
        ctx.fillStyle = c.color?.body || '#22d3ee';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = arrow * 0.22;
        ctx.beginPath();
        ctx.moveTo(arrow * 1.25, 0);
        ctx.lineTo(-arrow * 0.85, -arrow * 0.78);
        ctx.lineTo(-arrow * 0.38, 0);
        ctx.lineTo(-arrow * 0.85, arrow * 0.78);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
        ctx.restore();
      } else if (c.streetRacing) {
        ctx.fillStyle = '#fb923c';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = dotR * 0.35;
        ctx.beginPath();
        ctx.arc(c.x, c.y, dotR * 1.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (c.role === 'ai') {
        // Bold, high-contrast Race Rival dots with crisp dark + white outline on minimap!
        const rDot = Math.max(dotR * 2.15, span * 0.025);
        ctx.fillStyle = c.color?.body || '#ff4d4d';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(4, rDot * 0.28);
        ctx.beginPath();
        ctx.arc(c.x, c.y, rDot, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = c.isSportRacer ? '#fbbf24' : 'rgba(203,213,225,0.65)';
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.isSportRacer ? dotR * 1.15 : dotR * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const drawPlayerArrow = (car, fill) => {
      const arrow = Math.max(24, span * 0.028);
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.angle);
      ctx.fillStyle = fill;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = arrow * 0.22;
      ctx.beginPath();
      ctx.moveTo(arrow * 1.3, 0);
      ctx.lineTo(-arrow * 0.85, -arrow * 0.8);
      ctx.lineTo(-arrow * 0.4, 0);
      ctx.lineTo(-arrow * 0.85, arrow * 0.8);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    };

    if (!rotateMap) {
      if (p1) drawPlayerArrow(p1, '#ffd60a');
      if (p2) drawPlayerArrow(p2, '#22d3ee');
    }

    ctx.restore();

    if (rotateMap) {
      const cx = cw * 0.5;
      const cy = ch * 0.5;
      const sz = cw * 0.055;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = 'rgba(255, 214, 10, 0.1)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, cw * 0.24, -Math.PI * 0.68, -Math.PI * 0.32);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffd60a';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(2.2, sz * 0.2);
      ctx.beginPath();
      ctx.moveTo(0, -sz * 1.25);
      ctx.lineTo(sz * 0.85, sz * 0.85);
      ctx.lineTo(0, sz * 0.35);
      ctx.lineTo(-sz * 0.85, sz * 0.85);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      ctx.restore();

      const northAng = -Math.PI * 0.5 + mapRot;
      const orbitR = cw * 0.43;
      const nx = cx + Math.cos(northAng) * orbitR;
      const ny = cy + Math.sin(northAng) * orbitR;
      const br = Math.max(11, cw * 0.042);
      ctx.save();
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(nx, ny, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(br * 1.25)}px -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', nx, ny + 0.5);
      ctx.restore();
    }
  }
}
