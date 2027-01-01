// Draws the battles in the arena.
// The server decides what happens. Everything here (lasers, trails, sparks, shaking) is only for show.
import { INK, text, circle, healthColor, picture, stand } from './draw.js';
import { calm, hex, blend, glow, tube, lines, ring, polygon, racers, bloom } from './neon.js';

const WIDTH = 900, HEIGHT = 600, TAU = Math.PI * 2, CELL = 50, WHITE = '#ffffff', DANGER = '#ff3b52', ICE = '#9beeff';
export const BOLT = '#8fc2ff', HEAL = '#5dffb0', GRIP = '#ff2d46';
// Fighters are drawn at this size. 1 fills a lot of the arena; smaller leaves more room to dodge.
const SMALL = 0.64;
// The fighting area is 900 x 600, shrunk slightly and moved down to leave room for the health bars.
const FIELD = 555 / 600, FIELD_LEFT = (900 - 900 * FIELD) / 2, FIELD_TOP = 60;
/** Turns a spot on the screen into a spot in the arena, for aiming with the mouse. */
export const toArena = (x, y) => [(x - FIELD_LEFT) / FIELD, (y - FIELD_TOP) / FIELD];
const mix = (a, b, t) => a + (b - a) * t;
const rand = (low, high) => low + Math.random() * (high - low);
const pick = list => list[Math.floor(Math.random() * list.length)];

// Each weapon in pieces.json has a "look". These are its colours: main and second. "army" means the army's own colour.
const LOOKS = {
  saber: ['army', WHITE], twinsaber: ['army', WHITE],
  laser: ['army', WHITE], prism: ['#ff4fd8', '#5df0ff'], lance: ['#ffd34d', '#fff6c4'], pulse: ['#ff5f7a', '#ffc2cc'], eyebeam: ['#6bff5a', '#e0ffd0'],
  torpedo: ['#ff2f6e', 'army'], plasma: ['#d95cff', '#ff9df0'], flame: ['#ff7a1f', '#ffd34d'], lightning: ['#7ab8ff', WHITE],
  ice: [ICE, WHITE], vortex: ['#4dffd2', '#c8fff2'], nova: ['#ffb02e', '#ff5a2e'], sonic: ['#a77bff', '#e6d8ff'], disc: ['army', WHITE],
  greatsaber: ['#ffe27a', WHITE], redsaber: ['#ff2d46', '#ffd0d6'], leech: ['#b35cff', '#7dff9a'], blade: ['army', WHITE],
};
// The light swords, and how long each one is when it is held ready.
export const SABERS = { saber: 54, twinsaber: 40, greatsaber: 66, redsaber: 66 };
const PRISM = ['#ff4a5f', '#ffb02e', '#fff35c', '#5dff8f', '#4db8ff', '#c46bff'];
export const lookOf = (name, army) => (LOOKS[name] ?? LOOKS.plasma).map(c => c === 'army' ? army : c);

export const TWISTS = {
  Turbo: 'Overdrive! Everything is faster',
  Meteors: 'Orbital strike! Get out of the red circles',
  Ice: 'Zero grip! You will slide',
  Triple: 'Triple shot! Three for the price of one',
  Bouncy: 'Ricochet! Shots bounce off everything',
  WildRocks: 'Runaway blocks! Mind your head',
  LightWalls: 'Light walls! Keep off the other trail',
};

// ---- Sparks, trails and shaking ----

let sparks = [], effects = [], cubes = [], shake = 0, flash = [0, 0], walked = [0, 0], swings = [null, null], trails = [[], []], shotTrails = new Map(), shown = [1, 1], armies = [WHITE, WHITE], blades = [WHITE, WHITE];

export function resetFight() {
  sparks = []; effects = []; cubes = []; shake = 0; flash = [0, 0]; walked = [0, 0]; swings = [null, null]; trails = [[], []]; shotTrails = new Map(); shown = [1, 1];
}

/** Throws out sparks. "toward" and "spread" send them in one direction instead of all round. */
function burst(x, y, colors, count, { speed = 180, life = 500, size = 3, fall = 0, toward = 0, spread = TAU } = {}) {
  for (let i = 0; i < count && sparks.length < 600; i++) {
    const angle = toward + rand(-spread / 2, spread / 2), v = rand(0.2, 1) * speed;
    sparks.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, fall, size: rand(0.5, 1) * size, life: rand(0.5, 1) * life, color: pick(colors), start: performance.now() });
  }
}

/** A jagged line between two points. It comes out different every time it is drawn, which is what makes lightning flicker. */
export function zigzag(ax, ay, bx, by, wobble, steps = 9) {
  const dx = bx - ax, dy = by - ay, long = Math.hypot(dx, dy) || 1, points = [[ax, ay]];
  for (let n = 1; n < steps; n++) { const off = calm.matches ? 0 : rand(-wobble, wobble); points.push([ax + dx * n / steps - dy / long * off, ay + dy * n / steps + dx / long * off]); }
  points.push([bx, by]);
  return lines(...points);
}

function drawSparks(g, now) {
  sparks = sparks.filter(s => now - s.start < s.life);
  g.save();
  g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (const s of sparks) { // each spark is a short streak along the way it is going
    const age = Math.max(0, (now - s.start) / 1000), left = 1 - age * 1000 / s.life, drag = Math.exp(-3 * age), far = (1 - drag) / 3;
    const x = s.x + s.vx * far, y = s.y + s.vy * far + s.fall * age * age;
    g.globalAlpha = Math.max(0, Math.min(1, left * 1.6));
    g.strokeStyle = s.color; g.lineWidth = s.size * (0.4 + left * 0.6);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x - s.vx * drag * 0.045 - 0.1, y - (s.vy * drag + 2 * s.fall * age) * 0.045); g.stroke();
  }
  g.restore();
}

