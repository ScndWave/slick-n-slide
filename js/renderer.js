import { CONFIG } from './config.js';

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
  renderWorld(world, track, cars, weapons, particles, players, timeSec, bustedProgress = 0) {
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
        false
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
      true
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
      true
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
    isSplit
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

    if (track) {
      this._drawTrackOverlay(ctx, track, focusCar, timeSec);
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
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        if (c.x < minX - 20 || c.x > maxX + 20 || c.y < minY - 20 || c.y > maxY + 20) continue;
        if (c !== focusCar) c.draw(ctx);
      }
      if (focusCar) focusCar.draw(ctx);
    }

    particles.drawParticles(ctx);
    ctx.restore();

    // --- PASS 2: DEPTH-SORTED 3D SCENE (3D Buildings + 3D Cars + 3D Road Signs) ---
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

    this._drawScene3D(ctx, world, cars, minX, minY, maxX, maxY, proj, focusCar, timeSec);
    this._drawTrafficSigns3D(ctx, world, minX, minY, maxX, maxY, proj);

    if (isChase) {
      const skyGrad = ctx.createLinearGradient(0, vp.y, 0, vp.y + vp.h * 0.22);
      skyGrad.addColorStop(0, 'rgba(11, 17, 28, 0.72)');
      skyGrad.addColorStop(1, 'rgba(11, 17, 28, 0)');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(vp.x, vp.y, vp.w, vp.h * 0.22);
    }

    // Directional checkpoint arrow for this viewport's player
    if (track && focusCar && !focusCar.finished) {
      const cp = track.checkpoints[focusCar.nextCheckpoint];
      if (cp) {
        const dist = Math.hypot(cp.x - focusCar.x, cp.y - focusCar.y);
        if (dist > 22) {
          const ang = Math.atan2(cp.y - focusCar.y, cp.x - focusCar.x);
          const pScr = this._worldToScreen(
            focusCar.x + Math.cos(ang) * 7.8,
            focusCar.y + Math.sin(ang) * 7.8,
            1.4,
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

  _drawCar3D(ctx, car, proj) {
    const L = CONFIG.CAR_LENGTH;
    const W = CONFIG.CAR_WIDTH;
    const cos = Math.cos(car.angle);
    const sin = Math.sin(car.angle);
    const isPolice = car.role === 'police';
    const braking = car.input.throttle < 0 || car.input.drift;

    const pt = (lx, ly, lz) => {
      const wx = car.x + lx * cos - ly * sin;
      const wy = car.y + lx * sin + ly * cos;
      return this._worldToScreen(wx, wy, lz, proj);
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

    // 1. Contact shadow
    const shCorners = [
      [L * 0.52 + 0.45, -W * 0.52 + 0.55],
      [L * 0.52 + 0.45, W * 0.52 + 0.55],
      [-L * 0.52 + 0.45, W * 0.52 + 0.55],
      [-L * 0.52 + 0.45, -W * 0.52 + 0.55],
    ].map(([lx, ly]) => pt(lx, ly, 0));
    drawQuad(shCorners[0], shCorners[1], shCorners[2], shCorners[3], 'rgba(0,0,0,0.48)');

    // 2. Headlight cone
    drawQuad(
      pt(L * 0.5, -W * 0.36, 0.05),
      pt(L * 0.5, W * 0.36, 0.05),
      pt(L * 0.5 + 10.5, W * 1.6, 0.05),
      pt(L * 0.5 + 10.5, -W * 1.6, 0.05),
      'rgba(254, 249, 195, 0.11)'
    );

    // 3. 3D Wheels
    for (const [wx, wy] of [
      [L * 0.3, -W * 0.48],
      [L * 0.3, W * 0.48],
      [-L * 0.32, -W * 0.48],
      [-L * 0.32, W * 0.48],
    ]) {
      drawPrism(
        [
          [wx + 0.42, wy - 0.16],
          [wx + 0.42, wy + 0.16],
          [wx - 0.42, wy + 0.16],
          [wx - 0.42, wy - 0.16],
        ],
        0.0,
        0.52,
        ['#111827', '#090d14', '#111827', '#090d14'],
        '#1e293b',
        null
      );
    }

    // 4. Lower 3D Body Chassis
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
      0.26,
      1.08,
      [frontRearCol, sideCol, frontRearCol, sideCol],
      isPolice ? '#f8fafc' : bodyCol,
      'rgba(10, 15, 25, 0.55)'
    );

    if (isPolice) {
      drawQuad(pt(L * 0.5, -W * 0.47, 1.09), pt(L * 0.5, W * 0.47, 1.09), pt(L * 0.22, W * 0.47, 1.09), pt(L * 0.22, -W * 0.47, 1.09), '#1d4ed8');
      drawQuad(pt(-L * 0.26, -W * 0.47, 1.09), pt(-L * 0.26, W * 0.47, 1.09), pt(-L * 0.5, W * 0.47, 1.09), pt(-L * 0.5, -W * 0.47, 1.09), '#1d4ed8');
    } else if (car.role !== 'traffic') {
      drawQuad(pt(L * 0.49, -W * 0.12, 1.09), pt(L * 0.49, W * 0.12, 1.09), pt(-L * 0.49, W * 0.12, 1.09), pt(-L * 0.49, -W * 0.12, 1.09), car.color.stripe);
    }

    // Headlights & Brake lights
    drawQuad(pt(L * 0.505, -W * 0.4, 0.55), pt(L * 0.505, -W * 0.16, 0.55), pt(L * 0.505, -W * 0.16, 0.85), pt(L * 0.505, -W * 0.4, 0.85), '#fef9c3');
    drawQuad(pt(L * 0.505, W * 0.16, 0.55), pt(L * 0.505, W * 0.4, 0.55), pt(L * 0.505, W * 0.4, 0.85), pt(L * 0.505, W * 0.16, 0.85), '#fef9c3');
    const tlColor = braking ? '#ff2d20' : '#991b1b';
    drawQuad(pt(-L * 0.505, -W * 0.42, 0.56), pt(-L * 0.505, -W * 0.16, 0.56), pt(-L * 0.505, -W * 0.16, 0.88), pt(-L * 0.505, -W * 0.42, 0.88), tlColor);
    drawQuad(pt(-L * 0.505, W * 0.16, 0.56), pt(-L * 0.505, W * 0.42, 0.56), pt(-L * 0.505, W * 0.42, 0.88), pt(-L * 0.505, W * 0.16, 0.88), tlColor);

    // 5. Tapered 3D Cabin
    const cabBase = [
      [L * 0.24, -W * 0.42],
      [L * 0.24, W * 0.42],
      [-L * 0.32, W * 0.42],
      [-L * 0.32, -W * 0.42],
    ].map(([lx, ly]) => pt(lx, ly, 1.08));

    const cabTop = [
      [L * 0.08, -W * 0.34],
      [L * 0.08, W * 0.34],
      [-L * 0.22, W * 0.34],
      [-L * 0.22, -W * 0.34],
    ].map(([lx, ly]) => pt(lx, ly, 1.84));

    const glassColors = [
      'rgba(125, 211, 252, 0.72)',
      'rgba(30, 41, 59, 0.88)',
      'rgba(51, 65, 85, 0.84)',
      'rgba(30, 41, 59, 0.88)',
    ];
    const cabFaces = [];
    for (let k = 0; k < 4; k++) {
      const nk = (k + 1) % 4;
      cabFaces.push({ k, nk, avgY: (cabBase[k].y + cabBase[nk].y) * 0.5 });
    }
    cabFaces.sort((a, b) => a.avgY - b.avgY);
    for (const f of cabFaces) {
      drawQuad(cabBase[f.k], cabBase[f.nk], cabTop[f.nk], cabTop[f.k], glassColors[f.k], '#0f172a', 0.9);
    }

    drawQuad(cabTop[0], cabTop[1], cabTop[2], cabTop[3], isPolice ? '#f8fafc' : bodyCol, 'rgba(255,255,255,0.28)', 0.9);
    if (!isPolice && car.role !== 'traffic') {
      drawQuad(pt(L * 0.08, -W * 0.1, 1.85), pt(L * 0.08, W * 0.1, 1.85), pt(-L * 0.22, W * 0.1, 1.85), pt(-L * 0.22, -W * 0.1, 1.85), car.color.stripe);
    }

    // 6. 3D Police Lightbar
    if (isPolice) {
      const flashBlue = Math.sin(car.sirenClock) > 0;
      drawPrism(
        [
          [0.05, -W * 0.28],
          [0.05, W * 0.28],
          [-0.25, W * 0.28],
          [-0.25, -W * 0.28],
        ],
        1.84,
        2.14,
        ['#1e293b', '#ef4444', '#1e293b', '#38bdf8'],
        flashBlue ? '#38bdf8' : '#ef4444',
        '#0f172a'
      );
      if (car.sirenActive) {
        const beacon = pt(-0.1, 0, 2.15);
        const haloR = Math.max(14, proj.zoom * 3.4);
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
      const pTop = pt(0, 0, 1.2);
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(pTop.x, pTop.y, proj.zoom * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Floating labels for Rivals, Police, and P1/P2 in Split-Screen!
    if (car.role === 'ai' || isPolice || (proj.isSplit && car.role === 'player')) {
      const labelPos = pt(0, 0, 2.75);
      ctx.save();
      ctx.font = '900 11px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(8, 12, 20, 0.88)';
      ctx.fillText(car.name, labelPos.x + 1, labelPos.y + 1);
      ctx.fillStyle = isPolice
        ? car.sirenActive
          ? '#38bdf8'
          : '#cbd5e1'
        : car.id === 'player'
        ? '#ffd60a'
        : car.id === 'player2'
        ? '#22d3ee'
        : '#f8fafc';
      ctx.fillText(car.name, labelPos.x, labelPos.y);
      ctx.restore();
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
    for (let k = 0; k < n; k++) {
      basePts[k] = this._worldToScreen(pts[k][0], pts[k][1], 0, proj);
      roofPts[k] = this._worldToScreen(pts[k][0], pts[k][1], zHeight, proj);
    }

    let alpha = 1.0;
    if (focusScr && sy > focusScr.y - 10 && sy < focusScr.y + 150 && Math.abs(sx - focusScr.x) < 110) {
      alpha = 0.34;
    }

    ctx.save();
    if (alpha < 1.0) ctx.globalAlpha = alpha;

    const shOff = (1.8 + b.h * 0.85) * proj.zoom * 0.45;
    ctx.fillStyle = P.buildingShadow;
    ctx.beginPath();
    ctx.moveTo(basePts[0].x + shOff, basePts[0].y + shOff * proj.tiltY);
    for (let k = 1; k < n; k++) ctx.lineTo(basePts[k].x + shOff, basePts[k].y + shOff * proj.tiltY);
    ctx.closePath();
    ctx.fill();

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

      ctx.fillStyle =
        sun > 0.25 ? P.buildingWallLight : sun > -0.25 ? P.buildingWallMid : P.buildingWallDark;

      ctx.beginPath();
      ctx.moveTo(bA.x, bA.y);
      ctx.lineTo(bB.x, bB.y);
      ctx.lineTo(rB.x, rB.y);
      ctx.lineTo(rA.x, rA.y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      if (isChase && b.h >= 2 && wlen > 4.5) {
        const scrEdgeLen = Math.hypot(bB.x - bA.x, bB.y - bA.y);
        if (scrEdgeLen > 18) {
          const floors = Math.min(5, b.h);
          ctx.strokeStyle =
            (m.idx + k) % 3 === 0 ? 'rgba(254, 240, 138, 0.36)' : 'rgba(186, 230, 253, 0.28)';
          ctx.lineWidth = Math.max(1.2, proj.zoom * 0.22);
          ctx.setLineDash([Math.max(3, proj.zoom * 0.65), Math.max(3, proj.zoom * 0.55)]);
          for (let fl = 1; fl <= floors; fl++) {
            const t = fl / (floors + 0.65);
            ctx.beginPath();
            ctx.moveTo(bA.x + (rA.x - bA.x) * t, bA.y + (rA.y - bA.y) * t);
            ctx.lineTo(bB.x + (rB.x - bB.x) * t, bB.y + (rB.y - bB.y) * t);
            ctx.stroke();
          }
          ctx.setLineDash([]);
        }
      }
    }

    const roofColor =
      b.t === 'church'
        ? P.buildingChurch
        : b.t === 'landmark'
        ? P.buildingLandmark
        : m.idx % 3 === 0
        ? P.buildingRoofAlt
        : P.buildingRoof;

    ctx.beginPath();
    ctx.moveTo(roofPts[0].x, roofPts[0].y);
    for (let k = 1; k < n; k++) ctx.lineTo(roofPts[k].x, roofPts[k].y);
    ctx.closePath();
    ctx.fillStyle = roofColor;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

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

  _drawTrackOverlay(ctx, track, focusCar, timeSec) {
    const pts = track.points;
    if (!pts.length) return;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.strokeStyle = CONFIG.PALETTE.trackGlow;
    ctx.lineWidth = 18.0;
    ctx.lineJoin = 'round';
    ctx.stroke();

    const pulse = (timeSec * 2.5) % 1;
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.58)';
    ctx.lineWidth = 0.75;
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
  renderMinimap(world, track, cars, players, mapSizeMode = 'normal', timeSec = 0) {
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
    let span = mapSizeMode === 'normal' ? 1050 : mapSizeMode === 'large' ? 1950 : 7200;

    if (isTwoPlayer && !isFull) {
      centerX = (p1.x + p2.x) * 0.5;
      centerY = (p1.y + p2.y) * 0.5;
      const distBetween = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      span = Math.max(span, distBetween * 1.65 + 320);
    } else if (isFull) {
      centerX = p1 ? p1.x * 0.35 - 700 : -700;
      centerY = p1 ? p1.y * 0.35 - 1100 : -1100;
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
      } else {
        ctx.fillStyle = c.role === 'traffic' ? 'rgba(203,213,225,0.65)' : c.color.body;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.role === 'traffic' ? dotR * 0.85 : dotR * 1.45, 0, Math.PI * 2);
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
