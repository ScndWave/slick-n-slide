/**
 * Wireless 2-iPhone Peer-to-Peer Multiplayer Manager (WebRTC DataChannel).
 *
 * Supports TWO zero-maintenance ways to link two iPhones (or iPhone + Mac/PC):
 *  1. Quick 4-Digit Room Code (PeerJS WebRTC signaling -> direct P2P over local Wi-Fi/internet).
 *  2. 100% Offline Local Wi-Fi / Hotspot Mode (native browser RTCPeerConnection SDP copy/AirDrop
 *     handshake — ZERO external servers needed!).
 *
 * Designed as an isolated transport adapter so native Apple MultipeerConnectivity (Capacitor iOS)
 * can drop in later without changing game logic.
 */

const PEER_PREFIX = 'sns-joensuu-2p-';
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

export class NetworkManager {
  constructor() {
    this.role = null;          // null | 'host' | 'guest'
    this.mode = null;          // null | 'room' | 'offline'
    this.connected = false;
    this.roomCode = '';
    this.pingMs = 0;

    // PeerJS objects (Room Code mode)
    this.peer = null;
    this.conn = null;

    // Native RTCPeerConnection objects (100% Offline LAN mode)
    this.pc = null;
    this.dc = null;

    this.remoteState = null;
    this.remoteAiStates = null;
    this.remoteColorIdx = 1;
    this.sendAccum = 0;
    this.aiSendAccum = 0;
    this.pingAccum = 0;

    this.onStatus = null;      // (stateText, isConnected, isError)
    this.onMessage = null;     // (msg)
  }

  get isActive() {
    return this.connected && (this.role === 'host' || this.role === 'guest');
  }

  get isHost() {
    return this.connected && this.role === 'host';
  }

  get isGuest() {
    return this.connected && this.role === 'guest';
  }

  disconnect(silent = false) {
    try {
      if (this.conn) this.conn.close();
    } catch {}
    try {
      if (this.peer) this.peer.destroy();
    } catch {}
    try {
      if (this.dc) this.dc.close();
    } catch {}
    try {
      if (this.pc) this.pc.close();
    } catch {}

    this.peer = null;
    this.conn = null;
    this.pc = null;
    this.dc = null;
    this.connected = false;
    this.role = null;
    this.mode = null;
    this.roomCode = '';
    this.remoteState = null;
    this.remoteAiStates = null;
    this.pingMs = 0;
    if (!silent) {
      this.onStatus?.('Ei yhteyttä', false, false);
    }
  }

