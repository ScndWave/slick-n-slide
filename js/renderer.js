import { CONFIG } from './config.js';

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class Renderer {
  constructor(canvas, minimapCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimapCanvas = minimapCanvas;
    this.miniCtx = minimapCanvas.getContext('2d');

    this.camX = 0;
    this.camY = 0;
    this.chaseAngle = -Math.PI * 0.5;
    this.chaseAngVel = 0;
    this.mapAngle = -Math.PI * 0.5;
    this.zoomIdx = CONFIG.DEFAULT_ZOOM_INDEX;
    this.currentZoom = CONFIG.ZOOM_LEVELS[this.zoomIdx];
    this.shake = 0;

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

  addShake(amount) {
    this.shake = Math.min(1.2, Math.max(this.shake, amount));
  }

  snapCamera(x, y, angle = -Math.PI * 0.5) {
    this.camX = x;
    this.camY = y;
    this.chaseAngle = angle;
    this.chaseAngVel = 0;
    this.mapAngle = angle;
  }

  updateCamera(dt, targetCar) {
    if (!targetCar) return;
    const mobileScale = Math.min(1, Math.min(this.viewW, this.viewH) / 680);
    const baseZoom = CONFIG.ZOOM_LEVELS[this.zoomIdx] * (0.8 + 0.2 * mobileScale);
    const speedFactor = Math.min(1, targetCar.speed / CONFIG.MAX_SPEED);
    const modeZoomMult = this.cameraMode === 'chase3d' ? 1.18 : 1.0;
    const desiredZoom = baseZoom * modeZoomMult * (1 - speedFactor * 0.16);
    this.currentZoom += (desiredZoom - this.currentZoom) * Math.min(1, 4.2 * dt);

    // Smooth GPS heading for rotating minimap (calmly tracks car nose)
    this.mapAngle += angleDiff(this.mapAngle, targetCar.angle) * Math.min(1, 5.5 * dt);

    if (this.cameraMode === 'chase3d') {
      // CALM, CINEMATIC DAMPED-SPRING CHASE CAMERA!
      // Tracks travel direction (75%) + car nose (25%) while moving forward,
      // holds steady during reverse or spinout so the world NEVER whips around wildly!
      if (targetCar.forwardSpeed > 3.2 && targetCar.spinoutTimer <= 0) {
        let targetHeading = targetCar.angle;
        if (targetCar.speed > 7) {
          const velAng = Math.atan2(targetCar.vy, targetCar.vx);
          targetHeading = targetCar.angle + angleDiff(targetCar.angle, velAng) * 0.72;
        }
        const err = angleDiff(this.chaseAngle, targetHeading);
        // Subtle 5-deg calm deadzone so micro-corrections on straights keep horizon rock-solid
        const deadzone = 0.085;
        const activeErr =
          Math.abs(err) < deadzone ? 0 : err - Math.sign(err) * deadzone;

        // Critically-damped spring: silky, weighty, cinematic rotation!
        const stiffness = 6.2;
        const damping = 5.2;
        this.chaseAngVel += (activeErr * stiffness - this.chaseAngVel * damping) * dt;
        // Cap max angular rotation rate so drifts look dramatic without making you dizzy!
        this.chaseAngVel = Math.max(-1.85, Math.min(1.85, this.chaseAngVel));
        this.chaseAngle += this.chaseAngVel * dt;
      } else {
        // Decay angular velocity smoothly to rest
        this.chaseAngVel *= Math.max(0, 1 - 6.0 * dt);
        this.chaseAngle += this.chaseAngVel * dt;
      }

      // Smoothly trail behind car looking far ahead down the boulevard
      const lookAhead = 7.5 + targetCar.speed * 0.28;
      const desiredX = targetCar.x + Math.cos(this.chaseAngle) * lookAhead;
      const desiredY = targetCar.y + Math.sin(this.chaseAngle) * lookAhead;
      this.camX += (desiredX - this.camX) * Math.min(1, 6.2 * dt);
      this.camY += (desiredY - this.camY) * Math.min(1, 6.2 * dt);
    } else {
      const lookX = targetCar.x + targetCar.vx * 0.44;
      const lookY = targetCar.y + targetCar.vy * 0.44;
      this.camX += (lookX - this.camX) * Math.min(1, 6.8 * dt);
      this.camY += (lookY - this.camY) * Math.min(1, 6.8 * dt);
    }

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.8);
    }
  }

  renderWorld(world, track, cars, weapons, particles, playerCar, timeSec, bustedProgress = 0) {
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    const zoom = this.currentZoom;
    const isChase = this.cameraMode === 'chase3d';

    ctx.fillStyle = CONFIG.PALETTE.ground;
    ctx.fillRect(0, 0, w, h);

    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 14 : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 14 : 0;

    const anchorX = w * 0.5 + sx;
    const anchorY = (isChase ? h * 0.65 : h * 0.5) + sy;
    const tiltY = isChase ? 0.55 : 1.0;
    const rot = isChase ? -(this.chaseAngle + Math.PI * 0.5) : 0;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);

    const diagRadius = (Math.hypot(w, h / tiltY) / zoom) * 0.68 + 42;
    const minX = this.camX - diagRadius;
    const minY = this.camY - diagRadius;
    const maxX = this.camX + diagRadius;
    const maxY = this.camY + diagRadius;

    // --- PASS 1: GROUND PLANE (Roads, Water, Parks, Track Overlay, Skids, Weapons, Ground Particles) ---
    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.scale(zoom, zoom * tiltY);
    if (rot !== 0) ctx.rotate(rot);
    ctx.translate(-this.camX, -this.camY);

    world.drawVisibleGround(ctx, minX, minY, maxX, maxY);

    if (track) {
      this._drawTrackOverlay(ctx, track, playerCar, timeSec);
    }

    particles.drawSkids(ctx);
    weapons.draw(ctx);

    // Police pull-over / arrest glow ring under player car when being stopped!
    if (playerCar && bustedProgress > 0.04) {
      const flashBlue = Math.sin(timeSec * 16) > 0;
      ctx.save();
      ctx.translate(playerCar.x, playerCar.y);
      ctx.strokeStyle = flashBlue ? '#38bdf8' : '#ef4444';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.arc(0, 0, 5.2 + Math.sin(timeSec * 10) * 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // In topdown mode, draw sleek flat top-down cars in ground pass;
    // in chase3d mode, cars are drawn as TRUE 3D MULTI-LAYER MODELS in the depth-sorted 3D pass!
    if (!isChase) {
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        if (c.x < minX - 20 || c.x > maxX + 20 || c.y < minY - 20 || c.y > maxY + 20) continue;
        if (c !== playerCar) c.draw(ctx);
      }
      if (playerCar) playerCar.draw(ctx);
    }

    particles.drawParticles(ctx);
    ctx.restore();

    // --- PASS 2: DEPTH-SORTED 3D VECTOR SCENE (3D Buildings + TRUE 3D Cars + 3D Road Signs!) ---
    const proj = {
      anchorX,
      anchorY,
      zoom,
      tiltY,
      cosR,
      sinR,
      rot,
      camX: this.camX,
      camY: this.camY,
      isChase,
    };

    this._drawScene3D(ctx, world, cars, minX, minY, maxX, maxY, proj, playerCar, timeSec);
    this._drawTrafficSigns3D(ctx, world, minX, minY, maxX, maxY, proj);

    // Subtle horizon sky vignette in Takaviisto 3D
    if (isChase) {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.22);
      skyGrad.addColorStop(0, 'rgba(11, 17, 28, 0.72)');
      skyGrad.addColorStop(1, 'rgba(11, 17, 28, 0)');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h * 0.22);
    }

    // Directional checkpoint arrow in Race mode
    if (track && playerCar && !playerCar.finished) {
      const cp = track.checkpoints[playerCar.nextCheckpoint];
      if (cp) {
        const dist = Math.hypot(cp.x - playerCar.x, cp.y - playerCar.y);
        if (dist > 22) {
          const ang = Math.atan2(cp.y - playerCar.y, cp.x - playerCar.x);
          const pScr = this._worldToScreen(
            playerCar.x + Math.cos(ang) * 7.8,
            playerCar.y + Math.sin(ang) * 7.8,
            1.4,
            proj
          );
          const scrAng = ang + rot;
          ctx.save();
          ctx.translate(pScr.x, pScr.y);
          ctx.rotate(scrAng);
          ctx.fillStyle = 'rgba(255, 214, 10, 0.92)';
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
   * Combined back-to-front depth-sorted 3D vector pass for BOTH Buildings AND 3D Cars!
   */
  _drawScene3D(ctx, world, cars, minX, minY, maxX, maxY, proj, playerCar, timeSec) {
    const visibleBldgs = world.getVisibleBuildings(minX, minY, maxX, maxY);
    const isChase = proj.isChase;

    const renderList = [];

    for (let i = 0; i < visibleBldgs.length; i++) {
      const m = visibleBldgs[i];
      const dx = m.cx - proj.camX;
      const dy = m.cy - proj.camY;
      const rx = dx * proj.cosR - dy * proj.sinR;
      const ry = dx * proj.sinR + dy * proj.cosR;
      const sx = proj.anchorX + rx * proj.zoom;
      const sy = proj.anchorY + ry * proj.zoom * proj.tiltY;
      if (sx < -220 || sx > this.viewW + 220 || sy < -220 || sy > this.viewH + 300) continue;
      renderList.push({
        kind: 'bldg',
        m,
        sx,
        sy,
        sortKey: isChase ? ry : -(rx * rx + ry * ry),
      });
    }

    // Add all visible cars as TRUE 3D solid objects in Takaviisto 3D mode!
    if (isChase) {
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        const dx = c.x - proj.camX;
        const dy = c.y - proj.camY;
        const rx = dx * proj.cosR - dy * proj.sinR;
        const ry = dx * proj.sinR + dy * proj.cosR;
        const sx = proj.anchorX + rx * proj.zoom;
        const sy = proj.anchorY + ry * proj.zoom * proj.tiltY;
        if (sx < -120 || sx > this.viewW + 120 || sy < -120 || sy > this.viewH + 160) continue;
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

    let playerScr = null;
    if (isChase && playerCar) {
      playerScr = this._worldToScreen(playerCar.x, playerCar.y, 0, proj);
    }

    for (let i = 0; i < renderList.length; i++) {
      const item = renderList[i];
      if (item.kind === 'bldg') {
        this._drawSingleBuilding3D(ctx, item.m, item.sx, item.sy, proj, playerScr);
      } else {
        this._drawCar3D(ctx, item.car, proj, timeSec);
      }
    }
  }

  /**
   * Renders a solid, multi-layer 3D Car (Wheels + Lower Chassis + Tapered Greenhouse Cabin +
   * Windshield + Brake/Headlights + 3D Police Lightbar!) aligned identically to the 3D buildings!
   */
  _drawCar3D(ctx, car, proj, timeSec) {
    const L = CONFIG.CAR_LENGTH;
    const W = CONFIG.CAR_WIDTH;
    const cos = Math.cos(car.angle);
    const sin = Math.sin(car.angle);
    const isPolice = car.role === 'police';
    const braking = car.input.throttle < 0 || car.input.drift;

    // Helper: project a car-local point (lx forward, ly right, lz up) into screen coords!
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

    // Draw an extruded 3D prism whose 4 corners are in local car coords (bottom z0 -> top z1)
    const drawPrism = (cornersLocal, z0, z1, faceColors, topColor, strokeColor) => {
      const bot = cornersLocal.map(([lx, ly]) => pt(lx, ly, z0));
      const top = cornersLocal.map(([lx, ly]) => pt(lx, ly, z1));

      // Sort the 4 side faces back-to-front by average screen Y (painter's order!)
      const faces = [];
      for (let k = 0; k < 4; k++) {
        const nk = (k + 1) % 4;
        const avgY = (bot[k].y + bot[nk].y) * 0.5;
        faces.push({ k, nk, avgY });
      }
      faces.sort((a, b) => a.avgY - b.avgY);

      for (const f of faces) {
        drawQuad(bot[f.k], bot[f.nk], top[f.nk], top[f.k], faceColors[f.k], strokeColor, 0.8);
      }
      drawQuad(top[0], top[1], top[2], top[3], topColor, strokeColor, 0.85);
      return { bot, top };
    };

    // 1. Ground contact shadow
    const shOffX = 0.45;
    const shOffY = 0.55;
    const shCorners = [
      [L * 0.52 + shOffX, -W * 0.52 + shOffY],
      [L * 0.52 + shOffX, W * 0.52 + shOffY],
      [-L * 0.52 + shOffX, W * 0.52 + shOffY],
      [-L * 0.52 + shOffX, -W * 0.52 + shOffY],
    ].map(([lx, ly]) => pt(lx, ly, 0));
    drawQuad(shCorners[0], shCorners[1], shCorners[2], shCorners[3], 'rgba(0,0,0,0.48)');

    // 2. Headlight beams on asphalt (z = 0.05)
    const hl0 = pt(L * 0.5, -W * 0.36, 0.05);
    const hl1 = pt(L * 0.5, W * 0.36, 0.05);
    const hl2 = pt(L * 0.5 + 10.5, W * 1.6, 0.05);
    const hl3 = pt(L * 0.5 + 10.5, -W * 1.6, 0.05);
    drawQuad(hl0, hl1, hl2, hl3, 'rgba(254, 249, 195, 0.11)');

    // 3. 3D Wheels (4 dark blocks protruding subtly at wheel wells)
    const wheelOffsets = [
      [L * 0.3, -W * 0.48],
      [L * 0.3, W * 0.48],
      [-L * 0.32, -W * 0.48],
      [-L * 0.32, W * 0.48],
    ];
    for (const [wx, wy] of wheelOffsets) {
      const wPoly = [
        [wx + 0.42, wy - 0.16],
        [wx + 0.42, wy + 0.16],
        [wx - 0.42, wy + 0.16],
        [wx - 0.42, wy - 0.16],
      ];
      drawPrism(wPoly, 0.0, 0.52, ['#111827', '#090d14', '#111827', '#090d14'], '#1e293b', null);
    }

    // 4. Lower 3D Car Body Chassis (z = 0.25 -> 1.08)
    // Corners order: 0=FL, 1=FR, 2=RR, 3=RL
    // Faces: 0=Front(FL->FR), 1=Right(FR->RR), 2=Rear(RR->RL), 3=Left(RL->FL)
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

    // Police blue hood & trunk stripe OR racing center stripe on deck (z = 1.09)
    if (isPolice) {
      drawQuad(
        pt(L * 0.5, -W * 0.47, 1.09),
        pt(L * 0.5, W * 0.47, 1.09),
        pt(L * 0.22, W * 0.47, 1.09),
        pt(L * 0.22, -W * 0.47, 1.09),
        '#1d4ed8'
      );
      drawQuad(
        pt(-L * 0.26, -W * 0.47, 1.09),
        pt(-L * 0.26, W * 0.47, 1.09),
        pt(-L * 0.5, W * 0.47, 1.09),
        pt(-L * 0.5, -W * 0.47, 1.09),
        '#1d4ed8'
      );
    } else if (car.role !== 'traffic') {
      drawQuad(
        pt(L * 0.49, -W * 0.12, 1.09),
        pt(L * 0.49, W * 0.12, 1.09),
        pt(-L * 0.49, W * 0.12, 1.09),
        pt(-L * 0.49, -W * 0.12, 1.09),
        car.color.stripe
      );
    }

    // 3D Glowing Headlights (on front face) & Red Brake Lights (on rear face)!
    const hlColor = '#fef9c3';
    drawQuad(
      pt(L * 0.505, -W * 0.4, 0.55),
      pt(L * 0.505, -W * 0.16, 0.55),
      pt(L * 0.505, -W * 0.16, 0.85),
      pt(L * 0.505, -W * 0.4, 0.85),
      hlColor
    );
    drawQuad(
      pt(L * 0.505, W * 0.16, 0.55),
      pt(L * 0.505, W * 0.4, 0.55),
      pt(L * 0.505, W * 0.4, 0.85),
      pt(L * 0.505, W * 0.16, 0.85),
      hlColor
    );

    const tlColor = braking ? '#ff2d20' : '#991b1b';
    drawQuad(
      pt(-L * 0.505, -W * 0.42, 0.56),
      pt(-L * 0.505, -W * 0.16, 0.56),
      pt(-L * 0.505, -W * 0.16, 0.88),
      pt(-L * 0.505, -W * 0.42, 0.88),
      tlColor
    );
    drawQuad(
      pt(-L * 0.505, W * 0.16, 0.56),
      pt(-L * 0.505, W * 0.42, 0.56),
      pt(-L * 0.505, W * 0.42, 0.88),
      pt(-L * 0.505, W * 0.16, 0.88),
      tlColor
    );

    // 5. Tapered Upper 3D Cabin / Greenhouse (z = 1.08 -> 1.84)!
    // Sloped front windshield & rear glass look genuinely 3D!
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
      'rgba(125, 211, 252, 0.72)', // front windshield (bright sky reflection)
      'rgba(30, 41, 59, 0.88)',    // right side glass
      'rgba(51, 65, 85, 0.84)',    // rear window
      'rgba(30, 41, 59, 0.88)',    // left side glass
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

    // 3D Roof panel
    drawQuad(
      cabTop[0],
      cabTop[1],
      cabTop[2],
      cabTop[3],
      isPolice ? '#f8fafc' : bodyCol,
      'rgba(255,255,255,0.28)',
      0.9
    );

    // Racing stripe across roof
    if (!isPolice && car.role !== 'traffic') {
      drawQuad(
        pt(L * 0.08, -W * 0.1, 1.85),
        pt(L * 0.08, W * 0.1, 1.85),
        pt(-L * 0.22, W * 0.1, 1.85),
        pt(-L * 0.22, -W * 0.1, 1.85),
        car.color.stripe
      );
    }

    // 6. 3D Elevated Police Lightbar + Pulsing Siren Halo!
    if (isPolice) {
      const flashBlue = Math.sin(car.sirenClock) > 0;
      const barBase = [
        [0.05, -W * 0.28],
        [0.05, W * 0.28],
        [-0.25, W * 0.28],
        [-0.25, -W * 0.28],
      ];
      drawPrism(
        barBase,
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

    // Turbo neon aura around 3D car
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

    // Rival / POLIISI floating nameplate above 3D roof
    if (car.role === 'ai' || isPolice) {
      const labelPos = pt(0, 0, 2.7);
      ctx.save();
      ctx.font = '800 11px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(8, 12, 20, 0.85)';
      ctx.fillText(car.name, labelPos.x + 1, labelPos.y + 1);
      ctx.fillStyle = isPolice ? (car.sirenActive ? '#38bdf8' : '#cbd5e1') : '#f8fafc';
      ctx.fillText(car.name, labelPos.x, labelPos.y);
      ctx.restore();
    }
  }

  _drawSingleBuilding3D(ctx, m, sx, sy, proj, playerScr) {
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
    if (playerScr && sy > playerScr.y - 10 && sy < playerScr.y + 150 && Math.abs(sx - playerScr.x) < 110) {
      alpha = 0.34;
    }

    ctx.save();
    if (alpha < 1.0) ctx.globalAlpha = alpha;

    // Ground shadow
    const shOff = (1.8 + b.h * 0.85) * proj.zoom * 0.45;
    ctx.fillStyle = P.buildingShadow;
    ctx.beginPath();
    ctx.moveTo(basePts[0].x + shOff, basePts[0].y + shOff * proj.tiltY);
    for (let k = 1; k < n; k++) {
      ctx.lineTo(basePts[k].x + shOff, basePts[k].y + shOff * proj.tiltY);
    }
    ctx.closePath();
    ctx.fill();

    // 3D Walls
    for (let k = 0; k < n; k++) {
      const next = (k + 1) % n;
      const bA = basePts[k];
      const bB = basePts[next];
      const rA = roofPts[k];
      const rB = roofPts[next];

      const wdx = pts[next][0] - pts[k][0];
      const wdy = pts[next][1] - pts[k][1];
      const wlen = Math.hypot(wdx, wdy) || 1;
      const nx = -wdy / wlen;
      const ny = wdx / wlen;
      const sun = nx * -0.7 + ny * -0.7;

      ctx.fillStyle =
        sun > 0.25
          ? P.buildingWallLight
          : sun > -0.25
          ? P.buildingWallMid
          : P.buildingWallDark;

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

      // Glowing architectural windows in Takaviisto 3D
      if (isChase && b.h >= 2 && wlen > 4.5) {
        const scrEdgeLen = Math.hypot(bB.x - bA.x, bB.y - bA.y);
        if (scrEdgeLen > 18) {
          const floors = Math.min(5, b.h);
          ctx.strokeStyle =
            (m.idx + k) % 3 === 0
              ? 'rgba(254, 240, 138, 0.36)'
              : 'rgba(186, 230, 253, 0.28)';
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

    // Elevated 3D Roof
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

    const r = Math.max(6.5, Math.min(13, proj.zoom * 1.15));

    for (let i = 0; i < signs.length; i++) {
      const s = signs[i];
      const base = this._worldToScreen(s.x, s.y, 0, proj);
      if (base.x < -30 || base.x > this.viewW + 30 || base.y < -30 || base.y > this.viewH + 30) {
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

  _drawTrackOverlay(ctx, track, playerCar, timeSec) {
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

    // Checkered Start / Finish Line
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

    if (playerCar && !playerCar.finished) {
      const cp = track.checkpoints[playerCar.nextCheckpoint];
      if (cp) {
        ctx.save();
        ctx.translate(cp.x, cp.y);
        ctx.strokeStyle = 'rgba(255, 214, 10, 0.55)';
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
   * DYNAMIC ROTATING GPS RADAR MINIMAP!
   * Normal & Large: Player car stays fixed dead-center pointing STRAIGHT UP while the
   * entire Joensuu city rotates smoothly around you, with an orbiting North (N) compass marker!
   * Full (XL): Panoramic North-Up overview of all loaded Joensuu districts.
   */
  renderMinimap(world, track, cars, playerCar, mapSizeMode = 'normal', timeSec = 0) {
    const ctx = this.miniCtx;
    const cw = this.minimapCanvas.width;
    const ch = this.minimapCanvas.height;

    ctx.fillStyle = '#0b1018';
    ctx.fillRect(0, 0, cw, ch);

    const isFull = mapSizeMode === 'full';
    const rotateMap = !isFull && !!playerCar;

    let centerX = playerCar ? playerCar.x : 0;
    let centerY = playerCar ? playerCar.y : 0;
    let span = mapSizeMode === 'normal' ? 1050 : mapSizeMode === 'large' ? 1950 : 7200;

    if (isFull) {
      centerX = playerCar ? playerCar.x * 0.35 - 700 : -700;
      centerY = playerCar ? playerCar.y * 0.35 - 1100 : -1100;
    }

    const scale = cw / span;
    const mapRot = rotateMap ? -(this.mapAngle + Math.PI * 0.5) : 0;

    ctx.save();
    ctx.translate(cw * 0.5, ch * 0.5);
    if (mapRot !== 0) ctx.rotate(mapRot);
    ctx.scale(scale, scale);
    ctx.translate(-centerX, -centerY);

    // Extra diagonal margin when rotated so corners are always filled!
    const half = span * 0.78;
    const minX = centerX - half;
    const maxX = centerX + half;
    const minY = centerY - half;
    const maxY = centerY + half;

    // 1. Water
    ctx.fillStyle = '#143c5c';
    for (let i = 0; i < world.waters.length; i++) {
      const wt = world.waters[i];
      if (!world._polyNearBox(wt.outer, minX, minY, maxX, maxY)) continue;
      world._tracePolyWithHoles(ctx, wt.outer, wt.inners);
      ctx.fill('evenodd');
    }

    // 2. Parks
    ctx.fillStyle = '#193a2b';
    for (let i = 0; i < world.parks.length; i++) {
      const pk = world.parks[i];
      if (!world._polyNearBox(pk.outer, minX, minY, maxX, maxY)) continue;
      world._tracePolyWithHoles(ctx, pk.outer, pk.inners);
      ctx.fill('evenodd');
    }

    // 3. Roads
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

    // 4. Active Race Track
    if (track && track.points.length) {
      ctx.beginPath();
      ctx.moveTo(track.points[0].x, track.points[0].y);
      for (let i = 1; i < track.points.length; i++) ctx.lineTo(track.points[i].x, track.points[i].y);
      ctx.closePath();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = roadLw * 2.2;
      ctx.stroke();
    }

    // 5. District & Landmark labels (counter-rotated so text is ALWAYS horizontal & readable!)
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

    // 6. Traffic, AI Rivals & Flashing POLIISI dots
    const flashBlue = Math.sin(timeSec * 14) > 0;
    const dotR = Math.max(12, span * 0.013);
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (c === playerCar) continue;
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

    // In Full (North-Up) mode draw player arrow in world space
    if (isFull && playerCar) {
      const arrow = Math.max(24, span * 0.026);
      ctx.save();
      ctx.translate(playerCar.x, playerCar.y);
      ctx.rotate(playerCar.angle);
      ctx.fillStyle = '#ffd60a';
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
    }

    ctx.restore();

    // In Rotating GPS mode: fixed gold player arrow DEAD CENTER pointing STRAIGHT UP + Orbiting "N" compass!
    if (rotateMap) {
      const cx = cw * 0.5;
      const cy = ch * 0.5;
      const sz = cw * 0.055;

      // Subtle forward radar cone
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = 'rgba(255, 214, 10, 0.1)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, cw * 0.24, -Math.PI * 0.68, -Math.PI * 0.32);
      ctx.closePath();
      ctx.fill();

      // Player fixed upward gold chevron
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

      // Orbiting North (N) compass badge on the minimap rim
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
