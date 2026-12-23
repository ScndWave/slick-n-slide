/**
 * Wireless Multi-iPhone Party Room Manager (WebRTC P2P Star Topology — 2 to 8 Players!).
 *
 * Host creates ONE 4-digit Room Code (e.g. 4821) and shares it with any number of friends
 * (up to 8 iPhones/Macs/PCs). Everyone joins the same room code!
 * - Host relays compact 30 Hz world snapshots (all player cars + AI) & weapon events to all guests.
 * - Also preserves 100% server-free Offline Local Wi-Fi / Hotspot SDP fallback for 2 devices.
 */

const PEER_PREFIX = 'sns-joensuu-room-';
const MAX_ROOM_PLAYERS = 8;
const PEERJS_CDNS = [
  'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
  'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
];

let peerJsPromise = null;

function loadPeerJS() {
  if (typeof window !== 'undefined' && window.Peer) {
    return Promise.resolve(window.Peer);
  }
  if (peerJsPromise) return peerJsPromise;
  peerJsPromise = new Promise((resolve, reject) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= PEERJS_CDNS.length) {
        peerJsPromise = null;
        reject(new Error('Ei verkkoyhteyttä — käytä Ilman nettiä (LAN) -tilaa!'));
        return;
      }
      const script = document.createElement('script');
      script.src = PEERJS_CDNS[idx++];
      script.async = true;
      script.onload = () => {
        if (window.Peer) resolve(window.Peer);
        else tryNext();
      };
      script.onerror = () => tryNext();
      document.head.appendChild(script);
    };
    tryNext();
  });
  return peerJsPromise;
}

function encodeSDP(desc) {
  const json = JSON.stringify({ t: desc.type, s: desc.sdp });
  return btoa(unescape(encodeURIComponent(json)));
}

function decodeSDP(code) {
  const clean = (code || '').trim();
  const json = decodeURIComponent(escape(atob(clean)));
  const obj = JSON.parse(json);
  return { type: obj.t, sdp: obj.s };
}

function packCarState(id, car) {
  return {
    id,
    x: Math.round(car.x * 100) / 100,
    y: Math.round(car.y * 100) / 100,
    vx: Math.round(car.vx * 100) / 100,
    vy: Math.round(car.vy * 100) / 100,
    a: Math.round(car.angle * 1000) / 1000,
    av: Math.round(car.angVel * 100) / 100,
    dr: Math.round(car.driftAmount * 100) / 100,
    tb: car.turboTimer > 0 ? 1 : 0,
    br: car.input?.throttle < -0.1 ? 1 : 0,
    sp: car.spinoutTimer > 0 ? 1 : 0,
    hz: car.hazardState || '',
    fz: Math.round((car.fallZ || 0) * 100) / 100,
    ob: car.onBridge ? 1 : 0,
    bz: Math.round((car.bridgeZ || 0) * 10) / 10,
    lap: car.lap,
    cp: car.nextCheckpoint,
    fin: car.finished ? 1 : 0,
    ft: car.finishTime,
    pr: Math.round(car.totalProgress),
    sc: car.totalDriftScore + car.driftComboScore,
  };
}

export class NetworkManager {
  constructor() {
    this.role = null;          // null | 'host' | 'guest'
    this.mode = null;          // null | 'room' | 'offline'
    this.connected = false;
    this.roomCode = '';
    this.pingMs = 0;

    this.localId = 'p1';
    this.localName = '';
    this.localColorIdx = 0;
    this.nextGuestNum = 2;

    // Ordered party roster: [{ id, name, colorIdx, isHost }]
    this.roster = [];

    // PeerJS connections
    this.peer = null;
    this.hostConn = null;          // Guest -> Host DataConnection
    this.guestConns = new Map();   // Host: playerId -> DataConnection

    // Native RTCPeerConnection (100% Offline 2-device LAN fallback)
    this.pc = null;
    this.dc = null;

    // Latest interpolated states for every remote playerId
    this.remoteStates = new Map();
    this.remoteAiStates = null;

    this.sendAccum = 0;
    this.aiSendAccum = 0;
    this.pingAccum = 0;

    this.onStatus = null;       // (text, isConnected, isError)
    this.onRosterChange = null; // (roster)
    this.onMessage = null;      // (msg)
  }