/** Called once for every update from the server: turns events into light. */
export function fightEvents(frame, before, state) {
  const now = performance.now();
  armies = state.armies.map(a => hex(a.color));
  for (const e of frame.events) {
    const f = frame.fighters[e.who], foe = frame.fighters[1 - e.who], look = lookOf(f?.look, armies[e.who]);
    if (e.kind === 'hit') {
      const from = Math.atan2(e.y - foe.y, e.x - foe.x), hot = [...lookOf(foe.look, armies[1 - e.who]), WHITE];
      burst(e.x, e.y, hot, 26, { speed: 620, life: 550, toward: from, spread: 1.5, size: 3.5 });
      burst(e.x, e.y, hot, 16, { speed: 300 });
      flash[e.who] = now;
      shake = Math.max(shake, 4 + e.amount * 1.5);
      effects.push({ ...e, color: hot[0], start: now, life: 800 });
    } else if (e.kind === 'boom') {
      burst(e.x, e.y, [DANGER, '#ff9d5c', WHITE], 46, { speed: 520, life: 750, size: 4 });
      shake = Math.max(shake, 10);
      effects.push({ ...e, start: now, life: 480 });
    } else if (e.kind === 'swing') {
      swings[e.who] = { ...e, start: now, back: !swings[e.who]?.back };
    } else if (e.kind === 'shot') {
      const x = e.x + Math.cos(e.angle) * 32, y = e.y + Math.sin(e.angle) * 32;
      burst(x, y, [...look, WHITE], 10, { speed: 380, life: 260, toward: e.angle, spread: 1.1 });
      effects.push({ ...e, x, y, color: look[0], start: now, life: 170 });
      if (f?.look === 'torpedo') shake = Math.max(shake, 3);
    } else if (e.kind === 'wave') {
      burst(e.x, e.y, look, 50, { speed: 560, life: 600, size: 4 });
      shake = Math.max(shake, 7);
    } else if (e.kind === 'dash') burst(e.x, e.y, look, 16, { speed: 260 });
    else if (e.kind === 'boost') { // a kick of light out of the back
      burst(e.x, e.y + 14, [armies[e.who], WHITE], 18, { speed: 420, life: 320, toward: e.angle + Math.PI, spread: 1.1 });
      effects.push({ ...e, kind: 'ping', color: armies[e.who], start: now, life: 240 });
    } else if (e.kind === 'deflect') { // a light sword knocks a bolt back
      burst(e.x, e.y, [armies[e.who], WHITE], 30, { speed: 520, life: 420, size: 3.5 });
      effects.push({ ...e, kind: 'ping', color: WHITE, start: now, life: 300 });
      shake = Math.max(shake, 5);
    } else if (e.kind === 'zap') { // burned by a light wall
      burst(e.x, e.y, [armies[1 - e.who], WHITE], 34, { speed: 460, life: 520, size: 3.5 });
      shake = Math.max(shake, 6);
    } else if (e.kind === 'clash') { // two light swords meet
      burst(e.x, e.y, [WHITE, '#fff3b0', ...armies], 70, { speed: 760, life: 520, size: 4 });
      effects.push({ ...e, start: now, life: 340 });
      shake = Math.max(shake, 13);
    } else if (e.kind === 'blink') { // gone from one place, there in another
      for (const [x, y] of [[e.x, e.y], [e.toX, e.toY]]) burst(x, y, [armies[e.who], WHITE], 26, { speed: 360, life: 420 });
      effects.push({ ...e, color: armies[e.who], start: now, life: 320 });
    } else if (e.kind === 'bolt') { // lightning from the hands
      burst(e.toX, e.toY, [BOLT, WHITE], e.amount ? 40 : 14, { speed: 520, life: 420, size: 3.5 });
      effects.push({ ...e, start: now, life: 280 });
      shake = Math.max(shake, e.amount ? 9 : 3);
    } else if (e.kind === 'push') {
      burst(e.x, e.y, [armies[e.who], WHITE], 60, { speed: 900, life: 380, size: 4 });
      effects.push({ ...e, color: armies[e.who], start: now, life: 420 });
      shake = Math.max(shake, 10);
    } else if (e.kind === 'pull') effects.push({ ...e, color: e.amount ? GRIP : '#6d7f9c', start: now, life: e.amount ? 520 : 200 });
    else if (e.kind === 'throw') burst(e.x, e.y, [look[0], WHITE], 14, { speed: 380, life: 260, toward: e.angle, spread: 1 });
    else if (e.kind === 'catch') effects.push({ ...e, kind: 'ping', color: WHITE, start: now, life: 200 });
    else if (e.kind === 'bubble') effects.push({ ...e, kind: 'ping', color: '#ffd34d', start: now, life: 400 });
    else if (e.kind === 'heal') {
      burst(e.x, e.y, [HEAL, WHITE], 36, { speed: 150, life: 900, fall: -90 });
      effects.push({ ...e, start: now, life: 900 });
    } else if (e.kind === 'strike') { // lightning from the sky
      burst(e.x, e.y, [BOLT, WHITE, armies[e.who]], 40, { speed: 480, life: 600, size: 3.5 });
      effects.push({ ...e, start: now, life: 420 });
      shake = Math.max(shake, 8);
    } else if (e.kind === 'freeze') {
      if (e.amount) burst(e.x, e.y, [ICE, WHITE], 40, { speed: 300, life: 700 });
      effects.push({ ...e, kind: 'ping', color: e.amount ? ICE : '#6d7f9c', start: now, life: 420 });
    } else if (e.kind === 'slam') { // thrown into a wall
      burst(e.x, e.y, [WHITE, armies[e.who]], 40, { speed: 520, life: 420, size: 4 });
      effects.push({ ...e, kind: 'ping', color: WHITE, start: now, life: 300 });
      shake = Math.max(shake, 14);
    }
    else if (e.kind === 'bounce' || e.kind === 'fizzle') {
      burst(e.x, e.y, [WHITE, ...armies], 12, { speed: 300, life: 380 });
      effects.push({ ...e, kind: 'ping', color: WHITE, start: now, life: 220 });
    }
  }
  if (frame.over && before && !before.over)
    frame.fighters.forEach((f, i) => { if (f.health <= 0) dissolve(f, i, state, now); });
  const flying = new Set();
  for (const s of frame.shots ?? []) { // remember where each shot has been, for its tail
    flying.add(s.id);
    const tail = shotTrails.get(s.id) ?? shotTrails.set(s.id, []).get(s.id);
    tail.push([s.x, s.y]);
    if (tail.length > 9) tail.shift();
    const look = lookOf(s.look, armies[s.owner]), count = { flame: 4, torpedo: 2, plasma: 2, ice: 2, vortex: 1, prism: 1 }[s.look] ?? 0;
    if (count) burst(s.x, s.y, s.look === 'prism' ? PRISM : look, count, { speed: s.look === 'flame' ? 110 : 60, life: 420, size: Math.min(7, s.size * 0.5) });
  }
  for (const id of shotTrails.keys()) if (!flying.has(id)) shotTrails.delete(id);
}

/** The loser breaks up into glowing cubes, taken from the colours of its own picture. */
function dissolve(f, side, state, now) {
  const img = picture(state, f.name, side), army = armies[side], small = document.createElement('canvas'), n = 24, size = 102 * SMALL / (1 - 2 * (img?.edge ?? 0));
  small.width = small.height = n;
  const s = small.getContext('2d', { willReadFrequently: true });
  if (img) s.drawImage(img, 0, 0, n, n); else { s.fillStyle = army; s.fillRect(6, 4, 12, 18); }
  const dots = s.getImageData(0, 0, n, n).data;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const at = (y * n + x) * 4;
      if (dots[at + 3] < 90) continue;
      const own = '#' + [0, 1, 2].map(i => dots[at + i].toString(16).padStart(2, '0')).join(''), gx = (side ? n - 1 - x : x) - n / 2 + 0.5, gy = y - n / 2 + 0.5;
      const angle = Math.atan2(gy, gx) + rand(-0.5, 0.5), v = rand(30, 230);
      cubes.push({ x: f.x + gx * size / n, y: f.y - 17 * SMALL + gy * size / n, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 40, size: size / n, color: blend(own, army, 0.45), wait: 90 + (n - y) * 9 + rand(0, 90), life: rand(900, 1700), start: now });
    }
  burst(f.x, f.y, [army, WHITE], 90, { speed: 760, life: 1100, size: 4 });
  effects.push({ kind: 'knockout', x: f.x, y: f.y, color: army, start: now, life: 900 });
  shake = 18;
}

