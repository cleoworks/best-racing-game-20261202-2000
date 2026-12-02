// Sunset GP — screenshot scenes behind ?shot=start|play|play2|end.
// Each scene plays the real rules forward from a fresh world for a fixed
// number of steps, steered by a simple autopilot (accelerate, brake early
// for corners, steer toward the racing line), so the frame is what a short
// game really looks like — and the same seed always gives the same frame.
// ?shot=start shows the grid at GO; ?shot=play lap 2 near the finish line
// with rivals in view; ?shot=play2 a drift boost on the second track;
// ?shot=end the finish screen after a full race.

import { SEGMENT_LENGTH, STEP } from './config.js';
import { createWorld, stepWorld } from './physics.js';

/** Autopilot: {left, right, up, down} for one step of `world`. */
export function autopilot(world) {
  const player = world.player;
  const segments = world.track.segments;
  const ahead = segments[(Math.floor((player.z + 6000) / SEGMENT_LENGTH) + segments.length) % segments.length];
  const here = segments[Math.floor(player.z / SEGMENT_LENGTH) % segments.length];
  const corner = Math.abs(ahead.curve) > 2 || Math.abs(here.curve) > 2.5;
  // Brake deeper on hard corners: the longer the brake, the more the drift
  // meter charges, and releasing it fires a boost out of the corner.
  const hardCorner = Math.abs(ahead.curve) > 3 || Math.abs(here.curve) > 3.5;
  const brakeTarget = hardCorner ? 0.68 : 0.82;
  const wantBrake = corner && player.speed > world.car.maxSpeed * brakeTarget;
  // Aim at the inside of the corner ahead, and hard back to the centre
  // when pushed off the road.
  const wantOffset = player.offroad
    ? -Math.sign(player.offset) * 0.4
    : Math.max(-0.7, Math.min(0.7, -ahead.curve * 0.18));
  const steerError = wantOffset - player.offset;
  // Dodge a rival directly ahead instead of ramming it.
  let dodge = 0;
  for (const rival of world.rivals) {
    const dz = rival.z - player.z;
    if (dz > 0 && dz < 2000 && Math.abs(rival.offset - player.offset) < 0.3) {
      dodge = rival.offset > player.offset ? -0.4 : 0.4;
      break;
    }
  }
  const steer = steerError + dodge;
  return {
    left: steer < -0.06,
    right: steer > 0.06,
    up: !wantBrake,
    down: wantBrake,
  };
}

function drive(world, steps, stopWhen) {
  world.state = 'race';
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, autopilot(world), STEP);
    if (stopWhen && stopWhen(world)) break;
  }
  return world;
}

/**
 * Stage `world` for the named scene and return the screen to draw.
 * Screens: 'countdown' (grid at GO), 'race', 'finish'.
 */
export function stageShot(name, world) {
  if (name === 'play2') {
    const coastal = createWorld(1, 1, world.seed);
    drive(coastal, 60 * 45, (w) => w.player.boost > 0.6 && w.player.lap === 1);
    return { world: coastal, screen: 'race' };
  }
  if (name === 'end') {
    drive(world, 60 * 400, (w) => w.raceOver);
    world.state = 'finish';
    return { world, screen: 'finish' };
  }
  if (name === 'play') {
    // Lap 2, with the finish line 2.2–2.4k units ahead: close enough that
    // the chequered band reads in the frame (~10px tall at that distance),
    // far enough that it is not below the bottom edge — the camera sits
    // 1050 units up, so road closer than ~900 units is off the screen.
    // The lap>=3 branch is only a safety net: the stop window is 200 units
    // wide and the car moves ~200 per step, so it cannot be jumped over.
    drive(world, 60 * 115, (w) => {
      if (w.player.lap >= 3) return true;
      return w.player.lap === 2 && w.player.z > w.track.length - 2400;
    });
    return { world, screen: 'race' };
  }
  // start: the grid at GO.
  world.state = 'countdown';
  world.countdown = 'GO';
  return { world, screen: 'countdown' };
}
