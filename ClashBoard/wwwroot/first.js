// Draws a battle through a fighter's own eyes.
// It is the same battle, with the same rules, that fight.js draws from above. The server sends the same numbers;
// this file just stands the camera inside the arena instead of over it.
import { INK, text, bar, healthColor, picture, stand } from './draw.js';
import { calm, hex, blend, glow, tube, lines, bloom } from './neon.js';
import { lookOf, white, zigzag, powerChip, TWISTS, SABERS, BOLT, HEAL, GRIP } from './fight.js';

const WIDTH = 900, HEIGHT = 600, TAU = Math.PI * 2, CELL = 50, WHITE = '#ffffff', DANGER = '#ff3b52', ICE = '#9beeff';
const PRISM = ['#ff4a5f', '#ffb02e', '#fff35c', '#5dff8f', '#4db8ff', '#c46bff'];
// Heights, in the same units as the arena floor. A fighter is 64 tall and looks out from 40 up.
const EYE = 40, TALL = 64, WALL = 84, PILLAR = 76, CHEST = 30, NEAR = 5;
const mix = (a, b, t) => a + (b - a) * t;
const rand = (low, high) => low + Math.random() * (high - low);
const pick = list => list[Math.floor(Math.random() * list.length)];
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
/** Slides between two angles the short way round. */
export const turnMix = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

// ---- The camera ----
// Everything in the arena has a place: x and y on the floor, and z for how high up it is.
// The camera turns that into "how far to the right, how far up, how far ahead", and then into a spot on the screen.

function camera(x, y, angle, box, eye, shakeX = 0, shakeY = 0, zoom = 1) {
  return {
    x, y, angle, eye, cos: Math.cos(angle), sin: Math.sin(angle), box,
    focal: Math.max(box.width * 0.56, box.height * 0.62) * zoom, // a bigger number zooms in
    cx: box.left + box.width / 2 + shakeX, cy: box.top + box.height * 0.47 + shakeY,
  };
}
const toCamera = (c, x, y, z) => [-(x - c.x) * c.sin + (y - c.y) * c.cos, z - c.eye, (x - c.x) * c.cos + (y - c.y) * c.sin];
const toScreen = (c, [right, up, ahead]) => [c.cx + c.focal * right / ahead, c.cy - c.focal * up / ahead, ahead];
/** Where a point in the arena lands on the screen, or null if it is behind us. The third number is how far away it is. */
const point = (c, x, y, z) => { const p = toCamera(c, x, y, z); return p[2] < NEAR ? null : toScreen(c, p); };
// A line that passes behind the eye is cut off just in front of it.
const cut = (behind, front) => { const t = (NEAR - behind[2]) / (front[2] - behind[2]); return behind.map((v, i) => v + (front[i] - v) * t); };
function seg(c, a, b) {
  let p = toCamera(c, ...a), q = toCamera(c, ...b);
  if (p[2] < NEAR && q[2] < NEAR) return null;
  if (p[2] < NEAR) p = cut(p, q); else if (q[2] < NEAR) q = cut(q, p);
  return [toScreen(c, p), toScreen(c, q)];
}
/** Adds one line in the arena to a path. */
function line3(path, c, a, b) {
  const s = seg(c, a, b);
  if (s) { path.moveTo(s[0][0], s[0][1]); path.lineTo(s[1][0], s[1][1]); }
}
/** A flat shape in the arena (a wall, a floor tile), as a path on the screen. */
function shape(c, corners) {
  const pts = corners.map(p => toCamera(c, ...p)), seen = [];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    if (p[2] >= NEAR) seen.push(p);
    if ((p[2] >= NEAR) !== (q[2] >= NEAR)) seen.push(p[2] < NEAR ? cut(p, q) : cut(q, p));
  });
  if (seen.length < 3) return null;
  const path = lines(...seen.map(p => toScreen(c, p)));
  path.closePath();
  return path;
}
/** A circle lying flat at height z, or part of one. */
function ring3(c, x, y, z, r, from = 0, to = TAU, steps = 28) {
  const path = new Path2D(), count = Math.max(3, Math.ceil(steps * Math.abs(to - from) / TAU));
  for (let n = 0; n < count; n++) {
    const a = from + (to - from) * n / count, b = from + (to - from) * (n + 1) / count;
    line3(path, c, [x + Math.cos(a) * r, y + Math.sin(a) * r, z], [x + Math.cos(b) * r, y + Math.sin(b) * r, z]);
  }
  return path;
}
/** A jagged line through the arena, for lightning. It comes out different every time it is drawn. */
function zig3(c, a, b, wobble, steps = 10) {
  const path = new Path2D();
  let last = a;
  for (let n = 1; n <= steps; n++) {
    const at = n === steps ? b : a.map((v, k) => v + (b[k] - v) * n / steps + (calm.matches ? 0 : rand(-wobble, wobble)) * (k === 2 ? 0.6 : 1));
    line3(path, c, last, at);
    last = at;
  }
  return path;
}
const disc3 = (c, x, y, z, r, steps = 20) => shape(c, Array.from({ length: steps }, (_, n) => [x + Math.cos(n / steps * TAU) * r, y + Math.sin(n / steps * TAU) * r, z]));

// ---- Sparks and other things that don't last ----

let bits = [], marks = [], swings = [null, null], shotTrails = new Map(), trails = [[], []], walked = [0, 0];
let hurt = [null, null], landed = [0, 0], kicked = [0, 0], boosted = [0, 0], shown = [1, 1], armies = [WHITE, WHITE], blades = [WHITE, WHITE], lastDraw = 0, overSince = 0;
// flashed: when each view last went white. jolted: a knock that shakes the view. cast: the power each fighter used last.
let flashed = [0, 0], jolted = [null, null], cast = [null, null];

export function resetFirst() {
  bits = []; marks = []; swings = [null, null]; shotTrails = new Map(); trails = [[], []]; walked = [0, 0];
  hurt = [null, null]; landed = [0, 0]; kicked = [0, 0]; boosted = [0, 0]; shown = [1, 1];
  flashed = [0, 0]; jolted = [null, null]; cast = [null, null];
}

/** Throws out glowing bits from a place in the arena. They fly, fall and bounce once on the floor. */
function burst(x, y, z, colors, count, { speed = 170, life = 650, size = 2.4, lift = 0.7, toward = 0, spread = TAU } = {}) {
  for (let i = 0; i < count && bits.length < 700; i++) {
    const angle = toward + rand(-spread / 2, spread / 2), v = rand(0.25, 1) * speed;
    bits.push({ x, y, z, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, vz: rand(-0.2, 1) * speed * lift, size: rand(0.5, 1) * size, life: rand(0.5, 1) * life, color: pick(colors), start: performance.now() });
  }
}

function drawBits(g, c, now) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const b of bits) {
    const age = (now - b.start) / 1000, left = 1 - age * 1000 / b.life;
    if (left <= 0) continue;
    const z = Math.abs(b.z + b.vz * age - 170 * age * age), p = point(c, b.x + b.vx * age, b.y + b.vy * age, z);
    if (!p) continue;
    const size = clamp(b.size * c.focal / p[2], 1, 9);
    g.globalAlpha = Math.min(1, left * 1.7); g.fillStyle = b.color;
    g.fillRect(p[0] - size / 2, p[1] - size / 2, size, size);
  }
  g.restore();
}

