// Sunset GP — tuning constants, cars and tracks. One job: the numbers.
// The track is built from sections: [segmentCount, curve, rise] where curve
// bends the road (positive = right) and rise lifts it (positive = uphill).
// All speeds are in world units per second; the HUD shows km/h (speed / 55).

export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const SEGMENT_LENGTH = 200;
export const ROAD_WIDTH = 2200;
export const RUMBLE_LENGTH = 3;
export const DRAW_DISTANCE = 180;
export const CAMERA_HEIGHT = 1050;
export const CAMERA_DEPTH = 0.84;
export const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;
export const CENTRIFUGAL = 0.32;
export const OFFROAD_DECEL = 4200;
export const OFFROAD_LIMIT = 9500;
export const TOTAL_LAPS = 3;
export const RIVAL_COUNT = 7;
export const FOG_DENSITY = 2;

// [count, curve, rise] — a track is a loop of these sections.
export const TRACKS = [
  {
    id: 'sunset',
    name: 'SUNSET SPRINT',
    sky: ['#2e6fc4', '#7fb2e8', '#ffd9a0'],
    sun: { x: 0.72, y: 0.16, color: '#ffe9a8' },
    hills: ['#3d6b35', '#2f5c2c', '#274d24'],
    grass: ['#3f9142', '#3a8a3d'],
    rumble: ['#e8e8e8', '#c0392b'],
    road: ['#4a4a52', '#46464e'],
    lane: '#f5d76e',
    sections: [
      [50, 0, 0], [40, 2, 6], [40, 0, 0], [50, -3, -4], [30, 0, 10],
      [50, 4, 0], [40, 0, -8], [60, -2, 4], [40, 0, 0], [50, 5, 8],
      [40, 0, 0], [50, -4, -6], [60, 0, 0],
    ],
  },
  {
    id: 'coastal',
    name: 'COASTAL LOOP',
    sky: ['#1f6f8b', '#79c4d8', '#ffe3b3'],
    sun: { x: 0.24, y: 0.14, color: '#fff3c4' },
    hills: ['#2e6b6b', '#265e5e', '#1f4f4f'],
    grass: ['#4d9e57', '#478f4e'],
    rumble: ['#f2f2f2', '#2878c8'],
    road: ['#4c4c55', '#474750'],
    lane: '#ffffff',
    sections: [
      [40, 0, 0], [60, -5, 0], [30, 0, 12], [50, 3, 0], [40, 0, -10],
      [70, 2, 6], [30, 0, 0], [50, -3, -4], [40, 4, 0], [60, 0, 8],
      [40, 0, 0], [50, -2, 0], [40, 0, -6],
    ],
  },
];

// The three cars the player can pick. Handling really differs: top speed,
// acceleration, grip (how much a corner pushes the car out) and drift.
export const CARS = [
  {
    id: 'comet',
    name: 'COMET',
    tag: 'BALANCED',
    color: '#e63b2e', dark: '#8f1d14', trim: '#ffffff',
    maxSpeed: 12100, accel: 8800, brake: 15000, grip: 1.0, drift: 1.0,
    spoiler: true, stripes: true,
  },
  {
    id: 'falcon',
    name: 'FALCON',
    tag: 'TOP SPEED',
    color: '#2e6fe6', dark: '#173f8f', trim: '#ffd94d',
    maxSpeed: 13300, accel: 7400, brake: 13800, grip: 0.82, drift: 1.25,
    spoiler: true, stripes: false,
  },
  {
    id: 'badger',
    name: 'BADGER',
    tag: 'QUICK OFF THE LINE',
    color: '#f2b705', dark: '#8a6500', trim: '#222222',
    maxSpeed: 11000, accel: 10600, brake: 16200, grip: 1.18, drift: 0.85,
    spoiler: false, stripes: true,
  },
];

// Rival drivers: same physics, per-car numbers, plus a rubber band.
export const RIVALS = [
  { name: 'ACE', color: '#7e57c2', dark: '#4527a0', maxSpeed: 11600, accel: 8200 },
  { name: 'VEX', color: '#26a69a', dark: '#00695c', maxSpeed: 11800, accel: 8000 },
  { name: 'NOVA', color: '#ec407a', dark: '#880e4f', maxSpeed: 11400, accel: 8400 },
  { name: 'ORBIT', color: '#ffa726', dark: '#e65100', maxSpeed: 11700, accel: 8100 },
  { name: 'PIXL', color: '#66bb6a', dark: '#1b5e20', maxSpeed: 11300, accel: 8500 },
  { name: 'DASH', color: '#42a5f5', dark: '#0d47a1', maxSpeed: 11900, accel: 7900 },
  { name: 'ZIG', color: '#ab47bc', dark: '#4a148c', maxSpeed: 11500, accel: 8300 },
];

export function kmh(speed) {
  return Math.round(speed / 55);
}