  get playerCount() {
    return this.roster.length;
  }

  get isActive() {
    return this.connected && this.roster.length >= 2 && (this.role === 'host' || this.role === 'guest');
  }

  get isHost() {
    return this.role === 'host' && this.connected;
  }

  get isGuest() {
    return this.role === 'guest' && this.connected;
  }

  setLocalProfile(name, colorIdx) {
    const cleanName = (name || '').trim().slice(0, 14);
    this.localName = cleanName;
    if (typeof colorIdx === 'number') this.localColorIdx = colorIdx;

    if (this.role === 'host') {
      const me = this.roster.find((p) => p.id === this.localId);
      if (me) {
        me.name = cleanName || 'P1 (Isäntä)';
        me.colorIdx = this.localColorIdx;
        this._broadcastRoster();
      }
    } else if (this.role === 'guest' && this.connected) {
      this._sendToHost({
        type: 'profile',
        id: this.localId,
        name: cleanName,
        colorIdx: this.localColorIdx,
      });
    }
  }

  disconnect(silent = false) {
    try {
      for (const conn of this.guestConns.values()) {
        try { conn.close(); } catch {}
      }
    } catch {}
    try { if (this.hostConn) this.hostConn.close(); } catch {}
    try { if (this.peer) this.peer.destroy(); } catch {}
    try { if (this.dc) this.dc.close(); } catch {}
    try { if (this.pc) this.pc.close(); } catch {}

    this.guestConns.clear();
    this.remoteStates.clear();
    this.hostConn = null;
    this.peer = null;
    this.pc = null;
    this.dc = null;
    this.connected = false;
    this.role = null;
    this.mode = null;
    this.roomCode = '';
    this.localId = 'p1';
    this.nextGuestNum = 2;
    this.roster = [];
    this.remoteAiStates = null;
    this.pingMs = 0;

    this.onRosterChange?.([]);
    if (!silent) {
      this.onStatus?.('Ei yhteyttä', false, false);
    }
  }

  // =========================================================================
  // MODE 1: MULTI-IPHONE PARTY ROOM (4-Digit Room Code — 2 to 8 Players!)
  // =========================================================================
  async hostRoom(name = '', colorIdx = 0) {
    this.disconnect(true);
    this.role = 'host';
    this.mode = 'room';
    this.localId = 'p1';
    this.localName = (name || '').trim().slice(0, 14);
    this.localColorIdx = colorIdx;
    this.nextGuestNum = 2;
    this.roster = [
      {
        id: 'p1',
        name: this.localName || 'P1 (Isäntä)',
        colorIdx: this.localColorIdx,
        isHost: true,
      },
    ];
    this.onRosterChange?.([...this.roster]);
    this.onStatus?.('Avataan moninpelihuonetta...', false, false);

    try {
      const PeerCtor = await loadPeerJS();
      const code = String(Math.floor(1000 + Math.random() * 9000));
      this.roomCode = code;

      return await new Promise((resolve, reject) => {
        const peer = new PeerCtor(PEER_PREFIX + code, {
          debug: 0,
          config: {
            iceServers: [
              { urls: 'stun:stun.l.google.com:19302' },
              { urls: 'stun:stun1.l.google.com:19302' },
            ],
          },
        });
        this.peer = peer;

        peer.on('open', () => {
          this.onStatus?.(`Huone ${code} auki! Jaa koodi kavereille (max ${MAX_ROOM_PLAYERS} pelaajaa)`, false, false);
          resolve(code);
        });

        peer.on('connection', (conn) => {
          if (this.roster.length >= MAX_ROOM_PLAYERS) {
            conn.on('open', () => {
              try { conn.send({ type: 'full' }); } catch {}
              setTimeout(() => { try { conn.close(); } catch {} }, 250);
            });
            return;
          }
          const num = this.nextGuestNum++;
          const guestId = `p${num}`;
          this._wireHostGuestConn(guestId, num, conn);
        });

        peer.on('error', (err) => {
          const msg =
            err?.type === 'unavailable-id'
              ? 'Huonekoodi varattu — yritä uudelleen!'
              : `Yhteysvirhe: ${err?.message || err?.type || 'tuntematon'}`;
          this.onStatus?.(msg, false, true);
          reject(new Error(msg));
        });
      });
    } catch (err) {
      this.onStatus?.(err.message, false, true);
      throw err;
    }
  }

