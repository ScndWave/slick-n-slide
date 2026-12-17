import { CONFIG } from './config.js';
import { SoundEngine } from './audio.js';
import { InputController } from './input.js';
import { ParticleSystem } from './particles.js';
import { DynamicCityWorld } from './world.js';
import { TRACK_DEFS, buildTrack } from './tracks.js';
import { Car } from './car.js';
import { resolveWorldCollisions } from './physics.js';
import { WeaponSystem } from './weapons.js';
import { updateRaceAI, maintainFreemodeTraffic, updateTrafficAI } from './ai.js';
import { PoliceSystem } from './police.js';
import { Renderer } from './renderer.js';

function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) return '00:00.0';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const t = Math.floor((sec * 10) % 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${t}`;
}

class GameApp {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.minimapCanvas = document.getElementById('minimapCanvas');

    this.sound = new SoundEngine();
    this.input = new InputController();
    this.particles = new ParticleSystem();
    this.weapons = new WeaponSystem();
    this.police = new PoliceSystem();
    this.world = new DynamicCityWorld();
    this.renderer = new Renderer(this.canvas, this.minimapCanvas);

    this.state = 'loading';
    this.mode = 'free'; // Start in Vapaa ajo (Koko Joensuu + Poliisit!) by default
    this.selectedSpawnIdx = 0;
    this.selectedTrackIdx = 0;
    this.selectedColorIdx = 0;
    this.difficulty = 'normal';
    this.numRivals = 3;
    this.totalLaps = 3;

    this.mapSizes = ['normal', 'large', 'full'];
    this.mapSizeIdx = 0;

    this.activeTrack = null;
    this.cars = [];
    this.playerCar = null;
    this.raceTime = 0;
    this.countdownTimer = 0;
    this.lastCountdownBeep = 4;
    this.elapsedTime = 0;
    this.toastTimer = 0;
    this.trafficMaintainTimer = 0;
    this.streamCheckTimer = 0;
    this.menuCenter = { x: 0, y: 0 };

    this._cacheUI();
    this._bindMenuUI();
    this._registerServiceWorker();
    this._bootWorld();

    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this._loop(t));
  }

  _cacheUI() {
    this.ui = {
      hud: document.getElementById('hud'),
      hudSpeed: document.getElementById('hudSpeed'),
      hudSpeedSign: document.getElementById('hudSpeedSign'),
      hudStreet: document.getElementById('hudStreet'),
      hudDriftBadge: document.getElementById('hudDriftBadge'),
      hudDriftText: document.getElementById('hudDriftText'),
      hudDriftPoints: document.getElementById('hudDriftPoints'),
      hudRaceStats: document.getElementById('hudRaceStats'),
      hudFreeStats: document.getElementById('hudFreeStats'),
      hudPos: document.getElementById('hudPos'),
      hudLap: document.getElementById('hudLap'),
      hudTime: document.getElementById('hudTime'),
      hudFreeScore: document.getElementById('hudFreeScore'),
      hudBestDrift: document.getElementById('hudBestDrift'),
      wantedBar: document.getElementById('wantedBar'),
      wantedStars: document.getElementById('wantedStars'),
      wantedStatus: document.getElementById('wantedStatus'),
      bustedWrap: document.getElementById('bustedWrap'),
      bustedFill: document.getElementById('bustedFill'),
      streamBadge: document.getElementById('streamBadge'),
      hudOilCount: document.getElementById('hudOilCount'),
      hudMissileCount: document.getElementById('hudMissileCount'),
      hudOilBtn: document.getElementById('hudOilBtn'),
      hudMissileBtn: document.getElementById('hudMissileBtn'),
      hudTurboFill: document.getElementById('hudTurboFill'),
      minimapWrap: document.getElementById('minimapWrap'),
      minimapLabel: document.getElementById('minimapLabel'),
      btnMapSize: document.getElementById('btnMapSize'),
      btnCamMode: document.getElementById('btnCamMode'),
      countdown: document.getElementById('countdownOverlay'),
      toast: document.getElementById('toastBanner'),
      touchControls: document.getElementById('touchControls'),
      menuOverlay: document.getElementById('menuOverlay'),
      loadingBanner: document.getElementById('loadingBanner'),
      loadingText: document.getElementById('loadingText'),
      menuContent: document.getElementById('menuContent'),
      modeRaceBtn: document.getElementById('modeRaceBtn'),
      modeFreeBtn: document.getElementById('modeFreeBtn'),
      spawnSection: document.getElementById('spawnSection'),
      spawnGrid: document.getElementById('spawnGrid'),
      trackSection: document.getElementById('trackSection'),
      trackList: document.getElementById('trackList'),
      policeOptionGroup: document.getElementById('policeOptionGroup'),
      difficultyGroup: document.getElementById('difficultyGroup'),
      raceOptionsGroup: document.getElementById('raceOptionsGroup'),
      colorPicker: document.getElementById('colorPicker'),
      pauseOverlay: document.getElementById('pauseOverlay'),
      finishOverlay: document.getElementById('finishOverlay'),
      finishTitle: document.getElementById('finishTitle'),
      finishBadge: document.getElementById('finishBadge'),
      finishResults: document.getElementById('finishResults'),
      btnMute: document.getElementById('btnMute'),
    };
  }

  _bindMenuUI() {
    this.ui.modeFreeBtn.addEventListener('click', () => this._setMode('free'));
    this.ui.modeRaceBtn.addEventListener('click', () => this._setMode('race'));

    // Spawn Neighborhood Grid (Freemode across all of Joensuu!)
    CONFIG.SPAWN_ZONES.forEach((zone, idx) => {
      const btn = document.createElement('button');
      btn.className = 'spawn-btn' + (idx === this.selectedSpawnIdx ? ' active' : '');
      btn.innerHTML = `
        <div class="spawn-name">📍 ${zone.name}</div>
        <div class="spawn-sub">${zone.subtitle}</div>
      `;
      btn.addEventListener('click', () => {
        this.selectedSpawnIdx = idx;
        this.ui.spawnGrid.querySelectorAll('.spawn-btn').forEach((el, i) => {
          el.classList.toggle('active', i === idx);
        });
        this.menuCenter = { x: zone.x, y: zone.y };
        this.world.ensureAreaReady(zone.x, zone.y);
      });
      this.ui.spawnGrid.appendChild(btn);
    });

    // Race Track List
    TRACK_DEFS.forEach((def, idx) => {
      const btn = document.createElement('button');
      btn.className = 'track-item' + (idx === this.selectedTrackIdx ? ' active' : '');
      btn.innerHTML = `
        <div class="track-name">${def.name}</div>
        <div class="track-meta">${def.district} • ${def.difficulty}<br/>${def.subtitle}</div>
      `;
      btn.addEventListener('click', () => {
        this.selectedTrackIdx = idx;
        this.ui.trackList.querySelectorAll('.track-item').forEach((el, i) => {
          el.classList.toggle('active', i === idx);
        });
        this.menuCenter = { x: def.center[0], y: def.center[1] };
        this.world.ensureAreaReady(def.center[0], def.center[1]);
      });
      this.ui.trackList.appendChild(btn);
    });

    // Camera Mode selector
    document.querySelectorAll('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.renderer.setCameraMode(btn.dataset.cam);
        this._syncCamButton();
        document.querySelectorAll('[data-cam]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
      });
    });

    // Police toggle
    document.querySelectorAll('[data-police]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.police.enabled = btn.dataset.police === 'on';
        document.querySelectorAll('[data-police]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
      });
    });

    // Color picker
    CONFIG.CAR_COLORS.forEach((col, idx) => {
      const dot = document.createElement('button');
      dot.className = 'color-dot' + (idx === this.selectedColorIdx ? ' active' : '');
      dot.style.background = col.body;
      dot.title = col.name;
      dot.addEventListener('click', () => {
        this.selectedColorIdx = idx;
        this.ui.colorPicker.querySelectorAll('.color-dot').forEach((d, i) => {
          d.classList.toggle('active', i === idx);
        });
      });
      this.ui.colorPicker.appendChild(dot);
    });

    // AI Difficulty pills
    document.querySelectorAll('[data-difficulty]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.difficulty = btn.dataset.difficulty;
        document.querySelectorAll('[data-difficulty]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
      });
    });

    // Rivals & Laps
    document.querySelectorAll('[data-rivals]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.numRivals = Number(btn.dataset.rivals);
        document.querySelectorAll('[data-rivals]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
      });
    });
    document.querySelectorAll('[data-laps]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.totalLaps = Number(btn.dataset.laps);
        document.querySelectorAll('[data-laps]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
      });
    });

    document.getElementById('btnStartGame').addEventListener('click', () => {
      this.sound.unlock();
      this.startSession();
    });

    // HUD Quick Actions
    this.ui.btnCamMode.addEventListener('click', () => this._toggleCameraMode());
    document.getElementById('btnZoom').addEventListener('click', () => this.renderer.cycleZoom());
    document.getElementById('btnTouchToggle').addEventListener('click', () => {
      this.input.touchVisible = !this.input.touchVisible;
      this._syncTouchVisibility();
    });
    this.ui.btnMute.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.setMuted(!this.sound.muted);
      this.ui.btnMute.textContent = this.sound.muted ? '🔇' : '🔊';
    });
    document.getElementById('btnPause').addEventListener('click', () => this.togglePause());

    this.ui.btnMapSize.addEventListener('click', (e) => {
      e.stopPropagation();
      this._cycleMapSize();
    });
    this.minimapCanvas.addEventListener('click', () => this._cycleMapSize());

    // Modals
    document.getElementById('btnResume').addEventListener('click', () => this.togglePause());
    document.getElementById('btnRestart').addEventListener('click', () => {
      this.ui.pauseOverlay.classList.add('hidden');
      this.startSession();
    });
    document.getElementById('btnBackToMenu').addEventListener('click', () => this.openMenu());
    document.getElementById('btnPlayAgain').addEventListener('click', () => {
      this.ui.finishOverlay.classList.add('hidden');
      this.startSession();
    });
    document.getElementById('btnFinishMenu').addEventListener('click', () => this.openMenu());
  }

  _syncCamButton() {
    const isChase = this.renderer.cameraMode === 'chase3d';
    this.ui.btnCamMode.textContent = isChase ? '🎥 3D' : '🗺️ 2D';
    this.ui.btnCamMode.classList.toggle('active-toggle', isChase);
  }

  _toggleCameraMode() {
    const mode = this.renderer.toggleCameraMode();
    this._syncCamButton();
    document.querySelectorAll('[data-cam]').forEach((b) =>
      b.classList.toggle('active', b.dataset.cam === mode)
    );
    this.showToast(mode === 'chase3d' ? '🎥 Takaviisto 3D -kuvakulma' : '🗺️ Ylhäältä 2.5D -kuvakulma');
  }

  _setMapSize(idx) {
    this.mapSizeIdx = idx % this.mapSizes.length;
    const mode = this.mapSizes[this.mapSizeIdx];
    this.ui.minimapWrap.classList.remove('size-normal', 'size-large', 'size-full');
    this.ui.minimapWrap.classList.add(`size-${mode}`);
    this.ui.btnMapSize.textContent = mode === 'full' ? '✕' : '⤢';
    this.ui.minimapLabel.textContent = mode === 'full' ? 'KOKO JOENSUU' : 'JOENSUU';

    const px = mode === 'full' ? 680 : mode === 'large' ? 420 : 280;
    if (this.minimapCanvas.width !== px) {
      this.minimapCanvas.width = px;
      this.minimapCanvas.height = px;
    }
  }

  _cycleMapSize() {
    this._setMapSize((this.mapSizeIdx + 1) % this.mapSizes.length);
  }

  _setMode(mode) {
    this.mode = mode;
    this.ui.modeFreeBtn.classList.toggle('active', mode === 'free');
    this.ui.modeRaceBtn.classList.toggle('active', mode === 'race');
    this.ui.spawnSection.classList.toggle('hidden', mode !== 'free');
    this.ui.policeOptionGroup.classList.toggle('hidden', mode !== 'free');
    this.ui.trackSection.classList.toggle('hidden', mode !== 'race');
    this.ui.difficultyGroup.classList.toggle('hidden', mode !== 'race');
    this.ui.raceOptionsGroup.classList.toggle('hidden', mode !== 'race');
  }

  async _bootWorld() {
    try {
      await this.world.init();
      await this.world.ensureAreaReady(0, 0);
      this.renderer.snapCamera(0, 0, -Math.PI * 0.5);
      this._syncCamButton();
      this.ui.loadingBanner.classList.add('hidden');
      this.ui.menuContent.classList.remove('hidden');
      this.state = 'menu';
    } catch (err) {
      this.ui.loadingBanner.innerHTML = `<span>Karttavirhe: ${err.message}</span>`;
    }
  }

  _registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  _syncTouchVisibility() {
    const show =
      this.input.touchVisible &&
      (this.state === 'playing' || this.state === 'countdown');
    this.ui.touchControls.classList.toggle('hidden', !show);
  }

  showToast(text, shake = 0) {
    if (shake > 0) this.renderer.addShake(shake);
    if (!text) return;
    this.ui.toast.textContent = text;
    this.ui.toast.classList.remove('hidden');
    this.toastTimer = 2.4;
  }

  openMenu() {
    this.state = 'menu';
    this.sound.silenceContinuous();
    this.police.reset();
    this._setMapSize(0);
    this.ui.hud.classList.add('hidden');
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.finishOverlay.classList.add('hidden');
    this.ui.countdown.classList.add('hidden');
    this.ui.menuOverlay.classList.remove('hidden');
    this._syncTouchVisibility();
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.sound.silenceContinuous();
      this.ui.pauseOverlay.classList.remove('hidden');
      this._syncTouchVisibility();
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.ui.pauseOverlay.classList.add('hidden');
      this._syncTouchVisibility();
    }
  }

  async startSession() {
    this.ui.menuOverlay.classList.add('hidden');
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.finishOverlay.classList.add('hidden');

    // Ensure target neighborhood sector is loaded before spawning!
    const targetPos =
      this.mode === 'race'
        ? TRACK_DEFS[this.selectedTrackIdx].center
        : [
            CONFIG.SPAWN_ZONES[this.selectedSpawnIdx].x,
            CONFIG.SPAWN_ZONES[this.selectedSpawnIdx].y,
          ];

    await this.world.ensureAreaReady(targetPos[0], targetPos[1]);

    this.particles.clear();
    this.weapons.clear();
    this.police.reset();
    this.cars = [];
    this.raceTime = 0;
    this.ui.hud.classList.remove('hidden');

    const playerColor = CONFIG.CAR_COLORS[this.selectedColorIdx];

    if (this.mode === 'race') {
      const def = TRACK_DEFS[this.selectedTrackIdx];
      this.activeTrack = buildTrack(this.world, def);
      if (!this.activeTrack) {
        this.showToast('Radan rakennus epäonnistui tällä alueella — yritä uudelleen!');
        this.openMenu();
        return;
      }

      this.ui.hudRaceStats.classList.remove('hidden');
      this.ui.hudFreeStats.classList.add('hidden');
      this.ui.wantedBar.classList.add('hidden');
      this.ui.bustedWrap.classList.add('hidden');
      this._setMapSize(0);

      const grid = this.activeTrack.startGrid;
      const pSlot = grid[0];
      this.playerCar = new Car({
        id: 'player',
        name: 'Sinä',
        role: 'player',
        color: playerColor,
        x: pSlot.x,
        y: pSlot.y,
        angle: pSlot.angle,
      });
      this.cars.push(this.playerCar);

      const rivalColors = CONFIG.CAR_COLORS.filter((_, idx) => idx !== this.selectedColorIdx);
      for (let i = 0; i < this.numRivals; i++) {
        const prof = CONFIG.RIVAL_PROFILES[i % CONFIG.RIVAL_PROFILES.length];
        const slot = grid[(i + 1) % grid.length];
        this.cars.push(
          new Car({
            id: `ai_${i}`,
            name: prof.name,
            role: 'ai',
            color: rivalColors[i % rivalColors.length],
            x: slot.x,
            y: slot.y,
            angle: slot.angle,
            skill: prof.skill,
          })
        );
      }

      this.weapons.spawnPickups(this.activeTrack.pickupSpawns);

      this.state = 'countdown';
      this.countdownTimer = 3.2;
      this.lastCountdownBeep = 4;
      this.ui.countdown.classList.remove('hidden');
      const diffLabel = CONFIG.DIFFICULTIES[this.difficulty]?.label || 'Normaali';
      this.showToast(`🏁 ${def.name} • Taso: ${diffLabel}`);
    } else {
      // FREEMODE: Unified continuous Joensuu + Traffic + Finnish Police!
      this.activeTrack = null;
      this.ui.hudRaceStats.classList.add('hidden');
      this.ui.hudFreeStats.classList.remove('hidden');
      this._setMapSize(1); // Large live Joensuu radar in Freemode!

      const zone = CONFIG.SPAWN_ZONES[this.selectedSpawnIdx];
      const spawn = this.world.getNearestRoadSpawn(zone.x, zone.y);

      this.playerCar = new Car({
        id: 'player',
        name: 'Sinä',
        role: 'player',
        color: playerColor,
        x: spawn.x,
        y: spawn.y,
        angle: spawn.angle,
      });
      this.playerCar.oilCount = CONFIG.MAX_OIL;
      this.playerCar.missileCount = CONFIG.MAX_MISSILES;
      this.cars.push(this.playerCar);

      maintainFreemodeTraffic(this.world, this.playerCar, this.cars, 18);
      this.police.spawnInitialPatrols(this.world, this.playerCar, this.cars);

      // Scatter pickups on nearby intersections
      const freePickups = [];
      const kinds = ['oil', 'missile', 'turbo'];
      for (let i = 0; i < this.world.graphNodes.length; i += 24) {
        const n = this.world.graphNodes[i];
        freePickups.push({ x: n[0], y: n[1], kind: kinds[freePickups.length % 3] });
      }
      this.weapons.spawnPickups(freePickups);

      this.state = 'playing';
      this.ui.countdown.classList.add('hidden');
      this.showToast(
        this.police.enabled
          ? `🚓 ${zone.name} — Noudata rajoituksia tai karkaa poliiseilta!`
          : `🛞 Vapaa ajo: ${zone.name} — koko Joensuu avoimena!`
      );
    }

    this.renderer.snapCamera(this.playerCar.x, this.playerCar.y, this.playerCar.angle);
    this._syncTouchVisibility();
  }

  _updateRaceProgress() {
    if (!this.activeTrack) return;
    const cps = this.activeTrack.checkpoints;
    const numCps = cps.length;

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      if (car.role === 'traffic' || car.role === 'police' || car.finished) continue;

      const targetCp = cps[car.nextCheckpoint];
      const dist = Math.hypot(car.x - targetCp.x, car.y - targetCp.y);
      if (dist < targetCp.radius) {
        if (car.nextCheckpoint === 0) {
          const lapDuration = this.raceTime - car.lapStartTime;
          if (lapDuration < car.bestLapTime && lapDuration > 4) car.bestLapTime = lapDuration;
          car.lapStartTime = this.raceTime;

          if (car.lap >= this.totalLaps) {
            car.finished = true;
            car.finishTime = this.raceTime;
            if (car.role === 'player') {
              this.sound.playLapFanfare(true);
              this._finishRace();
            }
          } else {
            car.lap++;
            if (car.role === 'player') {
              this.sound.playLapFanfare(false);
              const msg =
                car.lap === this.totalLaps
                  ? '🔥 VIIMEINEN KIERROS!'
                  : `🏁 KIERROS ${car.lap}/${this.totalLaps} (${formatTime(lapDuration)})`;
              this.showToast(msg);
            }
          }
        }
        car.nextCheckpoint = (car.nextCheckpoint + 1) % numCps;
      }

      const passedCps = car.nextCheckpoint === 0 ? numCps - 1 : car.nextCheckpoint - 1;
      const nextCp = cps[car.nextCheckpoint];
      const distToNext = Math.hypot(car.x - nextCp.x, car.y - nextCp.y);
      car.totalProgress =
        (car.finished ? 100000 - car.finishTime : 0) +
        car.lap * numCps * 1000 +
        passedCps * 1000 -
        Math.min(999, distToNext);
    }
  }

  _getStandings() {
    return this.cars
      .filter((c) => c.role === 'player' || c.role === 'ai')
      .sort((a, b) => b.totalProgress - a.totalProgress);
  }

  _finishRace() {
    this.state = 'finished';
    this.sound.silenceContinuous();
    this._setMapSize(0);
    this._syncTouchVisibility();

    const standings = this._getStandings();
    const playerPos = standings.indexOf(this.playerCar) + 1;

    this.ui.finishBadge.textContent = this.activeTrack.def.name.toUpperCase();
    this.ui.finishTitle.textContent =
      playerPos === 1 ? '🏆 VOITTO! 1. SIJA!' : `🏁 ${playerPos}. SIJA!`;

    this.ui.finishResults.innerHTML = standings
      .map((c, idx) => {
        const timeStr = c.finished ? formatTime(c.finishTime) : `Kierr. ${c.lap}/${this.totalLaps}`;
        return `
          <div class="result-row ${c.role === 'player' ? 'player' : ''}">
            <span>${idx + 1}. ${c.name}</span>
            <span class="mono">${timeStr}</span>
          </div>
        `;
      })
      .join('');

    this.ui.finishOverlay.classList.remove('hidden');
  }

  _updateHUD() {
    const p = this.playerCar;
    if (!p) return;

    const kmh = Math.round(p.speed * 3.6);
    const limit = p.speedLimit || 50;
    this.ui.hudSpeed.textContent = kmh;
    this.ui.hudSpeedSign.textContent = limit;
    this.ui.hudSpeedSign.classList.toggle(
      'speeding',
      this.mode === 'free' && kmh > limit + CONFIG.POLICE_SPEED_GRACE_KMH
    );
    this.ui.hudStreet.textContent = p.streetName || 'Joensuu';

    // Streaming indicator
    this.ui.streamBadge.classList.toggle('hidden', !this.world.isStreamingLive);

    if (p.driftComboScore > 15) {
      this.ui.hudDriftBadge.classList.remove('hidden');
      this.ui.hudDriftText.textContent =
        p.driftComboScore > 320 ? 'MEGA SLADI!' : p.driftComboScore > 150 ? 'SUPER SLADI!' : 'SLADI!';
      this.ui.hudDriftPoints.textContent = `+${p.driftComboScore}`;
    } else {
      this.ui.hudDriftBadge.classList.add('hidden');
    }

    this.ui.hudOilCount.textContent = p.oilCount;
    this.ui.hudMissileCount.textContent = p.missileCount;
    this.ui.hudOilBtn.classList.toggle('empty', p.oilCount <= 0);
    this.ui.hudMissileBtn.classList.toggle('empty', p.missileCount <= 0);

    const turboPct =
      p.turboTimer > 0
        ? Math.min(100, (p.turboTimer / CONFIG.TURBO_DURATION) * 100)
        : Math.min(100, (p.driftDuration / 1.1) * 100);
    this.ui.hudTurboFill.style.width = `${turboPct}%`;

    if (this.mode === 'race') {
      const standings = this._getStandings();
      const pos = standings.indexOf(p) + 1;
      this.ui.hudPos.textContent = `${pos}/${standings.length}`;
      this.ui.hudLap.textContent = `${p.lap}/${this.totalLaps}`;
      this.ui.hudTime.textContent = formatTime(this.raceTime);
    } else {
      this.ui.hudFreeScore.textContent = p.totalDriftScore + p.driftComboScore;
      this.ui.hudBestDrift.textContent = Math.max(p.bestDriftCombo, p.driftComboScore);

      // Wanted stars & Pull-over / Busted progress
      const stars = this.police.wantedLevel;
      this.ui.wantedBar.classList.toggle('hidden', stars <= 0);
      if (stars > 0) {
        this.ui.wantedStars.textContent =
          '★'.repeat(stars) + '☆'.repeat(CONFIG.POLICE_MAX_STARS - stars);
        const spec = this.police.getStarSpec();
        this.ui.wantedStatus.textContent = this.police.isEscaping
          ? `KARATAAN (${Math.ceil(this.police.escapeTimer)}s)`
          : spec?.label || 'TAKAA-AJO';
      }
      const busted = this.police.bustedProgress;
      this.ui.bustedWrap.classList.toggle('hidden', busted <= 0.04);
      if (busted > 0.04) {
        const span = this.ui.bustedWrap.querySelector('span');
        if (span) {
          span.textContent =
            stars === 1
              ? '🚓 POLIISI PYSÄYTTÄÄ! (Kaasuta karkuun tai ota sakko)'
              : '🚨 PIDÄTETÄÄN! KARKAA KAASULLA!';
        }
        this.ui.bustedFill.style.width = `${Math.min(100, busted * 100)}%`;
      }
    }
  }

  _step(dt) {
    this.elapsedTime += dt;

    if (this.input.consumeAction('zoom')) this.renderer.cycleZoom();
    if (this.input.consumeAction('mapSize')) {
      if (this.state === 'playing' || this.state === 'countdown') this._cycleMapSize();
    }
    if (this.input.consumeAction('toggle3d')) this._toggleCameraMode();
    if (this.input.consumeAction('mute')) {
      this.sound.unlock();
      this.sound.setMuted(!this.sound.muted);
      this.ui.btnMute.textContent = this.sound.muted ? '🔇' : '🔊';
    }
    if (this.input.consumeAction('pause')) {
      if (this.state === 'playing' || this.state === 'paused') this.togglePause();
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.ui.toast.classList.add('hidden');
    }

    if (this.state === 'menu') {
      const t = this.elapsedTime * 0.14;
      this.renderer.camX = this.menuCenter.x + Math.cos(t) * 160;
      this.renderer.camY = this.menuCenter.y + Math.sin(t * 0.8) * 120;
      this.renderer.chaseAngle = t * 0.6;
      this.renderer.currentZoom = 5.8;
      return;
    }

    if (this.state === 'countdown') {
      this.countdownTimer -= dt;
      const ceil = Math.ceil(this.countdownTimer);
      if (ceil !== this.lastCountdownBeep && ceil >= 1 && ceil <= 3) {
        this.lastCountdownBeep = ceil;
        this.ui.countdown.textContent = String(ceil);
        this.sound.playBeep(false);
      }
      if (this.countdownTimer <= 0) {
        this.state = 'playing';
        this.ui.countdown.textContent = 'AJA!';
        this.sound.playBeep(true);
        setTimeout(() => this.ui.countdown.classList.add('hidden'), 650);
      }
      this.renderer.updateCamera(dt, this.playerCar);
      this._updateHUD();
      return;
    }

    if (this.state !== 'playing') return;

    this.raceTime += dt;

    // Stream adjacent Joensuu sectors dynamically as you drive across the city!
    this.streamCheckTimer -= dt;
    if (this.streamCheckTimer <= 0) {
      this.streamCheckTimer = 0.8;
      this.world.streamAround(this.playerCar.x, this.playerCar.y);
    }

    // Player controls & weapons
    this.playerCar.input = this.input.getDriveInput();
    if (this.input.consumeAction('oil')) {
      if (this.weapons.dropOil(this.playerCar, this.sound) && this.mode === 'free') {
        this.police.reportOffense('ÖLJYLÄIKKÄ KADULLA', 50, this.sound, (m, s) => this.showToast(m, s), this.playerCar);
      }
    }
    if (this.input.consumeAction('missile')) {
      if (this.weapons.fireMissile(this.playerCar, this.sound) && this.mode === 'free') {
        this.police.reportOffense('OHJUKSEN LAUKAISU', 75, this.sound, (m, s) => this.showToast(m, s), this.playerCar, true);
      }
    }

    // AI / Traffic / Police updates
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (c.role === 'ai') {
        updateRaceAI(c, dt, this.activeTrack, this.cars, this.weapons, this.sound, this.difficulty, this.playerCar);
      } else if (c.role === 'traffic') {
        updateTrafficAI(c, dt, this.world, this.cars);
      }
    }

    if (this.mode === 'free') {
      this.trafficMaintainTimer -= dt;
      if (this.trafficMaintainTimer <= 0) {
        this.trafficMaintainTimer = 1.5;
        maintainFreemodeTraffic(this.world, this.playerCar, this.cars, 18);
      }
      this.police.update(dt, this.playerCar, this.world, this.cars, this.sound, (m, s) => this.showToast(m, s));
    }

    // Car physics
    for (let i = 0; i < this.cars.length; i++) {
      this.cars[i].update(dt, this.world, this.particles);
    }

    // World & car collisions (triggers police chase if ramming cars in Freemode!)
    resolveWorldCollisions(
      this.cars,
      this.world,
      this.activeTrack,
      this.particles,
      this.sound,
      (impact) => this.renderer.addShake(impact * 0.6),
      (otherCar, impact) => {
        if (this.mode === 'free' && impact > 11) {
          const isCop = otherCar.role === 'police';
          this.police.reportOffense(
            isCop ? 'POLIISIAUTON TÖRMÄYS' : 'LIIKENNEKOLARI',
            isCop ? 85 : 55,
            this.sound,
            (m, s) => this.showToast(m, s),
            this.playerCar,
            isCop
          );
        }
      }
    );

    // Weapons & Pickups
    this.weapons.update(
      dt,
      this.cars,
      this.world,
      this.activeTrack,
      this.particles,
      this.sound,
      (msg, shake) => this.showToast(msg, shake)
    );

    if (this.mode === 'race') {
      this._updateRaceProgress();
    }

    this.particles.update(dt);
    this.sound.updateDriving(
      this.playerCar.speed / CONFIG.MAX_SPEED,
      this.playerCar.driftAmount,
      true,
      this.mode === 'free' ? this.police.sirenProximity : 0,
      dt
    );
    this.renderer.updateCamera(dt, this.playerCar);
    this._updateHUD();
  }

  _loop(now) {
    const dt = Math.min(0.045, Math.max(0.001, (now - this.lastFrame) / 1000));
    this.lastFrame = now;

    this._step(dt);

    if (this.world.loadedSectors.size > 0) {
      this.renderer.renderWorld(
        this.world,
        this.state === 'menu' ? null : this.activeTrack,
        this.cars,
        this.weapons,
        this.particles,
        this.playerCar,
        this.elapsedTime,
        this.mode === 'free' ? this.police.bustedProgress : 0
      );
      if (this.state !== 'menu' && this.state !== 'loading') {
        this.renderer.renderMinimap(
          this.world,
          this.activeTrack,
          this.cars,
          this.playerCar,
          this.mapSizes[this.mapSizeIdx],
          this.elapsedTime
        );
      }
    }

    requestAnimationFrame((t) => this._loop(t));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new GameApp();
});