/** Called once for every update from the server: turns events into light. */
export function firstEvents(frame, before, state) {
  const now = performance.now();
  armies = state.armies.map(a => hex(a.color));
  for (const e of frame.events) {
    const f = frame.fighters[e.who], foe = frame.fighters[1 - e.who], look = lookOf(f?.look, armies[e.who]);
    if (e.kind === 'hit') {
      const hot = [...lookOf(foe.look, armies[1 - e.who]), WHITE];
      burst(e.x, e.y, CHEST, hot, 34, { speed: 210, life: 750 });
      hurt[e.who] = { at: now, x: foe.x, y: foe.y, amount: e.amount };
      landed[1 - e.who] = now;
      marks.push({ ...e, color: hot[0], start: now, life: 900 });
    } else if (e.kind === 'boom') {
      burst(e.x, e.y, 4, [DANGER, '#ff9d5c', WHITE], 60, { speed: 260, life: 900, size: 3.2, lift: 1.2 });
      marks.push({ ...e, start: now, life: 520 });
    } else if (e.kind === 'swing') {
      swings[e.who] = { ...e, start: now, back: !swings[e.who]?.back };
      kicked[e.who] = now;
    } else if (e.kind === 'shot') {
      burst(e.x + Math.cos(e.angle) * 26, e.y + Math.sin(e.angle) * 26, CHEST, [...look, WHITE], 10, { speed: 150, life: 300, toward: e.angle, spread: 1.2, lift: 0.3 });
      kicked[e.who] = now;
    } else if (e.kind === 'wave') {
      burst(e.x, e.y, CHEST, look, 50, { speed: 260, life: 700, size: 3 });
      kicked[e.who] = now;
    } else if (e.kind === 'boost') {
      burst(e.x, e.y, 8, [armies[e.who], WHITE], 22, { speed: 200, life: 450, toward: e.angle + Math.PI, spread: 1.4, lift: 0.3 });
      boosted[e.who] = now;
    } else if (e.kind === 'deflect') {
      burst(e.x, e.y, CHEST, [armies[e.who], WHITE], 34, { speed: 260, life: 500, size: 3 });
      marks.push({ ...e, kind: 'ping', color: WHITE, start: now, life: 260 });
    } else if (e.kind === 'zap') {
      burst(e.x, e.y, CHEST, [armies[1 - e.who], WHITE], 40, { speed: 240, life: 600, size: 3 });
    } else if (e.kind === 'clash') { // two light swords meet: both players see white for an instant
      burst(e.x, e.y, CHEST + 8, [WHITE, '#fff3b0', ...armies], 70, { speed: 300, life: 600, size: 3.4 });
      marks.push({ ...e, start: now, life: 340 });
      flashed = [now, now];
      jolted = [{ at: now, size: 12 }, { at: now, size: 12 }];
    } else if (e.kind === 'blink') {
      for (const [x, y] of [[e.x, e.y], [e.toX, e.toY]]) burst(x, y, CHEST, [armies[e.who], WHITE], 30, { speed: 200, life: 500 });
      marks.push({ ...e, color: armies[e.who], start: now, life: 360 });
      flashed[e.who] = boosted[e.who] = now;
    } else if (e.kind === 'bolt') {
      burst(e.toX, e.toY, CHEST, [BOLT, WHITE], e.amount ? 44 : 14, { speed: 260, life: 500, size: 3 });
      marks.push({ ...e, start: now, life: 300 });
      cast[e.who] = { at: now, kind: 'bolt' };
      if (e.amount) flashed[1 - e.who] = now;
    } else if (e.kind === 'push') {
      burst(e.x, e.y, CHEST, [armies[e.who], WHITE], 50, { speed: 420, life: 420, size: 3 });
      marks.push({ ...e, color: armies[e.who], start: now, life: 440 });
      cast[e.who] = { at: now, kind: 'push' };
    } else if (e.kind === 'pull') {
      marks.push({ ...e, color: e.amount ? GRIP : '#6d7f9c', start: now, life: e.amount ? 520 : 200 });
      cast[e.who] = { at: now, kind: 'pull' };
      if (e.amount) jolted[1 - e.who] = { at: now, size: 8 };
    } else if (e.kind === 'throw') { cast[e.who] = { at: now, kind: 'throw' }; kicked[e.who] = now; }
    else if (e.kind === 'catch') marks.push({ ...e, kind: 'ping', color: WHITE, start: now, life: 200 });
    else if (e.kind === 'bubble') { marks.push({ ...e, kind: 'ping', color: '#ffd34d', start: now, life: 400 }); cast[e.who] = { at: now, kind: 'bubble' }; }
    else if (e.kind === 'heal') {
      burst(e.x, e.y, 6, [HEAL, WHITE], 40, { speed: 60, life: 1000, lift: 3 });
      marks.push({ ...e, start: now, life: 900 });
      cast[e.who] = { at: now, kind: 'heal' };
    } else if (e.kind === 'strike') {
      burst(e.x, e.y, 4, [BOLT, WHITE], 50, { speed: 240, life: 800, size: 3, lift: 1.2 });
      marks.push({ ...e, start: now, life: 440 });
    } else if (e.kind === 'storm') cast[e.who] = { at: now, kind: 'storm' };
    else if (e.kind === 'freeze') {
      if (e.amount) burst(e.x, e.y, CHEST, [ICE, WHITE], 40, { speed: 160, life: 800 });
      marks.push({ ...e, kind: 'ping', color: e.amount ? ICE : '#6d7f9c', start: now, life: 420 });
      cast[e.who] = { at: now, kind: 'freeze' };
    } else if (e.kind === 'slam') {
      burst(e.x, e.y, CHEST, [WHITE, armies[e.who]], 40, { speed: 260, life: 500, size: 3 });
      jolted[e.who] = { at: now, size: 18 };
    } else if (e.kind === 'dash') burst(e.x, e.y, 10, look, 16, { speed: 140 });
    else if (e.kind === 'bounce' || e.kind === 'fizzle') {
      burst(e.x, e.y, CHEST, [WHITE, ...armies], 12, { speed: 150, life: 420 });
      marks.push({ ...e, kind: 'ping', color: WHITE, start: now, life: 220 });
    }
  }
  if (frame.over && before && !before.over)
    frame.fighters.forEach((f, i) => {
      if (f.health > 0) return;
      // The loser breaks up into glowing cubes.
      for (let z = 4; z < TALL; z += 6) burst(f.x, f.y, z, [armies[i], blend(armies[i], WHITE, 0.5), WHITE], 22, { speed: 190, life: 1700, size: 4.5, lift: 0.9 });
      marks.push({ kind: 'knockout', x: f.x, y: f.y, color: armies[i], start: now, life: 900 });
    });
  const flying = new Set();
  for (const s of frame.shots ?? []) { // remember where each shot has been, for its tail
    flying.add(s.id);
    const tail = shotTrails.get(s.id) ?? shotTrails.set(s.id, []).get(s.id);
    tail.push([s.x, s.y, CHEST]);
    if (tail.length > 12) tail.shift();
  }
  for (const id of shotTrails.keys()) if (!flying.has(id)) shotTrails.delete(id);
}

// ---- The world ----

// Out beyond the walls is open space: stars, a ringed planet, two suns and both sides' fleets, so turning round always shows something new.
// It is the same sky every time.
let seed = 7;
const next = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const STARS = Array.from({ length: 150 }, () => ({ around: next() * TAU, up: 0.03 + next() * 0.85, size: 0.7 + next() * 1.6 }));
// Each side's ships hang in the sky behind its own end of the arena. "around" is a compass direction, "up" is how high.
const SHIPS = Array.from({ length: 12 }, (_, n) => ({ side: n % 2, around: (n % 2 ? 0 : Math.PI) + (next() - 0.5) * 1.5, up: 0.07 + next() * 0.3, size: 0.05 + next() * 0.1, drift: 0.5 + next() }));
const HULL = [[-1, 0.02], [-0.55, -0.1], [0.1, -0.12], [0.22, -0.26], [0.46, -0.26], [0.52, -0.12], [1, -0.04], [1, 0.06], [0.35, 0.13], [-0.75, 0.1]];
/** Where something far out in space appears on the screen, or null if it is behind us. */
function far(c, around, up) {
  const off = Math.atan2(Math.sin(around - c.angle), Math.cos(around - c.angle));
  return Math.abs(off) > 1.25 ? null : [c.cx + c.focal * Math.tan(off), c.cy - c.focal * Math.tan(up) / Math.cos(off)];
}

function sky(g, c, light, now) {
  const { box } = c, fade = g.createLinearGradient(0, box.top, 0, c.cy);
  fade.addColorStop(0, '#010208'); fade.addColorStop(0.7, blend('#03050f', light, 0.06)); fade.addColorStop(1, blend('#081226', light, 0.3));
  g.fillStyle = fade; g.fillRect(box.left, box.top, box.width, box.height);
  g.fillStyle = '#dbe9ff';
  for (const s of STARS) {
    const p = far(c, s.around, s.up);
    if (!p) continue;
    g.globalAlpha = 0.35 + 0.4 * (s.size - 0.7) * (calm.matches ? 1 : 0.75 + 0.25 * Math.sin(now / 400 + s.around * 40));
    g.fillRect(p[0], p[1], s.size, s.size);
  }
  g.globalAlpha = 1;

  const planet = far(c, -Math.PI / 2, 0.22); // a ringed giant, low over one long wall
  if (planet) {
    const [px, py] = planet, r = c.focal * 0.3, ball = g.createRadialGradient(px - r * 0.45, py - r * 0.45, r * 0.1, px, py, r), ring = new Path2D();
    glow(g, px, py, r * 2.1, '#4a63c9', 0.22);
    ball.addColorStop(0, '#7f97d8'); ball.addColorStop(0.55, '#2a3a78'); ball.addColorStop(1, '#070b20');
    g.fillStyle = ball; g.beginPath(); g.arc(px, py, r, 0, TAU); g.fill();
    g.save(); g.clip(); g.strokeStyle = '#b9c8ff'; g.globalAlpha = 0.13; g.lineWidth = r * 0.07;
    for (const band of [-0.45, -0.1, 0.2, 0.55]) { g.beginPath(); g.ellipse(px, py + band * r, r * 1.2, r * 0.16, 0, 0, TAU); g.stroke(); }
    g.restore();
    ring.ellipse(px, py, r * 1.85, r * 0.3, -0.28, 0.25, Math.PI - 0.25); // only the half of the ring that passes in front
    tube(g, ring, '#b9c8ff', 2.2, 0.55);
  }
  const suns = far(c, Math.PI / 2, 0.09); // two suns going down together over the other wall
  if (suns) {
    for (const [dx, dy, r, color] of [[0, 0, 0.034, '#ffe2a8'], [0.115, -0.035, 0.022, '#ffb38a']]) {
      const x = suns[0] + dx * c.focal, y = suns[1] + dy * c.focal;
      glow(g, x, y, c.focal * r * 7, color, 0.8);
      g.fillStyle = '#fff8ea'; g.beginPath(); g.arc(x, y, c.focal * r, 0, TAU); g.fill();
    }
  }
  for (const ship of SHIPS) {
    const p = far(c, ship.around + (calm.matches ? 0 : 0.03 * Math.sin(now / 9000 * ship.drift)), ship.up);
    if (!p) continue;
    const w = c.focal * ship.size, color = armies[ship.side], way = ship.side ? -1 : 1;
    const hull = lines(...HULL.map(([x, y]) => [p[0] + x * w * way, p[1] + y * w]));
    hull.closePath();
    glow(g, p[0] - w * way, p[1] + w * 0.04, w * 0.35, color, 0.75); // engines
    g.fillStyle = blend('#05080f', color, 0.14); g.fill(hull);
    g.save(); g.globalAlpha = 0.65; g.strokeStyle = color; g.lineWidth = 1; g.stroke(hull);
    g.globalAlpha = 0.5; g.fillStyle = WHITE;
    for (let n = 0; n < 5; n++) g.fillRect(p[0] + (-0.5 + n * 0.2) * w * way, p[1] - w * 0.02, 1.2, 1.2); // windows
    g.restore();
    const beat = (now / 1000 * (0.2 + ship.drift * 0.15) + ship.around * 7) % 1; // every so often it fires a bolt past the arena
    if (beat < 0.25 && !calm.matches) {
      const from = p[0] + w * way, reach = w * (0.4 + beat * 10);
      tube(g, lines([from + way * reach, p[1] - reach * 0.1], [from + way * (reach + w * 0.6), p[1] - (reach + w * 0.6) * 0.1]), color, 1.3, 1 - beat * 4);
    }
  }
  if (!calm.matches) { // far-off explosions: the battle up there never stops
    const turn = Math.floor(now / 1300), age = now / 1300 - turn, where = far(c, turn * 2.399, 0.12 + (turn * 0.618 % 1) * 0.3);
    if (where && age < 0.35) glow(g, where[0], where[1], c.focal * 0.03 * (1 + age * 3), turn % 2 ? '#ffd9a0' : WHITE, 1 - age / 0.35);
  }
}