  _wireHostGuestConn(guestId, num, conn) {
    conn.on('open', () => {
      this.guestConns.set(guestId, conn);
      this.connected = this.guestConns.size > 0;
      const defaultColor = (num - 1) % 6;
      this.roster.push({
        id: guestId,
        name: `Pelaaja ${num}`,
        colorIdx: defaultColor,
        isHost: false,
      });

      // Tell the newly joined phone its assigned ID + full roster
      try {
        conn.send({
          type: 'welcome',
          yourId: guestId,
          roster: this.roster,
        });
      } catch {}

      this._broadcastRoster();
      this._updateHostStatus();
    });

    conn.on('data', (msg) => this._handleHostReceive(guestId, msg));

    const cleanup = () => {
      if (!this.guestConns.has(guestId)) return;
      this.guestConns.delete(guestId);
      this.remoteStates.delete(guestId);
      this.roster = this.roster.filter((p) => p.id !== guestId);
      this.connected = this.guestConns.size > 0;
      this._broadcastRoster();
      this._broadcastToGuests({ type: 'player_left', id: guestId });
      this.onMessage?.({ type: 'player_left', id: guestId });
      this._updateHostStatus();
    };

    conn.on('close', cleanup);
    conn.on('error', cleanup);
  }

  _updateHostStatus() {
    const cnt = this.roster.length;
    if (cnt >= 2) {
      this.onStatus?.(
        `✅ ${cnt} pelaajaa huoneessa ${this.roomCode}! Valitse tila ja paina KÄYNNISTÄ!`,
        true,
        false
      );
    } else if (this.roomCode) {
      this.onStatus?.(`Huone ${this.roomCode} auki — odotetaan pelaajia...`, false, false);
    }
  }

