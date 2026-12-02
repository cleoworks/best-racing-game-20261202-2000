// Sunset GP — the HUD and the screens. One job: everything drawn on top of
// the road. The HUD hugs the edges so the road stays clear: lap top-left,
// position top-right, track name centred under them, speed big bottom-right,
// minimap bottom-left. Title, countdown, pause and finish are drawn here too.

import { CARS, SEGMENT_LENGTH, TOTAL_LAPS, TRACKS, VIEW, kmh } from './config.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,10,16,0.82)';
  ctx.fillRect(x, y, w, h);
}

function text(ctx, str, x, y, size, color, align = 'left', bold = true) {
  ctx.fillStyle = color;
  ctx.font = `${bold ? 'bold ' : ''}${size}px sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

export function drawHud(ctx, world) {
  const player = world.player;
  const track = world.track;
  // Lap, top-left.
  panel(ctx, 16, 14, 190, 56);
  text(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 30, 52, 34, '#ffffff');
  // Position, top-right.
  panel(ctx, VIEW.width - 206, 14, 190, 56);
  text(ctx, `POS ${player.position}/8`, VIEW.width - 30, 52, 34, '#ffd94d', 'right');
  // Track name, centred under the top panels.
  panel(ctx, VIEW.width / 2 - 260, 78, 520, 34);
  text(ctx, `${track.def.name}  —  TURN ${turnName(world)}`, VIEW.width / 2, 103, 20, '#ffffff', 'center');
  // Speed, bottom-right, right-aligned inside its panel.
  panel(ctx, VIEW.width - 330, VIEW.height - 92, 314, 78);
  text(ctx, `${kmh(player.speed)} km/h`, VIEW.width - 30, VIEW.height - 36, 52, '#ffffff', 'right');
  // Drift / boost state under the speed.
  if (player.boost > 0) {
    text(ctx, 'BOOST!', VIEW.width - 30, VIEW.height - 100, 22, '#ff9d00', 'right');
  } else if (player.drift > 0.55) {
    text(ctx, 'DRIFT READY — LIFT OFF THE BRAKE', VIEW.width - 30, VIEW.height - 100, 18, '#ffd94d', 'right');
  }
  drawMinimap(ctx, world);
  // Best lap + last lap, centred under the track name — never over the car.
  if (world.bestLap !== null) {
    text(ctx, `BEST ${formatTime(world.bestLap)}`, VIEW.width / 2, 140, 18, '#7dff6a', 'center');
  }
  if (world.lastLap !== null && world.state === 'race') {
    text(ctx, `LAST ${formatTime(world.lastLap)}`, VIEW.width / 2, 164, 16, '#cfe4f7', 'center');
  }
  // Transient message (GO!, FINAL LAP, DRIFT BOOST!, FINISH!).
  if (world.messageTime > 0 && world.message) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, world.messageTime);
    text(ctx, world.message, VIEW.width / 2, 190, 54, '#ffd94d', 'center');
    ctx.restore();
  }
  // After the player finishes, the field is still racing: say so until the
  // last rival crosses the line.
  if (world.player.finished && !world.raceOver && world.messageTime <= 0) {
    text(ctx, 'YOU FINISHED — WAITING FOR THE FIELD', VIEW.width / 2, 210, 22, '#ffd94d', 'center');
  }
  if (player.offroad && world.state === 'race') {
    text(ctx, 'OFF ROAD — SLOWING', VIEW.width / 2, 240, 22, '#ff6b5e', 'center');
  }
}

function turnName(world) {
  const segment = world.track.segments[Math.floor(world.player.z / 200) % world.track.segments.length];
  const curve = segment.curve;
  if (curve > 3) return 'HAIRPIN R';
  if (curve > 1.5) return 'SWEEPER R';
  if (curve < -3) return 'HAIRPIN L';
  if (curve < -1.5) return 'SWEEPER L';
  return 'STRAIGHT';
}

export function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(2).padStart(5, '0')}`;
}

