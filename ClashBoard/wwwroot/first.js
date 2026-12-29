// Draws a battle through a fighter's own eyes.
// It is the same battle, with the same rules, that fight.js draws from above. The server sends the same numbers;
// this file just stands the camera inside the arena instead of over it.
import { INK, text, bar, healthColor, picture, stand } from './draw.js';
import { calm, hex, blend, glow, tube, lines, bloom } from './neon.js';
import { lookOf, white, TWISTS } from './fight.js';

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

function camera(x, y, angle, box, eye, shakeX = 0, shakeY = 0) {
  return {
    x, y, angle, eye, cos: Math.cos(angle), sin: Math.sin(angle), box,
    focal: Math.max(box.width * 0.56, box.height * 0.62), // a bigger number zooms in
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
const disc3 = (c, x, y, z, r, steps = 20) => shape(c, Array.from({ length: steps }, (_, n) => [x + Math.cos(n / steps * TAU) * r, y + Math.sin(n / steps * TAU) * r, z]));

// ---- Sparks and other things that don't last ----

let bits = [], marks = [], swings = [null, null], shotTrails = new Map(), trails = [[], []], walked = [0, 0];
let hurt = [null, null], landed = [0, 0], kicked = [0, 0], boosted = [0, 0], shown = [1, 1], armies = [WHITE, WHITE], lastDraw = 0, overSince = 0;

export function resetFirst() {
  bits = []; marks = []; swings = [null, null]; shotTrails = new Map(); trails = [[], []]; walked = [0, 0];
  hurt = [null, null]; landed = [0, 0]; kicked = [0, 0]; boosted = [0, 0]; shown = [1, 1];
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

// A city of light beyond the arena walls, so turning round always looks different. The same city every time.
let seed = 7;
const next = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const TOWERS = Array.from({ length: 34 }, (_, n) => {
  const around = n / 34 * TAU + next() * 0.1, far = 1300 + next() * 1300;
  return { x: 450 + Math.cos(around) * far, y: 300 + Math.sin(around) * far, wide: 50 + next() * 110, tall: 150 + next() * 520, floors: 2 + Math.floor(next() * 5) };
}).sort((a, b) => Math.hypot(b.x - 450, b.y - 300) - Math.hypot(a.x - 450, a.y - 300));
const STARS = Array.from({ length: 70 }, () => ({ around: next() * TAU, up: 0.06 + next() * 0.7, size: 0.8 + next() * 1.4 }));

function sky(g, c, light) {
  const { box } = c, fade = g.createLinearGradient(0, box.top, 0, c.cy);
  fade.addColorStop(0, '#02030a'); fade.addColorStop(0.6, blend('#040816', light, 0.08)); fade.addColorStop(1, blend('#0a1630', light, 0.38));
  g.fillStyle = fade; g.fillRect(box.left, box.top, box.width, box.height);
  g.fillStyle = '#cfe6ff';
  for (const s of STARS) {
    const off = Math.atan2(Math.sin(s.around - c.angle), Math.cos(s.around - c.angle));
    if (Math.abs(off) > 1.2) continue;
    g.globalAlpha = 0.3 + 0.5 * (s.size - 0.8);
    g.fillRect(c.cx + c.focal * Math.tan(off), c.cy - c.focal * Math.tan(s.up) / Math.cos(off), s.size, s.size);
  }
  g.globalAlpha = 1;
  for (const t of TOWERS) {
    const p = point(c, t.x, t.y, 0);
    if (!p) continue;
    const scale = c.focal / p[2], w = t.wide * scale, top = c.cy - (t.tall - c.eye) * scale, color = armies[t.x < 450 ? 0 : 1];
    g.fillStyle = blend('#040712', color, 0.07); g.fillRect(p[0] - w / 2, top, w, p[1] - top);
    g.strokeStyle = color; g.globalAlpha = 0.5; g.lineWidth = 1; g.strokeRect(p[0] - w / 2, top, w, p[1] - top);
    g.globalAlpha = 0.22; g.beginPath();
    for (let n = 1; n <= t.floors; n++) { const y = top + (p[1] - top) * n / (t.floors + 1) * 0.8; g.moveTo(p[0] - w / 2, y); g.lineTo(p[0] + w / 2, y); }
    g.stroke(); g.globalAlpha = 1;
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
  const twin = f.look === 'twinsaber', armed = twin || f.look === 'saber';
  const pad = disc3(c, x, y, 0.5, 20);
  if (pad) { g.fillStyle = blend('#060b18', color, 0.14); g.fill(pad); tube(g, ring3(c, x, y, 0.5, 20), color, clamp(1.4 * scale, 1, 3.5), 0.85); }
  glow(g, sx, sy, clamp(40 * scale, 0, 150), color, 0.22);
  if (f.slowed) glow(g, sx, sy - tall / 2, tall, ICE, 0.8);

  // The pictures are drawn from the side, so we show which way it faces across our view and squash it a little when it turns towards us.
  const across = -Math.cos(f.angle) * c.sin + Math.sin(f.angle) * c.cos, facingLeft = across < 0, way = facingLeft ? -1 : 1;
  const img = picture(state, f.name, n, !armed), lift = (moving ? Math.abs(Math.sin(walked[n])) * 4 : 1.5 + 1.5 * Math.sin(now / 300 + n * 2)) * scale;
  const since = hurt[n] ? now - hurt[n].at : 1e9, swing = swings[n] && now - swings[n].start < 260 ? swings[n] : null;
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
    stand(g, since < 90 ? white(img) : img, 0, 0, tall, facingLeft);
  } else { // not drawn yet: show its letter
    g.fillStyle = blend('#060b18', color, 0.25); g.beginPath(); g.arc(0, -tall * 0.55, tall * 0.34, 0, TAU); g.fill();
    g.lineWidth = clamp(2 * scale, 1, 6); g.strokeStyle = color; g.stroke();
    text(g, f.letter, 0, -tall * 0.53, tall * 0.4, WHITE, 'center', 700);
  }
  g.restore();

  if (armed && starting <= 1.5) {
    const width = clamp(3.2 * scale, 1.5, 22);
    if (swing) { // the blade sweeps round at chest height, leaving light hanging in the air
      const age = Math.min(1, (now - swing.start) / 200), turn = swing.back ? -1 : 1, from = swing.angle - turn * swing.arc / 2;
      const at = swing.angle + turn * (age * age * (3 - 2 * age) - 0.5) * swing.arc, fade = 1 - Math.max(0, (now - swing.start - 200) / 60);
      const fan = shape(c, [[x, y, CHEST + 6], ...Array.from({ length: 9 }, (_, k) => { const a = from + (at - from) * k / 8; return [x + Math.cos(a) * swing.range, y + Math.sin(a) * swing.range, CHEST + 6]; })]);
      if (fan) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.3 * fade; g.fillStyle = color; g.fill(fan); g.restore(); }
      const edge = new Path2D(); line3(edge, c, [x + Math.cos(at) * 12, y + Math.sin(at) * 12, CHEST + 6], [x + Math.cos(at) * swing.range, y + Math.sin(at) * swing.range, CHEST + 6]);
      if (twin) line3(edge, c, [x - Math.cos(at) * 6, y - Math.sin(at) * 6, CHEST + 6], [x - Math.cos(at) * 40, y - Math.sin(at) * 40, CHEST + 6]);
      tube(g, edge, color, width * 1.3, fade);
    } else {
      const hx = sx + way * 18 * scale, hy = sy - lift - 27 * scale, lean = (way > 0 ? -1.18 : Math.PI + 1.18) + 0.06 * Math.sin(now / 260 + n);
      const blade = lines([hx, hy], [hx + Math.cos(lean) * (twin ? 26 : 35) * scale, hy + Math.sin(lean) * (twin ? 26 : 35) * scale]);
      if (twin) { blade.moveTo(hx, hy); blade.lineTo(hx - Math.cos(lean) * 23 * scale, hy - Math.sin(lean) * 23 * scale); }
      tube(g, blade, color, width);
    }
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
  const army = armies[s.owner] ?? DANGER, [main, second] = lookOf(s.look, army), cos = Math.cos(s.angle), sin = Math.sin(s.angle);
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
  glow(g, sx, sy, r * 2 + clamp(20 * scale, 4, 90), main, 0.4);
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
  const near = 1 - m.left / 1.1, turn = now / 300, floor = disc3(c, m.x, m.y, 0.6, m.r), beam = new Path2D();
  if (floor) { g.fillStyle = `rgba(255,40,70,${0.16 + near * 0.3})`; g.fill(floor); }
  for (let n = 0; n < 4; n++) tube(g, ring3(c, m.x, m.y, 0.6, m.r, turn + n * TAU / 4, turn + n * TAU / 4 + 1.1), DANGER, 3);
  tube(g, ring3(c, m.x, m.y, 0.6, m.r * (1 - near)), WHITE, 2, 0.9);
  line3(beam, c, [m.x, m.y, 0], [m.x, m.y, 900]);
  tube(g, beam, DANGER, 1.4, 0.25 + near * 0.6);
}

function mark(g, c, e, now) {
  const age = Math.max(0, (now - e.start) / e.life), left = 1 - age, p = point(c, e.x, e.y, e.kind === 'boom' || e.kind === 'knockout' ? 0 : CHEST);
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

function weapon(g, c, f, i, now) {
  const { box } = c, color = armies[i], [main, second] = lookOf(f.look, color), bottom = box.top + box.height, unit = box.height / 620;
  const kick = clamp(1 - (now - kicked[i]) / 200, 0, 1), sway = calm.matches ? 0 : Math.sin(walked[i]) * 5 * unit, hum = calm.matches ? 1 : 0.94 + Math.random() * 0.12;
  g.save();
  g.lineCap = g.lineJoin = 'round';
  if (f.kind === 'swing') {
    const twin = f.look === 'twinsaber', swing = swings[i] && now - swings[i].start < 260 ? swings[i] : null;
    const hilt = (x, y, angle) => { // the handle, with the blade's light spilling over it
      const grip = lines([x - Math.cos(angle) * 34 * unit, y - Math.sin(angle) * 34 * unit], [x, y]);
      g.strokeStyle = '#1a2540'; g.lineWidth = 15 * unit; g.stroke(grip); g.strokeStyle = blend('#8fa3c4', color, 0.3); g.lineWidth = 2 * unit; g.stroke(grip);
    };
    if (swing) { // the blade crosses the whole view, leaving light behind it
      const age = Math.min(1, (now - swing.start) / 200), turn = swing.back ? -1 : 1, ease = age * age * (3 - 2 * age), fade = 1 - Math.max(0, (now - swing.start - 200) / 60);
      const px = c.cx + turn * box.width * 0.06, py = bottom + 60 * unit, long = box.height * 0.74, at = -Math.PI / 2 + turn * (ease - 0.5) * 2.1;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let n = 1; n < 10; n++) {
        const back = at - turn * n * 0.11;
        if (Math.abs(back + Math.PI / 2) > 1.05) break;
        g.globalAlpha = 0.3 * (1 - n / 10) * fade; g.fillStyle = color;
        g.beginPath(); g.moveTo(px, py); g.arc(px, py, long, back - 0.12, back + 0.02); g.closePath(); g.fill();
      }
      g.restore();
      tube(g, lines([px, py], [px + Math.cos(at) * long, py + Math.sin(at) * long]), color, 11 * unit * hum, fade);
    } else {
      const x = box.left + box.width * 0.73 + sway, y = bottom - 46 * unit + Math.abs(sway) * 0.6, lean = -1.86 + (calm.matches ? 0 : 0.03 * Math.sin(now / 260)), long = box.height * 0.5;
      tube(g, lines([x, y], [x + Math.cos(lean) * long, y + Math.sin(lean) * long]), color, 10 * unit * hum);
      if (twin) tube(g, lines([x - Math.cos(lean) * 34 * unit, y - Math.sin(lean) * 34 * unit], [x - Math.cos(lean) * 200 * unit, y - Math.sin(lean) * 200 * unit]), color, 10 * unit * hum);
      hilt(x, y, lean);
    }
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
  g.restore();
}

// ---- One fighter's view ----

function view(g, state, fight, before, t, now, i, angle, box) {
  const f = fight.fighters[i], places = fight.fighters.map((p, n) => [mix(before.fighters[n].x, p.x, t), mix(before.fighters[n].y, p.y, t)]);
  const danger = fight.suddenDeath, icy = fight.twist === 'Ice', light = danger ? DANGER : icy ? ICE : armies[state.isDay ? 0 : 1];
  const since = hurt[i] ? now - hurt[i].at : 1e9, shake = calm.matches || since > 300 ? 0 : (1 - since / 300) * (4 + hurt[i].amount * 2);
  const fallen = f.health <= 0 ? clamp((now - overSince) / 700, 0, 1) : 0, bob = calm.matches ? 0 : Math.sin(walked[i] * 2) * 1.6;
  const c = camera(...places[i], angle, box, EYE - fallen * fallen * 30, rand(-shake, shake), bob + rand(-shake, shake));
  g.save();
  g.beginPath(); g.rect(box.left, box.top, box.width, box.height); g.clip();
  g.lineJoin = g.lineCap = 'round';
  sky(g, c, light);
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
  if (f.health > 0 && fight.countdown <= 1.5) weapon(g, c, f, i, now);
  if (f.shielded) { g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = '#ffd34d'; g.globalAlpha = 0.5; g.lineWidth = 26; g.strokeRect(box.left, box.top, box.width, box.height); g.restore(); }
  if (f.slowed) { g.fillStyle = 'rgba(120,220,255,.16)'; g.fillRect(box.left, box.top, box.width, box.height); }
  if (now - boosted[i] < 220 && !calm.matches) { // streaks of speed
    const part = 1 - (now - boosted[i]) / 220, rush = new Path2D();
    for (let n = 0; n < 18; n++) { const a = n / 18 * TAU + i, near = box.width * (0.24 + 0.1 * ((n * 7) % 5) / 5), reach = box.width * 0.75; rush.moveTo(c.cx + Math.cos(a) * near, c.cy + Math.sin(a) * near); rush.lineTo(c.cx + Math.cos(a) * reach, c.cy + Math.sin(a) * reach); }
    tube(g, rush, armies[i], 2, part * 0.6);
  }
  g.restore();
  return places;
}

/** Everything written over the view: health, the crosshair, the radar and warnings. */
function hud(g, state, fight, places, i, angle, box, now, dt, note) {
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
  if (f.health > 0 && fight.meteors.some(m => Math.hypot(m.x - places[i][0], m.y - places[i][1]) < m.r)) text(g, 'MOVE!', cx, cy + 62, 30, DANGER, 'center', 700);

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
  for (const m of fight.meteors) { g.beginPath(); g.arc(m.x, m.y, m.r, 0, TAU); g.fill(); }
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
 */
export function drawFirst(g, state, fight, before, t, now, { seats, look, hints, note }) {
  const dt = Math.min(0.1, (now - lastDraw) / 1000);
  lastDraw = now;
  if (!fight.over) overSince = now;
  armies = state.armies.map(a => hex(a.color));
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
  eyes.forEach((i, n) => hud(g, state, fight, places[n], i, angles[n], boxes[n], now, dt, fight.countdown <= 0 && !fight.over && seats.includes(i) ? note : null));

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
