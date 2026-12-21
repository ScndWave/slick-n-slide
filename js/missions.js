/**
 * Rotating Joensuu Driving Missions ("Haasteet")!
 * Always keeps 3 active bite-sized driving goals persisted in localStorage so every drive
 * gives clear targets, instant coin rewards, and Hill Climb / GTA-style "one more try" pull!
 */

const MISSIONS_KEY = 'slick_joensuu_missions_v1';

const MISSION_POOL = [
  { id: 'coins_15', event: 'coin', target: 15, reward: 95, label: 'Kerää 15 kolikkoa kaduilta' },
  { id: 'nearmiss_6', event: 'nearmiss', target: 6, reward: 120, label: 'Tee 6 Läheltä piti -ohitusta' },
  { id: 'drift_600', event: 'drift_single', target: 600, reward: 130, label: 'Aja 600 p sladi yhteen putkeen' },
  { id: 'drift_1200', event: 'drift_single', target: 1200, reward: 220, label: 'Aja 1 200 p MEGA-sladi!' },
  { id: 'speed_118', event: 'speed_kmh', target: 118, reward: 110, label: 'Saavuta 118 km/h Joensuussa' },
  { id: 'street_win', event: 'street_win', target: 1, reward: 150, label: 'Voita 1 kova katukisa' },
  { id: 'police_esc', event: 'police_escape', target: 1, reward: 140, label: 'Karista poliisit takaa-ajossa' },
  { id: 'combo_3', event: 'combo_mult', target: 3, reward: 135, label: 'Nosta sladi-kerroin ×3 asti' },
  { id: 'airport_visit', event: 'airport', target: 1, reward: 160, label: 'Aja Joensuun lentoasemalle (EFJO)' },
  { id: 'coins_35', event: 'coin', target: 35, reward: 190, label: 'Kerää 35 kolikkoa Joensuusta' },
  { id: 'nearmiss_12', event: 'nearmiss', target: 12, reward: 210, label: 'Tee 12 Läheltä piti -ohitusta' },
];

export class MissionManager {
  constructor() {
    this.active = []; // [{ id, event, target, progress, reward, label }]
    this.completedCount = 0;
    this._load();
    this._refill();
  }

  _load() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(MISSIONS_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (Array.isArray(d.active)) this.active = d.active.slice(0, 3);
      if (typeof d.completedCount === 'number') this.completedCount = d.completedCount;
    } catch {}
  }

  _save() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(
        MISSIONS_KEY,
        JSON.stringify({ active: this.active, completedCount: this.completedCount })
      );
    } catch {}
  }

  reset() {
    this.active = [];
    this.completedCount = 0;
    this._refill();
    this._save();
  }

  _refill() {
    const usedIds = new Set(this.active.map((m) => m.id));
    const pool = MISSION_POOL.filter((m) => !usedIds.has(m.id));
    while (this.active.length < 3 && pool.length > 0) {
      const idx = Math.floor(Math.random() * pool.length);
      const pick = pool.splice(idx, 1)[0];
      this.active.push({ ...pick, progress: 0 });
    }
  }

  /**
   * Records a gameplay event and returns any newly completed missions!
   * For threshold events ('drift_single', 'speed_kmh', 'combo_mult'), value is compared against target.
   * For count events ('coin', 'nearmiss', 'street_win', 'police_escape', 'airport'), value increments progress.
   */
  record(event, value = 1) {
    const completed = [];
    let dirty = false;

    for (let i = this.active.length - 1; i >= 0; i--) {
      const m = this.active[i];
      if (m.event !== event) continue;

      if (event === 'drift_single' || event === 'speed_kmh' || event === 'combo_mult') {
        if (value > m.progress) {
          m.progress = Math.min(m.target, Math.round(value));
          dirty = true;
        }
      } else {
        m.progress = Math.min(m.target, m.progress + value);
        dirty = true;
      }

      if (m.progress >= m.target) {
        completed.push(m);
        this.active.splice(i, 1);
        this.completedCount++;
        dirty = true;
      }
    }

    if (completed.length > 0) {
      this._refill();
    }
    if (dirty) this._save();
    return completed;
  }
}