function drawMinimap(ctx, world) {
  const track = world.track;
  const size = 190;
  const ox = 16;
  const oy = VIEW.height - 16 - size * 0.62;
  const outline = track.outline;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const point of outline) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minZ = Math.min(minZ, point.z);
    maxZ = Math.max(maxZ, point.z);
  }
  const scale = Math.min(size / Math.max(1, maxX - minX), (size * 0.62) / Math.max(1, maxZ - minZ));
  const mapX = (x) => ox + (x - minX) * scale;
  const mapY = (z) => oy + (z - minZ) * scale;
  panel(ctx, ox - 8, oy - 8, size + 16, size * 0.62 + 16);
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  outline.forEach((point, i) => {
    if (i === 0) ctx.moveTo(mapX(point.x), mapY(point.z));
    else ctx.lineTo(mapX(point.x), mapY(point.z));
  });
  ctx.closePath();
  ctx.stroke();
  // Start/finish marker.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mapX(outline[0].x) - 3, mapY(outline[0].z) - 3, 6, 6);
  // Rivals as dots, player as a bigger white dot.
  for (const rival of world.rivals) {
    ctx.fillStyle = rival.color;
    ctx.beginPath();
    ctx.arc(mapX(rival.z === 0 ? 0 : progressX(world, rival)), mapY(rival.z), 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(mapX(progressX(world, world.player)), mapY(world.player.z), 6, 0, Math.PI * 2);
  ctx.fill();
  // A dark chip behind the label keeps it readable when a map dot sits on it.
  ctx.fillStyle = 'rgba(10,12,20,0.85)';
  ctx.fillRect(ox + 2, oy + size * 0.62 - 10, 78, 15);
  text(ctx, 'TRACK MAP', ox + 4, oy + size * 0.62 - 2, 13, '#cfe4f7');
}

function progressX(world, car) {
  // Lateral position on the map is the road's centreline x at the car's z,
  // from the minimap outline (sampled every 4th segment).
  const outline = world.track.outline;
  const index = Math.floor(car.z / SEGMENT_LENGTH / 4) % outline.length;
  return outline[(index + outline.length) % outline.length].x;
}

export function drawTitle(ctx, world, selection) {
  ctx.fillStyle = 'rgba(10,12,20,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, 'SUNSET GP', VIEW.width / 2, 120, 92, '#ffd94d', 'center');
  text(ctx, 'A PSEUDO-3D RACING GAME  •  3 LAPS  •  8 CARS', VIEW.width / 2, 165, 22, '#ffffff', 'center');
  // Car cards.
  const cards = CARS;
  cards.forEach((car, i) => {
    const x = 240 + i * 280;
    const y = 230;
    const selected = selection.car === i;
    ctx.fillStyle = selected ? 'rgba(255,217,77,0.25)' : 'rgba(8,10,16,0.8)';
    ctx.fillRect(x, y, 240, 150);
    ctx.strokeStyle = selected ? '#ffd94d' : '#555c6b';
    ctx.lineWidth = selected ? 4 : 2;
    ctx.strokeRect(x, y, 240, 150);
    ctx.fillStyle = car.color;
    ctx.fillRect(x + 30, y + 26, 180, 52);
    ctx.fillStyle = '#1b2436';
    ctx.fillRect(x + 70, y + 36, 100, 26);
    text(ctx, car.name, x + 120, y + 108, 26, '#ffffff', 'center');
    text(ctx, car.tag, x + 120, y + 134, 15, '#cfe4f7', 'center');
    text(ctx, `TOP ${kmh(car.maxSpeed)} km/h`, x + 120, y + 156 - 14, 13, '#ffd94d', 'center');
  });
  // Track cards.
  TRACKS.forEach((track, i) => {
    const x = 340 + i * 300;
    const y = 420;
    const selected = selection.track === i;
    ctx.fillStyle = selected ? 'rgba(255,217,77,0.25)' : 'rgba(8,10,16,0.8)';
    ctx.fillRect(x, y, 260, 90);
    ctx.strokeStyle = selected ? '#ffd94d' : '#555c6b';
    ctx.lineWidth = selected ? 4 : 2;
    ctx.strokeRect(x, y, 260, 90);
    text(ctx, track.name, x + 130, y + 40, 24, '#ffffff', 'center');
    text(ctx, i === 0 ? 'CURVES + HILLS  •  SUNSET' : 'FAST SWEEPERS  •  COAST', x + 130, y + 68, 14, '#cfe4f7', 'center');
  });
  text(ctx, 'CLICK A CAR AND A TRACK, THEN PRESS ENTER OR CLICK START', VIEW.width / 2, 560, 18, '#ffffff', 'center');
  ctx.fillStyle = '#ffd94d';
  ctx.fillRect(VIEW.width / 2 - 110, 590, 220, 56);
  text(ctx, 'START RACE', VIEW.width / 2, 627, 26, '#111111', 'center');
  text(ctx, 'ARROWS / WASD DRIVE  •  SPACE BRAKE  •  P PAUSE  •  R RESTART', VIEW.width / 2, 680, 16, '#cfe4f7', 'center');
}

export function drawCountdown(ctx, count) {
  ctx.fillStyle = 'rgba(10,12,20,0.35)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Three lights, then GO.
  const lights = count === 'GO' ? 3 : 3 - count;
  for (let i = 0; i < 3; i += 1) {
    const x = VIEW.width / 2 - 110 + i * 110;
    ctx.fillStyle = '#222831';
    ctx.beginPath();
    ctx.arc(x, 300, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = i < lights ? '#ff2d2d' : '#3a3f4a';
    ctx.beginPath();
    ctx.arc(x, 300, 36, 0, Math.PI * 2);
    ctx.fill();
  }
  text(ctx, count === 'GO' ? 'GO!' : String(count), VIEW.width / 2, 430, 96, count === 'GO' ? '#7dff6a' : '#ffffff', 'center');
  if (count !== 'GO') text(ctx, 'GET READY', VIEW.width / 2, 480, 22, '#cfe4f7', 'center');
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10,12,20,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, 'PAUSED', VIEW.width / 2, 330, 72, '#ffffff', 'center');
  text(ctx, 'P TO RESUME  •  R TO RESTART', VIEW.width / 2, 390, 22, '#cfe4f7', 'center');
}

export function drawFinish(ctx, world) {
  ctx.fillStyle = 'rgba(10,12,20,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const player = world.player;
  text(ctx, 'FINISH!', VIEW.width / 2, 130, 84, '#ffd94d', 'center');
  text(ctx, `YOU FINISHED ${ordinal(player.position)} OF 8`, VIEW.width / 2, 190, 30, '#ffffff', 'center');
  text(ctx, `TIME ${formatTime(player.finishTime)}`, VIEW.width / 2, 240, 30, '#ffffff', 'center');
  if (world.bestLap !== null) {
    text(ctx, `BEST LAP ${formatTime(world.bestLap)}`, VIEW.width / 2, 285, 26, '#7dff6a', 'center');
  }
  // Standings: finished cars by time, then the rest by distance covered
  // (a car still racing shows —, never a 0:00.00).
  const all = [
    { name: 'YOU', color: world.car.color, time: player.finishTime, finished: player.finished, progress: (player.lap - 1) * world.track.length + player.z, isPlayer: true },
    ...world.rivals.map((r) => ({ name: r.name, color: r.color, time: r.finishTime, finished: r.finished, progress: (r.lap - 1) * world.track.length + r.z, isPlayer: false })),
  ].sort((a, b) => (a.finished === b.finished
    ? (a.finished ? a.time - b.time : b.progress - a.progress)
    : a.finished ? -1 : 1));
  all.forEach((entry, i) => {
    const y = 340 + i * 36;
    ctx.fillStyle = entry.color;
    ctx.fillRect(VIEW.width / 2 - 220, y - 22, 18, 18);
    text(ctx, `${i + 1}.  ${entry.name}`, VIEW.width / 2 - 190, y, 22, entry.isPlayer ? '#ffd94d' : '#ffffff');
    text(ctx, entry.finished ? formatTime(entry.time) : '—', VIEW.width / 2 + 190, y, 22, '#ffffff', 'right');
  });
  text(ctx, 'PRESS R TO RACE AGAIN  •  T FOR TITLE', VIEW.width / 2, 660, 20, '#cfe4f7', 'center');
}

function ordinal(n) {
  return n === 1 ? '1ST' : n === 2 ? '2ND' : n === 3 ? '3RD' : `${n}TH`;
}
