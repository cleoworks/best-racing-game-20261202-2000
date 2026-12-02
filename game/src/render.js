// Sunset GP — the pseudo-3D renderer. One job: draw the world.
// A segment is projected with scale = CAMERA_DEPTH / z, so the road narrows
// toward the horizon. Segments draw back to front with a clip line (clip-y):
// once a hill has covered the screen down to some y, nothing behind it draws
// below that line, so steep hills never overdraw the road in front of them.
// Cars and props are flat vector shapes drawn at their projected position.

import {
  CAMERA_DEPTH, CAMERA_HEIGHT, DRAW_DISTANCE, FOG_DENSITY, PLAYER_Z,
  ROAD_WIDTH, RUMBLE_LENGTH, SEGMENT_LENGTH, VIEW,
} from './config.js';

function project(point, cameraX, cameraY, cameraZ) {
  point.camera.x = (point.world.x || 0) - cameraX;
  point.camera.y = (point.world.y || 0) - cameraY;
  point.camera.z = (point.world.z || 0) - cameraZ;
  point.screen.scale = CAMERA_DEPTH / point.camera.z;
  point.screen.x = Math.round(VIEW.width / 2 + point.screen.scale * point.camera.x * VIEW.width / 2);
  point.screen.y = Math.round(VIEW.height / 2 - point.screen.scale * point.camera.y * VIEW.height / 2);
  point.screen.w = Math.round(point.screen.scale * ROAD_WIDTH * VIEW.width / 2);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function fogFactor(segment) {
  return Math.max(0, 1 - segment.fog);
}

export function renderWorld(ctx, world) {
  const track = world.track;
  const def = track.def;
  const player = world.player;
  const segments = track.segments;
  const baseSegment = Math.floor(player.z / SEGMENT_LENGTH) % segments.length;
  const basePercent = (player.z % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerSegment = segments[baseSegment];
  const playerPercent = basePercent;
  const playerY = playerSegment.p1.world.y + (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;

  drawSky(ctx, def, player.z);
  drawHills(ctx, def, player.z);

  const position = player.z;
  const playerX = player.offset * ROAD_WIDTH;
  let maxY = VIEW.height;
  // The road bends: accumulate the lateral offset from the camera segment
  // forward, so the offset stays bounded (a whole-track accumulation would
  // run to millions and push the road off the screen).
  let x = 0;
  let dx = -(playerSegment.curve * basePercent);

  const carsToDraw = [];
  for (let n = 0; n < DRAW_DISTANCE; n += 1) {
    const index = (baseSegment + n) % segments.length;
    const segment = segments[index];
    segment.looped = index < baseSegment;
    segment.fog = Math.min(1, Math.exp(-((n / DRAW_DISTANCE) ** 2) * FOG_DENSITY));
    segment.clip = maxY;
    const segmentZ = segment.looped ? track.length : 0;
    project(segment.p1, playerX - x, playerY + CAMERA_HEIGHT, position - segmentZ);
    project(segment.p2, playerX - x - dx, playerY + CAMERA_HEIGHT, position - segmentZ);
    x += dx;
    dx += segment.curve;
    if (segment.p1.camera.z <= CAMERA_DEPTH || segment.p2.screen.y >= segment.p1.screen.y || segment.p2.screen.y >= maxY) {
      continue;
    }
    drawSegment(ctx, def, segment);
    drawSprites(ctx, world, segment, playerX, position);
    maxY = segment.p1.screen.y;
    for (const car of world.rivals) {
      const carSegment = segmentIndexOf(world, car.z);
      if (carSegment === index) carsToDraw.push({ car, segment });
    }
  }
  // Rivals draw far-to-near so a nearer car covers a farther one.
  carsToDraw.sort((a, b) => b.car.z - a.car.z);
  for (const { car, segment } of carsToDraw) drawCarAt(ctx, world, car, segment);
  drawPlayerCar(ctx, world);
}

function segmentIndexOf(world, z) {
  const n = Math.floor(z / SEGMENT_LENGTH) % world.track.segments.length;
  return (n + world.track.segments.length) % world.track.segments.length;
}

function drawSky(ctx, def, z) {
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height * 0.55);
  gradient.addColorStop(0, def.sky[0]);
  gradient.addColorStop(0.6, def.sky[1]);
  gradient.addColorStop(1, def.sky[2]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height * 0.55);
  // Sun, drifting slowly with distance so it feels far away.
  const sunX = VIEW.width * def.sun.x + Math.sin(z * 0.00002) * 30;
  const sunY = VIEW.height * def.sun.y;
  ctx.fillStyle = def.sun.color;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 62, 0, Math.PI * 2);
  ctx.fill();
}

function drawHills(ctx, def, z) {
  // Two parallax ridges: near hills move faster than far ones.
  for (let layer = 0; layer < 2; layer += 1) {
    const color = def.hills[layer];
    const base = VIEW.height * (0.42 - layer * 0.05);
    const speed = layer === 0 ? 0.00012 : 0.00005;
    const offset = (z * speed) % (VIEW.width * 0.5);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, VIEW.height * 0.55);
    for (let x = -VIEW.width * 0.5; x <= VIEW.width * 1.5; x += 90) {
      const peak = base - (Math.abs(Math.sin((x + offset) * 0.004 + layer * 2.1)) * (70 - layer * 22));
      ctx.lineTo(x, peak);
    }
    ctx.lineTo(VIEW.width, VIEW.height * 0.55);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#20242e';
  ctx.fillRect(0, VIEW.height * 0.55, VIEW.width, 6);
}

function drawSegment(ctx, def, segment) {
  const p1 = segment.p1.screen;
  const p2 = segment.p2.screen;
  const grass = segment.color === 'light' ? def.grass[0] : def.grass[1];
  const rumble = segment.color === 'light' ? def.rumble[0] : def.rumble[1];
  const road = segment.color === 'light' ? def.road[0] : def.road[1];
  const fog = fogFactor(segment);
  ctx.globalAlpha = 1;
  // Grass.
  polygon(ctx, 0, p2.y, VIEW.width, p2.y, VIEW.width, p1.y, 0, p1.y, grass);
  // Rumble strips and road.
  const r1 = p1.w / 5;
  const r2 = p2.w / 5;
  polygon(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, rumble);
  polygon(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, rumble);
  polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, road);
  // Lane markers on light segments, and the checkered finish line on segment 0.
  if (segment.index === 0) {
    drawFinishLine(ctx, segment);
  } else if (segment.color === 'light') {
    const l1 = p1.w * 0.02;
    const l2 = p2.w * 0.02;
    polygon(ctx, p1.x - l1, p1.y, p1.x + l1, p1.y, p2.x + l2, p2.y, p2.x - l2, p2.y, def.lane);
  }
  if (fog > 0.01) {
    ctx.globalAlpha = fog;
    ctx.fillStyle = '#cfe4f7';
    ctx.fillRect(0, p2.y, VIEW.width, p1.y - p2.y);
    ctx.globalAlpha = 1;
  }
}

