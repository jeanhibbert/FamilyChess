// Draws the battles in the arena.
// The server decides what happens. Everything here (sparks, shaking, glowing) is only for show.
import { INK, text, circle, bar, healthColor, picture } from './draw.js';

const WIDTH = 900, HEIGHT = 600, TAU = Math.PI * 2;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const mix = (a, b, t) => a + (b - a) * t;
const rand = (low, high) => low + Math.random() * (high - low);

// Each attack in pieces.json has a "look". These are its colours: bright, middle, dark.
const LOOKS = {
  steel: ['#ffffff', '#c9d0dc', '#8a94a8'],
  wood: ['#e2b77d', '#8a5a2b', '#5a3717'],
  arrow: ['#ffffff', '#c98d4b', '#5a3717'],
  spear: ['#fff6c4', '#ffdc57', '#c98a14'],
  spike: ['#ffd7c2', '#e8663f', '#8f1f12'],
  rock: ['#cbb8a0', '#8f8072', '#544a42'],
  fire: ['#fff3b0', '#ff9a24', '#e0301e'],
  lightning: ['#ffffff', '#9fe8ff', '#3f74ff'],
  ice: ['#ffffff', '#a8ecff', '#3fa4e0'],
  wind: ['#ffffff', '#b9e4ee', '#6ba9bd'],
  gaze: ['#f6ffd0', '#a6f04a', '#3c8a2a'],
  scream: ['#ffffff', '#dccbff', '#9a78f0'],
  magic: ['#ffffff', '#ff9ad2', '#d12f8a'],
};
const lookOf = name => LOOKS[name] ?? LOOKS.magic;

export const TWISTS = {
  Turbo: 'Turbo! Everything is faster',
  Meteors: 'Meteor shower! Get out of the red circles',
  Ice: 'Icy floor! You will slide',
  Triple: 'Triple shot! Three for the price of one',
  Bouncy: 'Bouncy shots! They bounce off everything',
  WildRocks: 'Runaway rocks! Mind your head',
};

// ---- Sparks, smoke and shaking ----

let sparks = [], effects = [], shake = 0, flash = [0, 0], walked = [0, 0];

export function resetFight() { sparks = []; effects = []; shake = 0; flash = [0, 0]; walked = [0, 0]; }

function burst(x, y, colors, count, { speed = 180, life = 500, size = 5, fall = 0 } = {}) {
  for (let i = 0; i < count && sparks.length < 500; i++) {
    const angle = rand(0, TAU), v = rand(0.2, 1) * speed;
    sparks.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, fall, size: rand(0.5, 1) * size, life: rand(0.5, 1) * life,
      color: colors[Math.floor(Math.random() * colors.length)], start: performance.now() });
  }
}

function drawSparks(g, now) {
  sparks = sparks.filter(s => now - s.start < s.life);
  for (const s of sparks) {
    const age = Math.max(0, (now - s.start) / 1000), left = 1 - age * 1000 / s.life, slow = (1 - Math.exp(-3 * age)) / 3;
    const size = s.size * left;
    g.globalAlpha = Math.min(1, left * 1.5);
    g.fillStyle = s.color;
    g.fillRect(s.x + s.vx * slow - size / 2, s.y + s.vy * slow + s.fall * age * age - size / 2, size, size);
  }
  g.globalAlpha = 1;
}

