/**
 * Interactive Visual Garage Showroom Canvas!
 * Renders your Mini Cooper on a gleaming workshop turntable — every single upgrade
 * (Engine, Drift Tires, Nitro/Turbo, Weapons & Armor) visibly bolts real parts onto the car
 * with welding sparks, suspension bounce, and glowing install banners!
 */

export class GarageShowroom {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.sparks = [];
    this.bounce = 0;
    this.bannerText = '';
    this.bannerTimer = 0;
    this.animTime = 0;
  }

  triggerInstallEffect(partId, label) {
    this.bounce = 1.0;
    this.bannerText = label || 'OSA ASENNETTU!';
    this.bannerTimer = 2.1;

    // Spawn welding sparks right around the upgraded zone of the Mini Cooper!
    const anchors = {
      engine: [0.68, 0.48],  // hood / supercharger
      tires: [0.36, 0.72],   // wheels
      turbo: [0.22, 0.44],   // rear wing & exhaust
      armor: [0.80, 0.62],   // front bullbar & roof rack
    };
    const [ax, ay] = anchors[partId] || [0.5, 0.55];
    const w = this.canvas ? this.canvas.width : 580;
    const h = this.canvas ? this.canvas.height : 210;

    for (let i = 0; i < 36; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * 190;
      this.sparks.push({
        x: w * ax + (Math.random() - 0.5) * 34,
        y: h * ay + (Math.random() - 0.5) * 24,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 45,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.4,
        col: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#fde047' : '#fb923c',
      });
    }
  }

  render(dt, color, levels, tuning = null) {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.animTime += dt;

    if (this.bounce > 0) this.bounce = Math.max(0, this.bounce - dt * 3.4);
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);

    const eng = Math.min(5, Math.ceil((levels.engine || 0) / 2));
    const tir = Math.min(5, Math.ceil((levels.tires || 0) / 2));
    const trb = Math.min(5, Math.ceil((levels.turbo || 0) / 2));
    const arm = Math.min(5, Math.ceil((levels.armor || 0) / 2));
    const stripeStyle = tuning?.stripe || 'none';
    const customRim = tuning?.rim || null;

    ctx.clearRect(0, 0, w, h);

    // 1. Dark atmospheric Joensuu Workshop background + twin overhead spotlights!
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a101d');
    bg.addColorStop(0.62, '#131d31');
    bg.addColorStop(1, '#090d16');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle workshop wall panel lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 40; x < w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h * 0.68);
      ctx.stroke();
    }

    // Glowing overhead showroom spotlight cone
    const spot = ctx.createRadialGradient(w * 0.5, 10, 12, w * 0.5, h * 0.65, w * 0.52);
    spot.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
    spot.addColorStop(0.55, 'rgba(250, 204, 21, 0.06)');
    spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, w, h);

    // 2. Gleaming rotating Turntable Pedestal
    const cx = w * 0.5;
    const floorY = h * 0.78;
    const pedRx = w * 0.38;
    const pedRy = 26;

    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, floorY + 6, pedRx, pedRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Animated neon rim sweep around turntable
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([18, 22]);
    ctx.lineDashOffset = -this.animTime * 28;
    ctx.beginPath();
    ctx.ellipse(cx, floorY + 2, pedRx * 0.88, pedRy * 0.78, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Car anchor & subtle engine idle vibration + install suspension bounce!
    const idleVib = Math.sin(this.animTime * (14 + eng * 5)) * (0.45 + eng * 0.28);
    const bounceY = Math.sin(this.bounce * Math.PI * 3) * this.bounce * 8;
    const carY = floorY - 34 + idleVib - bounceY;
    const carX = cx + 6;
    const bodyCol = color?.body || '#ef4444';
    const darkCol = color?.dark || '#991b1b';
    const roofCol = color?.roof || '#f8fafc';
    const stripeCol = color?.stripe || '#ffffff';

    // Ground contact shadow under Mini Cooper
    ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
    ctx.beginPath();
    ctx.ellipse(carX, floorY + 4, 152, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(carX, carY);

    // =========================================================================
    // A. NITRO / TURBO EXHAUST FLAMES & REAR WING (Lv 1 -> 5)
    // =========================================================================
    // Exhaust pipes at rear left (-136, 22)
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-146, 17, 16, 7);
    if (trb >= 1) {
      // Sport dual chrome exhaust tips
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-152, 14, 20, 6);
      ctx.fillRect(-152, 22, 20, 6);
    }
    if (trb >= 2) {
      // Animated exhaust flame crackle (orange Lv2-4, electric blue NOS flame Lv5!)
      const flLen = (18 + trb * 9) + Math.sin(this.animTime * 32) * 8;
      const g = ctx.createLinearGradient(-152, 20, -152 - flLen, 20);
      if (trb >= 5) {
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.35, '#38bdf8');
        g.addColorStop(1, 'rgba(99, 102, 241, 0)');
      } else {
        g.addColorStop(0, '#fef08a');
        g.addColorStop(0.45, '#f97316');
        g.addColorStop(1, 'rgba(239, 68, 68, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-152, 15);
      ctx.lineTo(-152 - flLen, 21);
      ctx.lineTo(-152, 27);
      ctx.closePath();
      ctx.fill();
    }

    // Rear Roof Spoiler / Carbon GT Wing!
    if (trb === 1 || trb === 2) {
      // Sleek Cooper S roof lip spoiler
      ctx.fillStyle = darkCol;
      ctx.beginPath();
      ctx.moveTo(-116, -54);
      ctx.lineTo(-136, -60);
      ctx.lineTo(-132, -50);
      ctx.lineTo(-112, -46);
      ctx.closePath();
      ctx.fill();
    } else if (trb >= 3) {
      // Tall Carbon-Fiber GT Racing Wing (even bigger Time-Attack dual-plane at Lv4-5!)
      const wingH = trb >= 4 ? -86 : -74;
      const wingBack = trb >= 4 ? -156 : -144;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-118, -46);
      ctx.lineTo(wingBack + 16, wingH + 4);
      ctx.moveTo(-108, -46);
      ctx.lineTo(wingBack + 26, wingH + 4);
      ctx.stroke();

      // Main wing blade
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = trb >= 5 ? '#38bdf8' : '#ef4444';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(wingBack - 8, wingH - 3);
      ctx.lineTo(wingBack + 38, wingH + 4);
      ctx.lineTo(wingBack + 34, wingH + 11);
      ctx.lineTo(wingBack - 10, wingH + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Endplate
      ctx.fillStyle = trb >= 5 ? '#0284c7' : '#dc2626';
      ctx.fillRect(wingBack - 12, wingH - 8, 8, 22);
    }

    // =========================================================================
    // B. ICONIC MINI COOPER CHASSIS (Side Profile facing RIGHT ->)
    // =========================================================================
    // Lower bulldog hatchback body
    ctx.fillStyle = bodyCol;
    ctx.strokeStyle = '#090d14';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-134, 24);
    ctx.lineTo(-138, -10);
    ctx.quadraticCurveTo(-136, -24, -124, -26);
    ctx.lineTo(74, -24);
    ctx.quadraticCurveTo(126, -22, 138, -2);
    ctx.lineTo(140, 22);
    ctx.quadraticCurveTo(136, 30, 124, 30);
    ctx.lineTo(-124, 30);
    ctx.quadraticCurveTo(-134, 29, -134, 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lower shading band & chrome beltline
    ctx.fillStyle = darkCol;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(-132, 8, 268, 20);
    ctx.globalAlpha = 1;

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-126, -16);
    ctx.lineTo(128, -14);
    ctx.stroke();

    // Custom Racing Stripes & Hot-Rod Flames on body/hood!
    if (stripeStyle === 'twin') {
      ctx.fillStyle = stripeCol;
      ctx.globalAlpha = 0.9;
      ctx.fillRect(70, -23, 54, 6);
      ctx.globalAlpha = 1;
    } else if (stripeStyle === 'center') {
      ctx.fillStyle = stripeCol;
      ctx.fillRect(-128, -4, 256, 8);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-128, -5, 256, 1.5);
      ctx.fillRect(-128, 4, 256, 1.5);
    } else if (stripeStyle === 'flames') {
      const flGrad = ctx.createLinearGradient(132, 0, -24, 0);
      flGrad.addColorStop(0, '#fef08a');
      flGrad.addColorStop(0.45, '#f97316');
      flGrad.addColorStop(1, '#dc2626');
      ctx.fillStyle = flGrad;
      ctx.beginPath();
      ctx.moveTo(132, -8);
      ctx.quadraticCurveTo(84, -18, 46, -12);
      ctx.quadraticCurveTo(64, -4, 18, -2);
      ctx.quadraticCurveTo(44, 6, -14, 10);
      ctx.quadraticCurveTo(54, 14, 132, 12);
      ctx.closePath();
      ctx.fill();
    }

    // Upright Mini Greenhouse + Contrast Floating White/Black Flat Roof!
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(-120, -24);
    ctx.lineTo(-106, -58);
    ctx.lineTo(36, -58);
    ctx.lineTo(66, -24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Side windows (light blue-tinted glass)
    ctx.fillStyle = 'rgba(125, 211, 252, 0.34)';
    ctx.beginPath();
    ctx.moveTo(-102, -52);
    ctx.lineTo(-42, -52);
    ctx.lineTo(-42, -27);
    ctx.lineTo(-110, -27);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-34, -52);
    ctx.lineTo(30, -52);
    ctx.lineTo(54, -27);
    ctx.lineTo(-34, -27);
    ctx.closePath();
    ctx.fill();

    // Visible glowing blue NOS bottle inside rear window at Turbo Lv 5!
    if (trb >= 5) {
      ctx.fillStyle = '#0ea5e9';
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-84, -46, 12, 18, 4) : ctx.rect(-84, -46, 12, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-81, -49, 6, 4);
    }

    // Flat Floating Mini Roof (solid OR classic Checkered Flag Roof!)
    ctx.fillStyle = roofCol;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-114, -64, 156, 9, 4) : ctx.rect(-114, -64, 156, 9);
    ctx.fill();
    if (stripeStyle === 'checkered') {
      for (let x = -110; x < 36; x += 14) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x, -64, 7, 4.5);
        ctx.fillRect(x + 7, -59.5, 7, 4.5);
      }
    }
    ctx.stroke();

    // Round Chrome Headlight + Oval Tail Light
    ctx.fillStyle = '#fef9c3';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(134, -6, 8, 10, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-139, -14, 9, 18, 3) : ctx.rect(-139, -14, 9, 18);
    ctx.fill();
    ctx.stroke();

    // =========================================================================
    // C. ENGINE VISUAL PARTS ON THE HOOD & GRILLE (Lv 1 -> 5)
    // =========================================================================
    if (eng >= 1 && eng <= 2) {
      // Cooper S hood scoop!
      ctx.fillStyle = eng === 2 ? '#e2e8f0' : darkCol;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(82, -24);
      ctx.lineTo(116, -24);
      ctx.lineTo(118, -32);
      ctx.lineTo(94, -30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (eng >= 3) {
      // Exposed Chrome Supercharger / Twin-Turbo Blower rising out of the Mini hood!!
      const blowerH = eng >= 5 ? -52 : eng === 4 ? -45 : -39;
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.8;
      ctx.fillRect(82, blowerH, 34, -24 - blowerH);
      ctx.strokeRect(82, blowerH, 34, -24 - blowerH);

      // Red/Cyan intake butterfly scoop on top!
      ctx.fillStyle = eng >= 5 ? '#ef4444' : '#dc2626';
      ctx.beginPath();
      ctx.moveTo(78, blowerH);
      ctx.lineTo(124, blowerH - 4);
      ctx.lineTo(122, blowerH + 8);
      ctx.lineTo(78, blowerH + 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Chrome air intake mouth
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(116, blowerH - 2, 7, 8);

      // Glowing blue front-mount Intercooler behind grille at Lv 4-5!
      if (eng >= 4) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(130, 10, 10, 14);
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 1;
        for (let gy = 13; gy <= 22; gy += 3) {
          ctx.beginPath();
          ctx.moveTo(130, gy);
          ctx.lineTo(140, gy);
          ctx.stroke();
        }
      }
    }

    // =========================================================================
    // D. WEAPONS & ARMOR VISUAL PARTS (Bullbar, Rally Lights, Side Armor, Missile Pod!)
    // =========================================================================
    if (arm >= 1) {
      // Classic Mini Monte Carlo yellow Rally Fog Lights on front grille!
      const lightCount = arm >= 4 ? 2 : 1;
      for (let li = 0; li < lightCount; li++) {
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(143, 6 - li * 12, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    if (arm >= 2) {
      // Heavy Steel Front Bullbar (Karjarauta)!
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = arm >= 5 ? 5 : 3.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(136, 28);
      ctx.lineTo(152, 24);
      ctx.lineTo(150, -10);
      ctx.lineTo(136, -12);
      ctx.stroke();
    }
    if (arm >= 3) {
      // Reinforced Armored Steel Side Skirt Plate with rivets!
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-62, 18, 128, 12);
      ctx.strokeRect(-62, 18, 128, 12);
      ctx.fillStyle = '#e2e8f0';
      for (let rx = -52; rx <= 56; rx += 18) {
        ctx.beginPath();
        ctx.arc(rx, 24, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (arm >= 4) {
      // Roof Rack + Twin Homing Missile Launcher Pod at Lv 5!
      ctx.fillStyle = '#334155';
      ctx.fillRect(-52, -72, 66, 7);
      if (arm >= 5) {
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-44, -84, 52, 14);
        ctx.strokeRect(-44, -84, 52, 14);
        // Red warhead tips peeking out!
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(8, -82);
        ctx.lineTo(18, -77);
        ctx.lineTo(8, -72);
        ctx.closePath();
        ctx.fill();
      }
    }

    // =========================================================================
    // E. DRIFT TIRES, WIDE FENDER FLARES & RIMS (Lv 0 -> 5)
    // =========================================================================
    const wheelXs = [-88, 90];
    const tireR = 26 + tir * 1.4;
    const rimR = 14 + tir * 1.2;

    for (const wx of wheelXs) {
      // Widebody carbon fender flare arches at Tires Lv 4-5!
      if (tir >= 4) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = tir === 5 ? 9 : 6;
        ctx.beginPath();
        ctx.arc(wx, 26, tireR + 5, Math.PI * 1.05, Math.PI * 1.95);
        ctx.stroke();
      }

      // Tire rubber
      ctx.fillStyle = '#090d14';
      ctx.beginPath();
      ctx.arc(wx, 26, tireR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.stroke();

      // White "SLICK PRO" drift sidewall lettering at Tires Lv 5!
      if (tir >= 5) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.arc(wx, 26, tireR - 4.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Red Brembo brake caliper peeking behind spokes at Tires Lv 3+!
      if (tir >= 3) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(wx - 7, 22, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rim color & spokes: uses player's tuned custom rim if selected, or evolves with Tires Lv!
      const rimCol =
        customRim && customRim.id !== 'stock'
          ? customRim.color
          : tir >= 3
          ? '#facc15'
          : tir >= 1
          ? '#e2e8f0'
          : '#64748b';
      ctx.fillStyle = customRim?.id === 'black' ? '#090d14' : '#1e293b';
      ctx.beginPath();
      ctx.arc(wx, 26, rimR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rimCol;
      ctx.lineWidth = tir >= 4 || customRim?.id === 'chrome' ? 3.8 : 2.6;
      ctx.stroke();

      // Rotating spokes
      const spokes =
        customRim && customRim.id !== 'stock'
          ? customRim.spokes
          : tir === 0
          ? 4
          : tir <= 2
          ? 5
          : 6;
      const rot = this.animTime * (1.2 + eng * 0.45);
      ctx.strokeStyle = rimCol;
      ctx.lineWidth = tir >= 3 ? 2.8 : 2.2;
      for (let s = 0; s < spokes; s++) {
        const a = rot + (s / spokes) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(wx, 26);
        ctx.lineTo(wx + Math.cos(a) * (rimR - 1), 26 + Math.sin(a) * (rimR - 1));
        ctx.stroke();
      }

      // Center hub cap
      ctx.fillStyle = tir >= 3 ? '#dc2626' : '#f8fafc';
      ctx.beginPath();
      ctx.arc(wx, 26, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // 3. Welding Sparks Burst on Upgrade Install!
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.sparks.splice(i, 1);
        continue;
      }
      sp.vy += 320 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      const alpha = 1 - sp.life / sp.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = sp.col;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Overall Tuning Stage Badge (top-left of showroom)
    const totalLv = eng + tir + trb + arm;
    const stageName =
      totalLv === 0
        ? 'VAKIO HATCH'
        : totalLv < 5
        ? 'KATUVIRITETTY'
        : totalLv < 10
        ? 'SPORT HATCH S'
        : totalLv < 16
        ? 'JOENSUU RALLY SPEC'
        : '🔥 PRO RALLY MONSTER';

    ctx.save();
    ctx.font = '900 11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(10, 10, 160, 22);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(10, 10, 160, 22);
    ctx.fillStyle = '#fde047';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`★ ${stageName} (${totalLv}/20)`, 18, 21);
    ctx.restore();

    // 5. Flashing "OSA ASENNETTU!" banner right after buying an upgrade!
    if (this.bannerTimer > 0 && this.bannerText) {
      const alpha = Math.min(1, this.bannerTimer * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 13px -apple-system, BlinkMacSystemFont, sans-serif';
      const tw = ctx.measureText(this.bannerText).width + 24;
      const bx = w * 0.5 - tw * 0.5;
      const by = 12;
      ctx.fillStyle = 'rgba(16, 185, 129, 0.92)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(bx, by, tw, 24, 12) : ctx.rect(bx, by, tw, 24);
      ctx.fill();
      ctx.fillStyle = '#052e16';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.bannerText, w * 0.5, by + 12.5);
      ctx.restore();
    }
  }
}