function drawFinishLine(ctx, segment) {
  const p1 = segment.p1.screen;
  const p2 = segment.p2.screen;
  const cols = 12;
  for (let c = 0; c < cols; c += 1) {
    const x1 = p1.x - p1.w + (2 * p1.w * c) / cols;
    const x2 = p1.x - p1.w + (2 * p1.w * (c + 1)) / cols;
    const x3 = p2.x - p2.w + (2 * p2.w * (c + 1)) / cols;
    const x4 = p2.x - p2.w + (2 * p2.w * c) / cols;
    polygon(ctx, x1, p1.y, x2, p1.y, x3, p2.y, x4, p2.y, c % 2 === 0 ? '#111111' : '#f5f5f5');
  }
}

function drawSprites(ctx, world, segment, playerX, position) {
  const p1 = segment.p1.screen;
  for (const sprite of segment.sprites) {
    const scale = p1.scale;
    const spriteX = p1.x + scale * sprite.offset * ROAD_WIDTH * VIEW.width / 2;
    const spriteY = p1.y;
    if (sprite.kind === 'tree') drawTree(ctx, spriteX, spriteY, scale, sprite.variant);
    else if (sprite.kind === 'sign') drawSign(ctx, spriteX, spriteY, scale);
    else if (sprite.kind === 'billboard') drawBillboard(ctx, spriteX, spriteY, scale, world.track.def.name, sprite.variant);
    else if (sprite.kind === 'gantry') drawGantry(ctx, segment, world);
  }
}