function drawCubes(g, now) {
  cubes = cubes.filter(c => now - c.start < c.wait + c.life);
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const c of cubes) {
    const age = Math.max(0, now - c.start - c.wait) / 1000, left = 1 - age * 1000 / c.life, far = (1 - Math.exp(-2 * age)) / 2, size = c.size * (0.35 + left * 0.65);
    const x = c.x + c.vx * far, y = c.y + c.vy * far - 60 * age * age;
    g.globalAlpha = Math.max(0, Math.min(1, left * 1.5));
    g.fillStyle = c.color; g.fillRect(x - size / 2, y - size / 2, size, size);
    g.strokeStyle = blend(c.color, WHITE, 0.5); g.lineWidth = 0.6; g.strokeRect(x - size / 2, y - size / 2, size, size);
  }
  g.restore();
}

// ---- The arena ----

// The floor is painted once for each kind of battle and then reused.
const floors = new Map();
function floor(light, icy, detail) {
  const key = `${light}${icy}${detail}`;
  if (floors.has(key)) return floors.get(key);
  if (floors.size > 5) floors.clear();
  const image = document.createElement('canvas'), g = image.getContext('2d');
  image.width = WIDTH * detail; image.height = HEIGHT * detail;
  g.scale(detail, detail);
  const base = g.createRadialGradient(450, 300, 40, 450, 300, 560);
  base.addColorStop(0, blend(icy ? '#12324a' : '#0d1a30', light, 0.1)); base.addColorStop(1, icy ? '#06101f' : '#03050c');
  g.fillStyle = base; g.fillRect(0, 0, WIDTH, HEIGHT);
  let seed = 11;
  const next = () => (seed = seed * 16807 % 2147483647) / 2147483647; // the same "random" floor every time
  for (let y = 0; y < HEIGHT; y += CELL) for (let x = 0; x < WIDTH; x += CELL) if (next() < 0.16) { g.globalAlpha = next() * 0.12; g.fillStyle = light; g.fillRect(x, y, CELL, CELL); }
  if (icy) { // slippery glass
    g.globalAlpha = 0.07; g.fillStyle = ICE;
    for (let i = 0; i < 9; i++) { const x = next() * 1100 - 100, w = 20 + next() * 80; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w - 260, HEIGHT); g.lineTo(x - 260, HEIGHT); g.fill(); }
  }
  for (const [step, alpha, width] of [[CELL / 2, 0.07, 1], [CELL, 0.32, 1.2]]) {
    g.globalAlpha = alpha; g.strokeStyle = light; g.lineWidth = width; g.beginPath();
    for (let x = step; x < WIDTH; x += step) { g.moveTo(x, 0); g.lineTo(x, HEIGHT); }
    for (let y = step; y < HEIGHT; y += step) { g.moveTo(0, y); g.lineTo(WIDTH, y); }
    g.stroke();
  }
  g.globalAlpha = 1; g.lineCap = 'round';
  for (const [r, w, a] of [[150, 2, 0.5], [138, 1, 0.35], [62, 1.5, 0.4]]) tube(g, ring(450, 300, r), light, w, a);
  for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, far = i % 4 ? 156 : 164; tube(g, lines([450 + Math.cos(a) * 152, 300 + Math.sin(a) * 152], [450 + Math.cos(a) * far, 300 + Math.sin(a) * far]), light, 1, 0.5); }
  tube(g, lines([450, 14], [450, 138]), light, 1.5, 0.45); tube(g, lines([450, 462], [450, 586]), light, 1.5, 0.45);
  const shade = g.createRadialGradient(450, 300, 260, 450, 300, 580);
  shade.addColorStop(0, 'rgba(2,4,10,0)'); shade.addColorStop(1, 'rgba(2,4,10,.72)');
  g.fillStyle = shade; g.fillRect(0, 0, WIDTH, HEIGHT);
  floors.set(key, image);
  return image;
}

/** The glowing walls: amber on the Sun side, cyan on the Night side. */
function walls(g, now, danger) {
  const [left, right] = danger ? [DANGER, DANGER] : armies, beat = calm.matches ? 0.9 : 0.85 + 0.15 * Math.sin(now / 300);
  tube(g, lines([446, 6], [24, 6], [6, 24], [6, 576], [24, 594], [446, 594]), left, 3.5, beat);
  tube(g, lines([454, 6], [876, 6], [894, 24], [894, 576], [876, 594], [454, 594]), right, 3.5, beat);
}

/** The obstacles are six-sided pillars of dark glass. */
function pillar(g, x, y, r, turn, color) {
  const tall = r * 0.95, corners = Array.from({ length: 6 }, (_, i) => [x + Math.cos(i / 6 * TAU + turn) * r, y + Math.sin(i / 6 * TAU + turn) * r * 0.78]);
  glow(g, x, y + 4, r * 2.1, color, 0.45);
  corners.forEach(([ax, ay], i) => {
    const [bx, by] = corners[(i + 1) % 6];
    if ((ay + by) / 2 < y) return; // facing away
    const face = lines([ax, ay + 6], [bx, by + 6], [bx, by - tall], [ax, ay - tall]); face.closePath();
    const shine = g.createLinearGradient(0, ay, 0, ay - tall);
    shine.addColorStop(0, blend('#04070f', color, 0.42)); shine.addColorStop(1, blend('#0a1326', color, 0.12));
    g.fillStyle = shine; g.fill(face);
    tube(g, face, color, 1.3, 0.8);
  });
  const top = polygon(x, y - tall, r, 6, turn, 0.78);
  g.fillStyle = blend('#0e1a31', color, 0.2); g.fill(top);
  tube(g, top, color, 2);
  tube(g, polygon(x, y - tall, r * 0.5, 6, turn, 0.78), color, 1.2, 0.7);
}

// ---- Fighters ----

// A white copy of a creature, for the flash when it is hit.
const whites = new Map();
export function white(img) {
  if (whites.has(img)) return whites.get(img);
  const copy = document.createElement('canvas');
  copy.width = img.naturalWidth || img.width; copy.height = img.naturalHeight || img.height; copy.edge = img.edge;
  const g = copy.getContext('2d');
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = WHITE; g.fillRect(0, 0, copy.width, copy.height);
  whites.set(img, copy);
  return copy;
}

/**
 * The wall of light each fighter leaves behind. Normally it is only for show and fades quickly.
 * With the light walls twist the server sends the real walls: they last longer, stand taller and burn the other fighter.
 */