function ground(g, c, light, icy) {
  const { box } = c, bottom = box.top + box.height, floor = g.createLinearGradient(0, c.cy, 0, bottom);
  floor.addColorStop(0, blend(icy ? '#12324a' : '#0b1830', light, 0.22)); floor.addColorStop(1, icy ? '#06101f' : '#03050c');
  g.fillStyle = floor; g.fillRect(box.left, c.cy, box.width, bottom - c.cy);

  const grid = new Path2D();
  for (let x = 0; x <= WIDTH; x += CELL) line3(grid, c, [x, 0, 0], [x, HEIGHT, 0]);
  for (let y = 0; y <= HEIGHT; y += CELL) line3(grid, c, [0, y, 0], [WIDTH, y, 0]);
  g.save();
  g.globalCompositeOperation = 'lighter'; g.strokeStyle = light;
  g.globalAlpha = 0.14; g.lineWidth = 6; g.stroke(grid);
  g.globalAlpha = 0.75; g.lineWidth = 1.3; g.stroke(grid);
  g.restore();
  for (const [r, w, a] of [[150, 2.4, 0.7], [138, 1.2, 0.4], [62, 1.8, 0.55]]) tube(g, ring3(c, 450, 300, 0, r, 0, TAU, 48), light, w, a);
  const middle = new Path2D(); line3(middle, c, [450, 0, 0], [450, 150, 0]); line3(middle, c, [450, 450, 0], [450, 600, 0]);
  tube(g, middle, light, 1.5, 0.5);

  // Far away the floor fades into the light on the horizon.
  const haze = g.createLinearGradient(0, c.cy, 0, c.cy + box.height * 0.13), far = blend('#0a1630', light, 0.38);
  haze.addColorStop(0, far); haze.addColorStop(1, far + '00');
  g.fillStyle = haze; g.fillRect(box.left, c.cy, box.width, box.height * 0.13);
}

// The six stretches of wall: amber round the Sun end, cyan round the Night end.
const SIDES = [[0, 0, 450, 0, 0], [450, 0, 900, 0, 1], [900, 0, 900, 600, 1], [900, 600, 450, 600, 1], [450, 600, 0, 600, 0], [0, 600, 0, 0, 0]];
function walls(g, c, danger, now) {
  const beat = calm.matches ? 0.9 : 0.85 + 0.15 * Math.sin(now / 300);
  for (const [ax, ay, bx, by, side] of SIDES) {
    const face = shape(c, [[ax, ay, 0], [bx, by, 0], [bx, by, WALL], [ax, ay, WALL]]);
    if (!face) continue;
    const color = danger ? DANGER : armies[side], long = Math.hypot(bx - ax, by - ay), mesh = new Path2D(), top = new Path2D(), foot = new Path2D();
    g.fillStyle = blend('#050a16', color, 0.1); g.fill(face);
    for (let d = CELL; d < long; d += CELL) { const x = ax + (bx - ax) * d / long, y = ay + (by - ay) * d / long; line3(mesh, c, [x, y, 0], [x, y, WALL]); }
    line3(mesh, c, [ax, ay, WALL / 2], [bx, by, WALL / 2]);
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.3; g.strokeStyle = color; g.lineWidth = 1; g.stroke(mesh); g.restore();
    line3(top, c, [ax, ay, WALL], [bx, by, WALL]); line3(foot, c, [ax, ay, 0], [bx, by, 0]);
    tube(g, top, color, 3, beat); tube(g, foot, color, 1.6, 0.7);
  }
}

/** The obstacles are six-sided pillars of dark glass. */
function pillar(g, c, x, y, r, turn, color) {
  const corners = Array.from({ length: 6 }, (_, k) => [x + Math.cos(k / 6 * TAU + turn) * r, y + Math.sin(k / 6 * TAU + turn) * r]);
  const foot = point(c, x, y, 0);
  if (foot) glow(g, foot[0], foot[1], clamp(r * 2.4 * c.focal / foot[2], 0, 500), color, 0.3);
  corners.forEach(([ax, ay], k) => {
    const [bx, by] = corners[(k + 1) % 6], mx = (ax + bx) / 2, my = (ay + by) / 2, facing = (mx - x) * (c.x - mx) + (my - y) * (c.y - my);
    if (facing <= 0) return; // this side faces away from us
    const face = shape(c, [[ax, ay, 0], [bx, by, 0], [bx, by, PILLAR], [ax, ay, PILLAR]]);
    if (!face) return;
    const lit = facing / (Math.hypot(mx - x, my - y) * Math.hypot(c.x - mx, c.y - my) + 0.001), band = new Path2D();
    g.fillStyle = blend('#04070f', color, 0.04 + 0.13 * lit); g.fill(face);
    tube(g, face, color, 1.5, 0.9);
    line3(band, c, [ax, ay, PILLAR * 0.72], [bx, by, PILLAR * 0.72]);
    tube(g, band, color, 1, 0.5);
  });
}

/** A fighter seen from outside: its picture stood upright, always turned to face the camera. */
function body(g, c, state, f, n, x, y, now, moving, starting) {
  const p = point(c, x, y, 0);
  if (!p) return;
  const [sx, sy, far] = p, scale = c.focal / far, color = armies[n], tall = TALL * scale;
  const twin = f.look === 'twinsaber', sword = f.look in SABERS, armed = sword && !f.disarmed, edge = blades[n];
  const pad = disc3(c, x, y, 0.5, 20);
  if (pad) { g.fillStyle = blend('#060b18', color, 0.14); g.fill(pad); tube(g, ring3(c, x, y, 0.5, 20), color, clamp(1.4 * scale, 1, 3.5), 0.85); }
  glow(g, sx, sy, clamp(40 * scale, 0, 150), color, 0.22);
  if (f.slowed) glow(g, sx, sy - tall / 2, tall, ICE, 0.8);

  // The pictures are drawn from the side, so we show which way it faces across our view and squash it a little when it turns towards us.
  const across = -Math.cos(f.angle) * c.sin + Math.sin(f.angle) * c.cos, facingLeft = across < 0, way = facingLeft ? -1 : 1;
  const img = picture(state, f.name, n, !sword), lift = (moving ? Math.abs(Math.sin(walked[n])) * 4 : 1.5 + 1.5 * Math.sin(now / 300 + n * 2)) * scale;
  const since = hurt[n] ? now - hurt[n].at : 1e9, swing = armed && swings[n] && now - swings[n].start < 260 ? swings[n] : null;
  g.save();
  if (starting > 0) { // built up from the feet by a line of light
    const built = clamp((3 - starting) / 1.5, 0, 1), top = sy - built * tall * 1.15;
    if (built < 1) { tube(g, lines([sx - tall * 0.4, top], [sx + tall * 0.4, top]), WHITE, 2.5); glow(g, sx, top, tall * 0.6, color, 0.9); }
    g.beginPath(); g.rect(sx - tall, top, tall * 2, tall * 2); g.clip();
  }
  g.translate(sx, sy - lift);
  g.scale(0.62 + 0.38 * Math.abs(across), 1);
  if (img) {
    if (since < 260 && !calm.matches) { // red and blue ghosts for a moment after a hit
      const off = 0.07 * tall * (1 - since / 260);
      g.globalAlpha = 0.45; stand(g, img, -off, 0, tall, facingLeft); stand(g, img, off, 0, tall, facingLeft); g.globalAlpha = 1;
    }
    if (f.ghost) g.globalAlpha = 0.4; // just teleported: not quite solid yet
    stand(g, since < 90 ? white(img) : img, 0, 0, tall, facingLeft);
    g.globalAlpha = 1;
  } else { // not drawn yet: show its letter
    g.fillStyle = blend('#060b18', color, 0.25); g.beginPath(); g.arc(0, -tall * 0.55, tall * 0.34, 0, TAU); g.fill();
    g.lineWidth = clamp(2 * scale, 1, 6); g.strokeStyle = color; g.stroke();
    text(g, f.letter, 0, -tall * 0.53, tall * 0.4, WHITE, 'center', 700);
  }
  g.restore();

  if (armed && starting <= 1.5) {
    const width = clamp((f.look in { greatsaber: 1, redsaber: 1 } ? 4 : 3.2) * scale, 1.5, 22);
    if (swing) { // the blade sweeps round at chest height, leaving light hanging in the air
      const age = Math.min(1, (now - swing.start) / 200), turn = swing.back ? -1 : 1, from = swing.angle - turn * swing.arc / 2;
      const at = swing.angle + turn * (age * age * (3 - 2 * age) - 0.5) * swing.arc, fade = 1 - Math.max(0, (now - swing.start - 200) / 60);
      const fan = shape(c, [[x, y, CHEST + 6], ...Array.from({ length: 9 }, (_, k) => { const a = from + (at - from) * k / 8; return [x + Math.cos(a) * swing.range, y + Math.sin(a) * swing.range, CHEST + 6]; })]);
      if (fan) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.3 * fade; g.fillStyle = edge; g.fill(fan); g.restore(); }
      const sweep = new Path2D(); line3(sweep, c, [x + Math.cos(at) * 12, y + Math.sin(at) * 12, CHEST + 6], [x + Math.cos(at) * swing.range, y + Math.sin(at) * swing.range, CHEST + 6]);
      if (twin) line3(sweep, c, [x - Math.cos(at) * 6, y - Math.sin(at) * 6, CHEST + 6], [x - Math.cos(at) * 40, y - Math.sin(at) * 40, CHEST + 6]);
      tube(g, sweep, edge, width * 1.3, fade);
    } else {
      const hx = sx + way * 18 * scale, hy = sy - lift - 27 * scale, lean = (way > 0 ? -1.18 : Math.PI + 1.18) + 0.06 * Math.sin(now / 260 + n), long = SABERS[f.look] * 0.65 * scale;
      const blade = lines([hx, hy], [hx + Math.cos(lean) * long, hy + Math.sin(lean) * long]);
      if (twin) { blade.moveTo(hx, hy); blade.lineTo(hx - Math.cos(lean) * 23 * scale, hy - Math.sin(lean) * 23 * scale); }
      tube(g, blade, edge, width);
    }
  }
  if (f.frozen) { // held fast in a cage of light
    glow(g, sx, sy - tall / 2, tall, ICE, 0.6);
    for (const [z, r] of [[4, 26], [TALL / 2, 30], [TALL, 26]]) tube(g, ring3(c, x, y, z, r, 0, TAU, 6), z === TALL / 2 ? WHITE : ICE, clamp(1.6 * scale, 1, 5), 0.9);
  }
  if (f.shielded) { // a shell of light
    glow(g, sx, sy - tall / 2, tall, '#ffd34d', 0.6);
    for (const [z, r] of [[6, 30], [TALL / 2, 36], [TALL - 4, 30]]) tube(g, ring3(c, x, y, z, r, now / 400, now / 400 + TAU, 6), z === TALL / 2 ? WHITE : '#ffd34d', clamp(1.6 * scale, 1, 5), 0.8);
  }
  if (starting <= 0) { // its name and health float over its head
    const w = clamp(60 * scale, 44, 170), top = sy - lift - tall - clamp(18 * scale, 14, 44), part = Math.max(0, f.health / f.maxHealth);
    bar(g, sx - w / 2, top, w, 5, part, healthColor(part));
    text(g, f.name.toUpperCase(), sx, top - 10, 12, blend(color, WHITE, 0.4), 'center', 700);
  }
}