function drawTree(ctx, x, y, scale, variant) {
  // A tree is ~2200 world units tall; vertical pixels are scale * height *
  // (VIEW.height / 2), the same projection the road uses.
  const h = Math.max(8, scale * 2200 * (VIEW.height / 2) * (0.8 + variant * 0.25));
  const w = h * 0.55;
  ctx.fillStyle = '#5d4037';
  ctx.fillRect(x - w * 0.06, y - h * 0.3, w * 0.12, h * 0.3);
  ctx.fillStyle = ['#2e7d32', '#388e3c', '#1b5e20'][variant];
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x - w / 2, y - h * 0.25);
  ctx.lineTo(x + w / 2, y - h * 0.25);
  ctx.closePath();
  ctx.fill();
}

function drawSign(ctx, x, y, scale) {
  const h = Math.max(6, scale * 1400 * (VIEW.height / 2));
  ctx.fillStyle = '#dddddd';
  ctx.fillRect(x - 1, y - h, 2, h);
  ctx.fillStyle = '#ffcf3d';
  ctx.beginPath();
  ctx.moveTo(x, y - h - h * 0.7);
  ctx.lineTo(x - h * 0.5, y - h);
  ctx.lineTo(x + h * 0.5, y - h);
  ctx.closePath();
  ctx.fill();
  if (h > 26) {
    ctx.fillStyle = '#222222';
    ctx.font = `bold ${Math.max(6, h * 0.5)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('!', x, y - h * 0.15);
  }
}

function drawBillboard(ctx, x, y, scale, trackName, variant) {
  // A billboard is ~2400 world units wide; horizontal pixels are
  // scale * width * (VIEW.width / 2). Text only when it can be read.
  const w = Math.max(20, scale * 2400 * (VIEW.width / 2));
  const h = w * 0.45;
  ctx.fillStyle = '#3a3f4a';
  ctx.fillRect(x - w * 0.02, y - h, w * 0.04, h);
  ctx.fillStyle = variant === 1 ? '#123a6b' : '#5b1a1a';
  ctx.fillRect(x - w / 2, y - h * 1.9, w, h * 0.9);
  if (w > 80) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.max(8, h * 0.28)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(variant === 1 ? trackName : 'SUNSET GP', x, y - h * 1.35);
    ctx.font = `${Math.max(6, h * 0.18)}px sans-serif`;
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(variant === 1 ? '3 LAPS  •  8 CARS' : 'DRIFT TO BOOST', x, y - h * 1.08);
  }
}

function drawGantry(ctx, segment, world) {
  const p1 = segment.p1.screen;
  const p2 = segment.p2.screen;
  const y = p1.y;
  const h = (p1.y - p2.y) * 2.2 + 26;
  ctx.fillStyle = '#222831';
  ctx.fillRect(p1.x - p1.w - 14, y - h, 10, h);
  ctx.fillRect(p1.x + p1.w + 4, y - h, 10, h);
  ctx.fillStyle = '#f5f5f5';
  ctx.fillRect(p1.x - p1.w - 14, y - h, p1.w * 2 + 38, 12);
  ctx.fillStyle = '#111111';
  ctx.font = `bold ${Math.max(9, h * 0.22)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('START', p1.x, y - h + 10);
}

function drawCarAt(ctx, world, car, segment) {
  const p1 = segment.p1.screen;
  const scale = p1.scale;
  const x = p1.x + scale * car.offset * ROAD_WIDTH * VIEW.width / 2;
  const y = p1.y;
  // A car is ~450 world units wide; horizontal pixels are
  // scale * width * (VIEW.width / 2), the same projection as the road.
  const w = Math.max(6, scale * 450 * (VIEW.width / 2));
  drawCarShape(ctx, x, y, w, car.color, car.dark, '#ffffff', car.name, car.finished);
}

function drawPlayerCar(ctx, world) {
  const car = world.car;
  const w = 300;
  const x = VIEW.width / 2;
  const y = VIEW.height - 34;
  const boost = world.player.boost > 0;
  if (boost) {
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = '#ff9d00';
    ctx.beginPath();
    ctx.moveTo(x - 46, y + 8);
    ctx.lineTo(x - 78, y + 34);
    ctx.lineTo(x - 30, y + 26);
    ctx.moveTo(x + 46, y + 8);
    ctx.lineTo(x + 78, y + 34);
    ctx.lineTo(x + 30, y + 26);
    ctx.fill();
    ctx.restore();
  }
  drawCarShape(ctx, x, y, w, car.color, car.dark, car.trim, car.name, false, car);
  if (world.player.drift > 0.05) {
    const meterW = 150;
    const meterX = x - meterW / 2;
    const meterY = y - 210;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(meterX - 4, meterY - 4, meterW + 8, 18);
    ctx.fillStyle = world.player.drift > 0.55 ? '#ffd94d' : '#ffffff';
    ctx.fillRect(meterX, meterY, meterW * world.player.drift, 10);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DRIFT', x, meterY + 24);
  }
}

// A rear-view race car drawn as flat vector shapes: body, cabin, spoiler,
// wheels and tail lights. The silhouette differs per car (spoiler, stripes).
function drawCarShape(ctx, x, y, w, color, dark, trim, name, finished, spec) {
  const h = w * 0.42;
  const bodyTop = y - h;
  ctx.save();
  if (finished) ctx.globalAlpha = 0.85;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2, w * 0.52, h * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#111111';
  ctx.fillRect(x - w * 0.48, y - h * 0.3, w * 0.12, h * 0.32);
  ctx.fillRect(x + w * 0.36, y - h * 0.3, w * 0.12, h * 0.32);
  // Body.
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.5, y);
  ctx.lineTo(x - w * 0.44, y - h * 0.62);
  ctx.lineTo(x - w * 0.3, y - h * 0.78);
  ctx.lineTo(x + w * 0.3, y - h * 0.78);
  ctx.lineTo(x + w * 0.44, y - h * 0.62);
  ctx.lineTo(x + w * 0.5, y);
  ctx.closePath();
  ctx.fill();
  // Cabin / rear window.
  ctx.fillStyle = '#1b2436';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.28, y - h * 0.76);
  ctx.lineTo(x - w * 0.2, y - h * 1.02);
  ctx.lineTo(x + w * 0.2, y - h * 1.02);
  ctx.lineTo(x + w * 0.28, y - h * 0.76);
  ctx.closePath();
  ctx.fill();
  // Spoiler (Comet and Falcon carry one; Badger does not).
  if (!spec || spec.spoiler) {
    ctx.fillStyle = dark;
    ctx.fillRect(x - w * 0.46, y - h * 1.06, w * 0.92, h * 0.09);
    ctx.fillRect(x - w * 0.4, y - h * 1.0, w * 0.07, h * 0.12);
    ctx.fillRect(x + w * 0.33, y - h * 1.0, w * 0.07, h * 0.12);
  }
  // Centre stripe on cars that have one.
  if (spec && spec.stripes) {
    ctx.fillStyle = trim;
    ctx.fillRect(x - w * 0.05, y - h * 0.78, w * 0.1, h * 0.78);
  }
  // White outline so the car reads as a car, not a block of colour.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1, w * 0.012);
  ctx.beginPath();
  ctx.moveTo(x - w * 0.5, y);
  ctx.lineTo(x - w * 0.44, y - h * 0.62);
  ctx.lineTo(x - w * 0.3, y - h * 0.78);
  ctx.lineTo(x + w * 0.3, y - h * 0.78);
  ctx.lineTo(x + w * 0.44, y - h * 0.62);
  ctx.lineTo(x + w * 0.5, y);
  ctx.closePath();
  ctx.stroke();
  // Tail lights.
  ctx.fillStyle = '#ff2d2d';
  ctx.fillRect(x - w * 0.4, y - h * 0.34, w * 0.16, h * 0.1);
  ctx.fillRect(x + w * 0.24, y - h * 0.34, w * 0.16, h * 0.1);
  // Driver tag, readable when the car is close.
  if (w > 40) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.max(10, w * 0.09)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(name, x, y - h * 1.18);
  }
  ctx.restore();
}

export { PLAYER_Z };