function lightTrail(g, i, now, real) {
  const color = armies[i], foot = 32 * SMALL;
  trails[i] = trails[i].filter(p => now - p.t < 750);
  const trail = real ? real.map(([x, y, age]) => ({ x, y: y + foot, left: Math.min(1, (1 - age / 2.4) * 2.5), live: age > 0.3 }))
    : trails[i].map(p => ({ x: p.x, y: p.y, left: 1 - (now - p.t) / 750, live: false }));
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let n = 1; n < trail.length; n++) {
    const a = trail[n - 1], b = trail[n], left = Math.max(0, b.left), tall = real ? 8 + 18 * left : 14 * left;
    if (Math.hypot(a.x - b.x, a.y - b.y) > 60) continue;
    g.globalAlpha = (real ? (b.live ? 0.55 : 0.2) : 0.3) * left; g.fillStyle = color;
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(b.x, b.y - tall); g.lineTo(a.x, a.y - tall); g.fill();
    g.globalAlpha = (real && !b.live ? 0.4 : 0.95) * left; g.strokeStyle = blend(color, WHITE, real ? 0.6 : 0.35); g.lineWidth = real ? 2.6 : 2;
    g.beginPath(); g.moveTo(a.x, a.y - tall); g.lineTo(b.x, b.y - tall); g.stroke();
    if (real && b.live) { g.globalAlpha = 0.8 * left; g.lineWidth = 1.5; g.strokeStyle = color; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
  }
  g.restore();
}

/** A light sword from a hand, pointing along an angle. */
function blade(g, x, y, angle, length, color, alpha = 1) {
  const hum = calm.matches ? 1 : 0.92 + Math.random() * 0.16, path = lines([x, y], [x + Math.cos(angle) * length, y + Math.sin(angle) * length]);
  g.lineCap = 'round';
  tube(g, path, color, 6 * hum, alpha);
}

const shrink = (g, x, y) => { g.translate(x, y); g.scale(SMALL, SMALL); g.translate(-x, -y); };

function fighter(g, state, f, i, x, y, now, moving, starting, onTop) {
  g.save();
  shrink(g, x, y);
  const color = armies[i], across = Math.cos(f.angle), facingLeft = Math.abs(across) < 0.1 ? i === 1 : across < 0, way = facingLeft ? -1 : 1;
  const step = Math.abs(Math.sin(walked[i])), kick = f.ready < 0.25 ? 1 - f.ready * 4 : 0, size = 102, foot = y + 32, twin = f.look === 'twinsaber';
  // A light sword is drawn here, so that it can swing. While it has been thrown, the hand is empty.
  const sword = f.look in SABERS, armed = sword && !f.disarmed, edge = blades[i];

  // The pad under the fighter, with an arrow showing which way the next attack will go.
  glow(g, x, foot - 2, 62, color, 0.3);
  const under = new Path2D(); under.ellipse(x, foot - 2, 31, 12, 0, 0, TAU);
  tube(g, under, color, 2.2);
  if (f.slowed) { glow(g, x, y, 70, ICE, 0.9); tube(g, polygon(x, y, 40, 6, now / 500), ICE, 1.5, 0.8); }

  const swing = armed && swings[i] && now - swings[i].start < 260 ? swings[i] : null, img = picture(state, f.name, i, !sword);
  const px = x + Math.cos(f.angle) * kick * 9, py = foot + Math.sin(f.angle) * kick * 6 - (moving ? step * 7 : 2 + 2 * Math.sin(now / 300 + i * 2));
  const hand = [px + way * 29, py - 42];
  const swords = () => {
    if (!armed) return;
    if (!swing) {
      const idle = way > 0 ? -1.18 : Math.PI + 1.18, sway = 0.06 * Math.sin(now / 260 + i);
      blade(g, ...hand, idle + sway, SABERS[f.look], edge);
      if (twin) blade(g, ...hand, idle + sway + Math.PI, 36, edge);
      return;
    }
    const reach = swing.range / SMALL; // how far the sword really reaches, whatever size the fighter is drawn
    const age = Math.min(1, (now - swing.start) / 200), turn = swing.back ? -1 : 1, at = swing.angle + turn * (age * age * (3 - 2 * age) - 0.5) * swing.arc, fade = 1 - Math.max(0, (now - swing.start - 200) / 60);
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let n = 0; n < 12; n++) { // the light left hanging in the air
      const back = at - turn * n * 0.13;
      if (Math.abs(back - swing.angle) > swing.arc / 2) break;
      g.globalAlpha = 0.34 * (1 - n / 12) * fade; g.fillStyle = edge;
      g.beginPath(); g.arc(x, y - 10, reach + 10, back - 0.14, back + 0.02); g.arc(x, y - 10, 24, back + 0.02, back - 0.14, true); g.fill();
    }
    g.restore();
    blade(g, x + Math.cos(at) * 18, y - 10 + Math.sin(at) * 18, at, reach - 6, edge, fade);
    if (twin) blade(g, x - Math.cos(at) * 6, y - 10 - Math.sin(at) * 6, at + Math.PI, 44, edge, fade);
  };

  g.save();
  if (starting > 0) { // built up from the feet by a line of light
    const built = Math.max(0, Math.min(1, (3 - starting) / 1.5)), top = foot + 8 - built * 142;
    if (built < 1) { tube(g, lines([x - 40, top], [x + 40, top]), WHITE, 2.5); glow(g, x, top, 60, color, 0.9); }
    g.beginPath(); g.rect(x - 90, top, 180, 220); g.clip();
  }
  g.translate(px, py);
  g.rotate((moving ? way * 0.1 : 0) + (f.dashing ? 0.3 * way : 0));
  const breathe = moving ? (0.5 - step) * 0.08 : 0.02 * Math.sin(now / 260 + i * 2);
  g.scale(1 + breathe, 1 - breathe);
  if (img) {
    if (now - flash[i] < 260 && !calm.matches) { // red and blue ghosts for a moment after a hit
      const far = 7 * (1 - (now - flash[i]) / 260);
      g.globalAlpha = 0.45; stand(g, img, -far, 0, size, facingLeft); stand(g, img, far, 0, size, facingLeft); g.globalAlpha = 1;
    }
    if (f.ghost) g.globalAlpha = 0.4; // just teleported: not quite solid yet
    stand(g, now - flash[i] < 90 ? white(img) : img, 0, 0, size, facingLeft);
    g.globalAlpha = 1;
  } else { // not drawn yet: show its letter
    const badge = polygon(0, -36, 30, i ? 6 : 24);
    g.fillStyle = blend('#060b18', color, 0.25); g.fill(badge); tube(g, badge, color, 2.5);
    text(g, f.letter, 0, -34, 34, WHITE, 'center', 700);
  }
  g.restore();
  if (swing) onTop.push(() => { g.save(); shrink(g, x, y); swords(); g.restore(); }); else if (starting <= 1.5) swords();

  if (f.shielded) { // a shell of light
    glow(g, x, y, 95, '#ffd34d', 0.6);
    for (let n = 0; n < 3; n++) tube(g, polygon(x, y - 2, 47 - n * 5, 6, now / 400 * (n % 2 ? -1 : 1)), n ? '#ffd34d' : WHITE, 2, 0.8);
  }
  if (f.frozen) { // held fast in a cage of light
    glow(g, x, y - 6, 90, ICE, 0.7);
    for (const turn of [0, Math.PI / 6]) tube(g, polygon(x, y - 8, 50, 6, turn), turn ? WHITE : ICE, 1.8, 0.9);
  }
  if (starting <= 0) {
    const ready = f.ready >= 1, cos = Math.cos(f.angle), sin = Math.sin(f.angle), at = (far, off) => [x + cos * far - sin * off, y + sin * far + cos * off];
    tube(g, lines(at(52, -8), at(62, 0), at(52, 8)), ready ? WHITE : color, 2.5, ready ? 1 : 0.35);
  }
  if (f.boosting && !calm.matches) for (let n = 1; n < 4; n++) glow(g, x - Math.cos(f.angle) * n * 26, y - Math.sin(f.angle) * n * 26, 60 - n * 10, color, 0.5 - n * 0.1);
  g.restore();
}

