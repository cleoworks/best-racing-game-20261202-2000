// Sunset GP — race physics. One job: step the world forward by dt.
// Fixed-step (STEP = 1/60 s), no wall clock, no Math.random: the same inputs
// always give the same world, which is what makes replays and screenshots
// deterministic. Steering, braking early into a corner charges the drift
// meter; releasing it out of the corner fires a drift boost. Rivals run a
// light rubber band so the field stays close for the whole race.

import {
  CARS, CENTRIFUGAL, OFFROAD_DECEL, OFFROAD_LIMIT, RIVALS, RIVAL_COUNT,
  SEGMENT_LENGTH, STEP, TOTAL_LAPS, TRACKS,
} from './config.js';
import { buildTrack } from './track.js';
import { mulberry32 } from './rng.js';

export function createWorld(trackIndex, carIndex, seed) {
  const rand = mulberry32(seed);
  const track = buildTrack(TRACKS[trackIndex === 1 ? 1 : 0]);
  const car = CARS[carIndex] ?? CARS[0];
  const rivals = [];
  for (let i = 0; i < RIVAL_COUNT; i += 1) {
    const spec = RIVALS[i];
    rivals.push({
      name: spec.name,
      color: spec.color,
      dark: spec.dark,
      maxSpeed: spec.maxSpeed,
      accel: spec.accel,
      // Grid start: rivals staggered ahead of the player on a real grid —
      // about 8 segments apart, so the player starts 8th and has a field
      // to chase down, and every rival reads as a car, not a dot.
      z: ((i + 1) * 8) * SEGMENT_LENGTH,
      offset: -0.55 + (i % 3) * 0.55 + (rand() - 0.5) * 0.2,
      speed: 0,
      lap: 1,
      finished: false,
      finishTime: 0,
      wobble: rand() * Math.PI * 2,
    });
  }
  return {
    track,
    trackIndex: trackIndex === 1 ? 1 : 0,
    car,
    carIndex,
    seed,
    time: 0,
    steps: 0,
    state: 'title',
    countdown: 0,
    player: {
      z: 0,
      offset: 0,
      speed: 0,
      lap: 1,
      position: RIVAL_COUNT + 1,
      finished: false,
      finishTime: 0,
      drift: 0,
      boost: 0,
      offroad: false,
      steer: 0,
    },
    rivals,
    bestLap: null,
    lapStart: 0,
    lastLap: null,
    message: '',
    messageTime: 0,
    raceOver: false,
  };
}

/** Total race distance covered by a car (laps + position on the loop). */
export function progressOf(world, car) {
  return (car.lap - 1) * world.track.length + car.z;
}

function rankOf(world) {
  const all = [{ car: world.player, isPlayer: true }, ...world.rivals.map((r) => ({ car: r, isPlayer: false }))];
  all.sort((a, b) => {
    // Finished cars rank by finish time (first across the line wins);
    // unfinished cars rank by distance covered. A finished car is always
    // ahead of one still racing.
    if (a.car.finished && b.car.finished) return a.car.finishTime - b.car.finishTime;
    if (a.car.finished) return -1;
    if (b.car.finished) return 1;
    return progressOf(world, b.car) - progressOf(world, a.car);
  });
  return all.findIndex((entry) => entry.isPlayer) + 1;
}

function segmentAt(world, z) {
  const n = Math.floor(z / SEGMENT_LENGTH) % world.track.segments.length;
  return world.track.segments[(n + world.track.segments.length) % world.track.segments.length];
}

/** One fixed step. `input` is {left, right, up, down} as 0/1; `dt` is STEP. */
export function stepWorld(world, input, dt = STEP) {
  if (world.state !== 'race') return;
  world.time += dt;
  world.steps += 1;
  // Once the player has finished, the car stays put but the field keeps
  // racing until every rival crosses the line — otherwise the standings
  // would freeze with unfinished rivals showing a 0:00.00 time.
  if (!world.player.finished) stepPlayer(world, input, dt);
  stepRivals(world, dt);
  world.player.position = rankOf(world);
  if (world.messageTime > 0) world.messageTime -= dt;
}