  // =========================================================================
  // MODE 1: QUICK 4-DIGIT ROOM CODE (PeerJS WebRTC P2P)
  // =========================================================================
  async hostRoom() {
    this.disconnect(true);
    this.role = 'host';
    this.mode = 'room';
    this.onStatus?.('Avataan langatonta huonetta...', false, false);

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
          this.onStatus?.(`Huone ${code} auki — syötä koodi toiseen iPhoneen!`, false, false);
          resolve(code);
        });

        peer.on('connection', (conn) => {
          if (this.conn) {
            try { this.conn.close(); } catch {}
          }
          this.conn = conn;
          this._wirePeerConn(conn);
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

  async joinRoom(codeRaw) {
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
    this.onStatus?.(`Yhdistetään huoneeseen ${code}...`, false, false);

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
          this.conn = conn;
          this._wirePeerConn(conn, () => {
            clearTimeout(timeout);
            resolve();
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

  _wirePeerConn(conn, onOpenCb) {
    conn.on('open', () => {
      this.connected = true;
      this.onStatus?.(
        this.role === 'host'
          ? '✅ Kaveri liittyi! Valitse rata ja paina KÄYNNISTÄ AJO!'
          : '✅ Yhdistetty isäntään! Odotetaan ajon käynnistystä...',
        true,
        false
      );
      onOpenCb?.();
    });

    conn.on('data', (msg) => this._handleIncoming(msg));

    conn.on('close', () => {
      this.connected = false;
      this.onStatus?.('Yhteys katkesi toiseen puhelimeen.', false, true);
      this.onMessage?.({ type: 'disconnected' });
    });

    conn.on('error', () => {
      this.connected = false;
      this.onStatus?.('Yhteysvirhe toiseen puhelimeen.', false, true);
    });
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

  async createOfflineOffer() {
    this.disconnect(true);
    this.role = 'host';
    this.mode = 'offline';
    this.onStatus?.('Luodaan paikallista Wi-Fi-kutsua...', false, false);

    const pc = new RTCPeerConnection({ iceServers: [] });
    this.pc = pc;
    const dc = pc.createDataChannel('slick-2p', { ordered: false, maxRetransmits: 0 });
    this.dc = dc;
    this._wireNativeDC(dc);

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this._waitForIceGathering(pc);

    this.onStatus?.('Lähetä kutsukoodi kaverille (AirDrop / Viesti) ja liitä vastaus alle!', false, false);
    return encodeSDP(pc.localDescription);
  }

  async acceptOfflineOffer(offerCode) {
    this.disconnect(true);
    this.role = 'guest';
    this.mode = 'offline';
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
      this.onStatus?.(
        this.role === 'host'
          ? '✅ Paikallinen Wi-Fi P2P yhdistetty! Paina KÄYNNISTÄ AJO!'
          : '✅ Paikallinen Wi-Fi P2P yhdistetty! Odotetaan isäntää...',
        true,
        false
      );
    };
    dc.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        this._handleIncoming(msg);
      } catch {}
    };
    dc.onclose = () => {
      this.connected = false;
      this.onStatus?.('Paikallinen yhteys katkesi.', false, true);
      this.onMessage?.({ type: 'disconnected' });
    };
  }

  // =========================================================================
  // MESSAGING & 30 Hz STATE SYNC
  // =========================================================================
  send(msg) {
    if (!this.connected) return;
    try {
      if (this.mode === 'room' && this.conn && this.conn.open) {
        this.conn.send(msg);
      } else if (this.mode === 'offline' && this.dc && this.dc.readyState === 'open') {
        this.dc.send(JSON.stringify(msg));
      }
    } catch {}
  }

  _handleIncoming(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'ping') {
      this.send({ type: 'pong', t: msg.t });
      return;
    }
    if (msg.type === 'pong') {
      this.pingMs = Math.max(1, Math.round((performance.now() - msg.t) * 0.5));
      return;
    }
    if (msg.type === 'car') {
      this.remoteState = { ...msg, rxTime: performance.now() };
      return;
    }
    if (msg.type === 'ai') {
      this.remoteAiStates = msg.list;
      return;
    }
    if (msg.type === 'color') {
      this.remoteColorIdx = msg.colorIdx ?? 1;
      return;
    }
    this.onMessage?.(msg);
  }

  /**
   * Called every frame during multiplayer gameplay:
   * - Sends local player car pose at 30 Hz
   * - Host sends AI rival poses at 15 Hz
   * - Measures live P2P ping every 2 seconds
   * - Smoothly interpolates + dead-reckons the remote player's car at 60 FPS!
   */
  tick(dt, localCar, remoteCar, aiCars = []) {
    if (!this.connected || !localCar) return;

    this.pingAccum += dt;
    if (this.pingAccum >= 2.0) {
      this.pingAccum = 0;
      this.send({ type: 'ping', t: performance.now() });
    }

    // 1. Broadcast local car state (~30 Hz)
    this.sendAccum += dt;
    if (this.sendAccum >= 0.033) {
      this.sendAccum = 0;
      this.send({
        type: 'car',
        x: Math.round(localCar.x * 100) / 100,
        y: Math.round(localCar.y * 100) / 100,
        vx: Math.round(localCar.vx * 100) / 100,
        vy: Math.round(localCar.vy * 100) / 100,
        a: Math.round(localCar.angle * 1000) / 1000,
        av: Math.round(localCar.angVel * 100) / 100,
        dr: Math.round(localCar.driftAmount * 100) / 100,
        tb: localCar.turboTimer > 0 ? 1 : 0,
        br: localCar.input?.throttle < -0.1 ? 1 : 0,
        sp: localCar.spinoutTimer > 0 ? 1 : 0,
        hz: localCar.hazardState || '',
        fz: Math.round((localCar.fallZ || 0) * 100) / 100,
        lap: localCar.lap,
        cp: localCar.nextCheckpoint,
        fin: localCar.finished ? 1 : 0,
        ft: localCar.finishTime,
        pr: Math.round(localCar.totalProgress),
        sc: localCar.totalDriftScore + localCar.driftComboScore,
      });
    }

    // 2. Host broadcasts AI rivals (~15 Hz) so both iPhones see identical AI pack!
    if (this.role === 'host' && aiCars.length > 0) {
      this.aiSendAccum += dt;
      if (this.aiSendAccum >= 0.066) {
        this.aiSendAccum = 0;
        this.send({
          type: 'ai',
          list: aiCars.map((c) => ({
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
          })),
        });
      }
    }

    // 3. Smoothly apply remote player's latest P2P state + dead reckoning!
    if (remoteCar && this.remoteState) {
      const s = this.remoteState;
      const ageSec = Math.min(0.18, Math.max(0, (performance.now() - s.rxTime) / 1000));
      const targetX = s.x + s.vx * ageSec;
      const targetY = s.y + s.vy * ageSec;
      const dist = Math.hypot(targetX - remoteCar.x, targetY - remoteCar.y);

      if (dist > 35) {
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
      remoteCar.lap = s.lap ?? remoteCar.lap;
      remoteCar.nextCheckpoint = s.cp ?? remoteCar.nextCheckpoint;
      remoteCar.finished = !!s.fin;
      remoteCar.finishTime = s.ft ?? remoteCar.finishTime;
      remoteCar.totalProgress = s.pr ?? remoteCar.totalProgress;
      remoteCar.totalDriftScore = s.sc ?? remoteCar.totalDriftScore;
    }

    // 4. Guest smoothly applies Host's AI rivals!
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