// ---- Weapons ----

function drawShot(g, s, x, y, now) {
  const army = armies[s.owner] ?? DANGER, [main, second] = s.look === 'blade' ? [blades[s.owner], WHITE] : lookOf(s.look, army), r = s.size, turn = now / 90;
  const tail = shotTrails.get(s.id) ?? [];
  g.save();
  g.lineCap = g.lineJoin = 'round';
  if (tail.length > 1 && s.look !== 'flame') { // where it has just been
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = main;
    for (let n = 1; n < tail.length; n++) {
      g.globalAlpha = n / tail.length * 0.4; g.lineWidth = Math.max(2, r * 1.1) * n / tail.length;
      g.beginPath(); g.moveTo(...tail[n - 1]); g.lineTo(...(n === tail.length - 1 ? [x, y] : tail[n])); g.stroke();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  glow(g, x, y, r * 2.4 + 22, main, 0.4);
  g.translate(x, y);
  g.rotate(s.angle);
  if (s.look === 'laser') {
    tube(g, lines([-46, 0], [14, 0]), main, 5); glow(g, 14, 0, 18, WHITE, 0.9);
  } else if (s.look === 'disc') { // a spinning ring of light
    g.rotate(-s.angle);
    tube(g, ring(0, 0, r * 1.25), main, 3.2);
    tube(g, ring(0, 0, r * 0.6, turn, turn + 4), WHITE, 1.6);
    glow(g, 0, 0, r * 1.2, WHITE, 0.5);
  } else if (s.look === 'blade') { // a thrown light sword, spinning as it flies
    g.rotate(-s.angle + (calm.matches ? 0.6 : now / 28));
    tube(g, lines([-27, 0], [27, 0]), main, 5.5); glow(g, 0, 0, 34, WHITE, 0.55);
    g.fillStyle = '#1a2540'; g.fillRect(-5, -2.5, 10, 5);
  } else if (s.look === 'leech') { // a hungry beam that twists as it hunts
    const wave = Array.from({ length: 9 }, (_, n) => [14 - n * 9, n ? Math.sin(now / 45 + n * 1.1) * 6 : 0]);
    tube(g, lines(...wave), main, 4); tube(g, lines(...wave.map(([x, y]) => [x, -y])), second, 1.6, 0.8);
    glow(g, 14, 0, 16, second, 0.8);
  } else if (s.look === 'prism') { // a rainbow that runs along the beam
    PRISM.forEach((c, i) => tube(g, lines([-58, (i - 2.5) * 5 + 2 * Math.sin(now / 50 + i)], [-12, (i - 2.5) * 3.4], [14, 0]), c, 2, 0.8));
    glow(g, 14, 0, 14, WHITE, 0.7);
  } else if (s.look === 'eyebeam') {
    for (const side of [-1, 1]) tube(g, lines([-96, side * 5], [16, side * 5]), main, 3);
    glow(g, 16, 0, 18, second, 0.8);
  } else if (s.look === 'pulse') {
    for (const side of [-1, 1]) tube(g, lines([-9, side * 6], [9, side * 6]), main, 5);
  } else if (s.look === 'lance') {
    tube(g, lines([-44, 0], [22, 0]), main, 4);
    const tip = lines([38, 0], [18, -8], [24, 0], [18, 8]); tip.closePath(); g.fillStyle = WHITE; g.fill(tip); tube(g, tip, main, 1.5);
    for (let n = 0; n < 3; n++) { const p = new Path2D(), at = (now / 9 + n * 20) % 60; p.ellipse(18 - at, 0, 3.5, 11 - at * 0.1, 0, 0, TAU); tube(g, p, second, 1.5, 0.8 * (1 - at / 60)); }
  } else if (s.look === 'torpedo') { // a burning star with long, flickering spikes
    glow(g, 0, 0, r * 4, main, 0.45);
    for (let n = 0; n < 8; n++) {
      const a = turn * 0.25 * (n % 2 ? 1 : -1) + n * TAU / 8, far = r * (n % 2 ? 1.7 : 2.7) * rand(0.85, 1.1);
      tube(g, lines([0, 0], [Math.cos(a) * far, Math.sin(a) * far]), n % 2 ? second : main, 2);
    }
    const orbit = new Path2D(); orbit.ellipse(0, 0, r * 1.7, r * 0.6, turn * 0.3, 0, TAU); tube(g, orbit, main, 1.5, 0.8);
    glow(g, 0, 0, r * 0.9, WHITE, 0.8); circle(g, 0, 0, r * 0.38); g.fillStyle = WHITE; g.fill();
  } else if (s.look === 'vortex') {
    for (let n = 0; n < 5; n++) tube(g, ring(0, 0, r * (0.4 + n * 0.3), turn * (1.4 - n * 0.15) + n * 1.4, turn * (1.4 - n * 0.15) + n * 1.4 + 3.4), n % 2 ? second : main, 2.4, 1 - n * 0.13);
  } else if (s.look === 'flame') {
    for (const [part, c] of [[1.5, '#ff3d1f'], [1.1, main], [0.6, second]]) {
      const p = new Path2D(); p.arc(0, 0, r * part, -Math.PI / 2, Math.PI / 2); p.quadraticCurveTo(-r * part, r * part, -r * part * (2.6 + 0.5 * Math.sin(now / 35)), 0); p.quadraticCurveTo(-r * part, -r * part, 0, -r * part);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.75; g.fillStyle = c; g.fill(p);
    }
    g.globalAlpha = 1; glow(g, 0, 0, r * 0.8, WHITE, 0.6);
  } else if (s.look === 'lightning') {
    for (const c of [main, second]) tube(g, lines(...Array.from({ length: 8 }, (_, n) => [22 - n * 11, n ? rand(-11, 11) : 0])), c, 2.4);
    glow(g, 22, 0, 14, WHITE, 0.8);
  } else if (s.look === 'ice') {
    for (let n = 0; n < 3; n++) tube(g, lines([Math.cos(n * TAU / 6 + turn / 3) * r * 1.8, Math.sin(n * TAU / 6 + turn / 3) * r * 1.8], [-Math.cos(n * TAU / 6 + turn / 3) * r * 1.8, -Math.sin(n * TAU / 6 + turn / 3) * r * 1.8]), main, 2.5);
  } else { // plasma: a ball with small lightning crawling over it
    glow(g, 0, 0, r * 2.4, main, 0.5); circle(g, 0, 0, r * 0.9); g.fillStyle = blend(main, WHITE, 0.55); g.fill();
    for (let n = 0; n < 4; n++) { const a = rand(0, TAU); tube(g, lines([Math.cos(a) * r, Math.sin(a) * r], [Math.cos(a + 0.4) * r * 1.7, Math.sin(a + 0.4) * r * 1.7], [Math.cos(a + 0.2) * r * 2.3, Math.sin(a + 0.2) * r * 2.3]), second, 1.5); }
    tube(g, ring(0, 0, r * 1.25), main, 2);
  }
  g.restore();
}

function drawWave(g, w, now) {
  const [main, second] = lookOf(w.look, armies[w.owner]), fade = Math.max(0.12, 1 - w.r / w.max);
  const light = g.createRadialGradient(w.x, w.y, w.r * 0.4, w.x, w.y, Math.max(1, w.r));
  light.addColorStop(0, main + '00'); light.addColorStop(1, main + '66');
  g.save(); g.globalAlpha = fade; g.globalCompositeOperation = 'lighter'; circle(g, w.x, w.y, w.r); g.fillStyle = light; g.fill(); g.restore();
  if (w.look === 'sonic') { // rings of sound, broken into pieces
    for (let n = 0; n < 4; n++) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + n * 0.2 + now / 700; tube(g, ring(w.x, w.y, w.r - n * 13, a, a + 0.5), n % 2 ? second : main, 4 - n * 0.7, fade * (1 - n * 0.2)); }
    return;
  }
  tube(g, ring(w.x, w.y, w.r), main, 7, fade);
  tube(g, polygon(w.x, w.y, w.r * 0.86, w.look === 'ice' ? 6 : 12, now / 300), second, 3, fade);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + w.r / 90; tube(g, lines([w.x + Math.cos(a) * w.r * 0.6, w.y + Math.sin(a) * w.r * 0.6], [w.x + Math.cos(a) * w.r, w.y + Math.sin(a) * w.r]), second, 2, fade * 0.7); }
}

