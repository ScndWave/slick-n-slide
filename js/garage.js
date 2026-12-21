/**
 * Persistent Coin Economy, Garage Upgrades, 50%-Cost Downgrades & Visual Car Tuning!
 * - Upgrades: Moottori, Sladirenkaat, Nitro/Turbo, Aseet & Panssari (Lv 0..5)
 * - Downgrades: Remove 1 level for 50% of that level's upgrade price!
 * - Visual Tuning: Body Paints, Racing Stripes (incl. Checkered Roof & Flames!), Custom Rims!
 */

const SAVE_KEY = 'slick_joensuu_garage_v1';

export const UPGRADE_DEFS = [
  {
    id: 'engine',
    icon: '⚡',
    name: 'Moottori',
    desc: 'Enemmän kiihtyvyyttä ja huippunopeutta',
    costs: [250, 550, 1100, 2100, 3600],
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
    costs: [250, 550, 1100, 2100, 3600],
    partNames: [
      'Vakio peltivanteet',
      '5-puolaiset aluvanteet',
      'Matalaprofiili Sport-kumit',
      'Kultaiset rallivanteet + Brembo',
      'Leveät lokasuojalevikkeet',
      'Drift Slick PRO -renkaat (MAX)',
    ],
    statText: (lv) => `${(1 + lv * 0.16).toFixed(2)}× sladi-tuotto • +${lv * 5}% ohjaus`,
  },
  {
    id: 'turbo',
    icon: '🔥',
    name: 'Nitro / Turbo',
    desc: 'Nopeampi lataus, GT-siipi & rajumpi boost',
    costs: [300, 650, 1250, 2350, 4000],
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
    costs: [300, 650, 1250, 2350, 4000],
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

export const STRIPE_DEFS = [
  { id: 'twin', name: 'Klassiset tuplaraidat', cost: 0, icon: '║' },
  { id: 'none', name: 'Ei raitoja (Clean)', cost: 0, icon: '⬜' },
  { id: 'center', name: 'Viper-keskiraita', cost: 160, icon: '┃' },
  { id: 'checkered', name: 'Ruutulippukatto', cost: 340, icon: '🏁' },
  { id: 'flames', name: 'Hot-Rod Liekit', cost: 580, icon: '🔥' },
];

export const RIM_DEFS = [
  { id: 'stock', name: 'Vakio Hopea', cost: 0, color: '#cbd5e1', spokes: 5 },
  { id: 'black', name: 'Musta Sport 5-puola', cost: 200, color: '#334155', spokes: 5 },
  { id: 'gold', name: 'Kultainen Ralli (OZ)', cost: 440, color: '#facc15', spokes: 6 },
  { id: 'chrome', name: 'Kromi Deep-Dish', cost: 720, color: '#f8fafc', spokes: 8 },
  { id: 'cyan', name: 'Neon-Turkoosi Drift', cost: 1050, color: '#22d3ee', spokes: 6 },
];

export const PAINT_UNLOCK_COSTS = [0, 0, 0, 0, 0, 0, 380, 720, 1080];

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
    this.tuning = {
      stripe: 'twin',
      rim: 'stock',
      ownedStripes: ['twin', 'none'],
      ownedRims: ['stock'],
      ownedPaints: [0, 1, 2, 3, 4, 5],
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
      if (data.tuning && typeof data.tuning === 'object') {
        if (typeof data.tuning.stripe === 'string') this.tuning.stripe = data.tuning.stripe;
        if (typeof data.tuning.rim === 'string') this.tuning.rim = data.tuning.rim;
        if (Array.isArray(data.tuning.ownedStripes)) {
          this.tuning.ownedStripes = Array.from(new Set(['twin', 'none', ...data.tuning.ownedStripes]));
        }
        if (Array.isArray(data.tuning.ownedRims)) {
          this.tuning.ownedRims = Array.from(new Set(['stock', ...data.tuning.ownedRims]));
        }
        if (Array.isArray(data.tuning.ownedPaints)) {
          this.tuning.ownedPaints = Array.from(new Set([0, 1, 2, 3, 4, 5, ...data.tuning.ownedPaints]));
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
          tuning: this.tuning,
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
    this.tuning = {
      stripe: 'twin',
      rim: 'stock',
      ownedStripes: ['twin', 'none'],
      ownedRims: ['stock'],
      ownedPaints: [0, 1, 2, 3, 4, 5],
    };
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

  /**
   * Downgrade costs 50% of the upgrade price of the level being removed!
   */
  getDowngradeCost(id) {
    const def = UPGRADE_DEFS.find((u) => u.id === id);
    if (!def) return null;
    const lv = this.getLevel(id);
    if (lv <= 0) return null;
    return Math.round(def.costs[lv - 1] * 0.5);
  }

  canAfford(id) {
    const cost = this.getNextCost(id);
    return cost !== null && this.coins >= cost;
  }

  canAffordDowngrade(id) {
    const cost = this.getDowngradeCost(id);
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

  downgrade(id) {
    const cost = this.getDowngradeCost(id);
    if (cost === null || this.coins < cost) return false;
    this.coins -= cost;
    this.upgrades[id] = Math.max(0, this.getLevel(id) - 1);
    this._save();
    return true;
  }

  // --- VISUAL TUNING (Paints, Racing Stripes, Custom Rims) ---
  isPaintOwned(idx) {
    return this.tuning.ownedPaints.includes(idx) || (PAINT_UNLOCK_COSTS[idx] || 0) === 0;
  }

  getPaintCost(idx) {
    if (this.isPaintOwned(idx)) return 0;
    return PAINT_UNLOCK_COSTS[idx] || 500;
  }

  buyPaint(idx) {
    if (this.isPaintOwned(idx)) return true;
    const cost = this.getPaintCost(idx);
    if (this.coins < cost) return false;
    this.coins -= cost;
    this.tuning.ownedPaints.push(idx);
    this._save();
    return true;
  }

  isStripeOwned(id) {
    return this.tuning.ownedStripes.includes(id);
  }

  selectOrBuyStripe(id) {
    const def = STRIPE_DEFS.find((s) => s.id === id);
    if (!def) return false;
    if (!this.isStripeOwned(id)) {
      if (this.coins < def.cost) return false;
      this.coins -= def.cost;
      this.tuning.ownedStripes.push(id);
    }
    this.tuning.stripe = id;
    this._save();
    return true;
  }

  isRimOwned(id) {
    return this.tuning.ownedRims.includes(id);
  }

  selectOrBuyRim(id) {
    const def = RIM_DEFS.find((r) => r.id === id);
    if (!def) return false;
    if (!this.isRimOwned(id)) {
      if (this.coins < def.cost) return false;
      this.coins -= def.cost;
      this.tuning.ownedRims.push(id);
    }
    this.tuning.rim = id;
    this._save();
    return true;
  }

  getRimDef() {
    return RIM_DEFS.find((r) => r.id === this.tuning.rim) || RIM_DEFS[0];
  }

  getTotalUpgradeLevel() {
    return (
      this.getLevel('engine') +
      this.getLevel('tires') +
      this.getLevel('turbo') +
      this.getLevel('armor')
    );
  }

  /**
   * Balanced Driver Tier (1..5): scales activity payouts smoothly (1.00x -> 1.75x) as upgrades
   * get pricier, preventing both early-game inflation and late-game grind walls!
   */
  getDriverTier() {
    const totalLv = this.getTotalUpgradeLevel();
    if (totalLv >= 16) return { tier: 5, name: 'Joensuun Legenda', mult: 1.75 };
    if (totalLv >= 12) return { tier: 4, name: 'Rallimestari', mult: 1.52 };
    if (totalLv >= 8) return { tier: 3, name: 'Katukunkku', mult: 1.32 };
    if (totalLv >= 4) return { tier: 2, name: 'Sladikuski', mult: 1.15 };
    return { tier: 1, name: 'Tulokas', mult: 1.0 };
  }

  getEconomyMult() {
    return this.getDriverTier().mult;
  }

  /**
   * Returns tangible physics, gameplay & visual level/tuning info applied to the player's Mini Cooper!
   */
  getCarStats() {
    const eng = this.getLevel('engine');
    const tir = this.getLevel('tires');
    const trb = this.getLevel('turbo');
    const arm = this.getLevel('armor');

    return {
      levels: { engine: eng, tires: tir, turbo: trb, armor: arm },
      tuning: {
        stripe: this.tuning.stripe,
        rim: this.getRimDef(),
      },
      speedMult: 1 + eng * 0.045,
      accelMult: 1 + eng * 0.075,
      driftSteerMult: 1 + tir * 0.05,
      driftKeepBonus: tir * 0.025,
      driftCoinMult: 1 + tir * 0.16,
      turboSpeedMult: 1 + trb * 0.04,
      turboDurMult: 1 + trb * 0.14,
      driftChargeTime: Math.max(0.62, 1.1 - trb * 0.09),
      bonusOil: Math.ceil(arm / 2),
      bonusMissiles: Math.floor((arm + 1) / 2),
      impactKeepMult: Math.min(0.96, 0.85 + arm * 0.022),
      economyMult: this.getEconomyMult(),
    };
  }
}

export function formatCoins(n) {
  return `${Math.round(n || 0).toLocaleString('fi-FI')} €`;
}
