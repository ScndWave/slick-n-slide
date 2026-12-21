/**
 * Persistent Coin Economy & Hill Climb Racing-style Garage Upgrades!
 * Saves automatically to localStorage so every coin, drift payout, race podium,
 * police escape, and upgrade persists across sessions on iPhone & desktop.
 */

const SAVE_KEY = 'slick_joensuu_garage_v1';

export const UPGRADE_DEFS = [
  {
    id: 'engine',
    icon: '⚡',
    name: 'Moottori',
    desc: 'Enemmän kiihtyvyyttä ja huippunopeutta',
    costs: [250, 550, 1000, 1750, 2800],
    statText: (lv) => `+${Math.round(lv * 4.5)}% huiput • +${Math.round(lv * 7.5)}% kiihtyvyys`,
  },
  {
    id: 'tires',
    icon: '🛞',
    name: 'Sladirenkaat',
    desc: 'Hallitumpi sivuluisu & isompi sladi-raha!',
    costs: [250, 550, 1000, 1750, 2800],
    statText: (lv) => `${(1 + lv * 0.2).toFixed(1)}× sladi-tuotto • +${lv * 5}% ohjaus`,
  },
  {
    id: 'turbo',
    icon: '🔥',
    name: 'Nitro / Turbo',
    desc: 'Nopeampi lataus & ärhäkämpi sladi-boost',
    costs: [300, 650, 1150, 1950, 3100],
    statText: (lv) => `+${lv * 14}% kesto • +${lv * 4}% turbohuiput`,
  },
  {
    id: 'armor',
    icon: '🛡️',
    name: 'Aseet & Panssari',
    desc: 'Lisää öljyä/ohjuksia & pehmeämmät kolhut',
    costs: [300, 650, 1150, 1950, 3100],
    statText: (lv) => `+${Math.ceil(lv / 2)} aseet • -${lv * 10}% kolhuhidastus`,
  },
];

export const MAX_UPGRADE_LEVEL = 5;

export class GarageProgression {
  constructor() {
    this.coins = 0;
    this.totalEarned = 0;
    this.sessionCoins = 0;
    this.upgrades = {
      engine: 0,
      tires: 0,
      turbo: 0,
      armor: 0,
    };
    this._load();
  }

  _load() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (typeof data.coins === 'number' && isFinite(data.coins)) {
        this.coins = Math.max(0, Math.floor(data.coins));
      }
      if (typeof data.totalEarned === 'number' && isFinite(data.totalEarned)) {
        this.totalEarned = Math.max(0, Math.floor(data.totalEarned));
      }
      if (data.upgrades && typeof data.upgrades === 'object') {
        for (const def of UPGRADE_DEFS) {
          const lv = parseInt(data.upgrades[def.id], 10);
          if (isFinite(lv)) {
            this.upgrades[def.id] = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, lv));
          }
        }
      }
    } catch {
      // Ignore storage errors in private browsing
    }
  }

  _save() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          coins: this.coins,
          totalEarned: this.totalEarned,
          upgrades: this.upgrades,
        })
      );
    } catch {
      // Ignore quota/private errors
    }
  }

  resetSession() {
    this.sessionCoins = 0;
  }

  addCoins(amount) {
    const add = Math.max(0, Math.round(amount));
    if (add <= 0) return 0;
    this.coins += add;
    this.totalEarned += add;
    this.sessionCoins += add;
    this._save();
    return add;
  }

  getLevel(id) {
    return this.upgrades[id] || 0;
  }

  getNextCost(id) {
    const def = UPGRADE_DEFS.find((u) => u.id === id);
    if (!def) return null;
    const lv = this.getLevel(id);
    if (lv >= MAX_UPGRADE_LEVEL) return null;
    return def.costs[lv];
  }

  canAfford(id) {
    const cost = this.getNextCost(id);
    return cost !== null && this.coins >= cost;
  }

  canAffordAny() {
    return UPGRADE_DEFS.some((u) => this.canAfford(u.id));
  }

  buyUpgrade(id) {
    const cost = this.getNextCost(id);
    if (cost === null || this.coins < cost) return false;
    this.coins -= cost;
    this.upgrades[id] = this.getLevel(id) + 1;
    this._save();
    return true;
  }

  /**
   * Returns tangible physics & gameplay stat multipliers applied to the player's Mini Cooper!
   */
  getCarStats() {
    const eng = this.getLevel('engine');
    const tir = this.getLevel('tires');
    const trb = this.getLevel('turbo');
    const arm = this.getLevel('armor');

    return {
      speedMult: 1 + eng * 0.045,
      accelMult: 1 + eng * 0.075,
      driftSteerMult: 1 + tir * 0.05,
      driftKeepBonus: tir * 0.025,
      driftCoinMult: 1 + tir * 0.2,
      turboSpeedMult: 1 + trb * 0.04,
      turboDurMult: 1 + trb * 0.14,
      driftChargeTime: Math.max(0.62, 1.1 - trb * 0.09),
      bonusOil: Math.ceil(arm / 2),
      bonusMissiles: Math.floor((arm + 1) / 2),
      impactKeepMult: Math.min(0.96, 0.85 + arm * 0.022),
    };
  }
}

export function formatCoins(n) {
  return `${Math.round(n || 0).toLocaleString('fi-FI')} €`;
}
