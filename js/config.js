export const CONFIG = {
  VERSION: 'v2.4.1',
  LAST_CHANGE:
    '🌉 Aidot 2-tasoiset sillat & alikulut! Nyt voit ajaa teitä pitkin siltojen ALI (esim. Jokikatu & Penttilänkatu Suvantosillan alta) ilman törmäyksiä tai putoamista, siltojen päältä tippuu yhä sivulta!',

  // Unified Joensuu dynamic world origin (Joensuun Tori)
  WORLD_ORIGIN_LAT: 62.6010,
  WORLD_ORIGIN_LON: 29.7636,
  SECTOR_SIZE: 1800,
  BUILDING_SHRINK: 0.64,

  // Balanced wide arcade roads (~22-27m wide) + chunky, high-visibility Mini Cooper proportions!
  ROAD_WIDTH_SCALE: 2.08,
  MIN_ROAD_WIDTH: 10.8,
  CAR_LENGTH: 4.85,
  CAR_WIDTH: 2.7,
  CAR_RADIUS: 1.75,

  // 5-step wide-to-close camera zoom presets (pixels per meter)
  ZOOM_LEVELS: [2.5, 3.6, 5.0, 6.8, 9.2],
  ZOOM_LABELS: ['Kauko', 'Laaja', 'Normaali', 'Lähi', 'Lähikuva'],
  DEFAULT_ZOOM_INDEX: 2,

  // Snappy original arcade driving speed + realistic calibrated speedometer readout!
  MAX_SPEED: 46.0,          // m/s (full arcade feel, displayed as ~108 km/h)
  TURBO_MAX_SPEED: 58.0,    // m/s (displayed as ~136 km/h with turbo boost)
  REVERSE_MAX_SPEED: 14.0,  // m/s (displayed as ~33 km/h)
  SPEED_TO_KMH: 2.35,       // calibrated speedometer scale (vs 3.6 raw)
  ACCEL: 36.0,
  BRAKE_DECEL: 48.0,
  COAST_DRAG: 0.54,
  OFFROAD_DRAG: 1.9,

  // Steering & angular inertia (crisp city turns + playful controlled slides!)
  STEER_RATE: 3.55,
  DRIFT_STEER_RATE: 3.85,
  HANDBRAKE_STEER_MULT: 1.48,
  ANG_ACCEL: 17.5,
  ALIGN_TORQUE: 2.55,

  // Tire lateral grip
  GRIP_LATERAL: 8.6,
  DRIFT_LATERAL: 1.76,
  DRIFT_ENTRY_LATERAL: 1.24,
  HANDBRAKE_LATERAL: 2.15,
  DRIFT_HOLD_TIME: 0.56,
  DRIFT_SPEED_KEEP: 0.1,
  DRIFT_THRUST_BOOST: 1.18,
  OIL_SLIP_DURATION: 0.55,

  // Water & Bridge fall recovery
  HAZARD_RESPAWN_TIME: 2.2,

  // Weapons
  INITIAL_OIL: 3,
  INITIAL_MISSILES: 2,
  MAX_OIL: 5,
  MAX_MISSILES: 5,
  OIL_RADIUS: 3.0,
  OIL_LIFETIME: 20,
  OIL_COOLDOWN: 0.85,
  MISSILE_SPEED: 64,
  MISSILE_LIFETIME: 3.0,
  MISSILE_COOLDOWN: 0.9,
  MISSILE_TURN_RATE: 2.1,
  MISSILE_BLAST_RADIUS: 5.4,
  PICKUP_RESPAWN: 11,

  SPINOUT_MISSILE_DURATION: 0.78,
  TURBO_DURATION: 1.55,

  // Fair, progressive GTA Finnish Police calibrated to realistic speeds!
  POLICE_SPEED_GRACE_KMH: 18,
  POLICE_EXTREME_SPEED_GRACE: 34,
  STOP_SIGN_VIOLATION_KMH: 36,
  POLICE_BUST_TIME: 2.5,
  POLICE_ESCAPE_TIME: 7.5,
  POLICE_MAX_STARS: 5,
  POLICE_STAR_SPECS: [
    null,
    { maxCruisers: 1, speedMult: 0.74, sightRange: 110, label: 'PYSÄYTYS' },
    { maxCruisers: 2, speedMult: 0.8, sightRange: 125, label: 'TAKAA-AJO' },
    { maxCruisers: 3, speedMult: 0.85, sightRange: 140, label: 'TEHOETSIINTÄ' },
    { maxCruisers: 4, speedMult: 0.89, sightRange: 150, label: 'SUURHÄLYTYS' },
    { maxCruisers: 4, speedMult: 0.92, sightRange: 160, label: 'ERIKOISYKSIKKÖ' },
  ],

  DIFFICULTIES: {
    easy: { id: 'easy', label: 'Helppo', speedMult: 0.84, cornerSpeedMult: 0.82, weaponRate: 0.3, rubberBandSlow: 0.88 },
    normal: { id: 'normal', label: 'Normaali', speedMult: 0.96, cornerSpeedMult: 0.92, weaponRate: 0.7, rubberBandSlow: 0.93 },
    hard: { id: 'hard', label: 'Vaikea', speedMult: 1.04, cornerSpeedMult: 1.0, weaponRate: 1.2, rubberBandSlow: 0.98 },
  },

  // Pilkon K-Citymarket parking lot — spacious 310m x 200m drift & slalom arena!
  PILKKO_LOT: {
    x: -2935,
    y: -3015,
    w: 310,
    h: 200,
    angle: -0.34,
  },

  // Joensuu Airport (EFJO) aligned to exact OSM Lentoasemantie, Apron & Runway 10/28!
  AIRPORT: {
    gateX: -7680,
    gateY: -6345,
    apronX: -7610,
    apronY: -6415,
    runwayX: -7470,
    runwayY: -6675,
    angle: 0.356,
  },

  // Unified Joensuu starting neighborhoods (City + Gravel Countryside & Forests!)
  SPAWN_ZONES: [
    { id: 'keskusta', name: 'Keskusta', subtitle: 'Tori, Kaupungintalo & Ilosaari', x: 0, y: 0 },
    { id: 'mehtimaki', name: '🏒 Mehtimäki', subtitle: 'Jäähalli, Areena & Tiedepuisto', x: -1020, y: 120 },
    { id: 'pilkko', name: 'Pilkon Ostoskeskus', subtitle: 'Iso parkkialue & kartiopujottelu', x: -2935, y: -3015 },
    { id: 'marjala', name: 'Marjala', subtitle: 'Aurinkokatu, kanava & Marjalan Asema', x: -5020, y: -3430 },
    { id: 'onttola', name: '🌲 Onttolan Metsätiet', subtitle: 'Maaseutu, soratiet & mäntymetsät', x: -5800, y: -4700 },
    { id: 'utra', name: '🌲 Utran Soratiet', subtitle: 'Itä-Joensuun harjut & metsäpolut', x: 3150, y: -1850 },
    { id: 'lentoasema', name: '✈️ Lentoasema', subtitle: 'Joensuu EFJO • Portti & koneet', x: -7700, y: -6260 },
    { id: 'niinivaara', name: 'Niinivaara', subtitle: 'Mäki, Sirkkala & Karsikko', x: 1610, y: 550 },
  ],

  // Base car starts plain WHITE (#0); ALL other colors must be purchased in the Garage!
  CAR_COLORS: [
    { id: 'white', name: 'Perusvalkoinen', body: '#f1f5f9', roof: '#1e293b', stripe: '#dc2626', dark: '#94a3b8' },
    { id: 'red', name: 'Rallinpunainen', body: '#dc2626', roof: '#f8fafc', stripe: '#f8fafc', dark: '#991b1b' },
    { id: 'green', name: 'Kilpavihreä', body: '#15803d', roof: '#f8fafc', stripe: '#f8fafc', dark: '#14532d' },
    { id: 'cyan', name: 'Saaristonsininen', body: '#0284c7', roof: '#f8fafc', stripe: '#f8fafc', dark: '#075985' },
    { id: 'yellow', name: 'Auringonkeltainen', body: '#eab308', roof: '#111827', stripe: '#111827', dark: '#a16207' },
    { id: 'orange', name: 'Tulioranssi', body: '#ea580c', roof: '#111827', stripe: '#111827', dark: '#9a3412' },
    { id: 'purple', name: 'Yövioletti', body: '#7e22ce', roof: '#f8fafc', stripe: '#fde047', dark: '#581c87' },
    { id: 'stealth', name: 'Mattamusta Sport', body: '#1e293b', roof: '#dc2626', stripe: '#ef4444', dark: '#090d14' },
    { id: 'gold', name: 'Kromikulta', body: '#f59e0b', roof: '#0f172a', stripe: '#fef08a', dark: '#b45309' },
    { id: 'neonpink', name: 'Neon-Pinkki', body: '#ec4899', roof: '#0f172a', stripe: '#22d3ee', dark: '#9d174d' },
  ],

  POLICE_COLOR: {
    body: '#f8fafc',
    roof: '#f8fafc',
    stripe: '#1d4ed8',
    dark: '#1e3a8a',
  },

  RIVAL_PROFILES: [
    { name: 'Kalle', colorIdx: 1, skill: 0.98 },
    { name: 'Sami', colorIdx: 2, skill: 0.94 },
    { name: 'Milla', colorIdx: 3, skill: 0.91 },
    { name: 'Tero', colorIdx: 4, skill: 0.87 },
    { name: 'Noora', colorIdx: 5, skill: 0.84 },
  ],

  TRAFFIC_COLORS: [
    { body: '#64748b', roof: '#e2e8f0', stripe: '#94a3b8', dark: '#334155' },
    { body: '#cbd5e1', roof: '#1e293b', stripe: '#e2e8f0', dark: '#64748b' },
    { body: '#2563eb', roof: '#f8fafc', stripe: '#93c5fd', dark: '#1d4ed8' },
    { body: '#0d9488', roof: '#f8fafc', stripe: '#5eead4', dark: '#115e59' },
    { body: '#ca8a04', roof: '#111827', stripe: '#fef08a', dark: '#854d0e' },
    { body: '#be123c', roof: '#f8fafc', stripe: '#fda4af', dark: '#881337' },
  ],

  PALETTE: {
    ground: '#222d34',
    park: '#1f4433',
    parkBorder: '#2a5a44',
    water: '#123959',
    waterEdge: '#1d5680',
    plaza: '#4a505b',
    roadEdge: '#192028',
    roadAsphalt: '#343c47',
    roadCenterLine: 'rgba(255, 255, 255, 0.24)',
    bridgeDeck: '#46505e',
    bridgeRail: '#94a3b8',
    buildingShadow: 'rgba(5, 8, 14, 0.42)',
    buildingWallLight: '#5a6880',
    buildingWallMid: '#404b5f',
    buildingWallDark: '#2b3342',
    buildingRoof: '#66748c',
    buildingRoofAlt: '#776570',
    buildingLandmark: '#8e6b50',
    buildingChurch: '#825a6e',
    trackGlow: 'rgba(34, 211, 238, 0.16)',
  },
};