/** Called once for every update from the server: turns events into sparks and flashes. */
export function fightEvents(frame, before) {
  const now = performance.now();
  for (const e of frame.events) {
    const foe = frame.fighters[1 - e.who], look = lookOf(frame.fighters[e.who]?.look);
    if (e.kind === 'hit') {
      burst(e.x, e.y, lookOf(foe.look), 22, { speed: 320 });
      flash[e.who] = now;
      shake = Math.max(shake, 5 + e.amount * 1.5);
      effects.push({ ...e, start: now, life: 800 });
    } else if (e.kind === 'boom') {
      burst(e.x, e.y, LOOKS.fire, 40, { speed: 380, life: 700, size: 9 });
      burst(e.x, e.y, ['#5a5350', '#857a74'], 14, { speed: 150, life: 1000, size: 14, fall: -60 });
      shake = Math.max(shake, 10);
      effects.push({ ...e, start: now, life: 350 });
    } else if (e.kind === 'swing') effects.push({ ...e, look, start: now, life: 230 });
    else if (e.kind === 'shot') burst(e.x + Math.cos(e.angle) * 30, e.y + Math.sin(e.angle) * 30, look, 7, { speed: 130, life: 300 });
    else if (e.kind === 'wave') { burst(e.x, e.y, look, 45, { speed: 420, life: 600, size: 8 }); shake = Math.max(shake, 6); }
    else if (e.kind === 'dash') burst(e.x, e.y, ['#ffffff', '#b8ad96'], 12, { speed: 120 });
    else if (e.kind === 'bounce' || e.kind === 'fizzle') burst(e.x, e.y, ['#ffffff', '#d9c9a0'], 9, { speed: 160, life: 350 });
  }
  if (frame.over && before && !before.over)
    for (const f of frame.fighters.filter(f => f.health <= 0)) {
      burst(f.x, f.y, [...lookOf(f.look), '#ffffff'], 90, { speed: 460, life: 1300, size: 10, fall: 60 });
      shake = 18;
    }
  for (const s of frame.shots ?? []) {
    const look = lookOf(s.look), trail = { fire: 3, ice: 2, magic: 2, wind: 1, rock: 1, lightning: 1 }[s.look] ?? 0;
    if (trail) burst(s.x, s.y, look, trail, { speed: 45, life: 380, size: s.size * 0.8 });
  }
}

// ---- Pieces of scenery ----

// The floor is painted once for each kind of battle and then reused.
const floors = new Map();
function floor(day, icy) {
  const key = `${day}${icy}`;
  if (floors.has(key)) return floors.get(key);
  const image = document.createElement('canvas');
  image.width = WIDTH; image.height = HEIGHT;
  const g = image.getContext('2d');
  const stones = icy ? (day ? ['#cfeaf3', '#bfe1ee', '#dcf2f8'] : ['#3f6a8f', '#386184', '#48769c'])
    : day ? ['#cdb27a', '#c5a96f', '#d6bd88'] : ['#353a63', '#2f3459', '#3c426e'];
  const gapColor = icy ? (day ? '#9fcfe0' : '#2c5070') : day ? '#a88c54' : '#222645';
  let seed = 7;
  const next = () => (seed = seed * 16807 % 2147483647) / 2147483647; // the same "random" floor every time
  g.fillStyle = gapColor;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  for (let row = 0; row < 11; row++)
    for (let x = row % 2 ? -40 : 0; x < WIDTH;) {
      const w = 62 + next() * 46;
      g.fillStyle = stones[Math.floor(next() * 3)];
      g.beginPath(); g.roundRect(x + 2, row * 56 + 2, w - 4, 52, 7); g.fill();
      if (next() < 0.22) { // a crack
        let cx = x + w * 0.3, cy = row * 56 + 12;
        g.strokeStyle = gapColor; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy);
        for (let i = 0; i < 3; i++) g.lineTo(cx += next() * 16 - 4, cy += 10);
        g.stroke();
      }
      if (!icy && next() < 0.13) { // a tuft of grass
        g.strokeStyle = day ? '#6f9440' : '#3f6f5c'; g.lineWidth = 3;
        for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(x + w / 2 + i * 4, row * 56 + 50); g.lineTo(x + w / 2 + i * 9, row * 56 + 36 + Math.abs(i) * 4); g.stroke(); }
      }
      x += w;
    }
  // Darker towards the edges, with a low wall all round.
  const shade = g.createRadialGradient(450, 300, 220, 450, 300, 560);
  shade.addColorStop(0, 'rgba(10,8,25,0)');
  shade.addColorStop(1, day ? 'rgba(70,40,5,.42)' : 'rgba(5,5,25,.65)');
  g.fillStyle = shade; g.fillRect(0, 0, WIDTH, HEIGHT);
  g.strokeStyle = day ? '#7a6238' : '#171a36'; g.lineWidth = 14; g.strokeRect(0, 0, WIDTH, HEIGHT);
  floors.set(key, image);
  return image;
}

function glow(g, x, y, r, color, alpha = 1) {
  const light = g.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, color + '00');
  g.globalAlpha = alpha;
  g.fillStyle = light;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 1;
}