// ---- Weapons in the air ----

function shot(g, c, s, x, y, now) {
  const p = point(c, x, y, CHEST);
  if (!p) return;
  const army = armies[s.owner] ?? DANGER, [main, second] = s.look === 'blade' ? [blades[s.owner], WHITE] : lookOf(s.look, army), cos = Math.cos(s.angle), sin = Math.sin(s.angle);
  const [sx, sy, far] = p, scale = c.focal / far, r = clamp(s.size * scale, 1.5, 70), turn = now / 90;
  g.save();
  g.globalAlpha = clamp(far / 70, 0.15, 1); // a shot right in front of our face shouldn't blind us
  g.lineCap = g.lineJoin = 'round';
  const tail = shotTrails.get(s.id);
  if (tail?.length > 1 && s.look !== 'flame') { // where it has just been
    const path = new Path2D();
    for (let n = 1; n < tail.length; n++) line3(path, c, tail[n - 1], n === tail.length - 1 ? [x, y, CHEST] : tail[n]);
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha *= 0.3; g.strokeStyle = main; g.lineWidth = clamp(s.size * 0.9 * scale, 1, 16); g.stroke(path); g.restore();
  }
  // A bolt is a short stick of light flying point first. "off" moves it sideways, for weapons that fire two at once.
  const bolt = (long, wide, color, off = 0) => {
    const l = seg(c, [x - cos * long - sin * off, y - sin * long + cos * off, CHEST], [x + cos * 8 - sin * off, y + sin * 8 + cos * off, CHEST]);
    if (l) tube(g, lines(...l), color, clamp(wide * c.focal / ((l[0][2] + l[1][2]) / 2), 1.2, 30));
  };
  glow(g, sx, sy, r * 2 + clamp(20 * scale, 4, 90), main, s.look === 'blade' ? 0.15 : 0.4);
  if (s.look === 'laser') { bolt(46, 2.2, main); glow(g, sx, sy, r * 2.6, WHITE, 0.8); }
  else if (s.look === 'prism') PRISM.forEach((color, n) => bolt(56, 1.1, color, (n - 2.5) * 2.2 + Math.sin(now / 50 + n)));
  else if (s.look === 'eyebeam') { bolt(96, 1.4, main, -5); bolt(96, 1.4, main, 5); glow(g, sx, sy, r * 2.4, second, 0.7); }
  else if (s.look === 'pulse') { bolt(16, 2.4, main, -6); bolt(16, 2.4, main, 6); }
  else if (s.look === 'lance') { bolt(60, 1.8, main); glow(g, sx, sy, r * 2.2, WHITE, 0.9); }
  else if (s.look === 'lightning') {
    const zig = new Path2D();
    let last = [x + cos * 10, y + sin * 10, CHEST];
    for (let n = 1; n < 8; n++) { const off = rand(-9, 9), at = [x - cos * n * 11 - sin * off, y - sin * n * 11 + cos * off, CHEST + rand(-7, 7)]; line3(zig, c, last, at); last = at; }
    tube(g, zig, main, clamp(1.6 * scale, 1.2, 14)); glow(g, sx, sy, r * 2.4, WHITE, 0.8);
  } else if (s.look === 'blade') { // a thrown light sword, spinning flat as it flies
    const a = calm.matches ? s.angle + 0.6 : now / 28, l = seg(c, [x - Math.cos(a) * 27, y - Math.sin(a) * 27, CHEST], [x + Math.cos(a) * 27, y + Math.sin(a) * 27, CHEST]);
    if (l) tube(g, lines(...l), main, clamp(4.5 * scale, 2, 30));
    glow(g, sx, sy, r * 0.9, WHITE, 0.5);
  } else if (s.look === 'leech') { // a hungry beam that twists as it hunts
    for (const [flip, color, wide] of [[1, main, 2.2], [-1, second, 1]]) {
      const beam = new Path2D();
      let last = [x + cos * 8, y + sin * 8, CHEST];
      for (let n = 1; n < 9; n++) { const off = Math.sin(now / 45 + n * 1.1) * 6 * flip, at = [x - cos * n * 9 - sin * off, y - sin * n * 9 + cos * off, CHEST]; line3(beam, c, last, at); last = at; }
      tube(g, beam, color, clamp(wide * scale, 1.2, 16));
    }
    glow(g, sx, sy, r * 2.4, second, 0.8);
  } else if (s.look === 'disc') { // a spinning ring of light, lying flat
    tube(g, ring3(c, x, y, CHEST, s.size * 1.25), main, clamp(2.4 * scale, 1.5, 18));
    tube(g, ring3(c, x, y, CHEST, s.size * 0.6, turn, turn + 4), WHITE, clamp(1.2 * scale, 1, 9));
  } else if (s.look === 'flame') {
    g.globalCompositeOperation = 'lighter';
    for (const [back, part, color] of [[26, 1.5, '#ff3d1f'], [13, 1.25, main], [0, 0.9, second]]) {
      const q = point(c, x - cos * back, y - sin * back, CHEST + back * 0.2);
      if (q) glow(g, q[0], q[1], clamp(s.size * part * 2.2 * c.focal / q[2], 2, 150), color, 0.8);
    }
  } else { // the balls: torpedo, plasma, vortex and ice
    g.fillStyle = blend(main, WHITE, 0.6); g.beginPath(); g.arc(sx, sy, r * 0.75, 0, TAU); g.fill();
    const edge = new Path2D();
    if (s.look === 'torpedo') {
      for (let n = 0; n < 8; n++) { const a = turn * 0.25 * (n % 2 ? 1 : -1) + n * TAU / 8, reach = r * (n % 2 ? 1.7 : 2.7) * rand(0.85, 1.1); edge.moveTo(sx, sy); edge.lineTo(sx + Math.cos(a) * reach, sy + Math.sin(a) * reach); }
      glow(g, sx, sy, r * 4, main, 0.45);
    } else if (s.look === 'vortex') for (let n = 0; n < 4; n++) { const a = turn * (1.4 - n * 0.2) + n * 1.4; edge.moveTo(sx + Math.cos(a) * r * (0.6 + n * 0.3), sy + Math.sin(a) * r * (0.6 + n * 0.3)); edge.arc(sx, sy, r * (0.6 + n * 0.3), a, a + 3.4); }
    else if (s.look === 'ice') for (let n = 0; n < 3; n++) { const a = n * TAU / 6 + turn / 3; edge.moveTo(sx + Math.cos(a) * r * 1.8, sy + Math.sin(a) * r * 1.8); edge.lineTo(sx - Math.cos(a) * r * 1.8, sy - Math.sin(a) * r * 1.8); }
    else { edge.arc(sx, sy, r * 1.25, 0, TAU); for (let n = 0; n < 4; n++) { const a = rand(0, TAU); edge.moveTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r); edge.lineTo(sx + Math.cos(a + 0.3) * r * 2.1, sy + Math.sin(a + 0.3) * r * 2.1); } }
    tube(g, edge, s.look === 'torpedo' || s.look === 'ice' ? main : second, clamp(1.6 * scale, 1.2, 10));
  }
  g.restore();
}

/** A blast that spreads out along the floor: a low wall of light rushing towards (or away from) us. */
function wave(g, c, w, now) {
  const [main, second] = lookOf(w.look, armies[w.owner]), fade = Math.max(0.12, 1 - w.r / w.max), posts = new Path2D(), spin = w.look === 'sonic' ? now / 700 : w.r / 90;
  for (let n = 0; n < 16; n++) { const a = n / 16 * TAU + spin, x = w.x + Math.cos(a) * w.r, y = w.y + Math.sin(a) * w.r; line3(posts, c, [x, y, 3], [x, y, 44]); }
  tube(g, ring3(c, w.x, w.y, 3, w.r, 0, TAU, 40), main, 3, fade);
  tube(g, ring3(c, w.x, w.y, 44, w.r, 0, TAU, 40), main, 4.5, fade);
  tube(g, ring3(c, w.x, w.y, 24, w.r * 0.9, 0, TAU, w.look === 'ice' ? 6 : 12), second, 2, fade * 0.8);
  tube(g, posts, second, 1.6, fade * 0.7);
  const gap = Math.abs(Math.hypot(c.x - w.x, c.y - w.y) - w.r);
  if (gap < 36 && !calm.matches) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.3 * (1 - gap / 36) * fade; g.fillStyle = main; g.fillRect(c.box.left, c.box.top, c.box.width, c.box.height); g.restore(); }
}

