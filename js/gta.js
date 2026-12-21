import { CONFIG } from './config.js';

/**
 * GTA Joensuu Open-World System ("GTA-elementit 1–5"):
 *  1. Pay 'n' Spray & ABC/Huolto Repair Bays (clears Police Wanted Stars + 100% HP + fresh respray!)
 *  2. Timed Joensuu Taxi / Delivery Gigs (pick up -> race clock to Joensuu landmarks for tips!)
 *  3. Police Roadblocks & Spike Strips at 3★–5★ Wanted Levels (punctures tires if driven over!)
 *  4. 12 Unique 3D Stunt Jumps across Joensuu with cinematic slow-mo & air-distance bonuses!
 *  5. Vehicle Damage tracking (integrated with Car HP, hood smoke & tow-to-repair on breakdown!)
 */

const STUNT_SAVE_KEY = 'slick_joensuu_stunts_v1';

export const REPAIR_STATIONS = [
  { id: 'pns_keskusta', name: 'Keskustan Maalaamo', kind: 'pns', x: 75, y: -135, radius: 15, repairCost: 40, sprayCost: 100 },
  { id: 'pns_pilkko', name: 'Pilkon Maalaamo', kind: 'pns', x: -2810, y: -2960, radius: 16, repairCost: 40, sprayCost: 100 },
  { id: 'rep_mehtimaki', name: 'Mehtimäen Huolto', kind: 'repair', x: -1085, y: 115, radius: 15, repairCost: 35, sprayCost: 0 },
  { id: 'rep_abc_marjala', name: 'Marjalan Asema', kind: 'repair', x: -4760, y: -3845, radius: 18, repairCost: 35, sprayCost: 0 },
  { id: 'rep_airport', name: 'Lentoaseman Huolto', kind: 'repair', x: -7610, y: -6415, radius: 18, repairCost: 35, sprayCost: 0 },
];

export const STUNT_RAMPS = [
  { id: 'r_tori', name: 'Rantakadun loikka', x: 68, y: 25, angle: 0.35 },
  { id: 'r_kaupungintalo', name: 'Kaupungintalon ranta', x: 155, y: 92, angle: -0.4 },
  { id: 'r_ilosaari', name: 'Ilosaaren Laguuni', x: 318, y: 235, angle: -0.2 },
  { id: 'r_rautatie', name: 'Rautatieaseman hyppy', x: 605, y: 145, angle: -0.35 },
  { id: 'r_penttila', name: 'Penttilänrannan loikka', x: 175, y: 765, angle: 2.7 },
  { id: 'r_mehtimaki', name: 'Jäähallin suora', x: -1115, y: 115, angle: -0.25 },
  { id: 'r_tiedepuisto', name: 'Tiedepuiston ramppi', x: -965, y: 310, angle: 1.35 },
  { id: 'r_pilkko', name: 'Pilkon Ostoskeskuksen hyppy', x: -2935, y: -3015, angle: -0.34 },
  { id: 'r_noljakka', name: 'Noljakan vauhtiloikka', x: -2840, y: -1780, angle: -0.6 },
  { id: 'r_marjala', name: 'Marjalan kanavahyppy', x: -5010, y: -3425, angle: -0.4 },
  { id: 'r_abc', name: 'Marjalan Aseman ramppi', x: -4795, y: -3835, angle: 0.3 },
  { id: 'r_airport', name: 'EFJO Kiitotie-jättiloikka', x: -7470, y: -6675, angle: 0.356 },
];

const GIG_DESTINATIONS = [
  { name: 'Joensuun Tori', x: -10, y: -25 },
  { name: 'Kaupungintalo', x: 95, y: 80 },
  { name: 'Mehtimäen Jäähalli', x: -1105, y: 115 },
  { name: 'Joensuun Tiedepuisto', x: -975, y: 315 },
  { name: 'Joensuun Rautatieasema', x: 585, y: 135 },
  { name: 'Ilosaari • Paviljonki', x: 320, y: 135 },
  { name: 'Pilkon Ostoskeskus', x: -2935, y: -3015 },
  { name: 'Marjalan Asema', x: -4770, y: -3840 },
  { name: 'Rantakylä', x: 2760, y: -2110 },
  { name: 'Niinivaara', x: 1580, y: 550 },
  { name: 'Joensuun Lentoasema (EFJO)', x: -7680, y: -6345 },
];

