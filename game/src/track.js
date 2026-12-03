// Sunset GP — track building. One job: turn a track's sections into segments.
// Each segment is a slice of road SEGMENT_LENGTH long with a world position;
// the renderer projects them. The builder also records the centreline points
// the minimap draws, and scatters roadside props (trees, signs, billboards)
// with the seeded generator so a track looks the same every run.

import { ROAD_WIDTH, RUMBLE_LENGTH, SEGMENT_LENGTH } from './config.js';
import { mulberry32 } from './rng.js';

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    p1: { world: { x: 0, y: lastY(segments), z: n * SEGMENT_LENGTH }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
    sprites: [],
    color: Math.floor(n / RUMBLE_LENGTH) % 2 === 0 ? 'light' : 'dark',
    clip: 0,
    fog: 0,
    looped: false,
  });
}

function addRoad(segments, enter, hold, leave, curve, dy) {
  const startY = lastY(segments);
  const endY = startY + dy * SEGMENT_LENGTH;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n += 1) {
    addSegment(segments, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  }
  for (let n = 0; n < hold; n += 1) {
    addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  }
  for (let n = 0; n < leave; n += 1) {
    addSegment(segments, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }
}

function easeIn(a, b, t) {
  return a + (b - a) * t * t;
}

function easeInOut(a, b, t) {
  return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);
}

function addStraight(segments, count) {
  addRoad(segments, count, count, count, 0, 0);
}

function addHill(segments, count, height) {
  addRoad(segments, count, count, count, 0, height);
}

function addCurve(segments, count, curve, height) {
  addRoad(segments, count, count, count, curve, height);
}

function addSCurves(segments) {
  addRoad(segments, 50, 50, 50, -2, 0);
  addRoad(segments, 50, 50, 50, 4, 10);
  addRoad(segments, 50, 50, 50, 2, -10);
  addRoad(segments, 50, 50, 50, -4, 0);
  addRoad(segments, 50, 50, 50, 2, 6);
  addRoad(segments, 50, 50, 50, -2, -6);
}

/** Build the segment list for one track definition. */
export function buildTrack(def) {
  const segments = [];
  for (const [count, curve, rise] of def.sections) {
    if (curve === 0 && rise === 0) addStraight(segments, count);
    else if (curve === 0) addHill(segments, count, rise);
    else addCurve(segments, count, curve, rise);
  }
  addSCurves(segments);
  // Close the loop vertically: the sections' rises rarely sum to zero, so
  // the last segment would sit hundreds of units above the first and the
  // road would cliff-drop at the lap line (the line hides behind the crest
  // and the camera snaps on every crossing). A linear ramp spreads the
  // correction over the whole lap — under one unit per segment — and leaves
  // the first segment's height exactly 0.
  const yEnd = lastY(segments);
  if (yEnd !== 0) {
    const total = segments.length;
    segments.forEach((segment, i) => {
      segment.p1.world.y -= (yEnd * i) / total;
      segment.p2.world.y -= (yEnd * (i + 1)) / total;
    });
  }
  // The centreline for the minimap only: accumulate the lateral offset from
  // segment 0. The renderer does its own accumulation from the camera
  // segment each frame (bounded, like the road it draws); the segments'
  // world.x stays 0, so no coordinate ever grows without bound.
  let x = 0;
  let dx = 0;
  const outline = [];
  for (let n = 0; n < segments.length; n += 1) {
    const segment = segments[n];
    if (n % 4 === 0) outline.push({ x, z: segment.p1.world.z });
    x += dx;
    dx += segment.curve;
  }
  scatterProps(segments, def);
  return { def, segments, length: segments.length * SEGMENT_LENGTH, outline };
}

function scatterProps(segments, def) {
  const rand = mulberry32(def.id === 'sunset' ? 20261203 : 77031);
  // One prop every ~20 segments, mostly trees; a sign sometimes, a
  // billboard rarely — a roadside crowded with boards reads as clutter.
  for (let n = 20; n < segments.length - 20; n += 18 + Math.floor(rand() * 20)) {
    const roll = rand();
    const kind = roll < 0.72 ? 'tree' : roll < 0.9 ? 'sign' : 'billboard';
    const side = rand() > 0.5 ? 1 : -1;
    const offset = side * (kind === 'billboard' ? 3.2 + rand() * 1.5 : 1.6 + rand() * 2.4);
    segments[n].sprites.push({ kind, offset, variant: Math.floor(rand() * 3) });
  }
  // A start gantry just past the finish line, and a billboard naming the track.
  segments[4].sprites.push({ kind: 'gantry', offset: 0, variant: 0 });
  segments[Math.floor(segments.length * 0.55)].sprites.push({ kind: 'billboard', offset: -3.4, variant: 1 });
}

export { ROAD_WIDTH };