  async joinRoom(codeRaw, name = '', colorIdx = 1) {
    const code = String(codeRaw || '').replace(/\D/g, '').slice(0, 6);
    if (code.length < 4) {
      const msg = 'Syötä 4-numeroinen huonekoodi!';
      this.onStatus?.(msg, false, true);
      throw new Error(msg);
    }

    this.disconnect(true);
    this.role = 'guest';
    this.mode = 'room';
    this.roomCode = code;
    this.localName = (name || '').trim().slice(0, 14);
    this.localColorIdx = colorIdx;
    this.onStatus?.(`Liitytään huoneeseen ${code}...`, false, false);

    try {
      const PeerCtor = await loadPeerJS();
      return await new Promise((resolve, reject) => {
        const peer = new PeerCtor({
          debug: 0,
          config: {
            iceServers: [
              { urls: 'stun:stun.l.google.com:19302' },
              { urls: 'stun:stun1.l.google.com:19302' },
            ],
          },
        });
        this.peer = peer;

        const timeout = setTimeout(() => {
          if (!this.connected) {
            this.onStatus?.(`Huonetta ${code} ei löytynyt — tarkista koodi!`, false, true);
            reject(new Error('Yhteys aikakatkaistiin'));
          }
        }, 12000);

        peer.on('open', () => {
          const conn = peer.connect(PEER_PREFIX + code, { reliable: false, serialization: 'json' });
          this.hostConn = conn;

          conn.on('open', () => {
            clearTimeout(timeout);
            this.connected = true;
            this.onStatus?.(`✅ Liitytty huoneeseen ${code}! Odotetaan isännän käynnistystä...`, true, false);
            resolve();
          });

          conn.on('data', (msg) => this._handleGuestReceive(msg));

          conn.on('close', () => {
            this.connected = false;
            this.roster = [];
            this.onRosterChange?.([]);
            this.onStatus?.('Yhteys pelihuoneeseen katkesi.', false, true);
            this.onMessage?.({ type: 'disconnected' });
          });

          conn.on('error', () => {
            this.connected = false;
            this.onStatus?.('Yhteysvirhe pelihuoneeseen.', false, true);
          });
        });

        peer.on('error', (err) => {
          clearTimeout(timeout);
          const msg =
            err?.type === 'peer-unavailable'
              ? `Huonetta ${code} ei löydy — tarkista koodi!`
              : `Yhteysvirhe: ${err?.message || err?.type || 'tuntematon'}`;
          this.onStatus?.(msg, false, true);
          reject(new Error(msg));
        });
      });
    } catch (err) {
      this.onStatus?.(err.message, false, true);
      throw err;
    }
  }