function meteor(g, c, m, now) {
  // A storm somebody called down is blue and only hurts their enemy.
  const storm = m.owner >= 0, color = storm ? BOLT : DANGER, near = 1 - m.left / (m.fuse || 1.1), turn = now / 300, floor = disc3(c, m.x, m.y, 0.6, m.r), beam = new Path2D();
  if (floor) { g.fillStyle = `rgba(${storm ? '90,150,255' : '255,40,70'},${0.16 + near * 0.3})`; g.fill(floor); }
  for (let n = 0; n < 4; n++) tube(g, ring3(c, m.x, m.y, 0.6, m.r, turn + n * TAU / 4, turn + n * TAU / 4 + 1.1), color, 3);
  tube(g, ring3(c, m.x, m.y, 0.6, m.r * (1 - near)), WHITE, 2, 0.9);
  if (storm) { tube(g, zig3(c, [m.x, m.y, 0], [m.x, m.y, 260], 10, 8), WHITE, 1.1, near * 0.8); return; }
  line3(beam, c, [m.x, m.y, 0], [m.x, m.y, 900]);
  tube(g, beam, DANGER, 1.4, 0.25 + near * 0.6);
}

function mark(g, c, e, now) {
  const age = Math.max(0, (now - e.start) / e.life), left = 1 - age;
  // These stretch from one place to another, so they are drawn even when one end is behind us.
  if (e.kind === 'bolt') {
    const from = [e.x, e.y, CHEST + 4], to = [e.toX, e.toY, CHEST + 4];
    for (const [width, wobble, color] of [[3.2, 9, BOLT], [1.5, 16, WHITE], [1.3, 26, BOLT]]) tube(g, zig3(c, from, to, wobble), color, width, left);
    const end = point(c, ...to);
    if (end) glow(g, end[0], end[1], clamp(90 * c.focal / end[2], 10, 300), BOLT, left);
    return;
  }
  if (e.kind === 'pull') { // ropes of red light from the hand to its victim
    for (let n = 0; n < 3; n++) tube(g, zig3(c, [e.x, e.y, CHEST + 4], [e.toX, e.toY, CHEST], 5 + n * 5), n ? e.color : WHITE, 2.4 - n * 0.5, left);
    if (e.amount) for (let n = 0; n < 3; n++) tube(g, ring3(c, e.toX, e.toY, 8 + n * 22, 44 * (1 - (age * 2 + n / 3) % 1)), e.color, 2, left);
    return;
  }
  if (e.kind === 'blink') { // a column of light where it left, and another where it arrived
    for (const [x, y] of [[e.x, e.y], [e.toX, e.toY]]) {
      tube(g, zig3(c, [x, y, 0], [x, y, TALL * 1.7 * left], 0, 1), WHITE, 4 * left + 0.4, left);
      tube(g, ring3(c, x, y, 1, 10 + age * 44), e.color, 2.4, left);
    }
    return;
  }
  if (e.kind === 'push') { // rings of force rushing outwards
    const r = e.range * Math.min(1, age * 1.7);
    for (const z of [2, CHEST, TALL]) tube(g, ring3(c, e.x, e.y, z, r, 0, TAU, 36), z === CHEST ? WHITE : e.color, (z === CHEST ? 2.5 : 5) * left + 0.5, left);
    return;
  }
  if (e.kind === 'strike') { // lightning from the sky
    for (const [width, wobble, color] of [[4, 16, BOLT], [1.8, 28, WHITE]]) tube(g, zig3(c, [e.x + 50, e.y, 620], [e.x, e.y, 0], wobble, 12), color, width * left + 0.4, left);
    tube(g, ring3(c, e.x, e.y, 1, e.range * (0.4 + age * 0.8)), BOLT, 5 * left + 0.5, left);
    const spot = point(c, e.x, e.y, 0);
    if (spot) glow(g, spot[0], spot[1], clamp(130 * c.focal / spot[2], 20, 280), BOLT, left * 0.9);
    return;
  }
  const p = point(c, e.x, e.y, e.kind === 'boom' || e.kind === 'knockout' || e.kind === 'heal' ? 0 : CHEST);
  if (!p) return;
  const [sx, sy, far] = p, scale = c.focal / far;
  if (e.kind === 'hit') {
    if (age < 0.3) { const part = 1 - age / 0.3; glow(g, sx, sy, clamp(70 * scale, 10, 300), WHITE, part); tube(g, circle(sx, sy, clamp((30 + e.amount * 6) * (1.3 - part) * scale, 2, 300)), e.color, clamp(3 * scale, 1.5, 12), part); }
    const top = point(c, e.x, e.y, TALL + 14 + age * 26);
    if (top) { g.globalAlpha = Math.min(1, left * 2); const size = clamp((24 + e.amount * 2) * Math.sqrt(scale), 14, 46); text(g, `-${e.amount}`, top[0] + 2, top[1] + 2, size, INK, 'center', 700); text(g, `-${e.amount}`, top[0], top[1], size, WHITE, 'center', 700); g.globalAlpha = 1; }
  } else if (e.kind === 'ping') {
    glow(g, sx, sy, clamp(46 * scale, 6, 200), e.color, left); tube(g, circle(sx, sy, clamp((6 + age * 24) * scale, 2, 200)), e.color, 2.5, left);
  } else if (e.kind === 'boom') { // a beam from the sky. Close up it would fill the whole view, so it is kept narrow.
    const wide = clamp(26 * scale, 4, 44) * left;
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const [part, color, a] of [[2.4, DANGER, 0.22], [1.2, '#ff8a5c', 0.5], [0.5, WHITE, 0.9]]) { g.globalAlpha = a * left; g.fillStyle = color; g.fillRect(sx - wide * part, c.box.top - 20, wide * part * 2, sy - c.box.top + 20); }
    g.restore();
    glow(g, sx, sy, clamp(120 * scale, 20, 260), DANGER, left * 0.8);
    tube(g, ring3(c, e.x, e.y, 1, e.range * (0.4 + age * 0.9)), '#ff8a5c', 5 * left + 0.5, left);
  } else if (e.kind === 'clash') { // a star of white light where the blades meet
    const rays = new Path2D(), reach = clamp((30 + 90 * age) * scale, 10, 420);
    for (let n = 0; n < 8; n++) { const a = n * TAU / 8 + 0.3; rays.moveTo(sx + Math.cos(a) * reach * 0.2, sy + Math.sin(a) * reach * 0.2); rays.lineTo(sx + Math.cos(a) * reach, sy + Math.sin(a) * reach); }
    glow(g, sx, sy, clamp(110 * scale, 30, 420), WHITE, left * 0.8);
    tube(g, rays, WHITE, 2.4 * left + 0.4, left);
    tube(g, circle(sx, sy, clamp((14 + age * 70) * scale, 4, 420)), '#fff3b0', 4 * left + 0.5, left);
  } else if (e.kind === 'heal') {
    for (let n = 0; n < 3; n++) tube(g, ring3(c, e.x, e.y, 4 + age * 70 + n * 14, 24 - n * 5), HEAL, 2, left);
    const top = point(c, e.x, e.y, TALL + 14 + age * 26);
    if (top) { g.globalAlpha = Math.min(1, left * 2); text(g, `+${e.amount}`, top[0], top[1], clamp(26 * Math.sqrt(scale), 14, 46), HEAL, 'center', 700); g.globalAlpha = 1; }
  } else if (e.kind === 'knockout') {
    glow(g, sx, sy - TALL * scale / 2, clamp(260 * scale, 30, 900), e.color, left * left);
    for (const n of [0, 1]) tube(g, ring3(c, e.x, e.y, 2, 30 + n * 30 + age * (220 + n * 120), 0, TAU, 40), n ? WHITE : e.color, 5 * left + 0.5, left);
  }
}
const circle = (x, y, r) => { const p = new Path2D(); p.arc(x, y, Math.max(0, r), 0, TAU); return p; };

/** The walls of light the fighters leave behind. With the light walls twist they are tall, solid and burn. */
function ribbons(c, fight, now, things) {
  const real = fight.walls;
  [0, 1].forEach(n => {
    const points = real ? real[n].map(([x, y, age]) => ({ x, y, left: 1 - age / 2.4, live: age > 0.3 })) : trails[n].map(p => ({ x: p.x, y: p.y, left: 1 - (now - p.t) / 750, live: false }));
    const color = armies[n];
    for (let k = 1; k < points.length; k++) {
      const a = points[k - 1], b = points[k];
      if (Math.hypot(a.x - b.x, a.y - b.y) > 60 || b.left <= 0) continue;
      const tall = real ? 16 + 30 * Math.min(1, b.left * 2.5) : 20 * b.left, ahead = ((a.x + b.x) / 2 - c.x) * c.cos + ((a.y + b.y) / 2 - c.y) * c.sin;
      things.push({ far: ahead, draw(g) {
        const face = shape(c, [[a.x, a.y, 0], [b.x, b.y, 0], [b.x, b.y, tall], [a.x, a.y, tall]]), top = new Path2D();
        if (!face) return;
        g.save(); g.globalCompositeOperation = 'lighter';
        g.globalAlpha = (real ? (b.live ? 0.5 : 0.2) : 0.3) * Math.min(1, b.left * 2); g.fillStyle = color; g.fill(face);
        line3(top, c, [a.x, a.y, tall], [b.x, b.y, tall]);
        g.globalAlpha = Math.min(1, b.left * 2) * (real && !b.live ? 0.4 : 0.95); g.strokeStyle = blend(color, WHITE, 0.4); g.lineWidth = real ? 2.5 : 1.8; g.stroke(top);
        g.restore();
      } });
    }
  });
}

