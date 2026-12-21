/**
 * Persistent Coin Economy & Hill Climb Racing-style Garage Upgrades!
 * Balanced progression curve + physical visual car parts unlocked at every upgrade tier!
 */

const SAVE_KEY = 'slick_joensuu_garage_v1';

export const UPGRADE_DEFS = [
  {
    id: 'engine',
    icon: '⚡',
    name: 'Moottori',
    desc: 'Enemmän kiihtyvyyttä ja huippunopeutta',
    costs: [350, 900, 2000, 4200, 8500],
    partNames: [
      'Vakio 1.3L',
      'Cooper S -ilmanotto',
      'Krominen sportti-imu',
      'Remmiahdin (Supercharger)',
      'Tuplaturbo + Intercooler',
      'JCW V8 Blower (MAX)',
    ],
    statText: (lv) => `+${Math.round(lv * 4.5)}% huiput • +${Math.round(lv * 7.5)}% kiihtyvyys`,
  },
  {
    id: 'tires',
    icon: '🛞',
    name: 'Sladirenkaat',
    desc: 'Hallitumpi sivuluisu & parempi sladi-tuotto',
    costs: [350, 900, 2000, 4200, 8500],
    partNames: [
      'Vakio peltivanteet',
      '5-puolaiset aluvanteet',
      'Matalaprofiili Sport-kumit',
      'Kultaiset rallivanteet + Brembo',
      'Leveät lokasuojalevikkeet',
      'Drift Slick PRO -renkaat (MAX)',
    ],
    statText: (lv) => `${(1 + lv * 0.2).toFixed(1)}× sladi-tuotto • +${lv * 5}% ohjaus`,
  },
  {
    id: 'turbo',
    icon: '🔥',
    name: 'Nitro / Turbo',
    desc: 'Nopeampi lataus, GT-siipi & rajumpi boost',
    costs: [450, 1100, 2400, 5000, 9500],
    partNames: [
      'Vakio pakoputki',
      'Tuplaputki + kattolippa',
      'Sport-diffuusori & liekkiputki',
      'Hiilikuituinen GT-takasiipi',
      'Iso Time-Attack -siipi',
      'NOS-pullot + Sininen Jälkipoltin (MAX)',
    ],
    statText: (lv) => `+${lv * 14}% kesto • +${lv * 4}% turbohuiput`,
  },
  {
    id: 'armor',
    icon: '🛡️',
    name: 'Aseet & Panssari',
    desc: 'Rallipuskuri, lisävalot, aseet & kolhusuoja',
    costs: [450, 1100, 2400, 5000, 9500],
    partNames: [
      'Vakio puskuri',
      'Keltaiset rallilisävalot',
      'Teräksinen karjarauta (Bullbar)',
      'Vahvistetut kylkipanssarit',
      '4× Rallivalot + Kattoteline',
      'Rally-Raid Panssari + Ohjusputket (MAX)',
    ],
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
      // Ignore storage errors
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
      // Ignore storage errors
    }
  }

  resetSave() {
    this.coins = 0;
    this.totalEarned = 0;
    this.sessionCoins = 0;
    this.upgrades = { engine: 0, tires: 0, turbo: 0, armor: 0 };
    this._save();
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
   * Returns tangible physics, gameplay & visual level info applied to the player's Mini Cooper!
   */
  getCarStats() {
    const eng = this.getLevel('engine');
    const tir = this.getLevel('tires');
    const trb = this.getLevel('turbo');
    const arm = this.getLevel('armor');

    return {
      levels: { engine: eng, tires: tir, turbo: trb, armor: arm },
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
