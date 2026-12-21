/**
 * Deep Persistent Coin Economy, 60-Step Garage Progression (6 Categories × 10 Levels),
 * 50%-Cost Downgrades, Fully Paid Visual Tuning (Paints, Stripes, Rims) & Unlockable Tracks!
 */

const SAVE_KEY = 'slick_joensuu_garage_v2';
const LEGACY_KEY = 'slick_joensuu_garage_v1';

export const MAX_UPGRADE_LEVEL = 10;

export const UPGRADE_DEFS = [
  {
    id: 'engine',
    icon: '⚡',
    name: 'Moottori',
    desc: 'Huippunopeus & moottoriteho (10 tasoa)',
    costs: [250, 500, 900, 1450, 2200, 3200, 4600, 6400, 8800, 12000],
    partNames: [
      'Vakio 1.3L',
      'Sporttisuodatin',
      'Sport-ilmanotto',
      'Krominen sportti-imu',
      'Kireä nokka-akseli',
      'Remmiahdin (Supercharger)',
      'Takomännät + ECU Stage 2',
      'Tuplaturbo + Intercooler',
      'Ralli-moottori Pro',
      'Pro V8 Blower',
      'Group-B Hirviö (MAX)',
    ],
    statText: (lv) => `+${(lv * 3.2).toFixed(1)}% huiput • +${(lv * 3.5).toFixed(0)}% teho`,
  },
  {
    id: 'gearbox',
    icon: '⚙️',
    name: 'Vaihteisto',
    desc: 'Räjähtävä kiihtyvyys & mutkasta ulostulo',
    costs: [250, 520, 920, 1500, 2250, 3300, 4700, 6500, 8900, 12200],
    partNames: [
      'Vakio 4-lovinen',
      'Lyhyt vaihdeväli',
      '5-vaihteinen Sport',
      'Kevyt vauhtipyörä',
      'Lukkotasoituspyörästö (LSD)',
      'Tiheä rallivälitys',
      '6-vaihteinen Close-Ratio',
      'Sekventiaalinen rallilaatikko',
      'Hiilikuitukytkin',
      'Ralli-suorakytkentä',
      'Kisavaihteisto PRO (MAX)',
    ],
    statText: (lv) => `+${(lv * 4.5).toFixed(0)}% kiihtyvyys`,
  },
  {
    id: 'tires',
    icon: '🛞',
    name: 'Sladirenkaat',
    desc: 'Hallitumpi sivuluisu, pito & sladi-tuotto',
    costs: [260, 540, 950, 1550, 2300, 3400, 4800, 6600, 9000, 12400],
    partNames: [
      'Vakio kesärenkaat',
      'Sport-kumiseos',
      'Matalaprofiili 17"',
      'Levennetyt takarenkaat',
      'Rallisorarenkaat',
      'Semi-Slick katukumit',
      'Leveät lokasuojalevikkeet',
      'Kevlar-runko Drift-kumit',
      'Pehmeä ralliseos',
      'Formula Drift PRO',
      'Slick & Gravel Master (MAX)',
    ],
    statText: (lv) => `${(1 + lv * 0.1).toFixed(1)}× sladi-tuotto • +${(lv * 3).toFixed(0)}% sladituntuma`,
  },
  {
    id: 'brakes',
    icon: '🛑',
    name: 'Jarrut & Alusta',
    desc: 'Nopeampi pysähtyminen, käsijarru & terävä ohjaus',
    costs: [240, 480, 860, 1400, 2100, 3100, 4400, 6100, 8400, 11500],
    partNames: [
      'Vakio rumpujarrut',
      'Jäähdytetyt etulevyt',
      'Madallusjouset',
      'Sport-jarrusatulat',
      'Hydraulinen käsijarru',
      'Säädettävä Coilover-alusta',
      'Poikkituet & puslat',
      'Rei\'itetyt kisalevyt',
      'Pro Sorajousitus',
      'Hiilikeraamiset jarrut',
      'Rally-Spec Alusta PRO (MAX)',
    ],
    statText: (lv) => `+${(lv * 5).toFixed(0)}% jarrutus • +${(lv * 2.5).toFixed(0)}% kääntyvyys`,
  },
  {
    id: 'turbo',
    icon: '🔥',
    name: 'Nitro / Turbo',
    desc: 'Nopeampi lataus, GT-siipi & rajumpi boost',
    costs: [320, 620, 1050, 1700, 2550, 3700, 5200, 7200, 9800, 13500],
    partNames: [
      'Vakio pakoputki',
      'Sport-takavaimennin',
      'Tuplaputki + kattolippa',
      'Paineistettu Turbo-kit',
      'Sport-diffuusori & liekkiputki',
      'Antilag-paukkujärjestelmä',
      'Hiilikuituinen GT-takasiipi',
      'Iso Time-Attack -siipi',
      'Tupla-NOS -pullot',
      'Sininen Jälkipoltin',
      'Hyper-Nitro Boost (MAX)',
    ],
    statText: (lv) => `+${lv * 8}% kesto • +${(lv * 2.5).toFixed(0)}% turbohuiput`,
  },
  {
    id: 'armor',
    icon: '🛡️',
    name: 'Aseet & Panssari',
    desc: 'Rallipuskuri, kestävämpi kori, aseet & kolhusuoja',
    costs: [300, 600, 1020, 1650, 2450, 3550, 5000, 6900, 9400, 13000],
    partNames: [
      'Vakio puskuri',
      'Keltaiset rallilisävalot',
      'Pohjapanssari (sora)',
      'Teräksinen karjarauta (Bullbar)',
      'Vahvistettu turvakaari',
      'Kylkipanssarit + helmat',
      '4× Rallivalot + Kattoteline',
      'Puhkeamattomat Runflat-renkaat',
      'Titaanipuskuri + Lisäaseet',
      'Rally-Raid Panssari',
      'Juggernaut Ohjus-Mini (MAX)',
    ],
    statText: (lv) => `+${Math.ceil(lv / 3)} aseet • -${Math.min(55, lv * 5.5).toFixed(0)}% vauriot`,
  },
];