function drawEffects(g, now) {
  effects = effects.filter(e => now - e.start < e.life);
  for (const e of effects) {
    const age = Math.max(0, (now - e.start) / e.life), left = 1 - age;
    if (e.kind === 'hit') {
      if (age < 0.3) { // a star of light where it landed
        const part = 1 - age / 0.3, far = 30 + e.amount * 6;
        glow(g, e.x, e.y, 80, WHITE, part); tube(g, ring(e.x, e.y, far * (1.3 - part)), e.color, 4, part);
        for (let n = 0; n < 4; n++) { const a = n * TAU / 4 + 0.5; tube(g, lines([e.x - Math.cos(a) * far * part, e.y - Math.sin(a) * far * part], [e.x + Math.cos(a) * far * part, e.y + Math.sin(a) * far * part]), WHITE, 1.5, part * 0.8); }
      }
      g.globalAlpha = Math.min(1, left * 2);
      const size = 22 + e.amount * 1.5, y = e.y - 56 - age * 32;
      text(g, `-${e.amount}`, e.x + 2, y + 2, size, INK, 'center', 700); text(g, `-${e.amount}`, e.x, y, size, WHITE, 'center', 700);
      g.globalAlpha = 1;
    } else if (e.kind === 'shot' || e.kind === 'ping') {
      glow(g, e.x, e.y, 46, e.color, left); tube(g, ring(e.x, e.y, 6 + age * 24), e.color, 2.5, left);
    } else if (e.kind === 'boom') { // a beam from the sky
      const wide = 34 * left;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const [part, c, a] of [[2.4, DANGER, 0.25], [1.2, '#ff8a5c', 0.6], [0.5, WHITE, 1]]) { g.globalAlpha = a * left; g.fillStyle = c; g.fillRect(e.x - wide * part, -20, wide * part * 2, e.y + 20); }
      g.restore();
      glow(g, e.x, e.y, 150, DANGER, left); glow(g, e.x, e.y, 70, WHITE, left);
      tube(g, ring(e.x, e.y, e.range * (0.4 + age * 0.9)), '#ff8a5c', 7 * left + 0.5, left);
    } else if (e.kind === 'clash') { // a star of white light where the blades meet
      glow(g, e.x, e.y, 100, WHITE, left * 0.8);
      for (let n = 0; n < 6; n++) { const a = n * TAU / 6 + 0.4, far = 26 + 64 * age; tube(g, lines([e.x + Math.cos(a) * 8, e.y + Math.sin(a) * 8], [e.x + Math.cos(a) * far, e.y + Math.sin(a) * far]), WHITE, 2.4 * left + 0.4, left); }
      tube(g, ring(e.x, e.y, 14 + age * 74), '#fff3b0', 4 * left + 0.5, left);
    } else if (e.kind === 'blink') {
      tube(g, lines([e.x, e.y], [e.toX, e.toY]), e.color, 1.6, left * 0.6);
      for (const [x, y] of [[e.x, e.y], [e.toX, e.toY]]) { glow(g, x, y, 76, e.color, left); tube(g, ring(x, y - 6, 8 + age * 40), WHITE, 2.2, left); }
      tube(g, lines([e.toX, e.toY + 20], [e.toX, e.toY + 20 - 110 * left]), WHITE, 5 * left + 0.3, left);
    } else if (e.kind === 'bolt') {
      for (const [width, wobble, color] of [[3.4, 14, BOLT], [1.6, 26, WHITE], [1.4, 40, BOLT]]) tube(g, zigzag(e.x, e.y - 10, e.toX, e.toY - 10, wobble), color, width, left);
      glow(g, e.toX, e.toY - 10, 96, BOLT, left); glow(g, e.x, e.y - 10, 44, WHITE, left);
    } else if (e.kind === 'push') { // a ring of force rushing outwards
      const r = e.range * Math.min(1, age * 1.7);
      tube(g, ring(e.x, e.y, r), e.color, 9 * left + 1, left); tube(g, ring(e.x, e.y, r * 0.78), WHITE, 3 * left + 0.5, left * 0.7);
    } else if (e.kind === 'pull') { // ropes of red light from the hand to its victim
      for (let n = 0; n < 3; n++) tube(g, zigzag(e.x, e.y - 10, e.toX, e.toY - 10, 8 + n * 7), n ? e.color : WHITE, 2.4 - n * 0.5, left);
      if (e.amount) for (let n = 0; n < 3; n++) tube(g, ring(e.toX, e.toY - 6, 64 * (1 - (age * 2 + n / 3) % 1)), e.color, 2, left);
    } else if (e.kind === 'heal') {
      glow(g, e.x, e.y, 96, HEAL, left * 0.8);
      for (let n = 0; n < 3; n++) tube(g, ring(e.x, e.y + 20 - age * 70 - n * 14, 32 - n * 7), HEAL, 2, left);
      g.globalAlpha = Math.min(1, left * 2);
      text(g, `+${e.amount}`, e.x + 2, e.y - 54 - age * 32, 24, INK, 'center', 700); text(g, `+${e.amount}`, e.x, e.y - 56 - age * 32, 24, HEAL, 'center', 700);
      g.globalAlpha = 1;
    } else if (e.kind === 'strike') { // lightning from the sky
      for (const [width, wobble, color] of [[4, 24, BOLT], [1.8, 40, WHITE]]) tube(g, zigzag(e.x + 70, -20, e.x, e.y, wobble), color, width * left + 0.4, left);
      glow(g, e.x, e.y, 140, BOLT, left); glow(g, e.x, e.y, 64, WHITE, left);
      tube(g, ring(e.x, e.y, e.range * (0.4 + age * 0.8)), BOLT, 6 * left + 0.5, left);
    } else if (e.kind === 'knockout') {
      glow(g, e.x, e.y, 260, e.color, left * left);
      for (const n of [0, 1]) tube(g, ring(e.x, e.y, (60 + n * 60) + age * (300 + n * 160)), n ? WHITE : e.color, 6 * left + 0.5, left);
    }
  }
}

