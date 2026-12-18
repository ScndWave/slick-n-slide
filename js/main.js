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
import { StuntManager, STUNT_COURSES } from './stunt.js';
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
    this.stunt = new StuntManager();
    this.world = new DynamicCityWorld();
    this.renderer = new Renderer(this.canvas, this.minimapCanvas);

    this.state = 'loading';
    this.playerCount = 1; // 1 | 2
    this.mode = 'free';   // 'free' | 'race' | 'stunt'
    this.selectedSpawnIdx = 0;
    this.selectedTrackIdx = 0;
    this.selectedStuntIdx = 0;
    this.selectedColorIdx = 0;
    this.difficulty = 'normal';
    this.numRivals = 3;
    this.totalLaps = 3;

    this.mapSizes = ['normal', 'large', 'full'];
    this.mapSizeIdx = 0;

    this.activeTrack = null;
    this.cars = [];
    this.players = [];
    this.playerCar = null;
    this.raceTime = 0;
    this.finishGraceTimer = -1; // In 2P race, gives P2 a 7s sprint after P1 finishes!
    this.countdownTimer = 0;
    this.lastCountdownBeep = 4;
    this.elapsedTime = 0;
    this.toastTimer = 0;
    this.trafficMaintainTimer = 0;
    this.streamCheckTimer = 0;
    this.frameCount = 0;
    this.startingSession = false;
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
      hudStuntStats: document.getElementById('hudStuntStats'),
      hudStuntGates: document.getElementById('hudStuntGates'),
      hudStuntCones: document.getElementById('hudStuntCones'),
      hudStuntTime: document.getElementById('hudStuntTime'),
      menuVersionBadge: document.getElementById('menuVersionBadge'),
      menuVersionText: document.getElementById('menuVersionText'),
      menuLastChange: document.getElementById('menuLastChange'),
      modeStuntBtn: document.getElementById('modeStuntBtn'),
      stuntSection: document.getElementById('stuntSection'),
      stuntList: document.getElementById('stuntList'),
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
      touchOilCount: document.getElementById('touchOilCount'),
      touchMissileCount: document.getElementById('touchMissileCount'),
      hudOilBtn: document.getElementById('hudOilBtn'),
      hudMissileBtn: document.getElementById('hudMissileBtn'),
      hudTurboFill: document.getElementById('hudTurboFill'),
      hud2PWrap: document.getElementById('hud2PWrap'),
      p1Stat: document.getElementById('p1Stat'),
      p1Speed: document.getElementById('p1Speed'),
      p1Oil: document.getElementById('p1Oil'),
      p1Missile: document.getElementById('p1Missile'),
      p2Stat: document.getElementById('p2Stat'),
      p2Speed: document.getElementById('p2Speed'),
      p2Oil: document.getElementById('p2Oil'),
      p2Missile: document.getElementById('p2Missile'),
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
      btn1P: document.getElementById('btn1P'),
      btn2P: document.getElementById('btn2P'),
      twoPlayerHint: document.getElementById('twoPlayerHint'),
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
    // Display Version Number & Latest Change right on the Main Menu!
    if (this.ui.menuVersionBadge) this.ui.menuVersionBadge.textContent = CONFIG.VERSION;
    if (this.ui.menuVersionText) this.ui.menuVersionText.textContent = CONFIG.VERSION;
    if (this.ui.menuLastChange) this.ui.menuLastChange.textContent = CONFIG.LAST_CHANGE;

    // 1P / 2P Split-Screen selector
    const setPlayers = (count) => {
      this.playerCount = count;
      this.input.setTwoPlayer(count === 2);
      this.ui.btn1P.classList.toggle('active', count === 1);
      this.ui.btn2P.classList.toggle('active', count === 2);
      this.ui.twoPlayerHint.classList.toggle('hidden', count !== 2);
      if (count === 2 && this.mode === 'free') {
        this._setMode('race');
      }
    };
    this.ui.btn1P.addEventListener('click', () => setPlayers(1));
    this.ui.btn2P.addEventListener('click', () => setPlayers(2));

    this.ui.modeFreeBtn.addEventListener('click', () => this._setMode('free'));
    this.ui.modeRaceBtn.addEventListener('click', () => this._setMode('race'));
    this.ui.modeStuntBtn.addEventListener('click', () => this._setMode('stunt'));

    // Pilkon Citymarket Stunt Courses List
    STUNT_COURSES.forEach((course, idx) => {
      const btn = document.createElement('button');
      btn.className = 'track-item' + (idx === this.selectedStuntIdx ? ' active' : '');
      btn.innerHTML = `
        <div class="track-name">🚧 ${course.name}</div>
        <div class="track-meta">🥇 &lt;${course.goldTime}s • 🥈 &lt;${course.silverTime}s<br/>${course.subtitle}</div>
      `;
      btn.addEventListener('click', () => {
        this.selectedStuntIdx = idx;
        this.ui.stuntList.querySelectorAll('.track-item').forEach((el, i) => {
          el.classList.toggle('active', i === idx);
        });
        this.menuCenter = { x: CONFIG.PILKKO_LOT.x, y: CONFIG.PILKKO_LOT.y };
        this.world.ensureAreaReady(CONFIG.PILKKO_LOT.x, CONFIG.PILKKO_LOT.y);
      });
      this.ui.stuntList.appendChild(btn);
    });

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

    document.querySelectorAll('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.renderer.setCameraMode(btn.dataset.cam);
        this._syncCamButton();
        document.querySelectorAll('[data-cam]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
      });
    });

    document.querySelectorAll('[data-police]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.police.enabled = btn.dataset.police === 'on';
        document.querySelectorAll('[data-police]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
      });
    });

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

    document.querySelectorAll('[data-difficulty]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.difficulty = btn.dataset.difficulty;
        document.querySelectorAll('[data-difficulty]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
      });
    });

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
    this.ui.modeStuntBtn.classList.toggle('active', mode === 'stunt');
    this.ui.spawnSection.classList.toggle('hidden', mode !== 'free');
    this.ui.policeOptionGroup.classList.toggle('hidden', mode !== 'free');
    this.ui.trackSection.classList.toggle('hidden', mode !== 'race');
    this.ui.difficultyGroup.classList.toggle('hidden', mode !== 'race');
    this.ui.raceOptionsGroup.classList.toggle('hidden', mode !== 'race');
    this.ui.stuntSection.classList.toggle('hidden', mode !== 'stunt');
    if (mode === 'stunt') {
      this.menuCenter = { x: CONFIG.PILKKO_LOT.x, y: CONFIG.PILKKO_LOT.y };
      this.world.ensureAreaReady(CONFIG.PILKKO_LOT.x, CONFIG.PILKKO_LOT.y);
    }
  }

  async _bootWorld() {
    try {
      await this.world.init();
      await this.world.ensureAreaReady(0, 0);
      this.renderer.snapCamera(0, 0, -Math.PI * 0.5, 0);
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
      this.playerCount === 1 &&
      this.input.touchVisible &&
      (this.state === 'playing' || this.state === 'countdown');
    this.ui.touchControls.classList.toggle('hidden', !show);
  }

  showToast(text, shake = 0, camIdx = 0) {
    if (shake > 0) this.renderer.addShake(shake, camIdx);
    if (!text) return;
    this.ui.toast.textContent = text;
    this.ui.toast.classList.remove('hidden');
    this.toastTimer = 2.4;
  }

  openMenu() {
    this.state = 'menu';
    this.sound.silenceContinuous();
    this.police.reset();
    this.stunt.reset();
    this._setMapSize(0);
    this.ui.hud.classList.add('hidden');
    this.ui.hud.classList.remove('is-2p');
    this.ui.hud2PWrap.classList.add('hidden');
    this.ui.hudStuntStats.classList.add('hidden');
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
    if (this.startingSession) return;
    this.startingSession = true;
    try {
      await this._startSessionInner();
    } finally {
      this.startingSession = false;
    }
  }

  async _startSessionInner() {
    this.ui.menuOverlay.classList.add('hidden');
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.finishOverlay.classList.add('hidden');

    const targetPos =
      this.mode === 'race'
        ? TRACK_DEFS[this.selectedTrackIdx].center
        : this.mode === 'stunt'
        ? [CONFIG.PILKKO_LOT.x, CONFIG.PILKKO_LOT.y]
        : [
            CONFIG.SPAWN_ZONES[this.selectedSpawnIdx].x,
            CONFIG.SPAWN_ZONES[this.selectedSpawnIdx].y,
          ];

    await this.world.ensureAreaReady(targetPos[0], targetPos[1]);

    this.particles.clear();
    this.weapons.clear();
    this.police.reset();
    this.stunt.reset();
    this.cars = [];
    this.players = [];
    this.raceTime = 0;
    this.finishGraceTimer = -1;

    const is2P = this.playerCount === 2;
    this.input.setTwoPlayer(is2P);
    this.ui.hud.classList.remove('hidden');
    this.ui.hud.classList.toggle('is-2p', is2P);
    this.ui.hud2PWrap.classList.toggle('hidden', !is2P);

    const p1Color = CONFIG.CAR_COLORS[this.selectedColorIdx];
    const otherColors = CONFIG.CAR_COLORS.filter((_, idx) => idx !== this.selectedColorIdx);
    const p2Color = otherColors[0];

    if (this.mode === 'stunt') {
      // TEMPPURATA: Pilkon K-Citymarket Cone Slalom / Gymkhana!
      this.activeTrack = null;
      this.ui.hudRaceStats.classList.add('hidden');
      this.ui.hudFreeStats.classList.add('hidden');
      this.ui.hudStuntStats.classList.remove('hidden');
      this.ui.wantedBar.classList.add('hidden');
      this.ui.bustedWrap.classList.add('hidden');
      this._setMapSize(0);

      const course = STUNT_COURSES[this.selectedStuntIdx] || STUNT_COURSES[0];
      this.stunt.startCourse(course.id);
      const sp = this.stunt.startSpawn;

      const p1 = new Car({
        id: 'player',
        name: is2P ? 'Pelaaja 1' : 'Sinä',
        role: 'player',
        color: p1Color,
        x: sp.x,
        y: sp.y,
        angle: sp.angle,
      });
      p1.oilCount = 0;
      p1.missileCount = 0;
      this.players.push(p1);
      this.cars.push(p1);
      this.playerCar = p1;

      if (is2P) {
        const p2 = new Car({
          id: 'player2',
          name: 'Pelaaja 2',
          role: 'player',
          color: p2Color,
          x: sp.x - Math.sin(sp.angle) * 4.6,
          y: sp.y + Math.cos(sp.angle) * 4.6,
          angle: sp.angle,
        });
        p2.oilCount = 0;
        p2.missileCount = 0;
        this.players.push(p2);
        this.cars.push(p2);
      }

      this.state = 'countdown';
      this.countdownTimer = 2.6;
      this.lastCountdownBeep = 4;
      this.ui.countdown.classList.remove('hidden');
      this.showToast(`🚧 Pilkon Citymarket: ${course.name} — Pujottele kartiot kaatamatta!`);
    } else if (this.mode === 'race') {
      const def = TRACK_DEFS[this.selectedTrackIdx];
      this.activeTrack = buildTrack(this.world, def);
      if (!this.activeTrack) {
        this.showToast('Radan rakennus epäonnistui tällä alueella — yritä uudelleen!');
        this.openMenu();
        return;
      }

      this.ui.hudRaceStats.classList.remove('hidden');
      this.ui.hudFreeStats.classList.add('hidden');
      this.ui.hudStuntStats.classList.add('hidden');
      this.ui.wantedBar.classList.add('hidden');
      this.ui.bustedWrap.classList.add('hidden');
      this._setMapSize(0);

      const grid = this.activeTrack.startGrid;
      const p1Slot = grid[0];
      const p1 = new Car({
        id: 'player',
        name: is2P ? 'Pelaaja 1' : 'Sinä',
        role: 'player',
        color: p1Color,
        x: p1Slot.x,
        y: p1Slot.y,
        angle: p1Slot.angle,
      });
      this.players.push(p1);
      this.cars.push(p1);
      this.playerCar = p1;

      let gridCursor = 1;
      if (is2P) {
        const p2Slot = grid[1];
        const p2 = new Car({
          id: 'player2',
          name: 'Pelaaja 2',
          role: 'player',
          color: p2Color,
          x: p2Slot.x,
          y: p2Slot.y,
          angle: p2Slot.angle,
        });
        this.players.push(p2);
        this.cars.push(p2);
        gridCursor = 2;
      }

      const aiColors = otherColors.slice(is2P ? 1 : 0);
      const maxAI = Math.min(this.numRivals, grid.length - gridCursor);
      for (let i = 0; i < maxAI; i++) {
        const prof = CONFIG.RIVAL_PROFILES[i % CONFIG.RIVAL_PROFILES.length];
        const slot = grid[(gridCursor + i) % grid.length];
        this.cars.push(
          new Car({
            id: `ai_${i}`,
            name: prof.name,
            role: 'ai',
            color: aiColors[i % aiColors.length] || otherColors[i % otherColors.length],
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
      this.showToast(
        is2P
          ? `👥 KAKSINPELI: ${def.name} • P1 (WASD) vs P2 (Nuolet)!`
          : `🏁 ${def.name} • Taso: ${CONFIG.DIFFICULTIES[this.difficulty]?.label || 'Normaali'}`
      );
    } else {
      // FREEMODE: keep minimap compact on short mobile landscape screens so car stays 100% visible!
      this.activeTrack = null;
      this.ui.hudRaceStats.classList.add('hidden');
      this.ui.hudStuntStats.classList.add('hidden');
      this.ui.hudFreeStats.classList.remove('hidden');
      const isShortScreen = window.innerHeight < 560 || window.innerWidth < 700;
      this._setMapSize(is2P || isShortScreen ? 0 : 1);

      // Populate Pilkon Citymarket parking lot with interactive slalom cones in Freemode too!
      this.stunt.setupFreePlayCones();

      const zone = CONFIG.SPAWN_ZONES[this.selectedSpawnIdx];
      const spawn =
        zone.id === 'pilkko'
          ? { x: CONFIG.PILKKO_LOT.x - 58, y: CONFIG.PILKKO_LOT.y + 18, angle: CONFIG.PILKKO_LOT.angle }
          : zone.id === 'lentoasema'
          ? { x: -7700, y: -6260, angle: -0.95 }
          : this.world.getNearestRoadSpawn(zone.x, zone.y);

      const p1 = new Car({
        id: 'player',
        name: is2P ? 'Pelaaja 1' : 'Sinä',
        role: 'player',
        color: p1Color,
        x: spawn.x,
        y: spawn.y,
        angle: spawn.angle,
      });
      p1.oilCount = CONFIG.MAX_OIL;
      p1.missileCount = CONFIG.MAX_MISSILES;
      this.players.push(p1);
      this.cars.push(p1);
      this.playerCar = p1;

      if (is2P) {
        const sideX = -Math.sin(spawn.angle) * 5.2;
        const sideY = Math.cos(spawn.angle) * 5.2;
        const p2 = new Car({
          id: 'player2',
          name: 'Pelaaja 2',
          role: 'player',
          color: p2Color,
          x: spawn.x + sideX,
          y: spawn.y + sideY,
          angle: spawn.angle,
        });
        p2.oilCount = CONFIG.MAX_OIL;
        p2.missileCount = CONFIG.MAX_MISSILES;
        this.players.push(p2);
        this.cars.push(p2);
      }

      maintainFreemodeTraffic(this.world, this.playerCar, this.cars, 18);
      this.police.spawnInitialPatrols(this.world, this.playerCar, this.cars);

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
        is2P
          ? `👥 Vapaa ajo: ${zone.name} — P1 (WASD) & P2 (Nuolet)!`
          : this.police.enabled
          ? `🚓 ${zone.name} — Noudata rajoituksia tai karkaa poliiseilta!`
          : `🛞 Vapaa ajo: ${zone.name} — koko Joensuu avoimena!`
      );
    }

    for (let i = 0; i < this.players.length; i++) {
      this.renderer.snapCamera(this.players[i].x, this.players[i].y, this.players[i].angle, i);
    }
    this._syncTouchVisibility();
  }

  _updateRaceProgress(dt) {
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
              if (this.players.length === 1) {
                this._finishRace();
                return;
              }
              // In 2P mode: if both finished -> finish immediately; else give 7s sprint!
              if (this.players.every((pl) => pl.finished)) {
                this._finishRace();
                return;
              } else if (this.finishGraceTimer < 0) {
                this.finishGraceTimer = 7.0;
                this.showToast(`🏁 ${car.name} MAALISSA! Toisella 7 sekuntia aikaa!`);
              }
            }
          } else {
            car.lap++;
            if (car.role === 'player') {
              this.sound.playLapFanfare(false);
              const prefix = this.players.length > 1 ? `${car.name}: ` : '';
              const msg =
                car.lap === this.totalLaps
                  ? `🔥 ${prefix}VIIMEINEN KIERROS!`
                  : `🏁 ${prefix}KIERROS ${car.lap}/${this.totalLaps} (${formatTime(lapDuration)})`;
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

    if (this.finishGraceTimer >= 0) {
      this.finishGraceTimer -= dt;
      if (this.finishGraceTimer <= 0) {
        this._finishRace();
      }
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
    this.ui.finishBadge.textContent = this.activeTrack.def.name.toUpperCase();

    if (this.players.length === 2) {
      const winner = standings[0];
      this.ui.finishTitle.textContent = `🏆 ${winner.name.toUpperCase()} VOITTI!`;
    } else {
      const playerPos = standings.indexOf(this.playerCar) + 1;
      this.ui.finishTitle.textContent =
        playerPos === 1 ? '🏆 VOITTO! 1. SIJA!' : `🏁 ${playerPos}. SIJA!`;
    }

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

  _finishStunt(summary) {
    this.state = 'finished';
    this.sound.silenceContinuous();
    this._syncTouchVisibility();

    this.ui.finishBadge.textContent = `PILKON CITYMARKET • ${summary.courseName.toUpperCase()}`;
    this.ui.finishTitle.textContent = `${summary.medal}  ${formatTime(summary.totalTime)}`;
    this.ui.finishResults.innerHTML = `
      <div class="result-row player"><span>Ajoaika</span><span class="mono">${formatTime(summary.rawTime)}</span></div>
      <div class="result-row"><span>Kaadetut kartiot (${summary.knocked} kpl)</span><span class="mono">+${summary.penalty.toFixed(1)} s</span></div>
      <div class="result-row player"><span>Kokonaisaika</span><span class="mono">${formatTime(summary.totalTime)}</span></div>
      <div class="result-row"><span>Sladi-pisteet</span><span class="mono">${summary.driftScore} p</span></div>
    `;
    this.ui.finishOverlay.classList.remove('hidden');
  }

  _updateHUD() {
    const p = this.playerCar;
    if (!p) return;

    this.ui.streamBadge.classList.toggle('hidden', !this.world.isStreamingLive);

    if (this.players.length === 2) {
      const [p1, p2] = this.players;
      this.ui.p1Speed.textContent = Math.round(p1.speed * CONFIG.SPEED_TO_KMH);
      this.ui.p1Oil.textContent = p1.oilCount;
      this.ui.p1Missile.textContent = p1.missileCount;

      this.ui.p2Speed.textContent = Math.round(p2.speed * CONFIG.SPEED_TO_KMH);
      this.ui.p2Oil.textContent = p2.oilCount;
      this.ui.p2Missile.textContent = p2.missileCount;

      if (this.mode === 'stunt') {
        this.ui.p1Stat.textContent = `Portit: ${this.stunt.nextGateIdx}/${this.stunt.gates.length}`;
        this.ui.p2Stat.textContent = `Kartiot: ${this.stunt.knockedCount}`;
        this.ui.hudStuntGates.textContent = `${this.stunt.nextGateIdx}/${this.stunt.gates.length}`;
        this.ui.hudStuntCones.textContent = String(this.stunt.knockedCount);
        this.ui.hudStuntTime.textContent = formatTime(this.stunt.elapsed + this.stunt.knockedCount * 1.5);
      } else if (this.mode === 'race') {
        const standings = this._getStandings();
        const pos1 = standings.indexOf(p1) + 1;
        const pos2 = standings.indexOf(p2) + 1;
        this.ui.p1Stat.textContent = `${pos1}/${standings.length} • Kierr. ${p1.lap}/${this.totalLaps}`;
        this.ui.p2Stat.textContent = `${pos2}/${standings.length} • Kierr. ${p2.lap}/${this.totalLaps}`;
        this.ui.hudPos.textContent = `P1:${pos1} P2:${pos2}`;
        this.ui.hudLap.textContent = `${Math.max(p1.lap, p2.lap)}/${this.totalLaps}`;
        this.ui.hudTime.textContent = formatTime(this.raceTime);
      } else {
        this.ui.p1Stat.textContent = `Sladi: ${p1.totalDriftScore + p1.driftComboScore}`;
        this.ui.p2Stat.textContent = `Sladi: ${p2.totalDriftScore + p2.driftComboScore}`;
        this.ui.hudFreeScore.textContent = p1.totalDriftScore + p2.totalDriftScore;
        this.ui.hudBestDrift.textContent = Math.max(p1.bestDriftCombo, p2.bestDriftCombo);
      }
      return;
    }

    // 1-Player HUD
    const kmh = Math.round(p.speed * CONFIG.SPEED_TO_KMH);
    const limit = p.speedLimit || 50;
    this.ui.hudSpeed.textContent = kmh;
    this.ui.hudSpeedSign.textContent = limit;
    this.ui.hudSpeedSign.classList.toggle(
      'speeding',
      this.mode === 'free' && kmh > limit + CONFIG.POLICE_SPEED_GRACE_KMH
    );
    this.ui.hudStreet.textContent = p.streetName || 'Joensuu';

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
    if (this.ui.touchOilCount) this.ui.touchOilCount.textContent = p.oilCount;
    if (this.ui.touchMissileCount) this.ui.touchMissileCount.textContent = p.missileCount;
    this.ui.hudOilBtn.classList.toggle('empty', p.oilCount <= 0);
    this.ui.hudMissileBtn.classList.toggle('empty', p.missileCount <= 0);

    const turboPct =
      p.turboTimer > 0
        ? Math.min(100, (p.turboTimer / CONFIG.TURBO_DURATION) * 100)
        : Math.min(100, (p.driftDuration / 1.1) * 100);
    this.ui.hudTurboFill.style.width = `${turboPct}%`;

    if (this.mode === 'stunt') {
      this.ui.hudStuntGates.textContent = `${this.stunt.nextGateIdx}/${this.stunt.gates.length}`;
      this.ui.hudStuntCones.textContent = String(this.stunt.knockedCount);
      this.ui.hudStuntTime.textContent = formatTime(this.stunt.elapsed + this.stunt.knockedCount * 1.5);
    } else if (this.mode === 'race') {
      const standings = this._getStandings();
      const pos = standings.indexOf(p) + 1;
      this.ui.hudPos.textContent = `${pos}/${standings.length}`;
      this.ui.hudLap.textContent = `${p.lap}/${this.totalLaps}`;
      this.ui.hudTime.textContent = formatTime(this.raceTime);
    } else {
      this.ui.hudFreeScore.textContent = p.totalDriftScore + p.driftComboScore;
      this.ui.hudBestDrift.textContent = Math.max(p.bestDriftCombo, p.driftComboScore);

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
      const c0 = this.renderer.cams[0];
      c0.x = this.menuCenter.x + Math.cos(t) * 160;
      c0.y = this.menuCenter.y + Math.sin(t * 0.8) * 120;
      c0.chaseAngle = t * 0.6;
      c0.currentZoom = 5.8;
      return;
    }

    const isSplit = this.players.length === 2;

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
      for (let i = 0; i < this.players.length; i++) {
        this.renderer.updateCamera(dt, this.players[i], i, isSplit);
      }
      this._updateHUD();
      return;
    }

    if (this.state !== 'playing') return;

    this.raceTime += dt;

    // Stream Joensuu sectors around ALL active human players!
    this.streamCheckTimer -= dt;
    if (this.streamCheckTimer <= 0) {
      this.streamCheckTimer = 0.8;
      for (const pl of this.players) {
        this.world.streamAround(pl.x, pl.y);
      }
    }

    // Human player inputs & weapons (P1 + optional P2!)
    for (let i = 0; i < this.players.length; i++) {
      const pl = this.players[i];
      pl.input = this.input.getDriveInput(i);
      if (this.input.consumePlayerAction(i, 'oil')) {
        if (this.weapons.dropOil(pl, this.sound) && this.mode === 'free') {
          this.police.reportOffense('ÖLJYLÄIKKÄ KADULLA', 50, this.sound, (m, s) => this.showToast(m, s, i), pl);
        }
      }
      if (this.input.consumePlayerAction(i, 'missile')) {
        if (this.weapons.fireMissile(pl, this.sound) && this.mode === 'free') {
          this.police.reportOffense('OHJUKSEN LAUKAISU', 75, this.sound, (m, s) => this.showToast(m, s, i), pl, true);
        }
      }
    }

    // AI & Traffic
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
      this.police.update(dt, this.playerCar, this.world, this.cars, this.sound, (m, s) => this.showToast(m, s, 0));
    }

    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      const px = c.x, py = c.y;
      c.update(dt, this.world, this.particles, this.sound);
      if (!isFinite(c.x) || !isFinite(c.y) || !isFinite(c.vx) || !isFinite(c.vy)) {
        c.x = isFinite(px) ? px : 0;
        c.y = isFinite(py) ? py : 0;
        c.vx = 0;
        c.vy = 0;
      }
    }

    resolveWorldCollisions(
      this.cars,
      this.world,
      this.activeTrack,
      this.particles,
      this.sound,
      (impact) => {
        this.renderer.addShake(impact * 0.55, 0);
        if (isSplit) this.renderer.addShake(impact * 0.4, 1);
      },
      (otherCar, impact) => {
        if (this.mode === 'free' && impact > 11 && otherCar.role !== 'player') {
          const isCop = otherCar.role === 'police';
          this.police.reportOffense(
            isCop ? 'POLIISIAUTON TÖRMÄYS' : 'LIIKENNEKOLARI',
            isCop ? 85 : 55,
            this.sound,
            (m, s) => this.showToast(m, s, 0),
            this.playerCar,
            isCop
          );
        }
      },
      (msg, shake) => this.showToast(msg, shake, 0)
    );

    if (this.stunt.active) {
      this.stunt.update(
        dt,
        this.players,
        this.sound,
        (msg, shake) => this.showToast(msg, shake, 0),
        (summary) => this._finishStunt(summary)
      );
    }

    this.weapons.update(
      dt,
      this.cars,
      this.world,
      this.activeTrack,
      this.particles,
      this.sound,
      (msg, shake) => this.showToast(msg, shake, 0)
    );

    if (this.mode === 'race') {
      this._updateRaceProgress(dt);
    }

    this.particles.update(dt);

    // Engine/drift audio driven by fastest/drifting human player
    const maxSpeedRatio = Math.max(...this.players.map((pl) => pl.speed / CONFIG.MAX_SPEED));
    const maxDrift = Math.max(...this.players.map((pl) => pl.driftAmount));
    this.sound.updateDriving(
      maxSpeedRatio,
      maxDrift,
      true,
      this.mode === 'free' ? this.police.sirenProximity : 0,
      dt
    );

    for (let i = 0; i < this.players.length; i++) {
      this.renderer.updateCamera(dt, this.players[i], i, isSplit);
    }
    this._updateHUD();
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));

    const dt = Math.min(0.045, Math.max(0.001, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    this.frameCount++;

    try {
      this.world.beginFrame();
      this._step(dt);

      if (this.world.loadedSectors.size > 0) {
        const renderPlayers = this.state === 'menu' ? [] : this.players;
        this.renderer.renderWorld(
          this.world,
          this.state === 'menu' ? null : this.activeTrack,
          this.cars,
          this.weapons,
          this.particles,
          renderPlayers,
          this.elapsedTime,
          this.mode === 'free' ? this.police.bustedProgress : 0,
          this.stunt.active ? this.stunt : null
        );
        // Throttle radar minimap redraw to 15 FPS (every 4th frame) for silky 60 FPS in 2P & iPhone!
        if (this.state !== 'menu' && this.state !== 'loading' && this.frameCount % 4 === 0) {
          this.renderer.renderMinimap(
            this.world,
            this.activeTrack,
            this.cars,
            this.players,
            this.mapSizes[this.mapSizeIdx],
            this.elapsedTime
          );
        }
      }
    } catch (err) {
      console.error('Game loop error:', err);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new GameApp();
});
