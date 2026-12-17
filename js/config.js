export const CONFIG = {
  // Unified Joensuu dynamic world origin (Joensuun Tori)
  WORLD_ORIGIN_LAT: 62.6010,
  WORLD_ORIGIN_LON: 29.7636,
  SECTOR_SIZE: 1800,
  BUILDING_SHRINK: 0.64,

  // Balanced wide arcade roads (~22-27m wide) + nimble car for sweeping drifts
  ROAD_WIDTH_SCALE: 2.08,
  MIN_ROAD_WIDTH: 10.8,
  CAR_LENGTH: 4.1,
  CAR_WIDTH: 2.1,
  CAR_RADIUS: 1.45,

  // Camera zoom presets (pixels per meter)
  ZOOM_LEVELS: [5.2, 7.2, 9.6],
  DEFAULT_ZOOM_INDEX: 1,

  // Smooth, controllable long-slide arcade drift physics
  MAX_SPEED: 46,            // m/s (~166 km/h)
  TURBO_MAX_SPEED: 58,      // m/s (~209 km/h)
  REVERSE_MAX_SPEED: 14,
  ACCEL: 36,
  BRAKE_DECEL: 48,
  COAST_DRAG: 0.54,
  OFFROAD_DRAG: 1.9,

  // Steering & angular inertia
  STEER_RATE: 3.1,
  DRIFT_STEER_RATE: 3.5,
  ANG_ACCEL: 14.0,
  ALIGN_TORQUE: 2.4,

  // Tire lateral grip
  GRIP_LATERAL: 7.4,
  DRIFT_LATERAL: 1.5,
  DRIFT_ENTRY_LATERAL: 1.1,
  DRIFT_HOLD_TIME: 0.58,
  DRIFT_SPEED_KEEP: 0.12,
  DRIFT_THRUST_BOOST: 1.18,
  OIL_SLIP_DURATION: 0.55,

  // Weapons
  INITIAL_OIL: 3,
  INITIAL_MISSILES: 2,
  MAX_OIL: 5,
  MAX_MISSILES: 5,
  OIL_RADIUS: 3.0,
  OIL_LIFETIME: 20,
  OIL_COOLDOWN: 0.85,
  MISSILE_SPEED: 78,
  MISSILE_LIFETIME: 3.0,
  MISSILE_COOLDOWN: 0.9,
  MISSILE_TURN_RATE: 2.1,
  MISSILE_BLAST_RADIUS: 5.4,
  PICKUP_RESPAWN: 11,

  SPINOUT_MISSILE_DURATION: 0.78,
  TURBO_DURATION: 1.55,

  // Fair, progressive, escapable GTA Finnish Police system!
  POLICE_SPEED_GRACE_KMH: 28,
  POLICE_EXTREME_SPEED_GRACE: 52,
  STOP_SIGN_VIOLATION_KMH: 52,
  POLICE_BUST_TIME: 2.5,       // seconds boxed/stopped to complete pull-over/arrest
  POLICE_ESCAPE_TIME: 7.5,     // seconds out of sight to cleanly escape!
  POLICE_MAX_STARS: 5,
  // Progressive police pursuit speeds (ALWAYS slower than player's full speed + turbo!)
  POLICE_STAR_SPECS: [
    null,
    { maxCruisers: 1, speedMult: 0.72, sightRange: 115, label: 'PYSÄYTYS' },
    { maxCruisers: 2, speedMult: 0.79, sightRange: 130, label: 'TAKAA-AJO' },
    { maxCruisers: 3, speedMult: 0.84, sightRange: 145, label: 'TEHOETSIINTÄ' },
    { maxCruisers: 4, speedMult: 0.88, sightRange: 155, label: 'SUURHÄLYTYS' },
    { maxCruisers: 4, speedMult: 0.91, sightRange: 165, label: 'ERIKOISYKSIKKÖ' },
  ],

  DIFFICULTIES: {
    easy: { id: 'easy', label: 'Helppo', speedMult: 0.74, cornerSpeedMult: 0.78, weaponRate: 0.3, rubberBandSlow: 0.86 },
    normal: { id: 'normal', label: 'Normaali', speedMult: 0.86, cornerSpeedMult: 0.88, weaponRate: 0.7, rubberBandSlow: 0.92 },
    hard: { id: 'hard', label: 'Vaikea', speedMult: 0.97, cornerSpeedMult: 0.98, weaponRate: 1.25, rubberBandSlow: 0.99 },
  },

  SPAWN_ZONES: [
    { id: 'keskusta', name: 'Keskusta', subtitle: 'Tori, Ruutukaava & Pielisjoki', x: 0, y: 0 },
    { id: 'marjala', name: 'Marjala', subtitle: 'Aurinkokatu, kanava & ABC', x: -5020, y: -3430 },
    { id: 'noljakka', name: 'Noljakka', subtitle: 'Marjalantie & Noljakankaari', x: -2850, y: -1780 },
    { id: 'rantakyla', name: 'Rantakylä', subtitle: 'Itä-Joensuu & Utra', x: 2780, y: -2110 },
    { id: 'niinivaara', name: 'Niinivaara', subtitle: 'Mäki, Sirkkala & Karsikko', x: 1610, y: 550 },
    { id: 'penttila', name: 'Penttilä', subtitle: 'Penttilänranta & Suvantosilta', x: 430, y: 720 },
  ],

  CAR_COLORS: [
    { id: 'red', name: 'Punainen', body: '#ff3b30', stripe: '#ffd60a', dark: '#a81814' },
    { id: 'cyan', name: 'Turkoosi', body: '#06b6d4', stripe: '#f8fafc', dark: '#0e7490' },
    { id: 'yellow', name: 'Keltainen', body: '#facc15', stripe: '#111827', dark: '#a16207' },
    { id: 'lime', name: 'Vihreä', body: '#22c55e', stripe: '#ffffff', dark: '#15803d' },
    { id: 'purple', name: 'Violetti', body: '#a855f7', stripe: '#fde047', dark: '#6b21a8' },
    { id: 'orange', name: 'Oranssi', body: '#f97316', stripe: '#1e293b', dark: '#c2410c' },
  ],

  POLICE_COLOR: {
    body: '#f8fafc',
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
    { body: '#64748b', stripe: '#94a3b8', dark: '#334155' },
    { body: '#cbd5e1', stripe: '#e2e8f0', dark: '#64748b' },
    { body: '#3b82f6', stripe: '#93c5fd', dark: '#1d4ed8' },
    { body: '#14b8a6', stripe: '#5eead4', dark: '#0f766e' },
    { body: '#eab308', stripe: '#fef08a', dark: '#854d0e' },
    { body: '#e11d48', stripe: '#fda4af', dark: '#881337' },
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