function arena(g, state, fight, before, t, now, reticle) {
  const danger = fight.suddenDeath, light = hex(state.armies[state.isDay ? 0 : 1].color), icy = fight.twist === 'Ice';
  g.drawImage(floor(icy ? ICE : light, icy, g.canvas.width / 900), 0, 0, WIDTH, HEIGHT);
  if (danger) { g.fillStyle = `rgba(255,30,60,${0.16 + 0.07 * Math.sin(now / 200)})`; g.fillRect(0, 0, WIDTH, HEIGHT); }
  racers(g, now * (fight.twist === 'Turbo' ? 2.5 : 1), danger ? DANGER : icy ? ICE : light, { left: 0, top: 0, width: WIDTH, height: HEIGHT, cell: CELL, count: 14 });
  walls(g, now, danger);

  blades = fight.fighters.map((f, i) => lookOf(f.look, armies[i])[0]);
  for (const m of fight.meteors) { // the target, closing in until the beam lands. A storm somebody called down is blue and only hurts their enemy.
    const storm = m.owner >= 0, near = 1 - m.left / (m.fuse || 1.1), turn = now / 300, color = storm ? BOLT : DANGER;
    circle(g, m.x, m.y, m.r); g.fillStyle = `rgba(${storm ? '90,150,255' : '255,40,70'},${0.14 + near * 0.3})`; g.fill();
    for (let n = 0; n < 4; n++) tube(g, ring(m.x, m.y, m.r, turn + n * TAU / 4, turn + n * TAU / 4 + 1.1), color, 3.5);
    tube(g, ring(m.x, m.y, m.r * (1 - near)), WHITE, 2, 0.9);
    tube(g, lines([m.x - 12, m.y], [m.x + 12, m.y]), color, 2); tube(g, lines([m.x, m.y - 12], [m.x, m.y + 12]), color, 2);
    if (storm) tube(g, zigzag(m.x - m.r * 0.7, m.y, m.x + m.r * 0.7, m.y, 9, 6), WHITE, 1, near);
    else tube(g, lines([m.x, 0], [m.x, m.y]), DANGER, 1.2, 0.25 + near * 0.5);
  }

  const places = fight.fighters.map((f, i) => [mix(before.fighters[i].x, f.x, t), mix(before.fighters[i].y, f.y, t)]);
  fight.fighters.forEach((f, i) => {
    const [x, y] = places[i], last = trails[i].at(-1);
    const foot = y + 32 * SMALL;
    if (f.health > 0 && (!last || Math.hypot(last.x - x, last.y - foot) > 4)) trails[i].push({ x, y: foot, t: now });
    lightTrail(g, i, now, fight.walls?.[i]);
  });

  // Further up the screen is further away, so draw from top to bottom.
  const onTop = [], wild = fight.twist === 'WildRocks', things = fight.rocks.map(([x, y, r], i) => {
    const [ox, oy] = before.rocks[i], rx = mix(ox, x, t), ry = mix(oy, y, t);
    return { y: ry, draw() { pillar(g, rx, ry, r, i + (wild ? now / 350 : 0), wild ? '#ff4fd8' : '#7d9bff'); } };
  });
  fight.fighters.forEach((f, i) => {
    const old = before.fighters[i], moving = Math.hypot(f.x - old.x, f.y - old.y);
    walked[i] += moving * 0.06;
    if (f.health > 0) things.push({ y: places[i][1], draw() { fighter(g, state, f, i, ...places[i], now, moving > 0.25, fight.countdown, onTop); } });
  });
  things.sort((a, b) => a.y - b.y).forEach(thing => thing.draw());
  onTop.forEach(draw => draw());

  for (const w of fight.waves) drawWave(g, w, now);
  for (const s of fight.shots) {
    const old = before.shots.find(o => o.id === s.id) ?? s;
    drawShot(g, s, mix(old.x, s.x, t), mix(old.y, s.y, t), now);
  }

  if (reticle) { // where the mouse is aiming, with a faint line from the fighter
    const [side, x, y] = reticle, [fx, fy] = places[side], color = armies[side], far = Math.hypot(x - fx, y - fy);
    if (far > 46) { g.save(); g.setLineDash([3, 9]); g.strokeStyle = color; g.globalAlpha = 0.35; g.lineWidth = 1.5; g.beginPath(); g.moveTo(fx + (x - fx) * 42 / far, fy + (y - fy) * 42 / far); g.lineTo(x, y); g.stroke(); g.restore(); }
    tube(g, ring(x, y, 11), color, 1.6);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) tube(g, lines([x + dx * 7, y + dy * 7], [x + dx * 17, y + dy * 17]), WHITE, 1.4);
  }
}

// ---- The whole screen ----