// ---- What we hold in our own hands ----

// Weapons that come straight out of the hands, with no blaster.
const HANDS = new Set(['lightning', 'plasma', 'leech', 'lance']);
// The colour a power glows in the hand that throws it.
const CAST = { bolt: BOLT, pull: GRIP, freeze: ICE, heal: HEAL, storm: BOLT, bubble: '#ffd34d' };

/** aimAt is where the enemy is on the screen, or null if we can't see it. */
function weapon(g, c, f, i, now, aimAt) {
  const { box } = c, color = armies[i], edge = blades[i], [main, second] = lookOf(f.look, color), bottom = box.top + box.height, unit = box.height / 620;
  const kick = clamp(1 - (now - kicked[i]) / 200, 0, 1), sway = calm.matches ? 0 : Math.sin(walked[i]) * 5 * unit, hum = calm.matches ? 1 : 0.94 + Math.random() * 0.12;
  // A power being used right now: a hand comes up and throws it.
  const spell = cast[i] && now - cast[i].at < 380 ? cast[i].kind : null, thrown = spell ? 1 - (now - cast[i].at) / 380 : 0, lit = CAST[spell] ?? color;
  const target = aimAt ?? [c.cx, c.cy], palms = [];
  g.save();
  g.lineCap = g.lineJoin = 'round';

  /** An armoured hand reaching in from a bottom corner. "reach" pushes it forward. Returns where its palm is. */
  const hand = (way, reach, light, charge) => {
    const px = c.cx + way * box.width * (0.27 - 0.07 * reach) + sway, py = bottom - (64 + 70 * reach) * unit + Math.abs(sway) * 0.6;
    const ex = c.cx + way * box.width * 0.5, ey = bottom + 50 * unit, long = Math.hypot(ex - px, ey - py), dx = (ex - px) / long, dy = (ey - py) / long;
    const arm = lines([px + dy * 20 * unit, py - dx * 20 * unit], [px - dy * 20 * unit, py + dx * 20 * unit], [ex - dy * 46 * unit, ey + dx * 46 * unit], [ex + dy * 46 * unit, ey - dx * 46 * unit]);
    arm.closePath();
    g.fillStyle = blend('#070c1a', light, 0.12); g.fill(arm); tube(g, arm, light, 1.6 * unit, 0.8);
    const fingers = new Path2D(), out = Math.atan2(-dy, -dx);
    for (let n = -2; n <= 2; n++) {
      const a = out + n * 0.36, tip = (38 - Math.abs(n) * 4) * unit;
      fingers.moveTo(px + Math.cos(a) * 14 * unit, py + Math.sin(a) * 14 * unit); fingers.lineTo(px + Math.cos(a) * tip, py + Math.sin(a) * tip);
    }
    g.strokeStyle = blend('#0d1528', light, 0.25); g.lineWidth = 9 * unit; g.stroke(fingers);
    tube(g, fingers, light, 1.3 * unit, 0.7);
    const palm = new Path2D(); palm.arc(px, py, 19 * unit, 0, TAU);
    g.fillStyle = blend('#0a1122', light, 0.2); g.fill(palm); tube(g, palm, light, 1.8 * unit, 0.9);
    glow(g, px, py, (22 + 46 * charge) * unit, charge >= 1 ? WHITE : light, 0.35 + 0.5 * charge);
    return [px, py];
  };

  if (f.kind === 'swing') {
    const twin = f.look === 'twinsaber', swing = !f.disarmed && swings[i] && now - swings[i].start < 260 ? swings[i] : null, thick = f.look in { greatsaber: 1, redsaber: 1 } ? 13 : 10;
    const hilt = (x, y, angle) => { // the handle, with the blade's light spilling over it
      const grip = lines([x - Math.cos(angle) * 34 * unit, y - Math.sin(angle) * 34 * unit], [x, y]);
      g.strokeStyle = '#1a2540'; g.lineWidth = 15 * unit; g.stroke(grip); g.strokeStyle = blend('#8fa3c4', edge, 0.3); g.lineWidth = 2 * unit; g.stroke(grip);
    };
    if (f.disarmed) hand(1, 0.5, edge, 0.2); // the sword is out there somewhere: an open hand waits for it
    else if (swing) { // the blade crosses the whole view, leaving light behind it
      const age = Math.min(1, (now - swing.start) / 200), turn = swing.back ? -1 : 1, ease = age * age * (3 - 2 * age), fade = 1 - Math.max(0, (now - swing.start - 200) / 60);
      const px = c.cx + turn * box.width * 0.06, py = bottom + 60 * unit, long = box.height * 0.74, at = -Math.PI / 2 + turn * (ease - 0.5) * 2.1;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let n = 1; n < 10; n++) {
        const back = at - turn * n * 0.11;
        if (Math.abs(back + Math.PI / 2) > 1.05) break;
        g.globalAlpha = 0.3 * (1 - n / 10) * fade; g.fillStyle = edge;
        g.beginPath(); g.moveTo(px, py); g.arc(px, py, long, back - 0.12, back + 0.02); g.closePath(); g.fill();
      }
      g.restore();
      tube(g, lines([px, py], [px + Math.cos(at) * long, py + Math.sin(at) * long]), edge, (thick + 1) * unit * hum, fade);
    } else {
      const x = box.left + box.width * 0.73 + sway, y = bottom - 46 * unit + Math.abs(sway) * 0.6, lean = -1.86 + (calm.matches ? 0 : 0.03 * Math.sin(now / 260)), long = box.height * (thick > 10 ? 0.56 : 0.5);
      tube(g, lines([x, y], [x + Math.cos(lean) * long, y + Math.sin(lean) * long]), edge, thick * unit * hum);
      if (twin) tube(g, lines([x - Math.cos(lean) * 34 * unit, y - Math.sin(lean) * 34 * unit], [x - Math.cos(lean) * 200 * unit, y - Math.sin(lean) * 200 * unit]), edge, thick * unit * hum);
      hilt(x, y, lean);
    }
  } else if (HANDS.has(f.look)) { // nothing but bare hands, glowing brighter as the next shot gathers
    const charge = clamp(f.ready, 0, 1);
    palms.push(hand(1, kick * 0.8, main, charge), hand(-1, spell ? thrown : 0, spell ? lit : main, spell ? thrown : charge * 0.5));
    if (f.look === 'lightning' && charge >= 1) tube(g, zigzag(...palms[0], ...palms[1], 14 * unit, 7), BOLT, 1, 0.35); // sparks jump between the hands
  } else {
    // A blaster on our arm, pointing into the arena. A strip along it fills up as it gets ready, and it kicks back when it fires.
    // A blast that goes all round needs both arms.
    const charge = clamp(f.ready, 0, 1);
    for (const way of f.kind === 'wave' ? [1, -1] : [1]) {
      const mx = c.cx + way * box.width * 0.19 + sway + way * kick * 12 * unit, my = bottom - 158 * unit + kick * 30 * unit + Math.abs(sway) * 0.6;
      const ex = c.cx + way * box.width * 0.44, ey = bottom + 30, long = Math.hypot(ex - mx, ey - my), dx = (ex - mx) / long, dy = (ey - my) / long;
      // A piece of the arm: from one distance along it to another, with a width at each end.
      const part = (from, to, wide, wider) => {
        const q = lines([mx + dx * from + dy * wide, my + dy * from - dx * wide], [mx + dx * from - dy * wide, my + dy * from + dx * wide],
          [mx + dx * to - dy * wider, my + dy * to + dx * wider], [mx + dx * to + dy * wider, my + dy * to - dx * wider]);
        q.closePath(); return q;
      };
      const body = part(long * 0.42, long, 34 * unit, 64 * unit), barrel = part(0, long * 0.5, 13 * unit, 21 * unit);
      g.fillStyle = blend('#070c1a', main, 0.1); g.fill(body); tube(g, body, main, 1.6 * unit, 0.8);
      g.fillStyle = blend('#0a1122', main, 0.18); g.fill(barrel); tube(g, barrel, main, 1.8 * unit, 0.95);
      tube(g, lines([mx + dx * long * 0.46, my + dy * long * 0.46], [mx + dx * long * (0.46 - 0.38 * charge), my + dy * long * (0.46 - 0.38 * charge)]), charge >= 1 ? WHITE : second, 3 * unit, 0.5 + 0.5 * charge);
      for (const at of [0.56, 0.66, 0.76]) tube(g, lines([mx + dx * long * at + dy * 30 * unit, my + dy * long * at - dx * 30 * unit], [mx + dx * long * at - dy * 30 * unit, my + dy * long * at + dx * 30 * unit]), main, 1.1 * unit, 0.45);
      const mouth = new Path2D(); mouth.ellipse(mx, my, 14 * unit, 8 * unit, Math.atan2(dy, dx) + Math.PI / 2, 0, TAU);
      g.fillStyle = INK; g.fill(mouth);
      tube(g, mouth, charge >= 1 ? WHITE : main, 2.4 * unit, 0.5 + 0.5 * charge);
      glow(g, mx, my, (16 + 26 * charge + 120 * kick) * unit, kick > 0.3 ? WHITE : main, 0.3 + 0.5 * charge);
    }
  }

  // The power itself. A fighter with a sword or a blaster throws it with the free hand.
  if (spell && spell !== 'throw') {
    if (!palms.length) palms.push(hand(-1, thrown, lit, thrown));
    if (spell === 'bolt') { // lightning leaps from the hands to the enemy, or to wherever we are looking
      for (const [x, y] of palms)
        for (const [width, wobble, tint] of [[4, 30, BOLT], [1.8, 50, WHITE]]) tube(g, zigzag(x, y, ...target, wobble * unit), tint, width * unit, thrown);
      glow(g, ...target, 90 * unit, BOLT, thrown);
    } else if (spell === 'pull') {
      for (const wobble of [14, 26]) tube(g, zigzag(...palms.at(-1), ...target, wobble * unit), GRIP, 2.6 * unit, thrown);
    } else if (spell === 'push') { // the air itself rushes away from us
      const ring = new Path2D(); ring.arc(c.cx, c.cy, box.height * (0.12 + 0.75 * (1 - thrown)), 0, TAU);
      tube(g, ring, color, 12 * thrown + 1, thrown);
    }
  }
  g.restore();
}