  // =========================================================================
  // MODE 2: 100% OFFLINE LOCAL WI-FI / HOTSPOT (Native RTCPeerConnection SDP)
  // =========================================================================
  _waitForIceGathering(pc) {
    return new Promise((resolve) => {
      if (pc.iceGatheringState === 'complete') {
        resolve();
        return;
      }
      const timer = setTimeout(resolve, 2600);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timer);
          resolve();
        }
      };
    });
  }

  async createOfflineOffer(name = '', colorIdx = 0) {
    this.disconnect(true);
    this.role = 'host';
    this.mode = 'offline';
    this.localId = 'p1';
    this.localName = (name || '').trim().slice(0, 14);
    this.localColorIdx = colorIdx;
    this.roster = [
      { id: 'p1', name: this.localName || 'P1 (Isäntä)', colorIdx, isHost: true },
    ];
    this.onStatus?.('Luodaan paikallista Wi-Fi-kutsua...', false, false);

    const pc = new RTCPeerConnection({ iceServers: [] });
    this.pc = pc;
    const dc = pc.createDataChannel('slick-mp', { ordered: false, maxRetransmits: 0 });
    this.dc = dc;
    this._wireNativeDC(dc);

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this._waitForIceGathering(pc);

    this.onStatus?.('Lähetä kutsukoodi kaverille (AirDrop / Viesti) ja liitä vastaus alle!', false, false);
    return encodeSDP(pc.localDescription);
  }

  async acceptOfflineOffer(offerCode, name = '', colorIdx = 1) {
    this.disconnect(true);
    this.role = 'guest';
    this.mode = 'offline';
    this.localId = 'p2';
    this.localName = (name || '').trim().slice(0, 14);
    this.localColorIdx = colorIdx;
    this.onStatus?.('Käsitellään paikallista kutsua...', false, false);

    const pc = new RTCPeerConnection({ iceServers: [] });
    this.pc = pc;
    pc.ondatachannel = (ev) => {
      this.dc = ev.channel;
      this._wireNativeDC(ev.channel);
    };

    const offer = decodeSDP(offerCode);
    await pc.setRemoteDescription(offer);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await this._waitForIceGathering(pc);

    this.onStatus?.('Lähetä tämä vastauskoodi takaisin isännälle!', false, false);
    return encodeSDP(pc.localDescription);
  }

  async completeOfflineAnswer(answerCode) {
    if (!this.pc) throw new Error('Luo ensin kutsukoodi!');
    const answer = decodeSDP(answerCode);
    await this.pc.setRemoteDescription(answer);
    this.onStatus?.('Muodostetaan paikallista P2P-yhteyttä...', false, false);
  }

  _wireNativeDC(dc) {
    dc.onopen = () => {
      this.connected = true;
      if (this.role === 'host') {
        this.roster = [
          { id: 'p1', name: this.localName || 'P1 (Isäntä)', colorIdx: this.localColorIdx, isHost: true },
          { id: 'p2', name: 'Pelaaja 2', colorIdx: (this.localColorIdx + 1) % 6, isHost: false },
        ];
        this._sendRawOffline({ type: 'welcome', yourId: 'p2', roster: this.roster });
        this.onRosterChange?.([...this.roster]);
        this.onStatus?.('✅ Paikallinen Wi-Fi P2P yhdistetty! Paina KÄYNNISTÄ!', true, false);
      } else {
        this.onStatus?.('✅ Paikallinen Wi-Fi P2P yhdistetty! Odotetaan isäntää...', true, false);
      }
    };
    dc.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (this.role === 'host') this._handleHostReceive('p2', msg);
        else this._handleGuestReceive(msg);
      } catch {}
    };
    dc.onclose = () => {
      this.connected = false;
      this.roster = [];
      this.onRosterChange?.([]);
      this.onStatus?.('Paikallinen yhteys katkesi.', false, true);
      this.onMessage?.({ type: 'disconnected' });
    };
  }

  // =========================================================================
  // LOW-LEVEL SEND HELPERS
  // =========================================================================
  _sendRawOffline(msg) {
    if (this.dc && this.dc.readyState === 'open') {
      try { this.dc.send(JSON.stringify(msg)); } catch {}
    }
  }

  _sendToHost(msg) {
    if (!this.connected) return;
    if (this.mode === 'room' && this.hostConn && this.hostConn.open) {
      try { this.hostConn.send(msg); } catch {}
    } else if (this.mode === 'offline') {
      this._sendRawOffline(msg);
    }
  }

  _broadcastToGuests(msg, excludeId = null) {
    if (!this.connected) return;
    if (this.mode === 'room') {
      for (const [gid, conn] of this.guestConns.entries()) {
        if (gid === excludeId) continue;
        if (conn && conn.open) {
          try { conn.send(msg); } catch {}
        }
      }
    } else if (this.mode === 'offline' && excludeId !== 'p2') {
      this._sendRawOffline(msg);
    }
  }

  _broadcastRoster() {
    this.onRosterChange?.([...this.roster]);
    this._broadcastToGuests({ type: 'roster', roster: this.roster });
  }

  broadcastStart(cfg) {
    if (!this.isHost) return;
    this._broadcastToGuests({
      type: 'start',
      ...cfg,
      roster: this.roster,
    });
  }

  sendWeapon(kind) {
    if (!this.isActive) return;
    const msg = { type: 'weapon', kind, fromId: this.localId };
    if (this.role === 'host') {
      this._broadcastToGuests(msg);
    } else {
      this._sendToHost(msg);
    }
  }

  // =========================================================================
  // MESSAGE HANDLERS (HOST HUB & GUEST CLIENT)
  // =========================================================================
  _handleHostReceive(fromId, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'ping') {
      const conn = this.guestConns.get(fromId);
      if (this.mode === 'room' && conn?.open) {
        try { conn.send({ type: 'pong', t: msg.t }); } catch {}
      } else if (this.mode === 'offline') {
        this._sendRawOffline({ type: 'pong', t: msg.t });
      }
      return;
    }
    if (msg.type === 'pong') {
      this.pingMs = Math.max(1, Math.round((performance.now() - msg.t) * 0.5));
      return;
    }
    if (msg.type === 'car') {
      this.remoteStates.set(fromId, { ...msg, id: fromId, rxTime: performance.now() });
      return;
    }
    if (msg.type === 'profile') {
      const p = this.roster.find((r) => r.id === fromId);
      if (p) {
        if (msg.name) p.name = String(msg.name).trim().slice(0, 14);
        if (typeof msg.colorIdx === 'number') p.colorIdx = msg.colorIdx;
        this._broadcastRoster();
      }
      return;
    }
    if (msg.type === 'weapon') {
      const relay = { type: 'weapon', kind: msg.kind, fromId };
      // Relay weapon event to all OTHER guests and notify local Host game!
      this._broadcastToGuests(relay, fromId);
      this.onMessage?.(relay);
      return;
    }
    this.onMessage?.({ ...msg, fromId });
  }

  _handleGuestReceive(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'full') {
      this.onStatus?.('Huone on täynnä (max 8 pelaajaa)!', false, true);
      this.disconnect(true);
      return;
    }
    if (msg.type === 'ping') {
      this._sendToHost({ type: 'pong', t: msg.t });
      return;
    }
    if (msg.type === 'pong') {
      this.pingMs = Math.max(1, Math.round((performance.now() - msg.t) * 0.5));
      return;
    }
    if (msg.type === 'welcome') {
      this.localId = msg.yourId || 'p2';
      this.roster = msg.roster || [];
      this.onRosterChange?.([...this.roster]);
      // Send our chosen nickname & color back to Host right away!
      this._sendToHost({
        type: 'profile',
        id: this.localId,
        name: this.localName,
        colorIdx: this.localColorIdx,
      });
      this.onStatus?.(
        `✅ Liitytty huoneeseen ${this.roomCode || 'LAN'} (${this.roster.length} pelaajaa)! Odotetaan isäntää...`,
        true,
        false
      );
      return;
    }
    if (msg.type === 'roster') {
      this.roster = msg.roster || [];
      this.onRosterChange?.([...this.roster]);
      this.onStatus?.(
        `✅ Huoneessa ${this.roster.length} pelaajaa! Odotetaan isännän käynnistystä...`,
        true,
        false
      );
      return;
    }
    if (msg.type === 'world') {
      const now = performance.now();
      if (Array.isArray(msg.players)) {
        for (let i = 0; i < msg.players.length; i++) {
          const st = msg.players[i];
          if (!st || st.id === this.localId) continue;
          this.remoteStates.set(st.id, { ...st, rxTime: now });
        }
      }
      if (Array.isArray(msg.ai)) {
        this.remoteAiStates = msg.ai;
      }
      return;
    }
    if (msg.type === 'player_left') {
      this.remoteStates.delete(msg.id);
      this.onMessage?.(msg);
      return;
    }
    this.onMessage?.(msg);
  }

  // =========================================================================
  // 30 Hz MULTI-PLAYER SYNC & 60 FPS SMOOTH INTERPOLATION
  // =========================================================================
  tick(dt, localCar, remoteCarsMap, aiCars = []) {
    if (!this.isActive || !localCar) return;

    // Periodic ping check
    this.pingAccum += dt;
    if (this.pingAccum >= 2.0) {
      this.pingAccum = 0;
      const pingMsg = { type: 'ping', t: performance.now() };
      if (this.role === 'host') this._broadcastToGuests(pingMsg);
      else this._sendToHost(pingMsg);
    }

    // 1. Outbound sync (~30 Hz)
    this.sendAccum += dt;
    if (this.sendAccum >= 0.033) {
      this.sendAccum = 0;
      const myState = packCarState(this.localId, localCar);

      if (this.role === 'host') {
        // Host relays ALL players (Host + every Guest) + optional AI rivals in one compact snapshot!
        const allPlayerStates = [myState];
        for (const st of this.remoteStates.values()) {
          allPlayerStates.push(st);
        }
        let aiPack = undefined;
        if (aiCars.length > 0) {
          this.aiSendAccum += 0.033;
          if (this.aiSendAccum >= 0.066) {
            this.aiSendAccum = 0;
            aiPack = aiCars.map((c) => ({
              id: c.id,
              x: Math.round(c.x * 10) / 10,
              y: Math.round(c.y * 10) / 10,
              vx: Math.round(c.vx * 10) / 10,
              vy: Math.round(c.vy * 10) / 10,
              a: Math.round(c.angle * 100) / 100,
              lap: c.lap,
              fin: c.finished ? 1 : 0,
              ft: c.finishTime,
              pr: Math.round(c.totalProgress),
            }));
          }
        }
        this._broadcastToGuests({ type: 'world', players: allPlayerStates, ai: aiPack });
      } else {
        this._sendToHost({ type: 'car', ...myState });
      }
    }

    // 2. Smoothly interpolate + dead-reckon ALL remote players' Mini Coopers at 60 FPS!
    if (remoteCarsMap) {
      const now = performance.now();
      for (const [pid, remoteCar] of remoteCarsMap.entries()) {
        const s = this.remoteStates.get(pid);
        if (!s) continue;
        const ageSec = Math.min(0.18, Math.max(0, (now - s.rxTime) / 1000));
        const targetX = s.x + s.vx * ageSec;
        const targetY = s.y + s.vy * ageSec;
        const dist = Math.hypot(targetX - remoteCar.x, targetY - remoteCar.y);

        if (dist > 38) {
          remoteCar.x = targetX;
          remoteCar.y = targetY;
        } else {
          const blend = Math.min(1, dt * 16);
          remoteCar.x += (targetX - remoteCar.x) * blend;
          remoteCar.y += (targetY - remoteCar.y) * blend;
        }

        let da = s.a - remoteCar.angle;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        remoteCar.angle += da * Math.min(1, dt * 18);

        remoteCar.vx = s.vx;
        remoteCar.vy = s.vy;
        remoteCar.speed = Math.hypot(s.vx, s.vy);
        remoteCar.angVel = s.av;
        remoteCar.driftAmount = s.dr;
        remoteCar.turboTimer = s.tb ? 0.25 : 0;
        remoteCar.input.throttle = s.br ? -1 : s.vx || s.vy ? 1 : 0;
        remoteCar.spinoutTimer = s.sp ? 0.2 : 0;
        remoteCar.hazardState = s.hz || null;
        remoteCar.fallZ = s.fz || 0;
        remoteCar.onBridge = !!s.ob;
        remoteCar.bridgeZ = s.bz || 0;
        remoteCar.lap = s.lap ?? remoteCar.lap;
        remoteCar.nextCheckpoint = s.cp ?? remoteCar.nextCheckpoint;
        remoteCar.finished = !!s.fin;
        remoteCar.finishTime = s.ft ?? remoteCar.finishTime;
        remoteCar.totalProgress = s.pr ?? remoteCar.totalProgress;
        remoteCar.totalDriftScore = s.sc ?? remoteCar.totalDriftScore;
      }
    }

    // 3. Guest smoothly applies Host's AI rivals!
    if (this.role === 'guest' && this.remoteAiStates && aiCars.length > 0) {
      for (let i = 0; i < this.remoteAiStates.length; i++) {
        const st = this.remoteAiStates[i];
        const car = aiCars.find((c) => c.id === st.id);
        if (!car) continue;
        const dist = Math.hypot(st.x - car.x, st.y - car.y);
        if (dist > 30) {
          car.x = st.x;
          car.y = st.y;
        } else {
          const b = Math.min(1, dt * 12);
          car.x += (st.x - car.x) * b;
          car.y += (st.y - car.y) * b;
        }
        let da = st.a - car.angle;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        car.angle += da * Math.min(1, dt * 14);
        car.vx = st.vx;
        car.vy = st.vy;
        car.speed = Math.hypot(st.vx, st.vy);
        car.lap = st.lap;
        car.finished = !!st.fin;
        car.finishTime = st.ft;
        car.totalProgress = st.pr;
      }
    }
  }
}