function torch(g, x, y, now, strength) {
  const flicker = 1 + 0.12 * Math.sin(now / 70 + x) + 0.08 * Math.sin(now / 31 + y);
  glow(g, x, y, 130 * flicker, '#ffa83d', strength);
  for (const [r, color] of [[11, '#e0301e'], [8, '#ff9a24'], [4, '#fff3b0']]) {
    g.beginPath();
    g.moveTo(x - r, y); g.quadraticCurveTo(x - r, y + r, x, y + r); g.quadraticCurveTo(x + r, y + r, x + r, y);
    g.quadraticCurveTo(x + r * 0.4, y - r, x + Math.sin(now / 90 + x) * 3, y - r * 2.2 * flicker); g.quadraticCurveTo(x - r * 0.6, y - r, x - r, y);
    g.fillStyle = color; g.fill();
  }
}

function boulder(g, x, y, r, turn, [bright, middle, dark]) {
  const outline = grow => {
    g.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * TAU + turn, rr = r * (1 + 0.1 * Math.sin(i * 2.4)) + grow;
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath();
  };
  outline(2.5); g.fillStyle = INK; g.fill();
  outline(0); g.fillStyle = dark; g.fill();
  g.save();
  outline(0); g.clip();
  circle(g, x - r * 0.18, y - r * 0.2, r * 0.92); g.fillStyle = middle; g.fill();
  circle(g, x - r * 0.35, y - r * 0.42, r * 0.5); g.fillStyle = bright; g.globalAlpha = 0.55; g.fill(); g.globalAlpha = 1;
  g.strokeStyle = dark; g.lineWidth = Math.max(1.5, r * 0.07);
  g.beginPath(); g.moveTo(x + Math.cos(turn) * r * 0.7, y + Math.sin(turn) * r * 0.7); g.lineTo(x + Math.cos(turn + 1) * r * 0.15, y + Math.sin(turn + 1) * r * 0.15);
  g.lineTo(x + Math.cos(turn + 2.2) * r * 0.5, y + Math.sin(turn + 2.2) * r * 0.5); g.stroke();
  g.restore();
}

// A white copy of a creature, for the flash when it is hit.
const whites = new Map();
function white(img) {
  if (whites.has(img)) return whites.get(img);
  const copy = document.createElement('canvas');
  copy.width = img.naturalWidth || img.width; copy.height = img.naturalHeight || img.height;
  const g = copy.getContext('2d');
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, copy.width, copy.height);
  whites.set(img, copy);
  return copy;
}

/** Draws a creature standing at x, y. "size" is its height; hop, lean and squash bring it to life. */
function creature(g, state, side, f, x, y, size, { facingLeft = side === 1, hop = 0, lean = 0, squash = 0, now = 0 } = {}) {
  let img = picture(state, f.name);
  if (!img) { // not drawn yet: show its letter on a coloured badge
    circle(g, x, y - hop, size * 0.4); g.fillStyle = state.armies[side].color; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
    text(g, f.letter, x, y - hop + 2, size * 0.45, INK, 'center', 700);
    return;
  }
  const hurt = now - flash[side] < 110;
  if (hurt) img = white(img);
  const scale = size / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const w = (img.naturalWidth || img.width) * scale, h = (img.naturalHeight || img.height) * scale;
  g.save();
  g.imageSmoothingEnabled = false;
  g.translate(x, y + h / 2 - hop); // feet, so it stretches from the ground up
  g.rotate(lean);
  g.scale((facingLeft ? -1 : 1) * (1 + squash), 1 - squash);
  g.drawImage(img, -w / 2, -h, w, h);
  g.restore();
}

function standing(g, color, x, y, rx) {
  g.beginPath(); g.ellipse(x, y, rx, rx * 0.4, 0, 0, TAU); g.fillStyle = 'rgba(0,0,0,.35)'; g.fill();
  g.lineWidth = 4; g.strokeStyle = color; g.stroke();
}

// ---- Flying things ----