// ---- One fighter's view ----

function view(g, state, fight, before, t, now, i, angle, box) {
  const f = fight.fighters[i], places = fight.fighters.map((p, n) => [mix(before.fighters[n].x, p.x, t), mix(before.fighters[n].y, p.y, t)]);
  const danger = fight.suddenDeath, icy = fight.twist === 'Ice', light = danger ? DANGER : icy ? ICE : armies[state.isDay ? 0 : 1];
  const since = hurt[i] ? now - hurt[i].at : 1e9, hit = since > 300 ? 0 : (1 - since / 300) * (4 + hurt[i].amount * 2);
  const knock = jolted[i] && now - jolted[i].at < 260 ? (1 - (now - jolted[i].at) / 260) * jolted[i].size : 0, shake = calm.matches ? 0 : Math.max(hit, knock);
  const fallen = f.health <= 0 ? clamp((now - overSince) / 700, 0, 1) : 0, bob = calm.matches ? 0 : Math.sin(walked[i] * 2) * 1.6;
  // A boost or a teleport pulls the view wide for a moment, which feels like speed.
  const rush = calm.matches ? 0 : clamp(1 - (now - boosted[i]) / 260, 0, 1);
  const c = camera(...places[i], angle, box, EYE - fallen * fallen * 30, rand(-shake, shake), bob + rand(-shake, shake), 1 - 0.1 * rush);
  g.save();
  g.beginPath(); g.rect(box.left, box.top, box.width, box.height); g.clip();
  g.lineJoin = g.lineCap = 'round';
  sky(g, c, light, now);
  ground(g, c, light, icy);
  walls(g, c, danger, now);
  for (const m of fight.meteors) meteor(g, c, m, now);

  // Things further away are drawn first, so nearer things cover them.
  const ahead = (x, y) => (x - c.x) * c.cos + (y - c.y) * c.sin, wild = fight.twist === 'WildRocks', things = [];
  fight.rocks.forEach(([x, y, r], n) => {
    const [ox, oy] = before.rocks[n], rx = mix(ox, x, t), ry = mix(oy, y, t);
    things.push({ far: ahead(rx, ry), draw() { pillar(g, c, rx, ry, r, n + (wild ? now / 350 : 0), wild ? '#ff4fd8' : '#7d9bff'); } });
  });
  const other = fight.fighters[1 - i], old = before.fighters[1 - i];
  if (other.health > 0) things.push({ far: ahead(...places[1 - i]), draw() { body(g, c, state, other, 1 - i, ...places[1 - i], now, Math.hypot(other.x - old.x, other.y - old.y) > 0.25, fight.countdown); } });
  for (const s of fight.shots) {
    const was = before.shots.find(o => o.id === s.id) ?? s, x = mix(was.x, s.x, t), y = mix(was.y, s.y, t);
    things.push({ far: ahead(x, y), draw() { shot(g, c, s, x, y, now); } });
  }
  for (const w of fight.waves) things.push({ far: ahead(w.x, w.y), draw() { wave(g, c, w, now); } });
  ribbons(c, fight, now, things);
  things.sort((a, b) => b.far - a.far).forEach(thing => thing.draw(g));

  for (const e of marks) mark(g, c, e, now);
  drawBits(g, c, now);
  if (danger) { g.fillStyle = `rgba(255,30,60,${0.12 + 0.06 * Math.sin(now / 200)})`; g.fillRect(box.left, box.top, box.width, box.height); }
  const foeAt = other.health > 0 ? point(c, ...places[1 - i], CHEST) : null;
  if (f.health > 0 && fight.countdown <= 1.5) weapon(g, c, f, i, now, foeAt && [foeAt[0], foeAt[1]]);
  if (f.shielded) { g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = '#ffd34d'; g.globalAlpha = 0.5; g.lineWidth = 26; g.strokeRect(box.left, box.top, box.width, box.height); g.restore(); }
  if (f.slowed) { g.fillStyle = 'rgba(120,220,255,.16)'; g.fillRect(box.left, box.top, box.width, box.height); }
  if (f.frozen) { // held: bars of light close in round the view
    g.fillStyle = 'rgba(120,220,255,.2)'; g.fillRect(box.left, box.top, box.width, box.height);
    const bars = new Path2D();
    for (let n = 1; n < 6; n++) { const x = box.left + box.width * n / 6; bars.moveTo(x, box.top); bars.lineTo(x, box.top + box.height); }
    tube(g, bars, ICE, 2, 0.45);
  }
  if (now - flashed[i] < 180 && !calm.matches) { g.fillStyle = `rgba(255,255,255,${0.3 * (1 - (now - flashed[i]) / 180)})`; g.fillRect(box.left, box.top, box.width, box.height); }
  if (now - boosted[i] < 220 && !calm.matches) { // streaks of speed
    const part = 1 - (now - boosted[i]) / 220, rush = new Path2D();
    for (let n = 0; n < 18; n++) { const a = n / 18 * TAU + i, near = box.width * (0.24 + 0.1 * ((n * 7) % 5) / 5), reach = box.width * 0.75; rush.moveTo(c.cx + Math.cos(a) * near, c.cy + Math.sin(a) * near); rush.lineTo(c.cx + Math.cos(a) * reach, c.cy + Math.sin(a) * reach); }
    tube(g, rush, armies[i], 2, part * 0.6);
  }
  g.restore();
  return places;
}

