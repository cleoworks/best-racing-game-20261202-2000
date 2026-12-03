// Sunset GP — entry point. One job: the game loop and the screens.
// States: title -> countdown (3-2-1-GO) -> race -> paused / finish.
// ?shot=start|play|play2|end&seed=N stages a deterministic scene instead of
// the title screen, renders it once, and sets window.__shotReady so a
// screenshot tool knows the frame is final. The race itself runs on a fixed
// 1/60 s step with an accumulator, so play speed never depends on frame rate.

import { CARS, STEP, TRACKS, VIEW } from './config.js';
import { createWorld, stepWorld } from './physics.js';
import { renderWorld } from './render.js';
import { drawCountdown, drawFinish, drawHud, drawPaused, drawTitle } from './hud.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? 7) || 7;

const input = createInput(canvas);
const audio = createAudio();
const selection = { car: 0, track: 0 };
let world = createWorld(0, 0, seed);
let state = 'title';
let countdownTime = 0;
let countdownShown = '';
let fanfarePlayed = false;
let bestLap = loadBestLap();
world.bestLap = bestLap;

function loadBestLap() {
  try {
    const value = window.localStorage.getItem('sunset-gp-best-lap');
    return value === null ? null : Number(value);
  } catch {
    return null;
  }
}

function saveBestLap(value) {
  try {
    window.localStorage.setItem('sunset-gp-best-lap', String(value));
  } catch {
    // Storage unavailable (private mode, hosted sandbox): the race still counts.
  }
}

function startRace() {
  world = createWorld(selection.track, selection.car, seed);
  world.bestLap = bestLap;
  state = 'countdown';
  countdownTime = 0;
  countdownShown = '';
  fanfarePlayed = false;
  audio.ensure();
  audio.resume();
}

function titleClicks() {
  for (const click of input.takeClicks()) {
    // Car cards.
    for (let i = 0; i < CARS.length; i += 1) {
      const x = 240 + i * 280;
      if (click.x >= x && click.x <= x + 240 && click.y >= 230 && click.y <= 380) selection.car = i;
    }
    // Track cards.
    for (let i = 0; i < TRACKS.length; i += 1) {
      const x = 340 + i * 300;
      if (click.x >= x && click.x <= x + 260 && click.y >= 420 && click.y <= 510) selection.track = i;
    }
    // START button.
    if (click.x >= VIEW.width / 2 - 110 && click.x <= VIEW.width / 2 + 110 && click.y >= 590 && click.y <= 646) {
      startRace();
    }
  }
  if (input.wasPressed('Enter')) startRace();
  if (input.wasPressed('ArrowLeft')) selection.car = (selection.car + CARS.length - 1) % CARS.length;
  if (input.wasPressed('ArrowRight')) selection.car = (selection.car + 1) % CARS.length;
  if (input.wasPressed('ArrowUp')) selection.track = (selection.track + TRACKS.length - 1) % TRACKS.length;
  if (input.wasPressed('ArrowDown')) selection.track = (selection.track + 1) % TRACKS.length;
}

function update(dt) {
  if (input.wasPressed('m') || input.wasPressed('M')) {
    audio.ensure();
    audio.setMuted(!audio.muted);
  }
  if (state === 'title') {
    titleClicks();
  } else if (state === 'countdown') {
    countdownTime += dt;
    const count = countdownTime < 1 ? 3 : countdownTime < 2 ? 2 : countdownTime < 3 ? 1 : 'GO';
    if (count !== countdownShown) {
      countdownShown = count;
      audio.beep(count === 'GO' ? 880 : 440, count === 'GO' ? 0.3 : 0.12);
    }
    if (countdownTime >= 3.6) {
      state = 'race';
      world.state = 'race';
      world.message = 'GO!';
      world.messageTime = 1;
    }
  } else if (state === 'race') {
    if (input.wasPressed('p') || input.wasPressed('P') || input.wasPressed('Escape')) {
      state = 'paused';
      audio.stopEngine();
    } else {
      stepWorld(world, input.drive(), dt);
      audio.engineSound(world.player.speed / world.car.maxSpeed, world.player.drift > 0.05);
      if (world.player.finished && !fanfarePlayed) {
        fanfarePlayed = true;
        audio.fanfare();
        audio.stopEngine();
        if (world.bestLap !== null) {
          bestLap = world.bestLap;
          saveBestLap(world.bestLap);
        }
      }
      if (world.raceOver) {
        state = 'finish';
        world.state = 'finish';
      }
      if (input.wasPressed('r') || input.wasPressed('R')) startRace();
    }
  } else if (state === 'paused') {
    if (input.wasPressed('p') || input.wasPressed('P') || input.wasPressed('Escape')) {
      state = 'race';
      audio.resume();
    }
    if (input.wasPressed('r') || input.wasPressed('R')) startRace();
  } else if (state === 'finish') {
    if (input.wasPressed('r') || input.wasPressed('R')) startRace();
    if (input.wasPressed('t') || input.wasPressed('T')) {
      world = createWorld(selection.track, selection.car, seed);
      world.bestLap = bestLap;
      state = 'title';
    }
  }
}

function draw() {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  if (state === 'title') {
    renderWorld(ctx, world);
    drawTitle(ctx, world, selection);
  } else if (state === 'countdown') {
    renderWorld(ctx, world);
    drawHud(ctx, world);
    drawCountdown(ctx, countdownShown === '' ? 3 : countdownShown);
  } else if (state === 'race' || state === 'paused') {
    renderWorld(ctx, world);
    drawHud(ctx, world);
    if (state === 'paused') drawPaused(ctx);
  } else if (state === 'finish') {
    renderWorld(ctx, world);
    drawFinish(ctx, world);
  }
}

// Deterministic screenshot mode: stage the scene from the real simulation,
// draw it once, and report readiness. The same seed always stages the same
// frame, so a screenshot is a real render of the game's own code.
if (shotName) {
  const staged = stageShot(shotName, world);
  world = staged.world;
  state = staged.screen === 'finish' ? 'finish' : staged.screen === 'countdown' ? 'countdown' : 'race';
  if (staged.screen === 'countdown') countdownShown = 'GO';
  draw();
  window.__shotReady = true;
} else {
  let last = performance.now();
  let accumulator = 0;
  const frame = (now) => {
    const elapsed = Math.min(0.25, (now - last) / 1000);
    last = now;
    accumulator += elapsed;
    let guard = 0;
    while (accumulator >= STEP && guard < 8) {
      update(STEP);
      accumulator -= STEP;
      guard += 1;
    }
    if (guard === 8) accumulator = 0;
    draw();
    input.endFrame();
    window.__shotReady = true;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// For play-testing and automated checks: the live game state.
window.__game = {
  get state() {
    return state;
  },
  get world() {
    return world;
  },
  get selection() {
    return selection;
  },
  startRace,
};