/** A slanted health bar, cut into blocks. The pale part shows what was just lost. */
function healthBar(g, side, f, dt, now) {
  const x = side ? 480 : 34, w = 386, part = Math.max(0, f.health / f.maxHealth), color = healthColor(part), slant = side ? -9 : 9;
  shown[side] = Math.max(part, shown[side] - dt * 0.35);
  const slab = (from, to, y, h) => { // counted from the outer edge
    const [a, b] = side ? [x + w - w * to, x + w - w * from] : [x + w * from, x + w * to];
    const p = lines([a + slant / 2, y], [b + slant / 2, y], [b - slant / 2, y + h], [a - slant / 2, y + h]); p.closePath(); return p;
  };
  g.fillStyle = '#16223a'; g.fill(slab(0, 1, 30, 14));
  g.fillStyle = '#ffffffaa'; g.fill(slab(0, shown[side], 30, 14));
  if (part > 0) {
    if (part < 0.3 && !calm.matches) g.globalAlpha = 0.65 + 0.35 * Math.sin(now / 90);
    const fill = slab(0, part, 30, 14);
    g.shadowColor = color; g.shadowBlur = 14; g.fillStyle = color; g.fill(fill); g.shadowBlur = 0;
    g.fillStyle = 'rgba(255,255,255,.4)'; g.fill(slab(0, part, 30, 4));
    g.globalAlpha = 1;
  }
  g.fillStyle = INK;
  for (let n = 1; n < 20; n++) g.fill(slab(n / 20 - 0.0022, n / 20 + 0.0022, 30, 14));
  g.fillStyle = '#16223a'; g.fill(slab(0, 1, 48, 4)); g.fill(slab(0, 0.3, 54, 3));
  g.fillStyle = f.ready >= 1 ? WHITE : armies[side]; g.fill(slab(0, Math.max(0, Math.min(1, f.ready)), 48, 4));
  // The short pink bar is the boost: full means ready to go.
  g.fillStyle = f.boost >= 1 ? '#ff4fd8' : '#7a2a6a'; g.fill(slab(0, 0.3 * Math.max(0, Math.min(1, f.boost)), 54, 3));
  text(g, f.name.toUpperCase(), side ? 866 : 34, 16, 18, blend(armies[side], WHITE, 0.3), side ? 'right' : 'left', 700);
  text(g, f.attack, side ? 480 : 420, 16, 14, '#a9bcd6', side ? 'left' : 'right', 400);
}

/** One power on the screen: the key to press, its name, and a strip that fills as it recharges. */
export function powerChip(g, x, y, w, power, key, color, right = false) {
  const part = Math.max(0, Math.min(1, power.ready)), ready = part >= 1, box = key ? 18 : 0;
  g.fillStyle = 'rgba(3,6,14,.8)'; g.fillRect(x, y, w, 16);
  g.fillStyle = ready ? color : blend('#16223a', color, 0.5);
  g.fillRect(right ? x + w - w * part : x, y + 14, w * part, 2);
  if (key) {
    const bx = right ? x + w - box : x;
    g.fillStyle = ready ? WHITE : '#55647f'; g.fillRect(bx, y, box, 14);
    text(g, key, bx + box / 2, y + 7.5, 11, INK, 'center', 700);
  }
  text(g, power.name.toUpperCase(), right ? x + w - box - 6 : x + box + 6, y + 7.5, 11, ready ? WHITE : '#8fa3c4', right ? 'right' : 'left', 700);
}

let lastDraw = 0, overSince = 0;
/** keys(side) gives the keys for that side's powers, or null if nobody at this screen is playing it. */
export function drawFight(g, state, fight, before, t, now, { hints, reticle, keys }) {
  const dt = Math.min(0.1, (now - lastDraw) / 1000);
  lastDraw = now;
  if (!fight.over) overSince = now;
  armies = state.armies.map(a => hex(a.color));
  shake = calm.matches ? 0 : Math.min(18, shake) * Math.exp(-7 * dt);

  g.clearRect(0, 0, 900, 620);
  g.save();
  g.lineJoin = g.lineCap = 'round';

  const field = () => {
    g.translate(FIELD_LEFT, FIELD_TOP);
    g.scale(FIELD, FIELD);
    g.beginPath(); g.rect(0, 0, WIDTH, HEIGHT); g.clip();
  };
  g.save();
  field();
  g.translate(rand(-shake, shake), rand(-shake, shake));
  arena(g, state, fight, before, t, now, fight.over || fight.countdown > 0 ? null : reticle);
  drawCubes(g, now);
  drawSparks(g, now);
  drawEffects(g, now);
  g.restore();
  bloom(g, 0.36);

  g.save();
  field();
  const banner = (color, words, ...under) => {
    const h = 116 + under.length * 34, beat = calm.matches ? 0 : now / 7;
    g.fillStyle = 'rgba(3,6,14,.86)'; g.fillRect(0, 194, WIDTH, h);
    for (const [y, way] of [[194, 1], [194 + h, -1]]) {
      tube(g, lines([0, y], [WIDTH, y]), color, 2.5);
      const x = ((beat * way) % 1100 + 1100) % 1100 - 100;
      glow(g, x, y, 90, WHITE, 0.8);
    }
    g.save(); g.shadowColor = color; g.shadowBlur = 30 * g.canvas.width / 900;
    text(g, words.toUpperCase(), 450, 256, 66, WHITE, 'center', 700); text(g, words.toUpperCase(), 450, 256, 66, WHITE, 'center', 700);
    g.restore();
    under.forEach((line, i) => text(g, line, 450, 324 + i * 34, i ? 18 : 23, i ? '#c5d6ec' : blend(color, WHITE, 0.45), 'center', i ? 400 : 700));
  };
  const light = armies[state.isDay ? 0 : 1];
  if (!state.ready) banner(light, 'Paused', 'Waiting for a player to come back');
  else if (fight.over) {
    const left = fight.fighters.findIndex(f => f.health > 0);
    if (now - overSince > 900) // a moment to watch the loser break up
      banner(left < 0 ? WHITE : armies[left], left < 0 ? 'Double knockout!' : `${fight.fighters[left].name} wins!`);
  } else if (fight.countdown > 0 && fight.countdown <= 1.5) { // the fighters have been built: count down over the arena
    const n = Math.ceil(fight.countdown / 0.5), part = (fight.countdown / 0.5) % 1 || 1;
    g.save(); g.globalAlpha = Math.min(1, part * 1.6); g.shadowColor = light; g.shadowBlur = 40 * g.canvas.width / 900;
    text(g, String(n), 450, 300, 110 + (1 - part) * 60, WHITE, 'center', 700); g.restore();
    g.fillStyle = 'rgba(3,6,14,.86)'; g.fillRect(0, 500, WIDTH, 48);
    text(g, TWISTS[fight.twist] ?? 'Fight!', 450, 525, 24, WHITE, 'center', 700);
  } else if (fight.countdown > 0) banner(light, 'Battle!', TWISTS[fight.twist] ?? 'Fight!', ...hints);
  g.restore();

  fight.fighters.forEach((f, i) => {
    healthBar(g, i, f, dt, now);
    f.powers.forEach((p, n) => powerChip(g, i ? 696 : 34, 64 + n * 19, 170, p, keys(i)?.[n], armies[i], i === 1));
  });
  if (fight.suddenDeath && !fight.over && state.ready) {
    g.fillStyle = 'rgba(40,2,10,.9)'; g.fillRect(345, 70, 210, 30);
    const box = new Path2D(); box.rect(345, 70, 210, 30); tube(g, box, DANGER, 1.8);
    text(g, 'SUDDEN DEATH', 450, 86, 18, WHITE, 'center', 700);
  }
  g.restore();
}