/** Everything written over the view: health, the crosshair, the radar and warnings. */
function hud(g, state, fight, places, i, angle, box, now, dt, note, keys) {
  const f = fight.fighters[i], foe = fight.fighters[1 - i], color = armies[i], cx = box.left + box.width / 2, cy = box.top + box.height * 0.47, bottom = box.top + box.height;
  const since = hurt[i] ? now - hurt[i].at : 1e9, small = box.width < 600;
  g.save();
  g.beginPath(); g.rect(box.left, box.top, box.width, box.height); g.clip();
  g.lineJoin = g.lineCap = 'round';

  if (since < 500) { // red round the edges when we are hit, and an arc pointing at whoever did it
    const part = 1 - since / 500, edge = g.createRadialGradient(cx, cy, box.height * 0.25, cx, cy, box.height * 0.8);
    edge.addColorStop(0, 'rgba(255,30,60,0)'); edge.addColorStop(1, `rgba(255,30,60,${0.55 * part})`);
    g.fillStyle = edge; g.fillRect(box.left, box.top, box.width, box.height);
  }
  if (since < 900 && f.health > 0) {
    const from = Math.atan2(hurt[i].y - places[i][1], hurt[i].x - places[i][0]) - angle - Math.PI / 2, path = new Path2D();
    path.arc(cx, cy, 86, from - 0.32, from + 0.32);
    tube(g, path, DANGER, 5, 1 - since / 900);
  }
  const part = Math.max(0, f.health / f.maxHealth);
  if (part > 0 && part < 0.3 && !calm.matches) { g.strokeStyle = `rgba(255,59,82,${0.25 + 0.2 * Math.sin(now / 120)})`; g.lineWidth = 10; g.strokeRect(box.left, box.top, box.width, box.height); }

  if (f.health > 0 && fight.countdown <= 0 && !fight.over) { // the crosshair fills up as the weapon gets ready
    const ready = f.ready >= 1, arc = new Path2D(), ticks = new Path2D();
    arc.arc(cx, cy, 13, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(f.ready, 0.02, 1));
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ticks.moveTo(cx + x * 5, cy + y * 5); ticks.lineTo(cx + x * 9, cy + y * 9); }
    tube(g, arc, ready ? WHITE : color, 1.6, ready ? 1 : 0.6);
    g.strokeStyle = WHITE; g.globalAlpha = ready ? 0.95 : 0.4; g.lineWidth = 1.6; g.stroke(ticks); g.globalAlpha = 1;
    if (now - landed[i] < 220) { // we hit something
      const far = 10 + (now - landed[i]) / 22, cross = new Path2D();
      for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { cross.moveTo(cx + x * far, cy + y * far); cross.lineTo(cx + x * (far + 9), cy + y * (far + 9)); }
      tube(g, cross, WHITE, 2.2, 1 - (now - landed[i]) / 220);
    }
  }
  if (f.health > 0 && f.frozen) text(g, 'HELD!', cx, cy + 62, 30, ICE, 'center', 700);
  else if (f.health > 0 && fight.meteors.some(m => m.owner !== i && Math.hypot(m.x - places[i][0], m.y - places[i][1]) < m.r)) text(g, 'MOVE!', cx, cy + 62, 30, DANGER, 'center', 700);

  // Our own health, bottom left, cut into blocks. The pale part shows what was just lost.
  const x = box.left + 22, w = Math.min(300, box.width * 0.5), y = bottom - 40, slab = (from, to, top, h) => {
    const p = lines([x + w * from + 5, top], [x + w * to + 5, top], [x + w * to - 5, top + h], [x + w * from - 5, top + h]); p.closePath(); return p;
  };
  shown[i] = Math.max(part, shown[i] - dt * 0.35);
  g.fillStyle = 'rgba(3,6,14,.72)'; g.fillRect(box.left, bottom - 78, w + 60, 78);
  g.fillStyle = '#16223a'; g.fill(slab(0, 1, y, 14));
  g.fillStyle = '#ffffffaa'; g.fill(slab(0, shown[i], y, 14));
  if (part > 0) {
    const fill = slab(0, part, y, 14), health = healthColor(part);
    g.shadowColor = health; g.shadowBlur = 14; g.fillStyle = health; g.fill(fill); g.shadowBlur = 0;
    g.fillStyle = 'rgba(255,255,255,.4)'; g.fill(slab(0, part, y, 4));
  }
  g.fillStyle = INK;
  for (let n = 1; n < 20; n++) g.fill(slab(n / 20 - 0.003, n / 20 + 0.003, y, 14));
  g.fillStyle = '#16223a'; g.fill(slab(0, 1, y + 19, 4)); g.fill(slab(0, 0.4, y + 26, 3));
  g.fillStyle = f.ready >= 1 ? WHITE : color; g.fill(slab(0, clamp(f.ready, 0, 1), y + 19, 4));
  g.fillStyle = f.boost >= 1 ? '#ff4fd8' : '#7a2a6a'; g.fill(slab(0, 0.4 * clamp(f.boost, 0, 1), y + 26, 3));
  text(g, f.name.toUpperCase(), x, y - 22, small ? 15 : 18, blend(color, WHITE, 0.3), 'left', 700);
  text(g, f.attack, x + w, y - 21, small ? 12 : 14, '#a9bcd6', 'right', 400);
  text(g, 'BOOST', x + w * 0.4 + 12, y + 28, 10, f.boost >= 1 ? '#ff9de8' : '#6d7f9c', 'left', 700);
  // Powers, stacked above our health.
  f.powers.forEach((p, n) => powerChip(g, box.left + 17, bottom - 100 - (f.powers.length - 1 - n) * 19, Math.min(190, w + 10), p, keys?.[n], color));

  // The enemy's health, top left, so we know how the fight is going even with our back turned.
  const theirs = Math.max(0, foe.health / foe.maxHealth), tw = small ? 130 : 190;
  g.fillStyle = 'rgba(3,6,14,.72)'; g.fillRect(box.left, box.top, tw + 36, 50);
  text(g, foe.name.toUpperCase(), box.left + 16, box.top + 17, small ? 12 : 14, blend(armies[1 - i], WHITE, 0.3), 'left', 700);
  bar(g, box.left + 16, box.top + 31, tw, 7, theirs, healthColor(theirs));

  // The radar: the arena from above, turned so that "up" is the way we are looking.
  const r = small ? 40 : 52, rx = box.left + box.width - r - 16, ry = box.top + r + 16, zoom = r / 340;
  g.save();
  g.beginPath(); g.arc(rx, ry, r, 0, TAU); g.clip();
  g.fillStyle = 'rgba(3,6,14,.78)'; g.fillRect(rx - r, ry - r, r * 2, r * 2);
  g.translate(rx, ry); g.rotate(-angle - Math.PI / 2); g.scale(zoom, zoom); g.translate(-places[i][0], -places[i][1]);
  g.strokeStyle = armies[state.isDay ? 0 : 1]; g.lineWidth = 2 / zoom; g.globalAlpha = 0.8; g.strokeRect(0, 0, WIDTH, HEIGHT); g.globalAlpha = 1;
  g.fillStyle = '#7d9bff';
  for (const [px, py, pr] of fight.rocks) { g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill(); }
  g.fillStyle = 'rgba(255,40,70,.6)';
  for (const m of fight.meteors) if (m.owner !== i) { g.beginPath(); g.arc(m.x, m.y, m.r, 0, TAU); g.fill(); }
  for (const s of fight.shots) { g.fillStyle = s.owner === i ? WHITE : DANGER; g.beginPath(); g.arc(s.x, s.y, 9, 0, TAU); g.fill(); }
  if (fight.walls) fight.walls.forEach((wall, n) => { g.strokeStyle = armies[n]; g.lineWidth = 5; g.beginPath(); wall.forEach(([px, py], k) => k ? g.lineTo(px, py) : g.moveTo(px, py)); g.stroke(); });
  if (foe.health > 0) { g.fillStyle = armies[1 - i]; g.beginPath(); g.arc(...places[1 - i], 20 + (calm.matches ? 0 : 6 * Math.sin(now / 150)), 0, TAU); g.fill(); }
  g.restore();
  tube(g, circle(rx, ry, r), color, 1.6, 0.9);
  const me = lines([rx, ry - 7], [rx + 5, ry + 5], [rx - 5, ry + 5]); me.closePath();
  g.fillStyle = WHITE; g.fill(me);

  if (note) { g.fillStyle = 'rgba(3,6,14,.78)'; g.fillRect(cx - 200, bottom - 118, 400, 28); text(g, note, cx, bottom - 104, 15, WHITE, 'center', 600); }
  g.restore();
}

// ---- The whole screen ----

function banner(g, color, now, words, ...under) {
  const h = 116 + under.length * 34, top = 300 - h / 2, beat = calm.matches ? 0 : now / 7;
  g.fillStyle = 'rgba(3,6,14,.86)'; g.fillRect(0, top, 900, h);
  for (const [y, way] of [[top, 1], [top + h, -1]]) {
    tube(g, lines([0, y], [900, y]), color, 2.5);
    glow(g, ((beat * way) % 1100 + 1100) % 1100 - 100, y, 90, WHITE, 0.8);
  }
  g.save(); g.shadowColor = color; g.shadowBlur = 30 * g.canvas.width / 900;
  text(g, words.toUpperCase(), 450, top + 60, 62, WHITE, 'center', 700); text(g, words.toUpperCase(), 450, top + 60, 62, WHITE, 'center', 700);
  g.restore();
  under.forEach((line, n) => text(g, line, 450, top + 124 + n * 34, n ? 17 : 23, n ? '#c5d6ec' : blend(color, WHITE, 0.45), 'center', n ? 400 : 700));
}

/**
 * seats: which fighters this screen is playing. One seat fills the screen; two seats (or just watching) split it down the middle.
 * look:  where each of our own fighters is looking. This is kept in the browser so that turning feels instant.
 * keys:  keys(side) gives the keys for that side's powers, or null if nobody at this screen is playing it.
 */
export function drawFirst(g, state, fight, before, t, now, { seats, look, hints, note, keys }) {
  const dt = Math.min(0.1, (now - lastDraw) / 1000);
  lastDraw = now;
  if (!fight.over) overSince = now;
  armies = state.armies.map(a => hex(a.color));
  blades = fight.fighters.map((f, n) => lookOf(f.look, armies[n])[0]);
  bits = bits.filter(b => now - b.start < b.life);
  marks = marks.filter(e => now - e.start < e.life);
  fight.fighters.forEach((f, n) => {
    const old = before.fighters[n], x = mix(old.x, f.x, t), y = mix(old.y, f.y, t), last = trails[n].at(-1);
    walked[n] += Math.hypot(f.x - old.x, f.y - old.y) * 0.04;
    trails[n] = trails[n].filter(p => now - p.t < 750);
    if (f.health > 0 && (!last || Math.hypot(last.x - x, last.y - y) > 5)) trails[n].push({ x, y, t: now });
  });

  g.clearRect(0, 0, 900, 620);
  const eyes = seats.length === 1 ? seats : [0, 1], split = eyes.length === 2;
  const boxes = split ? [{ left: 0, top: 0, width: 447, height: 620 }, { left: 453, top: 0, width: 447, height: 620 }] : [{ left: 0, top: 0, width: 900, height: 620 }];
  const angles = eyes.map(i => seats.includes(i) ? look[i] : turnMix(before.fighters[i].angle, fight.fighters[i].angle, Math.min(1, t)));
  const places = eyes.map((i, n) => view(g, state, fight, before, t, now, i, angles[n], boxes[n]));
  bloom(g, 0.34);
  eyes.forEach((i, n) => hud(g, state, fight, places[n], i, angles[n], boxes[n], now, dt, fight.countdown <= 0 && !fight.over && seats.includes(i) ? note : null, keys(i)));

  g.save();
  g.lineJoin = g.lineCap = 'round';
  if (split) {
    g.fillStyle = INK; g.fillRect(447, 0, 6, 620);
    tube(g, lines([450, 0], [450, 620]), WHITE, 1.2, 0.6);
    if (!seats.length) eyes.forEach((i, n) => text(g, `${state.armies[i].name.toUpperCase()} VIEW`, boxes[n].left + boxes[n].width / 2 + 30, 14, 12, blend(armies[i], WHITE, 0.3), 'center', 700));
  }
  const light = armies[state.isDay ? 0 : 1];
  if (!state.ready) banner(g, light, now, 'Paused', 'Waiting for a player to come back');
  else if (fight.over) {
    const left = fight.fighters.findIndex(f => f.health > 0);
    if (now - overSince > 900) // a moment to watch the loser break up
      banner(g, left < 0 ? WHITE : armies[left], now, left < 0 ? 'Double knockout!' : `${fight.fighters[left].name} wins!`);
  } else if (fight.countdown > 0 && fight.countdown <= 1.5) { // count down over the arena
    const n = Math.ceil(fight.countdown / 0.5), part = (fight.countdown / 0.5) % 1 || 1;
    g.save(); g.globalAlpha = Math.min(1, part * 1.6); g.shadowColor = light; g.shadowBlur = 40 * g.canvas.width / 900;
    text(g, String(n), 450, 250, 110 + (1 - part) * 60, WHITE, 'center', 700); g.restore();
    g.fillStyle = 'rgba(3,6,14,.86)'; g.fillRect(0, 430, 900, 48);
    text(g, TWISTS[fight.twist] ?? 'Fight!', 450, 455, 24, WHITE, 'center', 700);
  } else if (fight.countdown > 0) banner(g, light, now, 'Battle!', TWISTS[fight.twist] ?? 'Fight!', ...hints);
  if (fight.suddenDeath && !fight.over && state.ready) {
    g.fillStyle = 'rgba(40,2,10,.9)'; g.fillRect(345, 8, 210, 30);
    const edge = new Path2D(); edge.rect(345, 8, 210, 30); tube(g, edge, DANGER, 1.8);
    text(g, 'SUDDEN DEATH', 450, 24, 18, WHITE, 'center', 700);
  }
  g.restore();
}