// ALL stripes cost coins except clean stock ('none')!
export const STRIPE_DEFS = [
  { id: 'none', name: 'Vakio (Ei raitoja)', cost: 0, icon: '⬜' },
  { id: 'twin', name: 'Klassiset tuplaraidat', cost: 280, icon: '║' },
  { id: 'center', name: 'Keskiraita Sport', cost: 520, icon: '┃' },
  { id: 'checkered', name: 'Ruutulippukatto', cost: 980, icon: '🏁' },
  { id: 'flames', name: 'Hot-Rod Liekit', cost: 1750, icon: '🔥' },
];

// ALL aftermarket rims cost coins except stock steelies ('stock')!
export const RIM_DEFS = [
  { id: 'stock', name: 'Vakio peltivanne', cost: 0, color: '#94a3b8', spokes: 4 },
  { id: 'black', name: 'Musta Sport 5-puola', cost: 350, color: '#334155', spokes: 5 },
  { id: 'gold', name: 'Kultainen Ralli', cost: 720, color: '#facc15', spokes: 6 },
  { id: 'chrome', name: 'Kromi Deep-Dish', cost: 1350, color: '#f8fafc', spokes: 8 },
  { id: 'cyan', name: 'Neon-Turkoosi Drift', cost: 2200, color: '#22d3ee', spokes: 6 },
];

// ALL paints cost coins except default starter paint #0 (Perusvalkoinen)!
export const PAINT_UNLOCK_COSTS = [0, 320, 440, 620, 840, 1120, 1480, 1920, 2450, 3100];

export const DEFAULT_UNLOCKED_TRACKS = ['torikierros', 'marjala-sprint'];

export class GarageProgression {
  constructor() {
    this.coins = 0;
    this.totalEarned = 0;
    this.sessionCoins = 0;
    this.upgrades = {
      engine: 0,
      gearbox: 0,
      tires: 0,
      brakes: 0,
      turbo: 0,
      armor: 0,
    };
    this.tuning = {
      stripe: 'none',
      rim: 'stock',
      ownedStripes: ['none'],
      ownedRims: ['stock'],
      ownedPaints: [0],
    };
    this.unlockedTracks = [...DEFAULT_UNLOCKED_TRACKS];
    this.ledger = []; // [{ ts, amount, label, balance }] -> "Tiliote" in Profile!
    this._load();
  }

