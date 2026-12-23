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
import { StreetRaceManager } from './streetrace.js';
import { NetworkManager } from './net.js';
import {
  GarageProgression,
  UPGRADE_DEFS,
  STRIPE_DEFS,
  RIM_DEFS,
  MAX_UPGRADE_LEVEL,
  formatCoins,
} from './garage.js';
import { GarageShowroom } from './garageView.js';
import { MissionManager } from './missions.js';
import { CoinManager } from './coins.js';
import { isInsideAirportTarmac } from './landmarks3d.js';
import { GTASystem } from './gta.js';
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
    this.streetRace = new StreetRaceManager();
    this.net = new NetworkManager();
    this.garage = new GarageProgression();
    this.showroom = new GarageShowroom(document.getElementById('garagePreviewCanvas'));
    this.missions = new MissionManager();
    this.coins = new CoinManager();
    this.gta = new GTASystem();
    this.garageTab = 'upgrades';
    this.nearMissCooldowns = new Map();
    this.airportVisited = false;
    this.world = new DynamicCityWorld();
    this.renderer = new Renderer(this.canvas, this.minimapCanvas);

    this.state = 'loading';
    this.playerCount = 1; // 1 | 2 (same device)
    this.wirelessMode = false; // Multi-iPhone WebRTC Party Room (2-8 players)
    this.remoteCars = new Map(); // playerId -> Car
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
    this._loadSettings();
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
      hudCoins: document.getElementById('hudCoins'),
      menuCoins: document.getElementById('menuCoins'),
      menuDriverTier: document.getElementById('menuDriverTier'),
      garageTierBadge: document.getElementById('garageTierBadge'),
      garageAffordDot: document.getElementById('garageAffordDot'),
      garageOverlay: document.getElementById('garageOverlay'),
      garageCoins: document.getElementById('garageCoins'),
      garageGrid: document.getElementById('garageGrid'),
      garageTuningPanel: document.getElementById('garageTuningPanel'),
      tabGarageUpgrades: document.getElementById('tabGarageUpgrades'),
      tabGarageTuning: document.getElementById('tabGarageTuning'),
      missionsStrip: document.getElementById('missionsStrip'),
      pauseSessionCoins: document.getElementById('pauseSessionCoins'),
      finishCoinsBanner: document.getElementById('finishCoinsBanner'),
      hudDriftBadge: document.getElementById('hudDriftBadge'),
      hudDriftText: document.getElementById('hudDriftText'),
      hudDriftPoints: document.getElementById('hudDriftPoints'),
      hudRaceStats: document.getElementById('hudRaceStats'),
      hudTopCenterPanel: document.getElementById('hudTopCenterPanel'),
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
      settingsOverlay: document.getElementById('settingsOverlay'),
      profileOverlay: document.getElementById('profileOverlay'),
      profileCoins: document.getElementById('profileCoins'),
      profileTierBadge: document.getElementById('profileTierBadge'),
      profileStatsGrid: document.getElementById('profileStatsGrid'),
      profileLedger: document.getElementById('profileLedger'),
      wantedBar: document.getElementById('wantedBar'),
      wantedStars: document.getElementById('wantedStars'),
      wantedStatus: document.getElementById('wantedStatus'),
      bustedWrap: document.getElementById('bustedWrap'),
      bustedFill: document.getElementById('bustedFill'),
      streetRaceInvite: document.getElementById('streetRaceInvite'),
      srInviteText: document.getElementById('srInviteText'),
      btnAcceptRace: document.getElementById('btnAcceptRace'),
      btnDeclineRace: document.getElementById('btnDeclineRace'),
      btnCancelRace: document.getElementById('btnCancelRace'),
      streetRaceBar: document.getElementById('streetRaceBar'),
      streetRaceRival: document.getElementById('streetRaceRival'),
      streetRaceDist: document.getElementById('streetRaceDist'),
      streetRaceLead: document.getElementById('streetRaceLead'),
      hudHpWrap: document.getElementById('hudHpWrap'),
      hudHpFill: document.getElementById('hudHpFill'),
      hudHpLabel: document.getElementById('hudHpLabel'),
      hudHpPct: document.getElementById('hudHpPct'),
      hudDamageVignette: document.getElementById('hudDamageVignette'),
      taxiGigBar: document.getElementById('taxiGigBar'),
      taxiGigDest: document.getElementById('taxiGigDest'),
      taxiGigTime: document.getElementById('taxiGigTime'),
      taxiGigDist: document.getElementById('taxiGigDist'),
      netStatusBadge: document.getElementById('netStatusBadge'),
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
      countdown: document.getElementById('countdownOverlay'),
      toast: document.getElementById('toastBanner'),
      touchControls: document.getElementById('touchControls'),
      menuOverlay: document.getElementById('menuOverlay'),
      loadingBanner: document.getElementById('loadingBanner'),
      loadingText: document.getElementById('loadingText'),
      menuContent: document.getElementById('menuContent'),
      btn1P: document.getElementById('btn1P'),
      btnMulti: document.getElementById('btnMulti'),
      multiplayerPanel: document.getElementById('multiplayerPanel'),
      mpSubSwitch: document.getElementById('mpSubSwitch'),
      btnMpLocal2P: document.getElementById('btnMpLocal2P'),
      btnMpOnline: document.getElementById('btnMpOnline'),
      wirelessLobby: document.getElementById('wirelessLobby'),
      wlStatus: document.getElementById('wlStatus'),
      wlNameInput: document.getElementById('wlNameInput'),
      wlRosterWrap: document.getElementById('wlRosterWrap'),
      wlRoster: document.getElementById('wlRoster'),
      wlPlayerCount: document.getElementById('wlPlayerCount'),
      btnNetHost: document.getElementById('btnNetHost'),
      wlRoomCodeWrap: document.getElementById('wlRoomCodeWrap'),
      wlRoomCode: document.getElementById('wlRoomCode'),
      wlJoinInput: document.getElementById('wlJoinInput'),
      btnNetJoin: document.getElementById('btnNetJoin'),
      btnToggleOfflineLan: document.getElementById('btnToggleOfflineLan'),
      btnNetDisconnect: document.getElementById('btnNetDisconnect'),
      wlOfflineBox: document.getElementById('wlOfflineBox'),
      btnOffHost: document.getElementById('btnOffHost'),
      btnOffGuest: document.getElementById('btnOffGuest'),
      btnOffComplete: document.getElementById('btnOffComplete'),
      wlOffOut: document.getElementById('wlOffOut'),
      wlOffIn: document.getElementById('wlOffIn'),
      btnStartGame: document.getElementById('btnStartGame'),
      twoPlayerHint: document.getElementById('twoPlayerHint'),
      modeRaceBtn: document.getElementById('modeRaceBtn'),
      modeFreeBtn: document.getElementById('modeFreeBtn'),
      spawnSection: document.getElementById('spawnSection'),
      spawnGrid: document.getElementById('spawnGrid'),
      trackSection: document.getElementById('trackSection'),
      trackList: document.getElementById('trackList'),
      pauseOverlay: document.getElementById('pauseOverlay'),
      finishOverlay: document.getElementById('finishOverlay'),
      finishTitle: document.getElementById('finishTitle'),
      finishBadge: document.getElementById('finishBadge'),
      finishResults: document.getElementById('finishResults'),
      btnMute: document.getElementById('btnMute'),
    };
  }

  _bindMenuUI() {
    // Display Version Number, Latest Change & Persistent Coin Wallet on Main Menu!
    if (this.ui.menuVersionBadge) this.ui.menuVersionBadge.textContent = CONFIG.VERSION;
    if (this.ui.menuVersionText) this.ui.menuVersionText.textContent = CONFIG.VERSION;
    if (this.ui.menuLastChange) this.ui.menuLastChange.textContent = CONFIG.LAST_CHANGE;
    this._syncCoinUI();
    this._renderMissions();

    // Garage, Profile & Settings Modal Buttons
    document.getElementById('btnOpenGarage')?.addEventListener('click', () => this._openGarage());
    document.getElementById('btnPauseGarage')?.addEventListener('click', () => this._openGarage());
    document.getElementById('btnFinishGarage')?.addEventListener('click', () => this._openGarage());
    document.getElementById('btnCloseGarage')?.addEventListener('click', () => this._closeGarage());

    document.getElementById('btnOpenSettings')?.addEventListener('click', () => this._openSettings());
    document.getElementById('btnPauseSettings')?.addEventListener('click', () => this._openSettings());
    document.getElementById('btnCloseSettings')?.addEventListener('click', () => this._closeSettings());

    document.getElementById('btnOpenProfile')?.addEventListener('click', () => this._openProfile());
    document.getElementById('btnCloseProfile')?.addEventListener('click', () => this._closeProfile());
    this.ui.tabGarageUpgrades?.addEventListener('click', () => {
      this.garageTab = 'upgrades';
      this._renderGarage();
    });
    this.ui.tabGarageTuning?.addEventListener('click', () => {
      this.garageTab = 'tuning';
      this._renderGarage();
    });
    document.getElementById('btnResetGarage')?.addEventListener('click', () => {
      if (confirm('Nollataanko kassa, haasteet ja kaikki Autotallin viritykset alkuun (0 €)?')) {
        this.garage.resetSave();
        this.missions.reset();
        this.selectedColorIdx = 0;
        this._renderGarage();
        this._renderMissions();
        this.showToast('🔄 Tallennus nollattu — aloita alusta 0 €:lla!');
      }
    });

    // Unified 2-Button Player Selector: auto-adapts to Mobile (Party Room only) vs Desktop (2P Local or Online)!
    const isMobileTouch = this.input.isTouchDevice;
    let desktopMpSub = 'local'; // 'local' | 'online'
    if (isMobileTouch && this.ui.mpSubSwitch) {
      this.ui.mpSubSwitch.classList.add('hidden');
    }

    const applyPlayerSelection = (isMulti) => {
      const effectiveMode = !isMulti
        ? '1p'
        : isMobileTouch || desktopMpSub === 'online'
        ? 'wireless'
        : 'local2p';

      this.wirelessMode = effectiveMode === 'wireless';
      this.playerCount = effectiveMode === 'local2p' ? 2 : 1;
      this.input.setTwoPlayer(this.playerCount === 2);

      this.ui.btn1P?.classList.toggle('active', !isMulti);
      this.ui.btnMulti?.classList.toggle('active', isMulti);
      this.ui.multiplayerPanel?.classList.toggle('hidden', !isMulti);
      this.ui.btnMpLocal2P?.classList.toggle('active', desktopMpSub === 'local');
      this.ui.btnMpOnline?.classList.toggle('active', desktopMpSub === 'online');
      this.ui.wirelessLobby?.classList.toggle('hidden', effectiveMode !== 'wireless');
      this.ui.twoPlayerHint?.classList.toggle('hidden', effectiveMode !== 'local2p');

      if (effectiveMode === 'local2p' && this.mode === 'free') {
        this._setMode('race');
      }
      this._syncStartButton();
    };

    this.ui.btn1P?.addEventListener('click', () => applyPlayerSelection(false));
    this.ui.btnMulti?.addEventListener('click', () => applyPlayerSelection(true));
    this.ui.btnMpLocal2P?.addEventListener('click', () => {
      desktopMpSub = 'local';
      applyPlayerSelection(true);
    });
    this.ui.btnMpOnline?.addEventListener('click', () => {
      desktopMpSub = 'online';
      applyPlayerSelection(true);
    });

    // Multi-iPhone WebRTC Party Room Lobby Controls (2-8 Players!)
    this.net.onStatus = (text, isConnected, isErr) => {
      if (this.ui.wlStatus) {
        this.ui.wlStatus.textContent = text;
        this.ui.wlStatus.classList.toggle('ok', !!isConnected);
        this.ui.wlStatus.classList.toggle('err', !!isErr);
      }
      this.ui.btnNetDisconnect?.classList.toggle('hidden', !isConnected && !this.net.role);
      this._syncStartButton();
    };

    this.net.onRosterChange = (roster) => {
      if (!this.ui.wlRoster || !this.ui.wlRosterWrap) return;
      this.ui.wlRosterWrap.classList.toggle('hidden', roster.length === 0);
      if (this.ui.wlPlayerCount) this.ui.wlPlayerCount.textContent = String(roster.length);
      this.ui.wlRoster.innerHTML = roster
        .map((p) => {
          const col = CONFIG.CAR_COLORS[p.colorIdx % CONFIG.CAR_COLORS.length]?.body || '#22d3ee';
          const isMe = p.id === this.net.localId;
          const tag = p.isHost ? ' 👑' : '';
          const meTxt = isMe ? ' (Sinä)' : '';
          return `<span class="wl-player-chip ${isMe ? 'is-me' : ''}"><i class="wl-chip-dot" style="background:${col}"></i>${p.name}${meTxt}${tag}</span>`;
        })
        .join('');
      this._syncStartButton();
    };

    this.ui.wlNameInput?.addEventListener('input', () => {
      this.net.setLocalProfile(this.ui.wlNameInput.value, this.selectedColorIdx);
    });

    this.net.onMessage = (msg) => {
      if (msg.type === 'start') {
        this.sound.unlock();
        this.mode = msg.mode || 'race';
        this.selectedTrackIdx = msg.trackIdx ?? 0;
        this.selectedSpawnIdx = msg.spawnIdx ?? 0;
        this.selectedStuntIdx = msg.stuntIdx ?? 0;
        this.totalLaps = msg.laps ?? 3;
        this.difficulty = msg.difficulty || 'normal';
        this.numRivals = msg.numRivals ?? 0;
        this.police.enabled = !!msg.policeEnabled;
        if (Array.isArray(msg.roster) && msg.roster.length) {
          this.net.roster = msg.roster;
          this.net.onRosterChange?.(msg.roster);
        }
        this._setMode(this.mode);
        this.startSession(true);
      } else if (msg.type === 'weapon') {
        const srcCar = this.remoteCars.get(msg.fromId);
        if (!srcCar) return;
        if (msg.kind === 'oil') {
          srcCar.oilCount = Math.max(1, srcCar.oilCount);
          srcCar.oilCooldown = 0;
          this.weapons.dropOil(srcCar, this.sound);
        } else if (msg.kind === 'missile') {
          srcCar.missileCount = Math.max(1, srcCar.missileCount);
          srcCar.missileCooldown = 0;
          this.weapons.fireMissile(srcCar, this.sound);
        }
      } else if (msg.type === 'player_left') {
        const leftCar = this.remoteCars.get(msg.id);
        if (leftCar) {
          this.remoteCars.delete(msg.id);
          const idx = this.cars.indexOf(leftCar);
          if (idx !== -1) this.cars.splice(idx, 1);
          this.showToast(`📡 ${leftCar.name} poistui huoneesta.`);
        }
      } else if (msg.type === 'disconnected') {
        this.showToast('📡 Yhteys pelihuoneeseen katkesi!', 0.2);
        this.ui.netStatusBadge?.classList.add('hidden');
      }
    };

    this.ui.btnNetHost?.addEventListener('click', async () => {
      try {
        const code = await this.net.hostRoom(this.ui.wlNameInput?.value || '', this.selectedColorIdx);
        this.ui.wlRoomCode.textContent = code;
        this.ui.wlRoomCodeWrap.classList.remove('hidden');
      } catch {}
    });

    this.ui.btnNetJoin?.addEventListener('click', async () => {
      try {
        await this.net.joinRoom(
          this.ui.wlJoinInput.value,
          this.ui.wlNameInput?.value || '',
          this.selectedColorIdx
        );
      } catch {}
    });

    this.ui.btnToggleOfflineLan?.addEventListener('click', () => {
      this.ui.wlOfflineBox.classList.toggle('hidden');
    });

    this.ui.btnNetDisconnect?.addEventListener('click', () => {
      this.net.disconnect();
      this.ui.wlRoomCodeWrap.classList.add('hidden');
      this._syncStartButton();
    });

    this.ui.btnOffHost?.addEventListener('click', async () => {
      try {
        const code = await this.net.createOfflineOffer(
          this.ui.wlNameInput?.value || '',
          this.selectedColorIdx
        );
        this.ui.wlOffOut.value = code;
        this.ui.wlOffOut.select();
        navigator.clipboard?.writeText(code).catch(() => {});
      } catch (e) {
        this.net.onStatus?.(`Virhe: ${e.message}`, false, true);
      }
    });

    this.ui.btnOffGuest?.addEventListener('click', async () => {
      try {
        const code = await this.net.acceptOfflineOffer(
          this.ui.wlOffIn.value,
          this.ui.wlNameInput?.value || '',
          this.selectedColorIdx
        );
        this.ui.wlOffOut.value = code;
        this.ui.wlOffOut.select();
        navigator.clipboard?.writeText(code).catch(() => {});
      } catch (e) {
        this.net.onStatus?.(`Virheellinen kutsukoodi!`, false, true);
      }
    });

    this.ui.btnOffComplete?.addEventListener('click', async () => {
      try {
        await this.net.completeOfflineAnswer(this.ui.wlOffIn.value);
      } catch (e) {
        this.net.onStatus?.(`Virheellinen vastauskoodi!`, false, true);
      }
    });

    this.ui.wlOffOut?.addEventListener('click', () => {
      if (!this.ui.wlOffOut.value) return;
      this.ui.wlOffOut.select();
      navigator.clipboard?.writeText(this.ui.wlOffOut.value).catch(() => {});
      this.showToast('📋 Koodi kopioitu — lähetä AirDropilla / Viestillä!');
    });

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

    this._renderTrackList();
    this._syncSettingsUI();

    document.querySelectorAll('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.renderer.setCameraMode(btn.dataset.cam);
        this._syncSettingsUI();
        this._saveSettings();
      });
    });

    document.querySelectorAll('[data-police]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.police.enabled = btn.dataset.police === 'on';
        this._syncSettingsUI();
        this._saveSettings();
      });
    });

    document.querySelectorAll('[data-sound]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.unlock();
        this.sound.setMuted(btn.dataset.sound === 'off');
        this.ui.btnMute.textContent = this.sound.muted ? '🔇' : '🔊';
        this._syncSettingsUI();
        this._saveSettings();
      });
    });

    document.querySelectorAll('[data-steer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.input.setSteerMode(btn.dataset.steer);
        this._syncSettingsUI();
        this._saveSettings();
      });
    });

    document.querySelectorAll('[data-autogas]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.input.setAutoGas(btn.dataset.autogas === 'on');
        this._syncSettingsUI();
        this._saveSettings();
      });
    });

    document.querySelectorAll('[data-zoom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const zIdx = Number(btn.dataset.zoom);
        if (isFinite(zIdx) && zIdx >= 0 && zIdx < CONFIG.ZOOM_LEVELS.length) {
          this.renderer.zoomIndex = zIdx;
        }
        this._syncSettingsUI();
        this._saveSettings();
      });
    });

    document.querySelectorAll('[data-difficulty]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.difficulty = btn.dataset.difficulty;
        this._syncSettingsUI();
        this._saveSettings();
      });
    });

    document.querySelectorAll('[data-rivals]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.numRivals = Number(btn.dataset.rivals);
        this._syncSettingsUI();
        this._saveSettings();
      });
    });
    document.querySelectorAll('[data-laps]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.totalLaps = Number(btn.dataset.laps);
        this._syncSettingsUI();
        this._saveSettings();
      });
    });

    document.getElementById('btnStartGame').addEventListener('click', () => {
      this.sound.unlock();
      this.startSession();
    });

    document.getElementById('btnForceUpdate')?.addEventListener('click', async () => {
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        if ('serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
      } catch {}
      window.location.reload();
    });

    document.getElementById('btnZoomOut').addEventListener('click', () => {
      const z = this.renderer.zoomOut();
      this.showToast(`🔍 Näkymä: ${z.label}`);
    });
    document.getElementById('btnZoomIn').addEventListener('click', () => {
      const z = this.renderer.zoomIn();
      this.showToast(`🔍 Näkymä: ${z.label}`);
    });

    // Desktop mouse-wheel zoom + iPhone 2-finger pinch-to-zoom on canvas!
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.state !== 'playing' && this.state !== 'countdown') return;
        e.preventDefault();
        const z = e.deltaY > 0 ? this.renderer.zoomOut() : this.renderer.zoomIn();
        this.showToast(`🔍 Näkymä: ${z.label}`);
      },
      { passive: false }
    );
    let pinchStartDist = 0;
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        // ONLY pinch-zoom when BOTH fingers are directly on the canvas (never when holding steer + gas buttons!)
        if (e.target === this.canvas && e.targetTouches.length === 2) {
          pinchStartDist = Math.hypot(
            e.targetTouches[0].clientX - e.targetTouches[1].clientX,
            e.targetTouches[0].clientY - e.targetTouches[1].clientY
          );
        } else {
          pinchStartDist = 0;
        }
      },
      { passive: true }
    );
    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        if (
          e.target === this.canvas &&
          e.targetTouches.length === 2 &&
          pinchStartDist > 0 &&
          (this.state === 'playing' || this.state === 'countdown')
        ) {
          const dist = Math.hypot(
            e.targetTouches[0].clientX - e.targetTouches[1].clientX,
            e.targetTouches[0].clientY - e.targetTouches[1].clientY
          );
          if (Math.abs(dist - pinchStartDist) > 52) {
            const z = dist < pinchStartDist ? this.renderer.zoomOut() : this.renderer.zoomIn();
            this.showToast(`🔍 Näkymä: ${z.label}`);
            pinchStartDist = dist;
          }
        }
      },
      { passive: true }
    );
    this.canvas.addEventListener(
      'touchend',
      (e) => {
        if (e.targetTouches.length < 2) pinchStartDist = 0;
      },
      { passive: true }
    );
    document.getElementById('btnTouchToggle').addEventListener('click', () => {
      this.input.touchVisible = !this.input.touchVisible;
      this._syncTouchVisibility();
    });

    // Street Race Challenge Accept / Decline / Cancel controls!
    this.ui.btnAcceptRace?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.streetRace.acceptInvite(
        this.playerCar,
        this.world,
        this.sound,
        (m, s) => this.showToast(m, s, 0)
      );
      this.ui.streetRaceInvite?.classList.add('hidden');
      document.activeElement?.blur?.();
    });
    this.ui.btnDeclineRace?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.streetRace.declineInvite((m, s) => this.showToast(m, s, 0));
      this.ui.streetRaceInvite?.classList.add('hidden');
      document.activeElement?.blur?.();
    });
    this.ui.btnCancelRace?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.streetRace.cancelActiveRace((m, s) => this.showToast(m, s, 0));
      this.ui.streetRaceBar?.classList.add('hidden');
      document.activeElement?.blur?.();
    });
    this.ui.btnMute.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.setMuted(!this.sound.muted);
      this.ui.btnMute.textContent = this.sound.muted ? '🔇' : '🔊';
      this._saveSettings();
      this._syncSettingsUI();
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

  _loadSettings() {
    try {
      const raw = localStorage.getItem('slick_joensuu_settings_v1');
      if (!raw) return;
      const s = JSON.parse(raw);
      if (s.cam === 'chase3d' || s.cam === 'topdown') this.renderer.setCameraMode(s.cam);
      if (typeof s.police === 'boolean') this.police.enabled = s.police;
      if (typeof s.muted === 'boolean') {
        this.sound.setMuted(s.muted);
        if (this.ui.btnMute) this.ui.btnMute.textContent = s.muted ? '🔇' : '🔊';
      }
      if (s.steerMode === 'buttons' || s.steerMode === 'slide') this.input.setSteerMode(s.steerMode);
      if (typeof s.autoGas === 'boolean') this.input.setAutoGas(s.autoGas);
      if (s.difficulty && CONFIG.DIFFICULTIES[s.difficulty]) this.difficulty = s.difficulty;
      if ([0, 3, 5].includes(s.numRivals)) this.numRivals = s.numRivals;
      if ([3, 5].includes(s.totalLaps)) this.totalLaps = s.totalLaps;
      if (typeof s.zoomIndex === 'number' && s.zoomIndex >= 0 && s.zoomIndex < CONFIG.ZOOM_LEVELS.length) {
        this.renderer.zoomIndex = s.zoomIndex;
      }
      if (typeof s.colorIdx === 'number' && this.garage.isPaintOwned(s.colorIdx)) {
        this.selectedColorIdx = s.colorIdx;
      }
    } catch {}
  }

  _saveSettings() {
    try {
      localStorage.setItem(
        'slick_joensuu_settings_v1',
        JSON.stringify({
          cam: this.renderer.cameraMode,
          police: this.police.enabled,
          muted: this.sound.muted,
          steerMode: this.input.steerMode,
          autoGas: this.input.autoGas,
          difficulty: this.difficulty,
          numRivals: this.numRivals,
          totalLaps: this.totalLaps,
          zoomIndex: this.renderer.zoomIndex,
          colorIdx: this.selectedColorIdx,
        })
      );
    } catch {}
  }

  _syncSettingsUI() {
    document.querySelectorAll('[data-cam]').forEach((b) =>
      b.classList.toggle('active', b.dataset.cam === this.renderer.cameraMode)
    );
    document.querySelectorAll('[data-police]').forEach((b) =>
      b.classList.toggle('active', (b.dataset.police === 'on') === this.police.enabled)
    );
    document.querySelectorAll('[data-sound]').forEach((b) =>
      b.classList.toggle('active', (b.dataset.sound === 'off') === this.sound.muted)
    );
    document.querySelectorAll('[data-steer]').forEach((b) =>
      b.classList.toggle('active', b.dataset.steer === this.input.steerMode)
    );
    document.querySelectorAll('[data-autogas]').forEach((b) =>
      b.classList.toggle('active', (b.dataset.autogas === 'on') === this.input.autoGas)
    );
    document.querySelectorAll('[data-difficulty]').forEach((b) =>
      b.classList.toggle('active', b.dataset.difficulty === this.difficulty)
    );
    document.querySelectorAll('[data-rivals]').forEach((b) =>
      b.classList.toggle('active', Number(b.dataset.rivals) === this.numRivals)
    );
    document.querySelectorAll('[data-laps]').forEach((b) =>
      b.classList.toggle('active', Number(b.dataset.laps) === this.totalLaps)
    );
    document.querySelectorAll('[data-zoom]').forEach((b) =>
      b.classList.toggle('active', Number(b.dataset.zoom) === this.renderer.zoomIndex)
    );
  }

  _openSettings() {
    this._syncSettingsUI();
    this.ui.settingsOverlay?.classList.remove('hidden');
  }

  _closeSettings() {
    this._saveSettings();
    this.ui.settingsOverlay?.classList.add('hidden');
  }

  _openProfile() {
    this._renderProfile();
    this.ui.profileOverlay?.classList.remove('hidden');
  }

  _closeProfile() {
    this.ui.profileOverlay?.classList.add('hidden');
  }

  _renderProfile() {
    const tier = this.garage.getDriverTier();
    if (this.ui.profileCoins) this.ui.profileCoins.textContent = formatCoins(this.garage.coins);
    if (this.ui.profileTierBadge) {
      this.ui.profileTierBadge.textContent = `TASO ${tier.tier} • ${tier.name.toUpperCase()} (×${tier.mult.toFixed(2)})`;
    }
    if (this.ui.profileStatsGrid) {
      const upLv = this.garage.getTotalUpgradeLevel();
      const maxLv = UPGRADE_DEFS.length * MAX_UPGRADE_LEVEL;
      const unlockedRaces = TRACK_DEFS.filter((t) => this.garage.isTrackUnlocked(t.id, t.unlockCost || 0)).length;
      const stunts = this.gta.completedStunts.size;
      this.ui.profileStatsGrid.innerHTML = `
        <div class="pstat-card"><span>Ansaittu yhteensä</span><strong class="mono">${formatCoins(this.garage.totalEarned)}</strong></div>
        <div class="pstat-card"><span>Viritykset</span><strong class="mono">${upLv} / ${maxLv}</strong></div>
        <div class="pstat-card"><span>Suoritetut tehtävät</span><strong class="mono">${this.missions.completedCount} kpl</strong></div>
        <div class="pstat-card"><span>Radat &amp; Hypyt</span><strong class="mono">${unlockedRaces}/${TRACK_DEFS.length} • ${stunts}/12</strong></div>
      `;
    }
    this._renderMissions();
    if (this.ui.profileLedger) {
      const rows = this.garage.ledger || [];
      if (!rows.length) {
        this.ui.profileLedger.innerHTML = `<div class="ledger-empty">Ei vielä tapahtumia — aja kaduilla, suorita tehtäviä ja käy Autotallissa!</div>`;
      } else {
        this.ui.profileLedger.innerHTML = rows
          .map((tx) => {
            const isPos = tx.amount >= 0;
            const d = new Date(tx.ts || Date.now());
            const hh = String(d.getHours()).padStart(2, '0');
            const mm = String(d.getMinutes()).padStart(2, '0');
            const amtStr = `${isPos ? '+' : ''}${formatCoins(tx.amount)}`;
            return `
              <div class="ledger-row ${isPos ? 'pos' : 'neg'}">
                <span class="ledger-time mono">${hh}:${mm}</span>
                <span class="ledger-label">${tx.label}</span>
                <strong class="ledger-amt mono">${amtStr}</strong>
              </div>
            `;
          })
          .join('');
      }
    }
  }

  _syncCamButton() {
    this._syncSettingsUI();
  }

  _toggleCameraMode() {
    const mode = this.renderer.toggleCameraMode();
    this._syncSettingsUI();
    this._saveSettings();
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
    this.ui.trackSection.classList.toggle('hidden', mode !== 'race');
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
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloaded) return;
        reloaded = true;
        window.location.reload();
      });
      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch(() => {});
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

  _syncStartButton() {
    if (!this.ui.btnStartGame) return;
    const labelSpan = this.ui.btnStartGame.querySelector('span');
    if (!labelSpan) return;
    if (this.net.isGuest) {
      labelSpan.textContent = `⏳ ODOTETAAN ISÄNTÄÄ (${this.net.playerCount} PELAAJAA)...`;
    } else if (this.net.isHost && this.net.playerCount >= 2) {
      labelSpan.textContent = `📱 KÄYNNISTÄ ${this.net.playerCount}P MONINPELI`;
    } else {
      labelSpan.textContent = 'KÄYNNISTÄ AJO';
    }
  }

  _renderTrackList() {
    if (!this.ui.trackList) return;
    this.ui.trackList.innerHTML = '';
    TRACK_DEFS.forEach((def, idx) => {
      const unlocked = this.garage.isTrackUnlocked(def.id, def.unlockCost || 0);
      const isGravel = def.surface === 'gravel';
      const isSnow = def.weather === 'snow' || def.surface === 'snow';
      const isRain = def.weather === 'rain';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        'track-item' +
        (idx === this.selectedTrackIdx && unlocked ? ' active' : '') +
        (unlocked ? '' : ' locked') +
        (isSnow ? ' snow' : isRain ? ' rain' : isGravel ? ' gravel' : '');
      const tagHtml = !unlocked
        ? `<span class="track-badge lock">🔒 ${formatCoins(def.unlockCost)}</span>`
        : isSnow
        ? `<span class="track-badge snow">❄️ TALVI</span>`
        : isRain
        ? `<span class="track-badge rain">🌧️ SADE</span>`
        : isGravel
        ? `<span class="track-badge gravel">🌲 SORA</span>`
        : '';
      btn.innerHTML = `
        <div class="track-name-row">
          <span class="track-name">${def.name}</span>
          ${tagHtml}
        </div>
        <div class="track-meta">${def.district} • ${def.difficulty}<br/>${def.subtitle}</div>
      `;
      btn.addEventListener('click', () => {
        if (!unlocked) {
          if (this.garage.coins < def.unlockCost) {
            this.showToast(`🔒 ${def.name}: tarvitset ${formatCoins(def.unlockCost)} avataksesi radan!`);
            return;
          }
          if (this.garage.unlockTrack(def.id, def.unlockCost, def.name)) {
            this.sound.unlock();
            this.sound.playLapFanfare(true);
            this.selectedTrackIdx = idx;
            this._syncCoinUI();
            this._renderTrackList();
            this.showToast(`🔓 UUSI RATA AVATTU: ${def.name}! (-${formatCoins(def.unlockCost)})`);
            this.menuCenter = { x: def.center[0], y: def.center[1] };
            this.world.ensureAreaReady(def.center[0], def.center[1]);
          }
          return;
        }
        this.selectedTrackIdx = idx;
        this._renderTrackList();
        this.menuCenter = { x: def.center[0], y: def.center[1] };
        this.world.ensureAreaReady(def.center[0], def.center[1]);
      });
      this.ui.trackList.appendChild(btn);
    });
  }

  _renderMenuColorPicker() {
    // Paint selection moved cleanly into Garage -> Tuunaus (base car starts White!)
    if (!this.garage.isPaintOwned(this.selectedColorIdx)) {
      this.selectedColorIdx = 0;
    }
  }

  _syncCoinUI() {
    const txt = formatCoins(this.garage.coins);
    const tier = this.garage.getDriverTier();
    if (this.ui.menuCoins) this.ui.menuCoins.textContent = txt;
    if (this.ui.hudCoins) this.ui.hudCoins.textContent = txt;
    if (this.ui.garageCoins) this.ui.garageCoins.textContent = txt;
    if (this.ui.profileCoins) this.ui.profileCoins.textContent = txt;
    if (this.ui.menuDriverTier) {
      this.ui.menuDriverTier.textContent = `Taso ${tier.tier} (×${tier.mult.toFixed(2)})`;
    }
    if (this.ui.garageTierBadge) {
      this.ui.garageTierBadge.textContent = `RETRO HATCH • TASO ${tier.tier} ${tier.name.toUpperCase()} (×${tier.mult.toFixed(2)})`;
    }
    if (this.ui.garageAffordDot) {
      this.ui.garageAffordDot.classList.toggle('hidden', !this.garage.canAffordAny());
    }
  }

  _openGarage() {
    this.sound.unlock();
    this._renderGarage();
    this.ui.garageOverlay?.classList.remove('hidden');
  }

  _closeGarage() {
    this.ui.garageOverlay?.classList.add('hidden');
    this._syncCoinUI();
    this._renderMissions();
    this._renderMenuColorPicker();
    this._renderTrackList();
    // Apply newly purchased upgrades, downgrades & visual tuning immediately if paused mid-drive!
    if (this.playerCar) {
      const stats = this.garage.getCarStats();
      this.playerCar.upgrades = stats;
      this.playerCar.impactKeepMult = stats.impactKeepMult;
      this.playerCar.color = CONFIG.CAR_COLORS[this.selectedColorIdx] || CONFIG.CAR_COLORS[0];
    }
  }

  _renderMissions() {
    if (!this.ui.missionsStrip) return;
    const mult = this.garage.getEconomyMult();
    this.ui.missionsStrip.innerHTML = this.missions.active
      .map((m) => {
        const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
        const scaledReward = Math.round(m.reward * mult);
        return `
          <div class="mission-chip">
            <div class="mission-top">
              <span>🎯 ${m.label}</span>
              <span class="mission-reward">+${scaledReward} €</span>
            </div>
            <div class="mission-bar-bg"><div class="mission-bar-fill" style="width:${pct}%"></div></div>
            <div class="mission-prog">${m.progress} / ${m.target}</div>
          </div>
        `;
      })
      .join('');
  }

  _recordMission(event, value = 1) {
    const done = this.missions.record(event, value);
    if (!done.length) return;
    const mult = this.garage.getEconomyMult();
    for (const m of done) {
      const pay = Math.round(m.reward * mult);
      this.garage.addCoins(pay, `🎯 Tehtävä: ${m.label}`);
      this.sound.playLapFanfare(true);
      this.showToast(`🎯 HAASTE SUORITETTU: ${m.label} (+${formatCoins(pay)})!`, 0.2);
      if (this.playerCar) {
        this.coins.addPopup(this.playerCar.x, this.playerCar.y, `🎯 +${pay} €`, '#4ade80');
      }
    }
    this._syncCoinUI();
    this._renderMissions();
  }

  _renderGarage() {
    this._syncCoinUI();
    const isTuning = this.garageTab === 'tuning';
    this.ui.tabGarageUpgrades?.classList.toggle('active', !isTuning);
    this.ui.tabGarageTuning?.classList.toggle('active', isTuning);
    this.ui.garageGrid?.classList.toggle('hidden', isTuning);
    this.ui.garageTuningPanel?.classList.toggle('hidden', !isTuning);

    if (isTuning) {
      this._renderGarageTuning();
      return;
    }

    if (!this.ui.garageGrid) return;
    this.ui.garageGrid.innerHTML = '';

    for (const def of UPGRADE_DEFS) {
      const lv = this.garage.getLevel(def.id);
      const nextCost = this.garage.getNextCost(def.id);
      const canBuy = this.garage.canAfford(def.id);
      const isMax = nextCost === null;
      const downCost = this.garage.getDowngradeCost(def.id);
      const canDown = this.garage.canAffordDowngrade(def.id);

      const card = document.createElement('div');
      card.className = 'upgrade-card';

      let barsHtml = '';
      for (let i = 0; i < MAX_UPGRADE_LEVEL; i++) {
        barsHtml += `<div class="upgrade-bar ${i < lv ? 'filled' : ''}"></div>`;
      }

      const btnClass = isMax ? 'is-max' : canBuy ? 'can-buy' : '';
      const btnText = isMax ? 'MAX TASO ✓' : `VIRITÄ • ${formatCoins(nextCost)}`;
      const partLabel = isMax
        ? `✓ ${def.partNames[MAX_UPGRADE_LEVEL]}`
        : `🔩 Seuraava: ${def.partNames[lv + 1]}`;

      const downBtnHtml =
        downCost !== null
          ? `<button class="upgrade-down-btn" type="button" title="Pura 1 taso alaspäin (maksaa 50% virityshinnasta)" ${
              !canDown ? 'disabled' : ''
            }>⬇️ Pura • ${formatCoins(downCost)}</button>`
          : '';

      card.innerHTML = `
        <div class="upgrade-top">
          <span class="upgrade-name">${def.icon} ${def.name}</span>
          <span class="upgrade-lv">Taso ${lv}/${MAX_UPGRADE_LEVEL}</span>
        </div>
        <div class="upgrade-part-badge">${partLabel}</div>
        <div class="upgrade-stat">${lv > 0 ? def.statText(lv) : def.desc}</div>
        <div class="upgrade-bars">${barsHtml}</div>
        <div class="upgrade-actions">
          <button class="upgrade-buy-btn ${btnClass}" type="button" ${isMax || !canBuy ? 'disabled' : ''}>${btnText}</button>
          ${downBtnHtml}
        </div>
      `;

      const buyBtn = card.querySelector('.upgrade-buy-btn');
      if (canBuy && buyBtn) {
        buyBtn.addEventListener('click', () => {
          if (this.garage.buyUpgrade(def.id)) {
            const newLv = this.garage.getLevel(def.id);
            this.sound.playUpgrade();
            this.showroom.triggerInstallEffect(def.id, `${def.icon} ${def.partNames[newLv]} asennettu!`);
            this._renderGarage();
            this.showToast(`🔧 ${def.partNames[newLv]} asennettu!`);
          }
        });
      }

      const downBtn = card.querySelector('.upgrade-down-btn');
      if (canDown && downBtn) {
        downBtn.addEventListener('click', () => {
          if (this.garage.downgrade(def.id)) {
            const newLv = this.garage.getLevel(def.id);
            this.sound.playCollision(0.45);
            this.showroom.triggerInstallEffect(def.id, `⬇️ ${def.name} purettu tasolle ${newLv}`);
            this._renderGarage();
            this.showToast(`⬇️ ${def.name} purettu tasolle ${newLv} (-${formatCoins(downCost)})`);
          }
        });
      }

      this.ui.garageGrid.appendChild(card);
    }
  }

  _renderGarageTuning() {
    const panel = this.ui.garageTuningPanel;
    if (!panel) return;
    panel.innerHTML = '';

    // 1. AUTON VÄRI (Paints — including unlockable premium paints!)
    const paintBlock = document.createElement('div');
    paintBlock.innerHTML = `<div class="tune-section-title">🎨 AUTON VÄRI</div><div class="tune-row"></div>`;
    const paintRow = paintBlock.querySelector('.tune-row');
    CONFIG.CAR_COLORS.forEach((col, idx) => {
      const owned = this.garage.isPaintOwned(idx);
      const cost = this.garage.getPaintCost(idx);
      const active = this.selectedColorIdx === idx;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tune-chip ${active ? 'active' : ''} ${!owned ? 'locked' : ''}`;
      btn.innerHTML = `<i class="tune-swatch" style="background:${col.body}"></i>${col.name}${
        owned ? '' : ` • ${formatCoins(cost)}`
      }`;
      btn.addEventListener('click', () => {
        if (!owned) {
          if (!this.garage.buyPaint(idx, col.name)) {
            this.showToast(`Tarvitset ${formatCoins(cost)} tähän väriin!`);
            return;
          }
          this.sound.playUpgrade();
          this.showroom.triggerInstallEffect('engine', `🎨 ${col.name} maalattu!`);
        } else {
          this.sound.playPickup();
        }
        this.selectedColorIdx = idx;
        this._saveSettings();
        this.net.setLocalProfile(this.ui.wlNameInput?.value || '', idx);
        this._renderGarage();
      });
      paintRow.appendChild(btn);
    });
    panel.appendChild(paintBlock);

    // 2. VAUHTIRAIDAT & KATTOTEIPPAUKSET (Racing Stripes!)
    const stripeBlock = document.createElement('div');
    stripeBlock.innerHTML = `<div class="tune-section-title">🏁 VAUHTIRAIDAT &amp; TEIPPAUS</div><div class="tune-row"></div>`;
    const stripeRow = stripeBlock.querySelector('.tune-row');
    STRIPE_DEFS.forEach((st) => {
      const owned = this.garage.isStripeOwned(st.id);
      const active = this.garage.tuning.stripe === st.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tune-chip ${active ? 'active' : ''} ${!owned ? 'locked' : ''}`;
      btn.textContent = `${st.icon} ${st.name}${owned ? '' : ` • ${formatCoins(st.cost)}`}`;
      btn.addEventListener('click', () => {
        if (!this.garage.selectOrBuyStripe(st.id)) {
          this.showToast(`Tarvitset ${formatCoins(st.cost)} tähän teippaukseen!`);
          return;
        }
        if (!owned) {
          this.sound.playUpgrade();
          this.showroom.triggerInstallEffect('engine', `${st.icon} ${st.name} asennettu!`);
        } else {
          this.sound.playPickup();
        }
        this._renderGarage();
      });
      stripeRow.appendChild(btn);
    });
    panel.appendChild(stripeBlock);

    // 3. VANTEET (Custom Rims!)
    const rimBlock = document.createElement('div');
    rimBlock.innerHTML = `<div class="tune-section-title">🛞 VANTEET</div><div class="tune-row"></div>`;
    const rimRow = rimBlock.querySelector('.tune-row');
    RIM_DEFS.forEach((rm) => {
      const owned = this.garage.isRimOwned(rm.id);
      const active = this.garage.tuning.rim === rm.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tune-chip ${active ? 'active' : ''} ${!owned ? 'locked' : ''}`;
      btn.innerHTML = `<i class="tune-swatch" style="background:${rm.color}"></i>${rm.name}${
        owned ? '' : ` • ${formatCoins(rm.cost)}`
      }`;
      btn.addEventListener('click', () => {
        if (!this.garage.selectOrBuyRim(rm.id)) {
          this.showToast(`Tarvitset ${formatCoins(rm.cost)} näihin vanteisiin!`);
          return;
        }
        if (!owned) {
          this.sound.playUpgrade();
          this.showroom.triggerInstallEffect('tires', `🛞 ${rm.name} asennettu!`);
        } else {
          this.sound.playPickup();
        }
        this._renderGarage();
      });
      rimRow.appendChild(btn);
    });
    panel.appendChild(rimBlock);
  }

  _rewardCoins(amount, x, y, popupText = null, isStreetWin = false) {
    const scaled = Math.round(amount * this.garage.getEconomyMult());
    const txLabel = isStreetWin
      ? '🏁 Katukisan voitto'
      : popupText
      ? popupText.replace(/\s*\+\d+\s*€/, '').trim()
      : 'Palkkio';
    const gained = this.garage.addCoins(scaled, txLabel);
    if (gained <= 0) return;
    this._syncCoinUI();
    if (isFinite(x) && isFinite(y)) {
      const label = popupText ? popupText.replace(/\+\d+\s*€/, `+${gained} €`) : `+${gained} €`;
      this.coins.addPopup(x, y, label, '#4ade80');
    }
    if (isStreetWin) this._recordMission('street_win', 1);
    else if (popupText && popupText.includes('POLIISIPAKO')) this._recordMission('police_escape', 1);
  }

  _handleDriftBank(score, x, y, mult = 1) {
    const stats = this.garage.getCarStats();
    const earned = Math.min(180, Math.max(4, Math.round(score * 0.03 * stats.driftCoinMult * stats.economyMult)));
    this.garage.addCoins(earned, mult > 1 ? `💨 Sladi-combo ×${mult}` : '💨 Sladi-palkkio');
    this._syncCoinUI();
    this.sound.playCashRegister();
    const multTag = mult > 1 ? ` ×${mult}` : '';
    this.coins.addPopup(x, y, `SLADI${multTag} +${earned} €`, '#fde047');
    this._recordMission('drift_single', score);
    if (mult > 1) this._recordMission('combo_mult', mult);
  }

  _applyRandomRespray() {
    // Only resprays among paints the player actually owns (no free paints!)
    const ownedPool = CONFIG.CAR_COLORS.map((_, idx) => idx).filter(
      (idx) => idx !== this.selectedColorIdx && this.garage.isPaintOwned(idx)
    );
    if (!ownedPool.length) return;
    const nextIdx = ownedPool[Math.floor(Math.random() * ownedPool.length)];
    this.selectedColorIdx = nextIdx;
    if (this.playerCar) {
      this.playerCar.color = CONFIG.CAR_COLORS[nextIdx];
    }
    this._saveSettings();
    this.net.setLocalProfile(this.ui.wlNameInput?.value || '', nextIdx);
  }

  openMenu() {
    this.state = 'menu';
    this.sound.silenceContinuous();
    this.police.reset();
    this.stunt.reset();
    this.streetRace.reset();
    this.gta.resetSession();
    this.coins.clear();
    this._setMapSize(0);
    this.ui.hud.classList.add('hidden');
    this.ui.hud.classList.remove('is-2p');
    this.ui.hud2PWrap.classList.add('hidden');
    this.ui.hudStuntStats.classList.add('hidden');
    this.ui.streetRaceBar?.classList.add('hidden');
    this.ui.streetRaceInvite?.classList.add('hidden');
    this.ui.hudHpWrap?.classList.add('hidden');
    this.ui.hudDamageVignette?.classList.add('hidden');
    this.ui.taxiGigBar?.classList.add('hidden');
    this.ui.netStatusBadge?.classList.add('hidden');
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.finishOverlay.classList.add('hidden');
    this.ui.garageOverlay?.classList.add('hidden');
    this.ui.settingsOverlay?.classList.add('hidden');
    this.ui.profileOverlay?.classList.add('hidden');
    this.ui.countdown.classList.add('hidden');
    this.ui.menuOverlay.classList.remove('hidden');
    this._syncCoinUI();
    this._renderMenuColorPicker();
    this._renderTrackList();
    this._syncStartButton();
    this._syncTouchVisibility();
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.sound.silenceContinuous();
      if (this.ui.pauseSessionCoins) {
        this.ui.pauseSessionCoins.textContent = `💰 Tässä ajossa ansaittu: +${formatCoins(this.garage.sessionCoins)} (Kassa: ${formatCoins(this.garage.coins)})`;
      }
      this.ui.pauseOverlay.classList.remove('hidden');
      this._syncTouchVisibility();
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.ui.pauseOverlay.classList.add('hidden');
      this.ui.garageOverlay?.classList.add('hidden');
      this._syncTouchVisibility();
    }
  }

  async startSession(fromNet = false) {
    if (this.startingSession) return;
    if (this.net.isGuest && !fromNet) {
      this.showToast('⏳ Isäntä (P1) käynnistää ajon molemmille puhelimille!');
      return;
    }
    if (this.net.isHost && !fromNet) {
      this.net.broadcastStart({
        mode: this.mode,
        trackIdx: this.selectedTrackIdx,
        spawnIdx: this.selectedSpawnIdx,
        stuntIdx: this.selectedStuntIdx,
        laps: this.totalLaps,
        difficulty: this.difficulty,
        numRivals: this.numRivals,
        policeEnabled: this.police.enabled,
      });
    }
    this.startingSession = true;
    try {
      await this._startSessionInner();
    } finally {
      this.startingSession = false;
    }
  }

  async _startSessionInner() {
    document.activeElement?.blur?.();
    this.input.resetTouch();
    this.ui.menuOverlay.classList.add('hidden');
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.finishOverlay.classList.add('hidden');

    if (this.mode === 'race') {
      const defCheck = TRACK_DEFS[this.selectedTrackIdx];
      if (!this.garage.isTrackUnlocked(defCheck.id, defCheck.unlockCost || 0)) {
        this.selectedTrackIdx = 0;
      }
    }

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
    this.streetRace.reset();
    this.gta.resetSession();
    this.coins.clear();
    this.garage.resetSession();
    this.nearMissCooldowns.clear();
    this.airportVisited = false;
    this.cars = [];
    this.players = [];
    this.remoteCars.clear();
    this.raceTime = 0;
    this.finishGraceTimer = -1;

    const myUpgrades = this.garage.getCarStats();
    const onDriftBank = (score, x, y, mult) => this._handleDriftBank(score, x, y, mult);

    const isNetMP = this.net.isActive;
    const is2P = !isNetMP && this.playerCount === 2;
    this.input.setTwoPlayer(is2P);
    this.ui.hud.classList.remove('hidden');
    this.ui.hud.classList.toggle('is-2p', is2P);
    this.ui.hud2PWrap.classList.toggle('hidden', !is2P);
    this.ui.streetRaceBar?.classList.add('hidden');
    this.ui.streetRaceInvite?.classList.add('hidden');
    this.ui.taxiGigBar?.classList.add('hidden');
    this.ui.hudHpWrap?.classList.toggle('hidden', this.mode !== 'free' || is2P);
    this.ui.hudDamageVignette?.classList.add('hidden');
    this.ui.netStatusBadge?.classList.toggle('hidden', !isNetMP);

    const p1Color = CONFIG.CAR_COLORS[this.selectedColorIdx];
    const otherColors = CONFIG.CAR_COLORS.filter((_, idx) => idx !== this.selectedColorIdx);
    const p2Color = otherColors[0];

    // Helper: spawns ALL connected party players (2-8 iPhones!) at a list of slots
    const spawnNetRoster = (getSlotPos, weaponLoadout = false) => {
      const roster = this.net.roster.length
        ? this.net.roster
        : [{ id: this.net.localId, name: 'Sinä', colorIdx: this.selectedColorIdx }];
      roster.forEach((entry, idx) => {
        const pos = getSlotPos(idx);
        const col = CONFIG.CAR_COLORS[entry.colorIdx % CONFIG.CAR_COLORS.length] || p1Color;
        const isMe = entry.id === this.net.localId;
        const car = new Car({
          id: isMe ? 'player' : `remote_${entry.id}`,
          name: isMe ? `${entry.name}` : entry.name,
          role: isMe ? 'player' : 'remote',
          color: col,
          x: pos.x,
          y: pos.y,
          angle: pos.angle,
          upgrades: isMe ? myUpgrades : null,
          onDriftBank: isMe ? onDriftBank : null,
        });
        if (weaponLoadout === 'free') {
          car.oilCount = CONFIG.MAX_OIL;
          car.missileCount = CONFIG.MAX_MISSILES;
        } else if (weaponLoadout === 'none') {
          car.oilCount = 0;
          car.missileCount = 0;
        }
        this.cars.push(car);
        if (isMe) {
          this.players.push(car);
          this.playerCar = car;
        } else {
          this.remoteCars.set(entry.id, car);
        }
      });
      return roster.length;
    };

    if (this.mode === 'stunt') {
      // TEMPPURATA: Pilkon Ostoskeskus Cone Slalom / Gymkhana!
      this.activeTrack = null;
      this.ui.hudTopCenterPanel?.classList.remove('hidden');
      this.ui.hudRaceStats.classList.add('hidden');
      this.ui.hudStuntStats.classList.remove('hidden');
      this.ui.wantedBar.classList.add('hidden');
      this.ui.bustedWrap.classList.add('hidden');
      this._setMapSize(0);

      const course = STUNT_COURSES[this.selectedStuntIdx] || STUNT_COURSES[0];
      this.stunt.startCourse(course.id);
      const sp = this.stunt.startSpawn;
      const fwdX = Math.cos(sp.angle);
      const fwdY = Math.sin(sp.angle);
      const sideX = -Math.sin(sp.angle);
      const sideY = Math.cos(sp.angle);

      if (isNetMP) {
        const count = spawnNetRoster((idx) => {
          const row = Math.floor(idx / 2);
          const col = idx % 2 === 0 ? -2.6 : 2.6;
          return {
            x: sp.x - fwdX * row * 7.5 + sideX * col,
            y: sp.y - fwdY * row * 7.5 + sideY * col,
            angle: sp.angle,
          };
        }, 'none');
        this.showToast(`📱 ${count}P TEMPPURATA: ${course.name} — Pilkon Ostoskeskus!`);
      } else {
        const p1 = new Car({
          id: 'player',
          name: is2P ? 'Pelaaja 1' : 'Sinä',
          role: 'player',
          color: p1Color,
          x: sp.x,
          y: sp.y,
          angle: sp.angle,
          upgrades: myUpgrades,
          onDriftBank,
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
            x: sp.x + sideX * 5.2,
            y: sp.y + sideY * 5.2,
            angle: sp.angle,
          });
          p2.oilCount = 0;
          p2.missileCount = 0;
          this.players.push(p2);
          this.cars.push(p2);
        }
        this.showToast(`🚧 Pilkon Ostoskeskus: ${course.name} — Pujottele kartiot kaatamatta!`);
      }

      for (const c of this.cars) c.weather = 'clear';
      this.coins.spawnForStunt(this.stunt);
      this.state = 'countdown';
      this.countdownTimer = 2.6;
      this.lastCountdownBeep = 4;
      this.ui.countdown.classList.remove('hidden');
    } else if (this.mode === 'race') {
      const def = TRACK_DEFS[this.selectedTrackIdx];
      this.activeTrack = buildTrack(this.world, def);
      if (!this.activeTrack) {
        this.showToast('Radan rakennus epäonnistui tällä alueella — yritä uudelleen!');
        this.openMenu();
        return;
      }

      this.ui.hudTopCenterPanel?.classList.remove('hidden');
      this.ui.hudRaceStats.classList.remove('hidden');
      this.ui.hudStuntStats.classList.add('hidden');
      this.ui.wantedBar.classList.add('hidden');
      this.ui.bustedWrap.classList.add('hidden');
      this._setMapSize(0);

      const grid = this.activeTrack.startGrid;
      let gridCursor = 1;

      if (isNetMP) {
        gridCursor = spawnNetRoster((idx) => grid[idx % grid.length], 'race');
      } else {
        const p1 = new Car({
          id: 'player',
          name: is2P ? 'Pelaaja 1' : 'Sinä',
          role: 'player',
          color: p1Color,
          x: grid[0].x,
          y: grid[0].y,
          angle: grid[0].angle,
          upgrades: myUpgrades,
          onDriftBank,
        });
        this.players.push(p1);
        this.cars.push(p1);
        this.playerCar = p1;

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
      }

      const aiColors = otherColors.slice(is2P ? 1 : 0);
      const maxAI = Math.min(this.numRivals, Math.max(0, grid.length - gridCursor));
      // Match AI car upgrades to player's tuned Garage level so races stay tight & exciting at EVERY tier!
      const matchedAiUpgrades = {
        ...myUpgrades,
        bonusOil: 0,
        bonusMissiles: 0,
      };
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
            upgrades: matchedAiUpgrades,
          })
        );
      }

      // Enable gravel rally physics & weather physics (Rain / Snow-Ice) across the entire stage!
      const stageWeather = this.activeTrack.weather || 'clear';
      for (const c of this.cars) {
        c.forceGravel = this.activeTrack.surface === 'gravel';
        c.weather = stageWeather;
      }

      this.weapons.spawnPickups(this.activeTrack.pickupSpawns);
      this.coins.spawnForTrack(this.activeTrack);

      this.state = 'countdown';
      this.countdownTimer = 3.2;
      this.lastCountdownBeep = 4;
      this.ui.countdown.classList.remove('hidden');
      const condNote =
        stageWeather === 'snow'
          ? ' • ❄️ Liukas lumi/jää!'
          : stageWeather === 'rain'
          ? ' • 🌧️ Märkä tie!'
          : this.activeTrack.surface === 'gravel'
          ? ' • 🌲 Liukas sora!'
          : '';
      this.showToast(
        isNetMP
          ? `📱 ${this.net.playerCount}P MONINPELIKISA: ${def.name}${condNote}`
          : is2P
          ? `👥 KAKSINPELI: ${def.name} • P1 (WASD) vs P2 (Nuolet)!`
          : `🏁 ${def.name}${condNote} • Taso: ${CONFIG.DIFFICULTIES[this.difficulty]?.label || 'Normaali'}`
      );
    } else {
      // FREEMODE: clean top-center HUD (no clutter), compact minimap on narrow screens!
      this.activeTrack = null;
      this.ui.hudTopCenterPanel?.classList.add('hidden');
      this.ui.hudRaceStats.classList.add('hidden');
      this.ui.hudStuntStats.classList.add('hidden');
      const isShortScreen = window.innerHeight < 560 || window.innerWidth < 700;
      this._setMapSize(is2P || isShortScreen ? 0 : 1);

      // Populate Pilkon Ostoskeskus parking lot with interactive slalom cones in Freemode too!
      this.stunt.setupFreePlayCones();

      const zone = CONFIG.SPAWN_ZONES[this.selectedSpawnIdx];
      const pilkkoStartX = CONFIG.PILKKO_LOT.x - Math.cos(CONFIG.PILKKO_LOT.angle) * 124;
      const pilkkoStartY = CONFIG.PILKKO_LOT.y - Math.sin(CONFIG.PILKKO_LOT.angle) * 124;
      const spawn =
        zone.id === 'pilkko'
          ? { x: pilkkoStartX, y: pilkkoStartY, angle: CONFIG.PILKKO_LOT.angle }
          : zone.id === 'lentoasema'
          ? { x: -7700, y: -6260, angle: -0.95 }
          : this.world.getNearestRoadSpawn(zone.x, zone.y);

      const fwdX = Math.cos(spawn.angle);
      const fwdY = Math.sin(spawn.angle);
      const sideX = -Math.sin(spawn.angle);
      const sideY = Math.cos(spawn.angle);

      if (isNetMP) {
        spawnNetRoster((idx) => {
          const row = Math.floor(idx / 2);
          const col = idx % 2 === 0 ? -3.0 : 3.0;
          return {
            x: spawn.x - fwdX * row * 8.0 + sideX * col,
            y: spawn.y - fwdY * row * 8.0 + sideY * col,
            angle: spawn.angle,
          };
        }, 'free');
      } else {
        const p1 = new Car({
          id: 'player',
          name: is2P ? 'Pelaaja 1' : 'Sinä',
          role: 'player',
          color: p1Color,
          x: spawn.x,
          y: spawn.y,
          angle: spawn.angle,
          upgrades: myUpgrades,
          onDriftBank,
        });
        p1.oilCount = CONFIG.MAX_OIL + myUpgrades.bonusOil;
        p1.missileCount = CONFIG.MAX_MISSILES + myUpgrades.bonusMissiles;
        this.players.push(p1);
        this.cars.push(p1);
        this.playerCar = p1;

        if (is2P) {
          const p2 = new Car({
            id: 'player2',
            name: 'Pelaaja 2',
            role: 'player',
            color: p2Color,
            x: spawn.x + sideX * 5.8,
            y: spawn.y + sideY * 5.8,
            angle: spawn.angle,
          });
          p2.oilCount = CONFIG.MAX_OIL;
          p2.missileCount = CONFIG.MAX_MISSILES;
          this.players.push(p2);
          this.cars.push(p2);
        }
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
        isNetMP
          ? `📱 ${this.net.playerCount}P VAPAA AJO: ${zone.name} — Kaverit näkyvät kartalla!`
          : is2P
          ? `👥 Vapaa ajo: ${zone.name} — P1 (WASD) & P2 (Nuolet)!`
          : this.police.enabled
          ? `🚓 ${zone.name} — Haasta 🏁-autot katukisaan tai karkaa poliiseilta!`
          : `🛞 Vapaa ajo: ${zone.name} — koko Joensuu & spontaanit katukisat!`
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
    const segLen = this.activeTrack.totalLength / Math.max(1, numCps);
    let triggerFinishNow = false;

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      if (car.role === 'traffic' || car.role === 'police' || car.role === 'remote' || car.finished) continue;

      const targetCp = cps[car.nextCheckpoint];
      const dist = Math.hypot(car.x - targetCp.x, car.y - targetCp.y);

      // Also check lookahead checkpoint (next+1, except skipping finish line 0!) so wide drifts NEVER lose a lap!
      const lookIdx = (car.nextCheckpoint + 1) % numCps;
      const lookCp = cps[lookIdx];
      const hitLookahead =
        car.nextCheckpoint !== 0 &&
        lookIdx !== 0 &&
        Math.hypot(car.x - lookCp.x, car.y - lookCp.y) < lookCp.radius * 0.92;

      if (dist < targetCp.radius || hitLookahead) {
        if (hitLookahead) {
          car.nextCheckpoint = (lookIdx + 1) % numCps;
        } else {
          if (car.nextCheckpoint === 0) {
            const lapDuration = this.raceTime - car.lapStartTime;
            if (lapDuration < car.bestLapTime && lapDuration > 4) car.bestLapTime = lapDuration;
            car.lapStartTime = this.raceTime;

            if (car.lap >= this.totalLaps) {
              car.finished = true;
              car.finishTime = this.raceTime;
              car.lapProgress = this.activeTrack.totalLength;
              car.totalProgress = 1000000 - car.finishTime;
              if (car.role === 'player') {
                this.sound.playLapFanfare(true);
                if (this.net.isActive && this.remoteCars.size > 0) {
                  const allRemDone = [...this.remoteCars.values()].every((rc) => rc.finished);
                  if (allRemDone) {
                    triggerFinishNow = true;
                  } else if (this.finishGraceTimer < 0) {
                    this.finishGraceTimer = 7.0;
                    this.showToast(`🏁 MAALISSA! Odotetaan muiden maaliintuloa (7s)...`);
                  }
                } else if (this.players.length === 1 || this.players.every((pl) => pl.finished)) {
                  triggerFinishNow = true;
                } else if (this.finishGraceTimer < 0) {
                  this.finishGraceTimer = 7.0;
                  this.showToast(`🏁 ${car.name} MAALISSA! Toisella 7 sekuntia aikaa!`);
                }
              }
              continue;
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
      }

      // Continuous, meter-accurate lap progress -> 100% trustworthy live standings!
      const passedCps = car.nextCheckpoint === 0 ? numCps - 1 : car.nextCheckpoint - 1;
      const nextCp = cps[car.nextCheckpoint];
      const prevCp = cps[passedCps];
      const cpSpan = Math.max(10, Math.hypot(nextCp.x - prevCp.x, nextCp.y - prevCp.y));
      const distToNext = Math.hypot(car.x - nextCp.x, car.y - nextCp.y);
      const frac = Math.max(0, Math.min(0.99, 1 - distToNext / cpSpan));
      car.lapProgress = (passedCps + frac) * segLen;
      car.totalProgress = (car.lap - 1) * this.activeTrack.totalLength + car.lapProgress;
    }

    if (triggerFinishNow) {
      this._finishRace();
      return;
    }

    if (
      this.net.isActive &&
      this.playerCar?.finished &&
      [...this.remoteCars.values()].every((rc) => rc.finished)
    ) {
      this._finishRace();
      return;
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
      .filter((c) => c.role === 'player' || c.role === 'remote' || c.role === 'ai')
      .sort((a, b) => {
        // Finished cars ALWAYS rank strictly ahead of unfinished cars, ordered by exact finishTime!
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished) return -1;
        if (b.finished) return 1;
        if (b.lap !== a.lap) return b.lap - a.lap;
        return (b.lapProgress || 0) - (a.lapProgress || 0);
      });
  }

  _finishRace() {
    this.state = 'finished';
    this.sound.silenceContinuous();
    this._setMapSize(0);
    this._syncTouchVisibility();

    const standings = this._getStandings();
    this.ui.finishBadge.textContent = this.activeTrack.def.name.toUpperCase();

    const playerPos = standings.indexOf(this.playerCar) + 1;
    const basePodium = playerPos === 1 ? 170 : playerPos === 2 ? 95 : playerPos === 3 ? 55 : 25;
    const trackMult = this.activeTrack.def.prizeMult || 1.0;
    const podiumReward = Math.round(basePodium * trackMult * this.garage.getEconomyMult());
    this.garage.addCoins(
      podiumReward,
      `🏆 Kisa (${playerPos}. sija): ${this.activeTrack.def.name}`
    );
    this._syncCoinUI();

    if (this.players.length === 2) {
      const winner = standings[0];
      this.ui.finishTitle.textContent = `🏆 ${winner.name.toUpperCase()} VOITTI!`;
    } else {
      this.ui.finishTitle.textContent =
        playerPos === 1 ? '🏆 VOITTO! 1. SIJA!' : `🏁 ${playerPos}. SIJA!`;
    }

    if (this.ui.finishCoinsBanner) {
      this.ui.finishCoinsBanner.textContent = `💰 Palkinto +${formatCoins(podiumReward)} • Ajo yhteensä +${formatCoins(this.garage.sessionCoins)} (Kassa: ${formatCoins(this.garage.coins)})`;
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

    const baseMedal = summary.medal.includes('KULTA')
      ? 150
      : summary.medal.includes('HOPEA')
      ? 85
      : 40;
    const medalReward = Math.round(baseMedal * this.garage.getEconomyMult());
    this.garage.addCoins(medalReward, `🚧 Temppurata: ${summary.courseName}`);
    this._syncCoinUI();

    this.ui.finishBadge.textContent = `PILKON OSTOSKESKUS • ${summary.courseName.toUpperCase()}`;
    this.ui.finishTitle.textContent = `${summary.medal}  ${formatTime(summary.totalTime)}`;
    if (this.ui.finishCoinsBanner) {
      this.ui.finishCoinsBanner.textContent = `💰 Mitalipalkinto +${formatCoins(medalReward)} • Ajo yhteensä +${formatCoins(this.garage.sessionCoins)} (Kassa: ${formatCoins(this.garage.coins)})`;
    }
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
    if (this.ui.netStatusBadge) {
      this.ui.netStatusBadge.classList.toggle('hidden', !this.net.isActive);
      if (this.net.isActive) {
        const pingTxt = this.net.pingMs > 0 ? ` • ${this.net.pingMs}ms` : '';
        this.ui.netStatusBadge.textContent = `📱 ${this.net.playerCount}P HUONE${pingTxt}`;
      }
    }
    if (this.ui.streetRaceBar) {
      const srActive = this.mode === 'free' && this.streetRace.active;
      this.ui.streetRaceBar.classList.toggle('hidden', !srActive);
      if (srActive) {
        this.ui.streetRaceRival.textContent = `KATUKISA vs ${this.streetRace.challenger?.name || 'Vastustaja'}`;
        this.ui.streetRaceDist.textContent = `${Math.round(this.streetRace.playerDistToFinish)}m`;
        this.ui.streetRaceLead.textContent = this.streetRace.isPlayerLeading ? 'JOHDAT!' : 'TAKANA!';
      }
    }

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
    if (this.ui.hudCoins) this.ui.hudCoins.textContent = formatCoins(this.garage.coins);

    if (p.driftComboScore > 15) {
      this.ui.hudDriftBadge.classList.remove('hidden');
      const mult = p.comboMult || 1;
      const multStr = mult > 1 ? ` ×${mult}` : '';
      this.ui.hudDriftText.textContent =
        p.driftComboScore > 320
          ? `MEGA SLADI${multStr}!`
          : p.driftComboScore > 150
          ? `SUPER SLADI${multStr}!`
          : `SLADI${multStr}!`;
      this.ui.hudDriftPoints.textContent = `+${Math.round(p.driftComboScore * mult)}`;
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

      if (this.ui.hudHpWrap && this.ui.hudHpFill) {
        this.ui.hudHpWrap.classList.remove('hidden');
        const hpPct = Math.max(0, Math.min(100, Math.round((p.hp / (p.maxHp || 100)) * 100)));
        const isWarn = hpPct < 55 && hpPct >= 28;
        const isCrit = hpPct < 28;
        this.ui.hudHpFill.style.width = `${hpPct}%`;
        this.ui.hudHpFill.classList.toggle('warn', isWarn);
        this.ui.hudHpFill.classList.toggle('crit', isCrit);
        this.ui.hudHpWrap.classList.toggle('warn', isWarn);
        this.ui.hudHpWrap.classList.toggle('crit', isCrit);
        if (this.ui.hudHpPct) this.ui.hudHpPct.textContent = `${hpPct}%`;
        if (this.ui.hudHpLabel) {
          this.ui.hudHpLabel.textContent = isCrit
            ? '🔥 AUTO HAJOAA! HAE KORJAUS'
            : isWarn
            ? '⚠️ VAHINGOITTUNUT'
            : '🔧 AUTON KUNTO';
        }
        this.ui.hudDamageVignette?.classList.toggle('hidden', !isCrit);
      }

      if (this.ui.taxiGigBar) {
        const gig = this.gta.activeGig;
        this.ui.taxiGigBar.classList.toggle('hidden', !gig);
        if (gig) {
          const distM = Math.round(Math.hypot(gig.x - p.x, gig.y - p.y));
          this.ui.taxiGigDest.textContent = gig.destName;
          this.ui.taxiGigTime.textContent = `${Math.max(0, gig.timer).toFixed(1)}s`;
          this.ui.taxiGigDist.textContent = `${distM}m`;
        }
      }

      if (this.ui.streetRaceInvite) {
        const inv = this.streetRace.pendingInvite;
        this.ui.streetRaceInvite.classList.toggle('hidden', !inv);
        if (inv) {
          const pay = Math.round(inv.tier.reward * this.garage.getEconomyMult());
          this.ui.srInviteText.textContent = `🏁 ${inv.name} (${inv.tier.stars}) haastaa kisaan • ${pay} € (${Math.ceil(inv.timer)}s)`;
        }
      }

      const hasActiveEvent =
        stars > 0 ||
        !!this.gta.activeGig ||
        this.streetRace.active ||
        !!this.streetRace.pendingInvite;
      this.ui.hud.classList.toggle('has-event', hasActiveEvent);
    }
    if (this.mode !== 'free') {
      this.ui.streetRaceInvite?.classList.add('hidden');
      this.ui.hudDamageVignette?.classList.add('hidden');
      this.ui.hud.classList.remove('has-event');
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
      this._saveSettings();
      this._syncSettingsUI();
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
        if (this.weapons.dropOil(pl, this.sound)) {
          if (this.net.isActive && i === 0) this.net.sendWeapon('oil');
          if (this.mode === 'free') {
            this.police.reportOffense('ÖLJYLÄIKKÄ KADULLA', 50, this.sound, (m, s) => this.showToast(m, s, i), pl);
          }
        }
      }
      if (this.input.consumePlayerAction(i, 'missile')) {
        if (this.weapons.fireMissile(pl, this.sound)) {
          if (this.net.isActive && i === 0) this.net.sendWeapon('missile');
          if (this.mode === 'free') {
            this.police.reportOffense('OHJUKSEN LAUKAISU', 75, this.sound, (m, s) => this.showToast(m, s, i), pl, true);
          }
        }
      }
    }

    const simDt = this.mode === 'free' ? dt * this.gta.getTimeScale() : dt;

    // AI & Traffic (Guest receives AI poses from Host over WebRTC P2P!)
    const aiCars = [];
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (c.role === 'ai') {
        aiCars.push(c);
        if (!this.net.isGuest) {
          updateRaceAI(c, simDt, this.activeTrack, this.cars, this.weapons, this.sound, this.difficulty, this.playerCar);
        }
      } else if (c.role === 'traffic') {
        updateTrafficAI(c, simDt, this.world, this.cars);
      }
    }

    if (this.mode === 'free') {
      this.trafficMaintainTimer -= dt;
      if (this.trafficMaintainTimer <= 0) {
        this.trafficMaintainTimer = 1.5;
        maintainFreemodeTraffic(this.world, this.playerCar, this.cars, 18);
      }
      this.coins.maintainFreemode(this.world, this.playerCar, dt);
      const onCoinReward = (amt, x, y, lbl, isStreetWin) =>
        this._rewardCoins(amt, x, y, lbl, isStreetWin);
      this.police.update(
        simDt,
        this.playerCar,
        this.world,
        this.cars,
        this.sound,
        (m, s) => this.showToast(m, s, 0),
        onCoinReward
      );
      if (!isSplit) {
        const prevCoins = this.garage.coins;
        // Strict mutual exclusion: NEVER offer Taxi Gigs during Street Race, Race Invite, or ANY Police pursuit (1★+)!
        const busyForGta =
          this.streetRace.active ||
          !!this.streetRace.pendingInvite ||
          this.police.wantedLevel > 0;
        this.gta.update(
          dt,
          this.playerCar,
          this.world,
          this.police,
          this.garage,
          this.particles,
          this.sound,
          (m, s) => this.showToast(m, s, 0),
          onCoinReward,
          () => this._applyRandomRespray(),
          busyForGta
        );
        if (this.garage.coins !== prevCoins) this._syncCoinUI();
      }
      if (!this.net.isActive && this.players.length === 1) {
        try {
          // Strict mutual exclusion: NEVER offer Street Race during a Taxi Gig or ANY Police pursuit (1★+)!
          const busyForRace = !!this.gta.activeGig || this.police.wantedLevel > 0;
          this.streetRace.update(
            simDt,
            this.playerCar,
            this.world,
            this.cars,
            this.sound,
            (m, s) => this.showToast(m, s, 0),
            onCoinReward,
            busyForRace
          );
        } catch (err) {
          console.error('StreetRace error:', err);
          this.streetRace.reset();
        }
      }
    }

    // Update collectible Joensuu coins & rising popups in ALL modes!
    this.coins.update(dt, this.playerCar, this.garage, this.sound, this.mode === 'race', () => {
      this._recordMission('coin', 1);
    });

    // Addictive Driving Hooks: Near-Miss Traffic Combos, Speed & Airport Missions!
    if (this.playerCar && !this.playerCar.hazardState) {
      const p = this.playerCar;
      const kmh = p.speed * CONFIG.SPEED_TO_KMH;
      if (kmh >= 100 && this.frameCount % 10 === 0) {
        this._recordMission('speed_kmh', kmh);
      }
      if (!this.airportVisited && this.frameCount % 15 === 0 && isInsideAirportTarmac(p.x, p.y)) {
        this.airportVisited = true;
        this._recordMission('airport', 1);
      }

      // Near-Miss detection: skimming fast past traffic boosts combo multiplier (x1 -> x5) + pays +8 €!
      if (kmh >= 52) {
        const nowT = this.elapsedTime;
        for (let i = 0; i < this.cars.length; i++) {
          const other = this.cars[i];
          if (other.role !== 'traffic' && other.role !== 'police') continue;
          if (Math.abs((other.bridgeZ || 0) - (p.bridgeZ || 0)) > 1.1) continue;
          const dist = Math.hypot(other.x - p.x, other.y - p.y);
          if (dist > CONFIG.CAR_RADIUS * 2.05 && dist < 6.4) {
            const lastT = this.nearMissCooldowns.get(other.id) || -99;
            if (nowT - lastT > 3.5) {
              this.nearMissCooldowns.set(other.id, nowT);
              p.boostCombo(90);
              const bonus = Math.round((6 + Math.min(4, p.comboMult)) * this.garage.getEconomyMult());
              this.garage.addCoins(bonus, '⚡ Läheltä piti -ohitus');
              this._syncCoinUI();
              this.sound.playCoin(Math.min(7, p.comboMult + 2));
              this.coins.addPopup(p.x, p.y, `⚡ LÄHELTÄ PITI! ×${p.comboMult} (+${bonus} €)`, '#38bdf8');
              this._recordMission('nearmiss', 1);
              this._recordMission('combo_mult', p.comboMult);
            }
          }
        }
      }
    }

    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (c.role === 'remote') continue;
      if (c.role === 'ai' && this.net.isGuest) continue;
      const px = c.x, py = c.y;
      c.update(simDt, this.world, this.particles, this.sound);
      if (!isFinite(c.x) || !isFinite(c.y) || !isFinite(c.vx) || !isFinite(c.vy)) {
        c.x = isFinite(px) ? px : 0;
        c.y = isFinite(py) ? py : 0;
        c.vx = 0;
        c.vy = 0;
      }
    }

    if (this.net.isActive) {
      this.net.tick(dt, this.playerCar, this.remoteCars, aiCars);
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
        // Silently reset unbanked drift combo on very hard crashes (no spammy 'COMBO MENI!' popups!)
        if (impact > 0.65 && this.playerCar && this.playerCar.driftComboScore > 120) {
          this.playerCar.breakCombo();
        }
      },
      (otherCar, impact) => {
        if (this.mode === 'free' && impact > 11 && otherCar.role !== 'player' && otherCar.role !== 'remote') {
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
      (msg, shake) => this.showToast(msg, shake, 0),
      this.mode === 'free' && !isSplit
    );

    if (this.stunt.active) {
      const stuntCars = this.remoteCars.size > 0 ? [...this.players, ...this.remoteCars.values()] : this.players;
      this.stunt.update(
        simDt,
        stuntCars,
        this.sound,
        (msg, shake) => this.showToast(msg, shake, 0),
        (summary) => this._finishStunt(summary)
      );
    }

    this.weapons.update(
      simDt,
      this.cars,
      this.world,
      this.activeTrack,
      this.particles,
      this.sound,
      (msg, shake) => this.showToast(msg, shake, 0)
    );

    if (this.mode === 'race') {
      this._updateRaceProgress(simDt);
    }

    this.particles.update(simDt);

    // Engine/drift/turbo/gearbox audio driven by active player(s)
    const maxSpeedRatio = Math.max(...this.players.map((pl) => pl.speed / CONFIG.MAX_SPEED));
    const maxDrift = Math.max(...this.players.map((pl) => pl.driftAmount));
    const anyThrottle = this.players.some((pl) => pl.input.throttle > 0.1);
    const anyTurbo = this.players.some((pl) => pl.turboTimer > 0);
    this.sound.updateDriving(
      maxSpeedRatio,
      maxDrift,
      true,
      this.mode === 'free' ? this.police.sirenProximity : 0,
      dt,
      {
        throttleOn: anyThrottle,
        turboOn: anyTurbo,
        engineLv: this.garage.getLevel('engine'),
        turboLv: this.garage.getLevel('turbo'),
      }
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
    } catch (err) {
      console.error('Game step error:', err);
    }

    try {
      if (this.ui.garageOverlay && !this.ui.garageOverlay.classList.contains('hidden')) {
        this.showroom.render(
          dt,
          CONFIG.CAR_COLORS[this.selectedColorIdx],
          this.garage.upgrades,
          this.garage.getCarStats().tuning
        );
      }
      if (this.world.loadedSectors.size > 0) {
        const renderPlayers = this.state === 'menu' ? [] : this.players;
        const srObj = this.mode === 'free' && this.streetRace.active ? this.streetRace : null;
        const gtaObj = this.mode === 'free' && this.state !== 'menu' ? this.gta : null;
        this.renderer.renderWorld(
          this.world,
          this.state === 'menu' ? null : this.activeTrack,
          this.cars,
          this.weapons,
          this.particles,
          renderPlayers,
          this.elapsedTime,
          this.mode === 'free' ? this.police.bustedProgress : 0,
          this.stunt.active ? this.stunt : null,
          srObj,
          this.state === 'menu' ? null : this.coins,
          gtaObj
        );
        // Throttle radar minimap redraw to 15 FPS (every 4th frame) for silky 60 FPS in 2P & iPhone!
        if (this.state !== 'menu' && this.state !== 'loading' && this.frameCount % 4 === 0) {
          this.renderer.renderMinimap(
            this.world,
            this.activeTrack,
            this.cars,
            this.players,
            this.mapSizes[this.mapSizeIdx],
            this.elapsedTime,
            srObj,
            gtaObj
          );
        }
      }
    } catch (err) {
      console.error('Game render error:', err);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new GameApp();
});