/** Player physics: steering, drift, speed, lap line. Not run once finished. */
function stepPlayer(world, input, dt) {
  const player = world.player;
  const car = world.car;
  const segment = segmentAt(world, player.z + PLAYER_Z_OFFSET);
  const speedRatio = player.speed / car.maxSpeed;
  const dx = dt * 2 * speedRatio;

  // Steering: faster at low speed, heavier at top speed; grip scales it.
  // Authority must beat the corner push at full lock, or the car is shoved
  // off the road on hard corners even while steering correctly.
  const steerRate = (2.6 - 1.2 * speedRatio) * car.grip;
  const steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  player.steer = steer;
  player.offset += dx * steerRate * steer;

  // Corners push the car outward; grip resists it. Off the road the car slows.
  player.offset -= dx * speedRatio * segment.curve * CENTRIFUGAL * (2 - car.grip);
  player.offroad = Math.abs(player.offset) > 1;

  // Drift: braking while steering hard into a corner charges the meter.
  // No drift off the road: a boost must be earned on the tarmac.
  const cornering = Math.abs(segment.curve) > 1.5 && Math.abs(steer) === 1 && input.down && !player.offroad;
  if (cornering && player.speed > car.maxSpeed * 0.35) {
    player.drift = Math.min(1, player.drift + dt * 2.2 * car.drift);
  } else if (player.boost <= 0) {
    player.drift = Math.max(0, player.drift - dt * 0.5);
  }
  // Releasing the brake with a charged meter fires the boost out of the corner.
  if (!input.down && player.drift > 0.35 && player.boost <= 0) {
    player.boost = 1.1 + player.drift * 0.9;
    player.drift = 0;
    world.message = 'DRIFT BOOST!';
    world.messageTime = 1.4;
  }
  if (player.boost > 0) player.boost = Math.max(0, player.boost - dt);

  // Longitudinal: accelerate, brake, coast, boost — then the off-road cap
  // last, so a boost can never push the car past the off-road limit.
  if (input.up) player.speed += car.accel * dt;
  else if (input.down) player.speed -= car.brake * dt;
  else player.speed -= car.maxSpeed * 0.28 * dt;
  if (player.boost > 0) player.speed += car.accel * 0.55 * dt;
  player.speed = Math.max(0, Math.min(car.maxSpeed * (player.boost > 0 ? 1.12 : 1), player.speed));
  if (player.offroad) {
    player.speed -= OFFROAD_DECEL * dt;
    if (player.speed > OFFROAD_LIMIT) player.speed = OFFROAD_LIMIT;
  }
  player.z += player.speed * dt;

  // A rival ahead slows the player a touch on contact (no hard crash).
  // A car is ~450 world units wide and ~700 long; the thresholds match that.
  for (const rival of world.rivals) {
    if (rival.finished) continue;
    const dz = rival.z - player.z;
    if (Math.abs(dz) < 700 && Math.abs(rival.offset - player.offset) < 0.22) {
      if (dz > 0 && player.speed > rival.speed) player.speed = Math.min(player.speed, rival.speed * 0.98);
    }
  }

  // Lap line: crossing the start straight again.
  if (player.z >= world.track.length) {
    player.z -= world.track.length;
    const lapTime = world.time - world.lapStart;
    world.lastLap = lapTime;
    if (world.bestLap === null || lapTime < world.bestLap) world.bestLap = lapTime;
    world.lapStart = world.time;
    player.lap += 1;
    if (player.lap > TOTAL_LAPS) {
      player.finished = true;
      player.finishTime = world.time;
      world.message = 'FINISH!';
      world.messageTime = 3;
      if (world.rivals.every((r) => r.finished)) world.raceOver = true;
    } else if (player.lap === TOTAL_LAPS) {
      world.message = 'FINAL LAP';
      world.messageTime = 2;
    }
  }
}

const PLAYER_Z_OFFSET = 0;

function stepRivals(world, dt) {
  const playerProgress = progressOf(world, world.player);
  for (const rival of world.rivals) {
    if (rival.finished) continue;
    // Rubber band: a rival far behind runs a little quicker, one far ahead
    // eases off, so the field stays close for the whole race.
    const gap = playerProgress - progressOf(world, rival);
    const band = Math.max(-0.05, Math.min(0.07, gap / world.track.length / 3));
    const target = rival.maxSpeed * (1 + band);
    const segment = segmentAt(world, rival.z);
    // Rivals brake for corners and wander a little across the road.
    // Hard corners cost them nearly as much as they cost the player.
    const cornerSlow = Math.abs(segment.curve) > 3.5 ? 0.68 : Math.abs(segment.curve) > 2 ? 0.85 : 1;
    const wobble = Math.sin(world.time * 0.7 + rival.wobble) * 0.12;
    const wantOffset = Math.max(-0.7, Math.min(0.7, -segment.curve * 0.12 + wobble));
    rival.offset += (wantOffset - rival.offset) * Math.min(1, dt * 1.5);
    if (rival.speed < target * cornerSlow) rival.speed += rival.accel * dt;
    else rival.speed -= rival.accel * 0.6 * dt;
    rival.speed = Math.max(0, rival.speed);
    rival.z += rival.speed * dt;
    if (rival.z >= world.track.length) {
      rival.z -= world.track.length;
      rival.lap += 1;
      if (rival.lap > TOTAL_LAPS) {
        rival.finished = true;
        rival.finishTime = world.time;
      }
    }
  }
  if (world.player.finished && world.rivals.every((r) => r.finished)) world.raceOver = true;
}

export { PLAYER_Z_OFFSET, TOTAL_LAPS };