function drawShot(g, s, x, y, now) {
  const [bright, middle, dark] = lookOf(s.look), r = s.size;
  if (s.look === 'rock') {
    g.beginPath(); g.ellipse(x, y + r + 8, r, r * 0.4, 0, 0, TAU); g.fillStyle = 'rgba(0,0,0,.3)'; g.fill();
    glow(g, x, y, r * 2.6, '#ff7a1a', 0.9); // so it isn't mistaken for an obstacle
    boulder(g, x, y, r + 3, now / 130 * (s.owner ? -1 : 1), [bright, middle, dark]);
    return;
  }
  if (s.look !== 'arrow' && s.look !== 'spike') glow(g, x, y, r * 3.6 + 12, middle, 0.75);
  g.save();
  g.translate(x, y);
  g.rotate(s.angle);
  g.lineCap = g.lineJoin = 'round';
  const line = (points, width, color) => {
    g.beginPath(); points.forEach(([px, py], i) => i ? g.lineTo(px, py) : g.moveTo(px, py));
    g.lineWidth = width; g.strokeStyle = color; g.stroke();
  };
  if (s.look === 'arrow' || s.look === 'spear') {
    const n = s.look === 'spear' ? 30 : 19;
    line([[-n, 0], [n, 0]], 7, INK); line([[-n, 0], [n, 0]], 3.5, middle);
    g.beginPath(); g.moveTo(n + 12, 0); g.lineTo(n - 3, -7); g.lineTo(n - 3, 7); g.closePath(); g.fillStyle = bright; g.fill(); g.lineWidth = 2; g.strokeStyle = INK; g.stroke();
    for (const side of [-1, 1]) line([[-n, 0], [-n - 6, side * 6]], 3, s.look === 'arrow' ? '#e0412e' : bright);
  } else if (s.look === 'spike') {
    g.beginPath(); g.moveTo(18, 0); g.lineTo(-12, -6); g.lineTo(-6, 0); g.lineTo(-12, 6); g.closePath();
    g.fillStyle = middle; g.fill(); g.lineWidth = 2.5; g.strokeStyle = INK; g.stroke();
  } else if (s.look === 'lightning') {
    const zig = Array.from({ length: 7 }, (_, i) => [26 - i * 11, i === 0 ? 0 : rand(-9, 9)]);
    line(zig, 9, dark); line(zig, 5, middle); line(zig, 2, bright);
  } else if (s.look === 'gaze') {
    line([[-70, 0], [16, 0]], 10, dark + '88'); line([[-55, 0], [16, 0]], 6, middle); line([[-40, 0], [16, 0]], 2.5, bright);
  } else if (s.look === 'wind') {
    for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(0, 0, r * (0.45 + i * 0.28), now / 80 + i * 1.7, now / 80 + i * 1.7 + 3.6); g.lineWidth = 4; g.strokeStyle = [bright, middle, dark, middle][i]; g.stroke(); }
  } else if (s.look === 'fire') {
    for (const [part, color] of [[1.25, dark], [0.95, middle], [0.5, bright]]) {
      g.beginPath(); g.arc(0, 0, r * part, -Math.PI / 2, Math.PI / 2); g.quadraticCurveTo(-r * part, r * part, -r * part * (2 + 0.4 * Math.sin(now / 40)), 0); g.quadraticCurveTo(-r * part, -r * part, 0, -r * part);
      g.fillStyle = color; g.fill();
    }
  } else { // a spinning star
    g.rotate(now / 110);
    for (const [part, color] of [[2, middle], [1.2, bright]]) {
      g.beginPath();
      for (let i = 0; i < 8; i++) { const rr = r * part * (i % 2 ? 0.45 : 1); g.lineTo(Math.cos(i * TAU / 8) * rr, Math.sin(i * TAU / 8) * rr); }
      g.closePath(); g.fillStyle = color; g.fill();
    }
  }
  g.restore();
}

function drawWave(g, w) {
  const [bright, middle, dark] = lookOf(w.look), fade = Math.max(0.1, 1 - w.r / w.max);
  g.globalAlpha = fade;
  for (const [width, color, r] of [[26, dark, w.r - 8], [15, middle, w.r - 3], [5, bright, w.r]]) { circle(g, w.x, w.y, Math.max(1, r)); g.lineWidth = width; g.strokeStyle = color; g.stroke(); }
  g.globalAlpha = 1;
  if (w.look === 'fire') for (let i = 0; i < 4; i++) { const a = rand(0, TAU); burst(w.x + Math.cos(a) * w.r, w.y + Math.sin(a) * w.r, LOOKS.fire, 1, { speed: 60, life: 400, size: 9, fall: -80 }); }
}