export class GTASystem {
  constructor() {
    this.minimapStations = REPAIR_STATIONS;
    this.completedStunts = new Set();
    this._loadStunts();

    // Active Taxi/Delivery Gig
    this.gigPickup = null;      // { x, y, label }
    this.activeGig = null;      // { destName, x, y, timer, maxTime, baseReward }
    this.gigCooldown = 3.0;
    this.gigsCompleted = 0;

    // Active Police Roadblocks & Spike Strips (3★–5★)
    this.roadblocks = [];       // [{ x, y, angle, len, spawnedAt, hit }]
    this.roadblockCooldown = 4.0;

    // Station cooldowns & Jump Slow-mo
    this.stationCooldown = 0;
    this.rampCooldown = 0;
    this.slowMoTimer = 0;
    this.activeJumpRamp = null;
    this.jumpStartPos = null;
    this._ridingRampId = null;
    this._rampBumpToastCd = 0;
    this.towTimer = 0;
  }

  _loadStunts() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(STUNT_SAVE_KEY);
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) arr.forEach((id) => this.completedStunts.add(id));
    } catch {}
  }

  _saveStunts() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(STUNT_SAVE_KEY, JSON.stringify([...this.completedStunts]));
    } catch {}
  }

  resetSession() {
    this.gigPickup = null;
    this.activeGig = null;
    this.gigCooldown = 12.0;
    this.roadblocks = [];
    this.roadblockCooldown = 4.0;
    this.stationCooldown = 0;
    this.rampCooldown = 0;
    this.slowMoTimer = 0;
    this.activeJumpRamp = null;
    this.jumpStartPos = null;
    this._ridingRampId = null;
    this._rampBumpToastCd = 0;
    this.towTimer = 0;
  }

  getTimeScale() {
    return this.slowMoTimer > 0 ? 0.56 : 1.0;
  }

  getNearestRepairStation(x, y) {
    let best = REPAIR_STATIONS[0];
    let bestD = Infinity;
    for (const s of REPAIR_STATIONS) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  update(
    dt,
    playerCar,
    world,
    police,
    garage,
    particles,
    sound,
    onEvent,
    onCoinReward,
    onRespray,
    busyWithOtherEvent = false
  ) {
    if (!playerCar) return;

    if (this.stationCooldown > 0) this.stationCooldown -= dt;
    if (this.rampCooldown > 0) this.rampCooldown -= dt;
    if (this._rampBumpToastCd > 0) this._rampBumpToastCd -= dt;
    if (this.slowMoTimer > 0) this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);

    // -------------------------------------------------------------------------
    // 1. BREAKDOWN & AUTO-TOW TO NEAREST REPAIR STATION (HP <= 0)
    // -------------------------------------------------------------------------
    if (playerCar.hp <= 0) {
      playerCar.vx *= Math.max(0, 1 - 5 * dt);
      playerCar.vy *= Math.max(0, 1 - 5 * dt);
      if (this.towTimer <= 0) {
        this.towTimer = 2.0;
        particles.spawnExplosion(playerCar.x, playerCar.y);
        sound.playExplosion();
        onEvent?.('💥 AUTO HAJOSI! Hinataan lähimpään huoltoon (-35 €)...', 0.65);
      } else {
        this.towTimer -= dt;
        if (this.towTimer <= 0) {
          const st = this.getNearestRepairStation(playerCar.x, playerCar.y);
          const sp = world.getNearestRoadSpawn(st.x, st.y);
          playerCar.x = sp.x;
          playerCar.y = sp.y;
          playerCar.angle = sp.angle;
          playerCar.vx = 0;
          playerCar.vy = 0;
          playerCar.hp = playerCar.maxHp;
          playerCar.flatTireTimer = 0;
          if (garage.coins >= 35) {
            garage.spendCoins ? garage.spendCoins(35, `Hinaus: ${st.name}`) : ((garage.coins -= 35), garage._save());
          }
          this.stationCooldown = 5.0;
          sound.playUpgrade();
          onEvent?.(`🔧 Auto korjattu pisteellä: ${st.name}!`, 0);
        }
      }
      return;
    }

    // Engine smoke & sparks when damaged!
    if (!playerCar.hazardState && playerCar.hp < 50) {
      const rate = playerCar.hp < 22 ? 14 : 6;
      if (Math.random() < rate * dt) {
        const fx = playerCar.x + Math.cos(playerCar.angle) * (CONFIG.CAR_LENGTH * 0.36);
        const fy = playerCar.y + Math.sin(playerCar.angle) * (CONFIG.CAR_LENGTH * 0.36);
        particles.spawnSmoke(
          fx,
          fy,
          -playerCar.vx * 0.12,
          -playerCar.vy * 0.12,
          playerCar.hp < 22 ? 1.1 : 0.75,
          playerCar.hp < 22 ? 'rgba(30, 41, 59, 0.78)' : 'rgba(203, 213, 225, 0.55)'
        );
        if (playerCar.hp < 22 && Math.random() < 0.35) {
          particles.spawnSparks(fx, fy, 3);
        }
      }
    }

    // -------------------------------------------------------------------------
    // 2. PAY 'N' SPRAY & REPAIR BAYS
    // -------------------------------------------------------------------------
    if (this.stationCooldown <= 0 && !playerCar.hazardState && playerCar.jumpZ <= 0.2) {
      for (const st of REPAIR_STATIONS) {
        const d = Math.hypot(playerCar.x - st.x, playerCar.y - st.y);
        if (d < st.radius) {
          const isWanted = st.kind === 'pns' && police.wantedLevel > 0;
          const needsRepair = playerCar.hp < playerCar.maxHp - 1 || playerCar.flatTireTimer > 0;
          if (!isWanted && !needsRepair) continue;

          const cost = isWanted ? st.sprayCost : st.repairCost;
          if (garage.coins < cost && playerCar.hp > 25 && !isWanted) {
            this.stationCooldown = 4.0;
            onEvent?.(`🔧 ${st.name}: tarvitset ${cost} € korjaukseen!`);
            break;
          }

          if (garage.coins >= cost) {
            const label = isWanted ? `🎨 ${st.name} (poliisit karistettu)` : `🔧 Korjaus: ${st.name}`;
            garage.spendCoins ? garage.spendCoins(cost, label) : ((garage.coins -= cost), garage._save());
          }

          playerCar.hp = playerCar.maxHp;
          playerCar.flatTireTimer = 0;
          this.stationCooldown = 7.0;

          // Billowing Pay 'n' Spray paint cloud!
          for (let k = 0; k < 14; k++) {
            particles.spawnSmoke(
              playerCar.x + (Math.random() - 0.5) * 4,
              playerCar.y + (Math.random() - 0.5) * 4,
              (Math.random() - 0.5) * 6,
              (Math.random() - 0.5) * 6,
              1.6,
              isWanted ? 'rgba(56, 189, 248, 0.72)' : 'rgba(74, 222, 128, 0.65)'
            );
          }

          if (isWanted) {
            police.wantedLevel = 0;
            police.heatScore = 0;
            police.bustedProgress = 0;
            police.isEscaping = false;
            for (const pc of police.policeCars) pc.sirenActive = false;
            this.roadblocks = [];
            onRespray?.();
            sound.playUpgrade();
            onEvent?.(`🎨 MAALAAMO! 100% kunto & poliisit karistettu (-${cost} €)!`, 0.25);
          } else {
            sound.playUpgrade();
            onEvent?.(`🔧 ${st.name}: Auto korjattu 100% kuntoon (-${cost} €)!`, 0.15);
          }
          break;
        }
      }
    }

    // -------------------------------------------------------------------------
    // 3. STUNT JUMPS (12 HYPPYRAMPPIA YMPÄRI JOENSUUTA!)
    // -------------------------------------------------------------------------
    if (this.activeJumpRamp && playerCar.jumpZ <= 0.05 && playerCar.jumpVz <= 0) {
      // Just landed from a stunt jump!
      const distM = Math.round(Math.hypot(playerCar.x - this.jumpStartPos.x, playerCar.y - this.jumpStartPos.y));
      const ramp = this.activeJumpRamp;
      this.activeJumpRamp = null;
      this.jumpStartPos = null;
      particles.spawnSparks(playerCar.x, playerCar.y, 10);
      sound.playCollision(0.45);

      if (distM >= 22) {
        const isFirst = !this.completedStunts.has(ramp.id);
        if (isFirst) {
          this.completedStunts.add(ramp.id);
          this._saveStunts();
          const reward = 125 + Math.min(75, Math.round((distM - 22) * 1.2));
          onCoinReward?.(reward, playerCar.x, playerCar.y, `🚀 STUNT ${distM}m +${reward} €`);
          sound.playLapFanfare(true);
          onEvent?.(
            `🚀 UNIQUE STUNT JUMP! ${ramp.name}: ${distM} m (+${reward} €) • ${this.completedStunts.size}/${STUNT_RAMPS.length}`,
            0.35
          );
        } else {
          const reward = Math.min(45, Math.max(12, Math.round(distM * 0.55)));
          onCoinReward?.(reward, playerCar.x, playerCar.y, `🚀 LOIKKA ${distM}m +${reward} €`);
          sound.playCashRegister();
          onEvent?.(`🚀 HYPPY! ${distM} metriä (+${reward} €)!`, 0.2);
        }
      }
    }

    // Directional Stunt Ramp physics:
    // - Approach UP the slope (front entry, along ramp.angle) -> smooth climb & 3D launch!
    // - Approach from BACK (high vertical wall) or SOLID SIDES -> solid metal crash + bounce + damage!
    if (!playerCar.hazardState) {
      const RAMP_LEN = 13.0;
      const halfL = RAMP_LEN * 0.5;
      const hw = 3.9;
      const carR = CONFIG.CAR_RADIUS;
      let stillOnRamp = false;

      for (const ramp of STUNT_RAMPS) {
        const dx = playerCar.x - ramp.x;
        const dy = playerCar.y - ramp.y;
        if (Math.abs(dx) > 16 || Math.abs(dy) > 16) continue;

        const c = Math.cos(ramp.angle);
        const s = Math.sin(ramp.angle);
        const lx = dx * c + dy * s;
        const ly = -dx * s + dy * c;

        if (lx < -halfL - carR || lx > halfL + carR || Math.abs(ly) > hw + carR) continue;

        const vLocalX = playerCar.vx * c + playerCar.vy * s;
        const headingDot = Math.cos(playerCar.angle) * c + Math.sin(playerCar.angle) * s;
        const isRidingThis = this._ridingRampId === ramp.id;
        const enteredFront = lx < halfL * 0.35 && (vLocalX > 2.0 || headingDot > 0.45);
        const alignedOnDeck = Math.abs(ly) <= hw - 0.15 && (isRidingThis || enteredFront) && vLocalX > 1.5;

        if (alignedOnDeck && playerCar.jumpVz <= 0) {
          stillOnRamp = true;
          this._ridingRampId = ramp.id;
          // Smoothly elevate car along the sloped ramp deck
          const slopeFrac = Math.max(0, Math.min(1, (lx + halfL) / RAMP_LEN));
          if (playerCar.jumpZ < slopeFrac * 2.9) {
            playerCar.jumpZ = slopeFrac * 2.9;
          }

          // Launch when reaching the upper lip with sufficient forward speed!
          if (this.rampCooldown <= 0 && lx >= 0.8 && vLocalX >= 14.5) {
            this.rampCooldown = 2.6;
            this._ridingRampId = null;
            const launchV = Math.min(20.5, Math.max(11.5, vLocalX * 0.44));
            playerCar.jumpVz = launchV;
            playerCar.jumpZ = Math.max(playerCar.jumpZ, 1.5);
            playerCar.triggerTurbo(0.8);
            this.activeJumpRamp = ramp;
            this.jumpStartPos = { x: playerCar.x, y: playerCar.y };
            if (vLocalX > 24) {
              this.slowMoTimer = 0.85;
            }
            particles.spawnSparks(playerCar.x, playerCar.y, 8);
            if (sound.playTurboBoost) sound.playTurboBoost();
            else sound.playMissileLaunch();
            break;
          }
        } else if (playerCar.jumpZ < 2.2) {
          // SOLID CRASH into the ramp's high vertical back wall or steel side trusses!
          // (Low front entry edge at lx < -halfL + 1.5 is open so slow entry doesn't bounce.)
          if (lx > -halfL + 1.2) {
            const penBack = halfL + carR - lx;
            const penSide = hw + carR - Math.abs(ly);
            let lnx = 0, lny = 0, push = 0;
            const hitBack = lx > 0 && penBack <= penSide + 0.8;
            if (hitBack) {
              lnx = 1;
              push = Math.max(0.1, penBack);
            } else {
              lny = ly >= 0 ? 1 : -1;
              push = Math.max(0.1, penSide);
            }
            const nx = lnx * c - lny * s;
            const ny = lnx * s + lny * c;
            playerCar.x += nx * push;
            playerCar.y += ny * push;

            const vn = playerCar.vx * nx + playerCar.vy * ny;
            if (vn < 0) {
              const impact = Math.abs(vn);
              playerCar.vx -= 1.45 * vn * nx;
              playerCar.vy -= 1.45 * vn * ny;
              playerCar.vx *= 0.66;
              playerCar.vy *= 0.66;
              if (impact > 5.5) {
                particles.spawnSparks(playerCar.x - nx * carR, playerCar.y - ny * carR, 12);
                sound.playCollision(Math.min(1, impact / 18));
                if (impact > 8.0) {
                  playerCar.takeDamage((impact - 6.0) * 1.45);
                }
                if (hitBack && this._rampBumpToastCd <= 0) {
                  this._rampBumpToastCd = 2.6;
                  onEvent?.('💥 Törmäsit hyppyrin takaseinään! Aja ramppiin nuolten suunnasta!', 0.42);
                }
              }
            }
          }
        }
      }
      if (!stillOnRamp) this._ridingRampId = null;
    }

    // -------------------------------------------------------------------------
    // 4. TIMED TAXI / DELIVERY GIGS (ONE EVENT AT A TIME — PAUSED DURING RACES / CHASES!)
    // -------------------------------------------------------------------------
    if (!this.activeGig) {
      if (busyWithOtherEvent) {
        // Never show or trigger a Taxi Gig while in a Street Race or 2★+ Police Chase!
        this.gigPickup = null;
        this.gigCooldown = Math.max(this.gigCooldown, 16.0);
      } else if (!this.gigPickup) {
        this.gigCooldown -= dt;
        if (this.gigCooldown <= 0 && world.roadEdges.length > 0) {
          const edgeIdx = world.getRandomNearbyRoadEdge(playerCar.x, playerCar.y, 120, 380);
          if (edgeIdx !== -1) {
            const e = world.roadEdges[edgeIdx];
            const pt = e.pts[Math.floor(e.pts.length * 0.5)];
            this.gigPickup = { x: pt[0], y: pt[1], street: e.n || 'Joensuu' };
          } else {
            this.gigCooldown = 4.0;
          }
        }
      } else {
        const dPick = Math.hypot(playerCar.x - this.gigPickup.x, playerCar.y - this.gigPickup.y);
        if (dPick > 650) {
          // Relocate pickup closer to where player drove after a calm breather
          this.gigPickup = null;
          this.gigCooldown = 6.0;
        } else if (dPick < 15 && !playerCar.hazardState) {
          // Pick up passenger / package -> choose a real Joensuu landmark destination 500–2200m away!
          const cands = GIG_DESTINATIONS.filter((dest) => {
            const dd = Math.hypot(dest.x - playerCar.x, dest.y - playerCar.y);
            return dd >= 450 && dd <= 2400;
          });
          const dest =
            cands.length > 0
              ? cands[Math.floor(Math.random() * cands.length)]
              : GIG_DESTINATIONS[Math.floor(Math.random() * GIG_DESTINATIONS.length)];
          const dist = Math.hypot(dest.x - playerCar.x, dest.y - playerCar.y);
          const timeLimit = Math.max(22, Math.round(dist / 24 + 11));
          const baseReward = Math.min(135, Math.round(55 + dist * 0.036));
          this.activeGig = {
            destName: dest.name,
            x: dest.x,
            y: dest.y,
            timer: timeLimit,
            maxTime: timeLimit,
            baseReward,
          };
          this.gigPickup = null;
          sound.playPickup();
          onEvent?.(`🚕 KEIKKA! Vie kyyti kohteeseen: ${dest.name} (${timeLimit} s • ~${baseReward} €)!`, 0.15);
        }
      }
    } else {
      this.activeGig.timer -= dt;
      const distDest = Math.hypot(playerCar.x - this.activeGig.x, playerCar.y - this.activeGig.y);
      if (distDest < 22) {
        const timeBonus = Math.min(55, Math.max(0, Math.round(this.activeGig.timer * 1.8)));
        const totalPay = this.activeGig.baseReward + timeBonus;
        const destName = this.activeGig.destName;
        this.activeGig = null;
        this.gigCooldown = 22.0 + Math.random() * 12.0;
        this.gigsCompleted++;
        sound.playLapFanfare(true);
        onCoinReward?.(totalPay, playerCar.x, playerCar.y, `🚕 KEIKKA +${totalPay} €`);
        onEvent?.(`🚕 PERILLÄ (${destName})! +${totalPay} € (aikabonus +${timeBonus} €)!`, 0.2);
      } else if (this.activeGig.timer <= 0) {
        this.activeGig = null;
        this.gigCooldown = 20.0 + Math.random() * 10.0;
        sound.playBeep(false);
        onEvent?.('🚕 Aika loppui! Asiakas nousi kyydistä — uusi keikka tulossa hetken kuluttua.', 0.15);
      }
    }

    // -------------------------------------------------------------------------
    // 5. POLICE ROADBLOCKS & SPIKE STRIPS (3★ – 5★ WANTED LEVELS!)
    // -------------------------------------------------------------------------
    if (police.wantedLevel < 3) {
      if (this.roadblocks.length) this.roadblocks.length = 0;
    } else {
      // Remove distant roadblocks
      for (let i = this.roadblocks.length - 1; i >= 0; i--) {
        const rb = this.roadblocks[i];
        if (Math.hypot(rb.x - playerCar.x, rb.y - playerCar.y) > 480) {
          this.roadblocks.splice(i, 1);
        }
      }

      this.roadblockCooldown -= dt;
      if (this.roadblockCooldown <= 0 && this.roadblocks.length < 2 && playerCar.speed > 10) {
        this.roadblockCooldown = 8.5;
        const aheadX = playerCar.x + Math.cos(playerCar.angle) * 165;
        const aheadY = playerCar.y + Math.sin(playerCar.angle) * 165;
        const sp = world.getNearestRoadSpawn(aheadX, aheadY);
        if (Math.hypot(sp.x - playerCar.x, sp.y - playerCar.y) > 85) {
          this.roadblocks.push({
            x: sp.x,
            y: sp.y,
            angle: sp.angle,
            width: 11.5,
            hit: false,
          });
          onEvent?.('🚧 POLIISIN TIESULKU & PIIKKIMATTO EDESSÄ — VÄISTÄ TAI HYPPÄÄ YLI!', 0.18);
        }
      }

      // Check spike strip collision (can jump cleanly over it if jumpZ > 0.7!)
      if (!playerCar.hazardState && playerCar.jumpZ < 0.7) {
        for (const rb of this.roadblocks) {
          if (rb.hit) continue;
          // Spike strip sits on the right half of the roadblock; left side has a tight swerve gap!
          const perpX = -Math.sin(rb.angle);
          const perpY = Math.cos(rb.angle);
          const sx = rb.x + perpX * 2.2;
          const sy = rb.y + perpY * 2.2;
          if (Math.hypot(playerCar.x - sx, playerCar.y - sy) < 5.2) {
            rb.hit = true;
            const armLv = playerCar.upgrades?.levels?.armor || 0;
            playerCar.flatTireTimer = Math.max(1.8, 4.6 - armLv * 0.55);
            playerCar.takeDamage(14);
            particles.spawnSparks(playerCar.x, playerCar.y, 16);
            sound.playCollision(0.85);
            onEvent?.('⚠️ AJOIT PIIKKIMATTOON! Renkaat puhki — hae korjaus!', 0.45);
          }
        }
      }
    }
  }

  /**
   * Ground-layer rendering: Repair/Pay 'n' Spray bays, Taxi Pickup/Dropoff beacons,
   * Stunt Ramp base silhouettes & Metallic Police Spike Strips!
   */
  drawGround(ctx, minX, minY, maxX, maxY, timeSec) {
    const inView = (x, y, pad = 40) =>
      x >= minX - pad && x <= maxX + pad && y >= minY - pad && y <= maxY + pad;

    // 1. Pay 'n' Spray & Repair Bays
    for (const st of REPAIR_STATIONS) {
      if (!inView(st.x, st.y, 35)) continue;
      const isPns = st.kind === 'pns';
      const pulse = 1 + 0.08 * Math.sin(timeSec * 4.5);
      ctx.save();
      ctx.translate(st.x, st.y);
      ctx.fillStyle = isPns ? 'rgba(6, 182, 212, 0.22)' : 'rgba(34, 197, 94, 0.2)';
      ctx.beginPath();
      ctx.arc(0, 0, st.radius * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isPns ? '#22d3ee' : '#4ade80';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 2. Taxi Pickup / Dropoff Beacons
    const gigTarget = this.activeGig || this.gigPickup;
    if (gigTarget && inView(gigTarget.x, gigTarget.y, 40)) {
      const isDrop = !!this.activeGig;
      const pulse = 1 + 0.14 * Math.sin(timeSec * 6.5);
      ctx.save();
      ctx.translate(gigTarget.x, gigTarget.y);
      ctx.fillStyle = isDrop ? 'rgba(250, 204, 21, 0.26)' : 'rgba(34, 197, 94, 0.26)';
      ctx.beginPath();
      ctx.arc(0, 0, (isDrop ? 18 : 13) * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isDrop ? '#facc15' : '#4ade80';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }

    // 3. Stunt Ramp Approach Lead-in Runways (animated glowing chevrons showing exact jump direction!)
    for (const ramp of STUNT_RAMPS) {
      if (!inView(ramp.x, ramp.y, 45)) continue;
      const done = this.completedStunts.has(ramp.id);
      ctx.save();
      ctx.translate(ramp.x, ramp.y);
      ctx.rotate(ramp.angle);
      // Ground cast shadow under the steel ramp
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.fillRect(-5.8, -3.4, 13.8, 8.2);
      // Approach runway lead-in markings ahead of the low entry (-21m -> -6.5m)
      ctx.fillStyle = done ? 'rgba(34, 197, 94, 0.14)' : 'rgba(250, 204, 21, 0.14)';
      ctx.fillRect(-20.5, -3.6, 14.0, 7.2);
      const wave = (timeSec * 3.5) % 3;
      for (let k = 0; k < 3; k++) {
        const ax = -18.5 + k * 4.4;
        const lit = Math.abs(wave - k) < 0.85;
        ctx.strokeStyle = done
          ? lit ? '#4ade80' : 'rgba(74, 222, 128, 0.35)'
          : lit ? '#fde047' : 'rgba(250, 204, 21, 0.32)';
        ctx.lineWidth = lit ? 1.5 : 1.0;
        ctx.beginPath();
        ctx.moveTo(ax - 1.4, -2.3);
        ctx.lineTo(ax + 1.2, 0);
        ctx.lineTo(ax - 1.4, 2.3);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Police Roadblock Spike Strips
    for (const rb of this.roadblocks) {
      if (!inView(rb.x, rb.y, 30)) continue;
      ctx.save();
      ctx.translate(rb.x, rb.y);
      ctx.rotate(rb.angle);
      // Black-and-yellow metallic spike bar across right/center lane
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-1.4, -3.5, 2.8, 10.5);
      ctx.fillStyle = rb.hit ? '#64748b' : '#facc15';
      for (let sy = -2.8; sy <= 6.2; sy += 1.6) {
        ctx.fillRect(-1.0, sy, 2.0, 0.8);
      }
      // Red/white barricade cone on left edge
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, -6.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /**
   * 3D Layer rendering: Pay 'n' Spray Garage Arches, 3D Wedge Stunt Ramps,
   * Roadblock Hazard Beacons & Floating Taxi Labels!
   */
  draw3D(ctx, worldToScreen, proj, minX, minY, maxX, maxY, timeSec) {
    const inView = (x, y, pad = 60) =>
      x >= minX - pad && x <= maxX + pad && y >= minY - pad && y <= maxY + pad;

    const badge = (x, y, z, text, col) => {
      const p = worldToScreen(x, y, z, proj);
      ctx.save();
      ctx.font = '900 10px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const w = ctx.measureText(text).width + 12;
      ctx.fillStyle = 'rgba(10, 14, 22, 0.85)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(p.x - w * 0.5, p.y - 9, w, 18, 6) : ctx.rect(p.x - w * 0.5, p.y - 9, w, 18);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.fillText(text, p.x, p.y + 0.5);
      ctx.restore();
    };

    // 1. Pay 'n' Spray / Repair Bay 3D Pillars & Overhead Sign
    for (const st of REPAIR_STATIONS) {
      if (!inView(st.x, st.y, 60)) continue;
      const isPns = st.kind === 'pns';
      const col = isPns ? '#22d3ee' : '#4ade80';
      const pL0 = worldToScreen(st.x - 8, st.y, 0, proj);
      const pL1 = worldToScreen(st.x - 8, st.y, 6.2, proj);
      const pR0 = worldToScreen(st.x + 8, st.y, 0, proj);
      const pR1 = worldToScreen(st.x + 8, st.y, 6.2, proj);
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(2.5, proj.zoom * 0.35);
      ctx.beginPath();
      ctx.moveTo(pL0.x, pL0.y);
      ctx.lineTo(pL1.x, pL1.y);
      ctx.lineTo(pR1.x, pR1.y);
      ctx.lineTo(pR0.x, pR0.y);
      ctx.stroke();
      badge(st.x, st.y, 8.2, isPns ? '🎨 MAALAAMO' : '🔧 HUOLTO', col);
    }

    // 2. 12 Arcade 3D Steel-Truss Stunt Ramps (Red/White Solid Back Wall + Animated Launch Chevrons!)
    for (const ramp of STUNT_RAMPS) {
      if (!inView(ramp.x, ramp.y, 55)) continue;
      const c = Math.cos(ramp.angle), s = Math.sin(ramp.angle);
      const len = 13.0, hw = 3.9, hTop = 3.6;
      const pt = (lx, ly, lz) =>
        worldToScreen(ramp.x + lx * c - ly * s, ramp.y + lx * s + ly * c, lz, proj);

      const bL = pt(-len * 0.5, -hw, 0);
      const bR = pt(-len * 0.5, hw, 0);
      const tR = pt(len * 0.5, hw, hTop);
      const tL = pt(len * 0.5, -hw, hTop);
      const fR = pt(len * 0.5, hw, 0);
      const fL = pt(len * 0.5, -hw, 0);
      const done = this.completedStunts.has(ramp.id);

      const drawSideTruss = (sideY, fillCol) => {
        const p0 = pt(-len * 0.5, sideY, 0);
        const p1 = pt(len * 0.5, sideY, 0);
        const p2 = pt(len * 0.5, sideY, hTop);
        ctx.fillStyle = fillCol;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Steel cross-bracing struts inside the side triangle!
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.1;
        const m1b = pt(-len * 0.1, sideY, 0);
        const m1t = pt(-len * 0.1, sideY, hTop * 0.4);
        const m2b = pt(len * 0.22, sideY, 0);
        const m2t = pt(len * 0.22, sideY, hTop * 0.72);
        ctx.beginPath();
        ctx.moveTo(m1b.x, m1b.y);
        ctx.lineTo(m1t.x, m1t.y);
        ctx.lineTo(m2b.x, m2b.y);
        ctx.lineTo(m2t.x, m2t.y);
        ctx.stroke();
      };

      const drawBackWall = () => {
        // Bold Red-and-White striped SOLID vertical back barrier wall!
        ctx.fillStyle = '#dc2626';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(fL.x, fL.y);
        ctx.lineTo(fR.x, fR.y);
        ctx.lineTo(tR.x, tR.y);
        ctx.lineTo(tL.x, tL.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Crisp white vertical hazard warning stripes across the solid back wall!
        ctx.fillStyle = '#f8fafc';
        for (let k = -2; k <= 2; k += 2) {
          const y0 = (k - 0.45) * (hw / 3);
          const y1 = (k + 0.45) * (hw / 3);
          const a = pt(len * 0.5, y0, 0.2);
          const b = pt(len * 0.5, y1, 0.2);
          const d = pt(len * 0.5, y1, hTop - 0.2);
          const e = pt(len * 0.5, y0, hTop - 0.2);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(d.x, d.y);
          ctx.lineTo(e.x, e.y);
          ctx.closePath();
          ctx.fill();
        }
      };

      const drawDeck = () => {
        // Dark ribbed steel-asphalt launch deck
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(bL.x, bL.y);
        ctx.lineTo(bR.x, bR.y);
        ctx.lineTo(tR.x, tR.y);
        ctx.lineTo(tL.x, tL.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Bold yellow/green side curb stripes running up both edges of the ramp!
        const curbCol = done ? '#22c55e' : '#facc15';
        for (const side of [-1, 1]) {
          const o0 = pt(-len * 0.5, side * hw, 0.04);
          const i0 = pt(-len * 0.5, side * (hw - 0.72), 0.04);
          const i1 = pt(len * 0.5, side * (hw - 0.72), hTop + 0.04);
          const o1 = pt(len * 0.5, side * hw, hTop + 0.04);
          ctx.fillStyle = curbCol;
          ctx.beginPath();
          ctx.moveTo(o0.x, o0.y);
          ctx.lineTo(i0.x, i0.y);
          ctx.lineTo(i1.x, i1.y);
          ctx.lineTo(o1.x, o1.y);
          ctx.closePath();
          ctx.fill();
        }

        // 3 Animated Glowing Chase Chevrons (>>>) running up the sloped deck!
        const pulseStep = (timeSec * 4.5) % 3;
        for (let k = 0; k < 3; k++) {
          const frac = 0.2 + k * 0.27;
          const x0 = -len * 0.5 + frac * len;
          const xTip = x0 + 2.1;
          const z0 = frac * hTop + 0.08;
          const zTip = Math.min(hTop, (frac + 2.1 / len) * hTop) + 0.08;
          const pL = pt(x0, -hw * 0.56, z0);
          const pMid = pt(xTip, 0, zTip);
          const pR = pt(x0, hw * 0.56, z0);
          const lit = Math.abs(pulseStep - k) < 0.85;
          ctx.strokeStyle = lit ? (done ? '#86efac' : '#ffffff') : done ? '#22c55e' : '#f59e0b';
          ctx.lineWidth = Math.max(2.0, proj.zoom * (lit ? 0.36 : 0.24));
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(pL.x, pL.y);
          ctx.lineTo(pMid.x, pMid.y);
          ctx.lineTo(pR.x, pR.y);
          ctx.stroke();
        }

        // Bright glowing launch lip bar at the top edge!
        ctx.strokeStyle = done ? '#4ade80' : '#38bdf8';
        ctx.lineWidth = Math.max(2.6, proj.zoom * 0.36);
        ctx.beginPath();
        ctx.moveTo(tL.x, tL.y);
        ctx.lineTo(tR.x, tR.y);
        ctx.stroke();
      };

      // Painter's depth order for crisp 3D appearance from ALL camera angles!
      const parts = [
        { y: (fL.y + fR.y) * 0.5, fn: drawBackWall },
        { y: (bL.y + fL.y) * 0.5, fn: () => drawSideTruss(-hw, '#334155') },
        { y: (bR.y + fR.y) * 0.5, fn: () => drawSideTruss(hw, '#475569') },
        { y: (bL.y + bR.y + tL.y + tR.y) * 0.25 + 6, fn: drawDeck },
      ];
      parts.sort((a, b) => a.y - b.y);
      for (const p of parts) p.fn();

      badge(ramp.x, ramp.y, 5.8, done ? '🚀 HYPPY ✓' : '🚀 STUNT JUMP', done ? '#86efac' : '#fde047');
    }

    // 3. Active Taxi Pickup / Dropoff 3D Marker
    if (this.activeGig && inView(this.activeGig.x, this.activeGig.y, 60)) {
      const bob = 5.5 + Math.sin(timeSec * 6) * 1.2;
      badge(this.activeGig.x, this.activeGig.y, bob, `🚕 PUDOTUS: ${this.activeGig.destName}`, '#facc15');
    } else if (this.gigPickup && inView(this.gigPickup.x, this.gigPickup.y, 60)) {
      const bob = 4.5 + Math.sin(timeSec * 5) * 1.0;
      badge(this.gigPickup.x, this.gigPickup.y, bob, '🚕 OTA KEIKKA!', '#4ade80');
    }

    // 4. Police Roadblock Flashing Beacons
    const flashBlue = Math.sin(timeSec * 16) > 0;
    for (const rb of this.roadblocks) {
      if (!inView(rb.x, rb.y, 40)) continue;
      badge(rb.x, rb.y, 4.2, '🚧 PIIKKIMATTO!', flashBlue ? '#38bdf8' : '#ef4444');
    }
  }
}