  _load() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem(LEGACY_KEY);
      if (!raw) return;
      const isLegacy = !localStorage.getItem(SAVE_KEY);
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
        if (isLegacy) {
          // Migrate legacy save cleanly: keep only actually purchased paid items, no freebies!
          this.tuning.ownedPaints = Array.from(
            new Set([0, ...(Array.isArray(data.tuning.ownedPaints) ? data.tuning.ownedPaints.filter((i) => i >= 6) : [])])
          );
          this.tuning.ownedStripes = Array.from(
            new Set(['none', ...(Array.isArray(data.tuning.ownedStripes) ? data.tuning.ownedStripes.filter((s) => s !== 'twin') : [])])
          );
          this.tuning.ownedRims = Array.from(
            new Set(['stock', ...(Array.isArray(data.tuning.ownedRims) ? data.tuning.ownedRims : [])])
          );
          this.tuning.stripe = this.tuning.ownedStripes.includes(data.tuning.stripe) ? data.tuning.stripe : 'none';
          this.tuning.rim = this.tuning.ownedRims.includes(data.tuning.rim) ? data.tuning.rim : 'stock';
        } else {
          if (typeof data.tuning.stripe === 'string') this.tuning.stripe = data.tuning.stripe;
          if (typeof data.tuning.rim === 'string') this.tuning.rim = data.tuning.rim;
          if (Array.isArray(data.tuning.ownedStripes)) {
            this.tuning.ownedStripes = Array.from(new Set(['none', ...data.tuning.ownedStripes]));
          }
          if (Array.isArray(data.tuning.ownedRims)) {
            this.tuning.ownedRims = Array.from(new Set(['stock', ...data.tuning.ownedRims]));
          }
          if (Array.isArray(data.tuning.ownedPaints)) {
            this.tuning.ownedPaints = Array.from(new Set([0, ...data.tuning.ownedPaints]));
          }
        }
      }
      if (Array.isArray(data.unlockedTracks)) {
        this.unlockedTracks = Array.from(new Set([...DEFAULT_UNLOCKED_TRACKS, ...data.unlockedTracks]));
      }
      if (Array.isArray(data.ledger)) {
        this.ledger = data.ledger.slice(0, 45);
      }
      if (isLegacy) this._save();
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
          unlockedTracks: this.unlockedTracks,
          ledger: this.ledger.slice(0, 45),
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  _logTx(amount, label) {
    if (!amount || !label) return;
    // Merge rapid road-coin pickups into one clean row so the Tiliote stays super readable!
    if (label === 'Katukolikot' && this.ledger.length > 0 && this.ledger[0].label === 'Katukolikot' && Date.now() - this.ledger[0].ts < 45000) {
      this.ledger[0].amount += amount;
      this.ledger[0].balance = this.coins;
      this.ledger[0].ts = Date.now();
      return;
    }
    this.ledger.unshift({
      ts: Date.now(),
      amount,
      label,
      balance: this.coins,
    });
    if (this.ledger.length > 45) this.ledger.length = 45;
  }

  resetSave() {
    this.coins = 0;
    this.totalEarned = 0;
    this.sessionCoins = 0;
    this.upgrades = { engine: 0, gearbox: 0, tires: 0, brakes: 0, turbo: 0, armor: 0 };
    this.tuning = {
      stripe: 'none',
      rim: 'stock',
      ownedStripes: ['none'],
      ownedRims: ['stock'],
      ownedPaints: [0],
    };
    this.unlockedTracks = [...DEFAULT_UNLOCKED_TRACKS];
    this.ledger = [];
    this._save();
  }

  resetSession() {
    this.sessionCoins = 0;
  }

  addCoins(amount, label = 'Katukolikot') {
    const add = Math.max(0, Math.round(amount));
    if (add <= 0) return 0;
    this.coins += add;
    this.totalEarned += add;
    this.sessionCoins += add;
    this._logTx(add, label);
    this._save();
    return add;
  }

  spendCoins(amount, label = 'Osto') {
    const cost = Math.max(0, Math.round(amount));
    if (cost <= 0 || this.coins < cost) return false;
    this.coins -= cost;
    this._logTx(-cost, label);
    this._save();
    return true;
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
    const def = UPGRADE_DEFS.find((u) => u.id === id);
    const nextLv = this.getLevel(id) + 1;
    this.coins -= cost;
    this.upgrades[id] = nextLv;
    this._logTx(-cost, `${def?.icon || '🔧'} ${def?.name || id} → Lv ${nextLv}`);
    this._save();
    return true;
  }

  downgrade(id) {
    const cost = this.getDowngradeCost(id);
    if (cost === null || this.coins < cost) return false;
    const def = UPGRADE_DEFS.find((u) => u.id === id);
    const nextLv = Math.max(0, this.getLevel(id) - 1);
    this.coins -= cost;
    this.upgrades[id] = nextLv;
    this._logTx(-cost, `⬇️ Purku: ${def?.name || id} → Lv ${nextLv}`);
    this._save();
    return true;
  }

  // --- TRACK UNLOCKS ---
  isTrackUnlocked(trackId, unlockCost = 0) {
    return unlockCost <= 0 || this.unlockedTracks.includes(trackId);
  }

  unlockTrack(trackId, unlockCost, trackName = '') {
    if (this.isTrackUnlocked(trackId, unlockCost)) return true;
    if (this.coins < unlockCost) return false;
    this.coins -= unlockCost;
    this.unlockedTracks.push(trackId);
    this._logTx(-unlockCost, `🔓 Rata avattu: ${trackName || trackId}`);
    this._save();
    return true;
  }

  // --- VISUAL TUNING (100% Paid Paints, Racing Stripes, Custom Rims!) ---
  isPaintOwned(idx) {
    return this.tuning.ownedPaints.includes(idx) || (PAINT_UNLOCK_COSTS[idx] || 0) === 0;
  }

  getPaintCost(idx) {
    if (this.isPaintOwned(idx)) return 0;
    return PAINT_UNLOCK_COSTS[idx] || 500;
  }

  buyPaint(idx, paintName = '') {
    if (this.isPaintOwned(idx)) return true;
    const cost = this.getPaintCost(idx);
    if (this.coins < cost) return false;
    this.coins -= cost;
    this.tuning.ownedPaints.push(idx);
    this._logTx(-cost, `🎨 Maali: ${paintName || '#' + idx}`);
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
      this._logTx(-def.cost, `🏁 Teippaus: ${def.name}`);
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
      this._logTx(-def.cost, `🛞 Vanteet: ${def.name}`);
    }
    this.tuning.rim = id;
    this._save();
    return true;
  }

  getRimDef() {
    return RIM_DEFS.find((r) => r.id === this.tuning.rim) || RIM_DEFS[0];
  }

  getTotalUpgradeLevel() {
    let sum = 0;
    for (const def of UPGRADE_DEFS) sum += this.getLevel(def.id);
    return sum;
  }

  /**
   * Driver Tier (1..6 across 60 total upgrade levels): scales activity payouts smoothly (1.0x -> 2.1x)
   * so mid- and late-game upgrades & track unlocks stay engaging without turning into a dead wall!
   */
  getDriverTier() {
    const totalLv = this.getTotalUpgradeLevel();
    if (totalLv >= 48) return { tier: 6, name: 'Rallilegenda', mult: 2.1 };
    if (totalLv >= 36) return { tier: 5, name: 'Joensuun Kunkku', mult: 1.82 };
    if (totalLv >= 24) return { tier: 4, name: 'Rallimestari', mult: 1.56 };
    if (totalLv >= 14) return { tier: 3, name: 'Katukunkku', mult: 1.34 };
    if (totalLv >= 6) return { tier: 2, name: 'Sladikuski', mult: 1.16 };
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
    const gbx = this.getLevel('gearbox');
    const tir = this.getLevel('tires');
    const brk = this.getLevel('brakes');
    const trb = this.getLevel('turbo');
    const arm = this.getLevel('armor');

    return {
      levels: { engine: eng, gearbox: gbx, tires: tir, brakes: brk, turbo: trb, armor: arm },
      tuning: {
        stripe: this.tuning.stripe,
        rim: this.getRimDef(),
      },
      speedMult: 1 + eng * 0.032,
      accelMult: 1 + eng * 0.035 + gbx * 0.045,
      steerMult: 1 + brk * 0.025,
      brakeMult: 1 + brk * 0.05,
      driftSteerMult: 1 + tir * 0.03,
      driftKeepBonus: tir * 0.014,
      driftCoinMult: 1 + tir * 0.1,
      turboSpeedMult: 1 + trb * 0.025,
      turboDurMult: 1 + trb * 0.08,
      driftChargeTime: Math.max(0.58, 1.12 - trb * 0.052),
      bonusOil: Math.ceil(arm / 3),
      bonusMissiles: Math.floor((arm + 1) / 3),
      impactKeepMult: Math.min(0.96, 0.85 + arm * 0.011),
      economyMult: this.getEconomyMult(),
    };
  }
}

export function formatCoins(n) {
  return `${Math.round(n || 0).toLocaleString('fi-FI')} €`;
}