function drawEffects(g, now) {
  effects = effects.filter(e => now - e.start < e.life);
  for (const e of effects) {
    const age = Math.max(0, (now - e.start) / e.life);
    g.globalAlpha = 1 - age;
    if (e.kind === 'swing') { // a blade of light that sweeps across
      const from = e.angle - e.arc / 2, to = from + e.arc * Math.min(1, age * 2 + 0.25);
      e.look.slice().reverse().forEach((color, i) => {
        g.beginPath(); g.arc(e.x, e.y, e.range, from, to); g.arc(e.x, e.y, e.range * (0.45 + i * 0.16), to, from, true); g.closePath();
        g.fillStyle = color; g.fill();
      });
    } else if (e.kind === 'hit') {
      text(g, `-${e.amount}`, e.x + 2, e.y - 48 - age * 34 + 2, 30 + e.amount, INK, 'center', 700);
      text(g, `-${e.amount}`, e.x, e.y - 48 - age * 34, 30 + e.amount, '#ff6a55', 'center', 700);
    } else if (e.kind === 'boom') {
      circle(g, e.x, e.y, e.range * (0.5 + age * 0.6)); g.lineWidth = 16 * (1 - age); g.strokeStyle = '#fff3b0'; g.stroke();
    }
    g.globalAlpha = 1;
  }
}

// ---- The arena ----

function arena(g, state, fight, before, t, now) {
  const day = state.isDay;
  g.drawImage(floor(day, fight.twist === 'Ice'), 0, 0);
  if (fight.suddenDeath) { g.fillStyle = `rgba(200,30,10,${0.22 + 0.08 * Math.sin(now / 200)})`; g.fillRect(0, 0, WIDTH, HEIGHT); }
  for (const [x, y] of [[40, 40], [860, 40], [40, 560], [860, 560]]) torch(g, x, y, now, day ? 0.35 : 0.75);

  for (const m of fight.meteors) { // the target, then the meteor coming down onto it
    const near = 1 - m.left / 1.1;
    circle(g, m.x, m.y, m.r); g.fillStyle = `rgba(224,48,30,${0.15 + near * 0.3})`; g.fill();
    g.lineWidth = 4; g.strokeStyle = '#ff4a36'; g.stroke();
    circle(g, m.x, m.y, m.r * near); g.lineWidth = 2; g.stroke();
  }

  // Further up the screen is further away, so draw from top to bottom.
  const things = fight.rocks.map(([x, y, r], i) => {
    const [ox, oy] = before.rocks[i], rx = mix(ox, x, t), ry = mix(oy, y, t);
    return { y: ry, draw() {
      g.beginPath(); g.ellipse(rx + 4, ry + r * 0.75, r * 1.1, r * 0.45, 0, 0, TAU); g.fillStyle = 'rgba(0,0,0,.35)'; g.fill();
      boulder(g, rx, ry, r, i + (fight.twist === 'WildRocks' ? now / 400 : 0), day ? LOOKS.rock : ['#a9b1dd', '#6a729f', '#3b4169']);
    } };
  });
  fight.fighters.forEach((f, i) => {
    const old = before.fighters[i], x = mix(old.x, f.x, t), y = mix(old.y, f.y, t), moving = Math.hypot(f.x - old.x, f.y - old.y);
    walked[i] += moving * 0.02;
    const across = Math.cos(f.angle), facingLeft = Math.abs(across) < 0.1 ? i === 1 : across < 0;
    if (f.health > 0) things.push({ y, draw() {
      standing(g, state.armies[i].color, x, y + 27, 27);
      if (f.shielded) { glow(g, x, y, 80, '#ffdc57'); circle(g, x, y, 42); g.lineWidth = 4; g.strokeStyle = '#fff3b0'; g.stroke(); }
      if (f.slowed) glow(g, x, y, 56, '#6fd6ff');
      const step = Math.abs(Math.sin(walked[i])), kick = f.ready < 0.25 ? 1 - f.ready * 4 : 0;
      creature(g, state, i, f, x + Math.cos(f.angle) * kick * 9, y + Math.sin(f.angle) * kick * 6 - 6, 80, {
        facingLeft, now, hop: moving > 0.5 ? step * 8 : 0, lean: (facingLeft ? -1 : 1) * (moving > 0.5 ? 0.09 : 0) + (f.dashing ? 0.3 * Math.sign(across) : 0),
        squash: moving > 0.5 ? (0.5 - step) * 0.1 : 0.025 * Math.sin(now / 260 + i * 2),
      });
      // The arrow shows which way the next attack will go.
      g.save(); g.translate(x, y); g.rotate(f.angle);
      g.beginPath(); g.moveTo(60, 0); g.lineTo(47, -8); g.lineTo(51, 0); g.lineTo(47, 8); g.closePath();
      g.globalAlpha = f.ready >= 1 ? 1 : 0.3; g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 2; g.strokeStyle = INK; g.stroke();
      g.restore();
    } });
  });
  things.sort((a, b) => a.y - b.y).forEach(thing => thing.draw());

  for (const w of fight.waves) drawWave(g, w);
  for (const s of fight.shots) {
    const old = before.shots.find(o => o.id === s.id) ?? s;
    drawShot(g, s, mix(old.x, s.x, t), mix(old.y, s.y, t), now);
  }
  for (const m of fight.meteors) {
    const high = m.left / 1.1;
    if (high < 0.6) drawShot(g, { look: 'fire', size: 22, angle: Math.PI * 0.62 }, m.x + high * 260, m.y - high * 620, now);
  }
}

// ---- The whole screen ----

let lastDraw = 0;
export function drawFight(g, state, fight, before, t, now, hints) {
  const dt = Math.min(0.1, (now - lastDraw) / 1000);
  lastDraw = now;
  shake = calm.matches ? 0 : Math.min(18, shake) * Math.exp(-7 * dt);

  g.clearRect(0, 0, 900, 620);
  g.save();
  g.beginPath(); g.roundRect(0, 0, 900, 620, 8); g.clip();
  g.fillStyle = INK; g.fillRect(0, 0, 900, 620);

  // The fighting area is 900x600, shrunk slightly to leave room for the health bars.
  g.save();
  const scale = 555 / 600;
  g.translate((900 - 900 * scale) / 2, 60);
  g.scale(scale, scale);
  g.beginPath(); g.rect(0, 0, WIDTH, HEIGHT); g.clip();
  g.save();
  g.translate(rand(-shake, shake), rand(-shake, shake));
  arena(g, state, fight, before, t, now);
  drawSparks(g, now);
  drawEffects(g, now);
  g.restore();

  const banner = (words, ...under) => {
    const h = 110 + under.length * 34;
    g.fillStyle = 'rgba(14,13,30,.88)'; g.fillRect(0, 200, WIDTH, h);
    g.fillStyle = '#ffdc57'; g.fillRect(0, 196, WIDTH, 5); g.fillRect(0, 200 + h, WIDTH, 5);
    text(g, words, 450, 258, 68, '#ffffff', 'center', 700);
    under.forEach((line, i) => text(g, line, 450, 322 + i * 34, i ? 18 : 23, i ? '#d5d9f5' : '#ffdc57', 'center', i ? 400 : 700));
  };
  if (!state.ready) banner('Paused', 'Waiting for a player to come back');
  else if (fight.over) {
    const left = fight.fighters.findIndex(f => f.health > 0);
    banner(left < 0 ? 'Double knockout!' : `${fight.fighters[left].name} wins!`);
  } else if (fight.countdown > 0)
    banner(fight.countdown > 2 ? 'BATTLE!' : String(Math.ceil(fight.countdown)), TWISTS[fight.twist] ?? 'Fight!', hints);
  g.restore();

  // Health bars along the top, with a thin blue bar showing when the next attack is ready.
  fight.fighters.forEach((f, i) => {
    const x = i === 0 ? 34 : 496, part = f.health / f.maxHealth;
    text(g, f.name, i === 0 ? x : x + 370, 17, 18, '#ffffff', i === 0 ? 'left' : 'right', 700);
    text(g, f.attack, i === 0 ? x + 370 : x, 17, 14, '#c3c8ea', i === 0 ? 'right' : 'left', 400);
    bar(g, x, 32, 370, 11, part, healthColor(part));
    bar(g, x, 49, 370, 4, f.ready, '#7fd4ff');
  });
  if (fight.suddenDeath && !fight.over && state.ready) {
    g.fillStyle = '#8f1405'; g.fillRect(350, 72, 200, 28);
    text(g, 'SUDDEN DEATH', 450, 87, 18, '#ffffff', 'center', 700);
  }
  g.restore();
}
