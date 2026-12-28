// Paints the board. Battles are painted by fight.js. Nothing in here changes the game.
import { sprite } from './sprites.js';

const CELL = 66, LEFT = 153, TOP = 13, SIZE = 9;
export const INK = '#171a2b';
const FONT = 'Bahnschrift, "Segoe UI", system-ui, sans-serif';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const centre = (x, y) => [LEFT + (x + 0.5) * CELL, TOP + (y + 0.5) * CELL];
const pieceType = (state, side, letter) => state.armies[side].pieces.find(p => p.letter === letter);

export function squareAt(px, py) {
  const x = Math.floor((px - LEFT) / CELL), y = Math.floor((py - TOP) / CELL);
  return x >= 0 && x < SIZE && y >= 0 && y < SIZE ? { x, y } : null;
}

// Where the nth beaten piece of a side waits, beside the board.
const waiting = (side, n) => [(side === 0 ? 34 : 782) + 18 + (n % 2) * 48, 58 + Math.floor(n / 2) * 50];
export function fallenAt(state, px, py) {
  return [0, 1].flatMap(side => state.fallen.filter(f => f.side === side).map((f, n) => [f, ...waiting(side, n)]))
    .find(([, x, y]) => Math.hypot(px - x, py - y) < 24)?.[0] ?? null;
}

export function text(g, words, x, y, size, color, align = 'center', weight = 600) {
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(words, x, y);
}

export function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); }

// A picture file in wwwroot/art, such as "knight.png", is used instead of the one in sprites.js.
const pictures = new Map();
export function picture(state, name) {
  name = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const file = name + '.png';
  if (!state.art.includes(file)) return sprite(name);
  if (!pictures.has(file)) { const img = new Image(); img.src = 'art/' + file; pictures.set(file, img); }
  const img = pictures.get(file);
  return img.complete && img.naturalWidth ? img : null;
}

// Sun tokens have a wavy sunburst edge and Night tokens have sharp spikes, so the sides differ by shape as well as colour.
// The creature stands on top. A piece with no picture yet shows its letter instead.
function token(g, state, side, { letter, name }, x, y, r, facingLeft = side === 1) {
  const img = picture(state, name);
  const badge = img ? r * 1.15 : r;
  g.beginPath();
  if (side === 0)
    for (let i = 0; i <= 72; i++) {
      const a = i / 72 * Math.PI * 2, rr = badge * (0.97 + 0.04 * Math.cos(a * 14));
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
  else
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2 - Math.PI / 2, rr = badge * (i % 2 ? 0.8 : 1.13);
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
  g.closePath();
  g.fillStyle = state.armies[side].color;
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = INK;
  g.stroke();
  if (img) {
    const scale = 2.05 * r / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const w = (img.naturalWidth || img.width) * scale, h = (img.naturalHeight || img.height) * scale;
    g.save();
    g.imageSmoothingEnabled = false;
    g.translate(x, y);
    if (facingLeft) g.scale(-1, 1);
    g.drawImage(img, -w / 2, -h / 2, w, h);
    g.restore();
    return;
  }
  circle(g, x, y, r * 0.68);
  g.fillStyle = side === 0 ? '#fff4d6' : '#241a52';
  g.fill();
  text(g, letter, x, y + 1, r * 0.95, side === 0 ? '#3a2500' : '#efeaff', 'center', 700);
}

export function bar(g, x, y, w, h, part, color) {
  g.fillStyle = INK;
  g.fillRect(x - 1.5, y - 1.5, w + 3, h + 3);
  g.fillStyle = '#4a4f6b';
  g.fillRect(x, y, w, h);
  g.fillStyle = color;
  g.fillRect(x, y, w * Math.max(0, Math.min(1, part)), h);
}
export const healthColor = part => part > 0.6 ? '#4fc96b' : part > 0.3 ? '#f5c542' : '#f0563f';

// ---- The board ----

export function drawBoard(g, state, ui, now) {
  const day = state.isDay;
  g.clearRect(0, 0, 900, 620);
  const tiles = day ? ['#f6e7bd', '#e5cd92'] : ['#39407c', '#2c3265'];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      g.fillStyle = tiles[(x + y) % 2];
      g.fillRect(LEFT + x * CELL, TOP + y * CELL, CELL, CELL);
    }

  const pulse = calm.matches ? 0.5 : 0.5 + 0.5 * Math.sin(now / 600);
  for (const [x, y] of state.power) {
    const [cx, cy] = centre(x, y), glow = g.createRadialGradient(cx, cy, 8, cx, cy, CELL * 0.62);
    glow.addColorStop(0, day ? '#17b6a8' : '#4ff0da');
    glow.addColorStop(1, day ? '#17b6a800' : '#4ff0da00');
    g.globalAlpha = 0.55 + 0.4 * pulse;
    g.fillStyle = glow;
    g.fillRect(LEFT + x * CELL, TOP + y * CELL, CELL, CELL);
    g.globalAlpha = 1;
    g.strokeStyle = day ? '#08766d' : '#4ff0da';
    g.lineWidth = 2.5;
    g.strokeRect(LEFT + x * CELL + 4, TOP + y * CELL + 4, CELL - 8, CELL - 8);
  }
  g.strokeStyle = day ? '#5d4a1f' : '#6c76c4';
  g.lineWidth = 3;
  g.strokeRect(LEFT - 1.5, TOP - 1.5, CELL * SIZE + 3, CELL * SIZE + 3);

  if (state.lastMove) {
    const { fromX, fromY, toX, toY } = state.lastMove;
    g.strokeStyle = day ? 'rgba(60,40,0,.45)' : 'rgba(230,235,255,.45)';
    g.lineWidth = 2;
    g.setLineDash([5, 5]);
    for (const [x, y] of [[fromX, fromY], [toX, toY]]) g.strokeRect(LEFT + x * CELL + 2, TOP + y * CELL + 2, CELL - 4, CELL - 4);
    g.setLineDash([]);
  }

  const chosen = state.pieces.find(p => p.id === ui.selected);
  if (chosen) {
    g.fillStyle = day ? 'rgba(20,90,200,.28)' : 'rgba(255,255,255,.28)';
    g.fillRect(LEFT + chosen.x * CELL, TOP + chosen.y * CELL, CELL, CELL);
    for (const [x, y] of chosen.moves) {
      const [cx, cy] = centre(x, y);
      if (state.pieces.some(p => p.x === x && p.y === y)) {
        g.strokeStyle = '#e8321f'; g.lineWidth = 5;
        g.strokeRect(LEFT + x * CELL + 3, TOP + y * CELL + 3, CELL - 6, CELL - 6);
      } else {
        circle(g, cx, cy, 10);
        g.fillStyle = day ? '#1657c4' : '#ffffff';
        g.fill();
      }
    }
  }

  for (const p of state.pieces) {
    let [x, y] = centre(p.x, p.y);
    const slide = ui.slide?.id === p.id ? Math.min(1, (now - ui.slide.start) / 260) : 1;
    if (slide < 1 && !calm.matches) {
      const [fx, fy] = centre(ui.slide.x, ui.slide.y), ease = 1 - (1 - slide) ** 3;
      x = fx + (x - fx) * ease;
      y = fy + (y - fy) * ease;
    }
    const type = pieceType(state, p.side, p.letter);
    token(g, state, p.side, type, x, y - 4, 25);
    if (p.jailed) {
      const bars = grow => {
        for (let i = -2; i <= 2; i++) g.fillRect(x + i * 12 - 1.5 - grow, y - 28 - grow, 3 + 2 * grow, 48 + 2 * grow);
        g.fillRect(x - 27 - grow, y - 30 - grow, 54 + 2 * grow, 4 + 2 * grow);
      };
      g.fillStyle = INK;
      bars(1.5);
      g.fillStyle = '#dfe5f0';
      bars(0);
    }
    const part = p.health / type.health;
    bar(g, x - 20, y + 23, 40, 5, part, healthColor(part));
  }

  // Beaten pieces wait at the sides of the board.
  for (const side of [0, 1]) {
    const gone = state.fallen.filter(f => f.side === side);
    if (!gone.length) continue;
    text(g, 'Beaten', side === 0 ? 76 : 824, 24, 15, day ? '#40566a' : '#b3b9e0');
    g.globalAlpha = 0.65;
    gone.forEach((f, n) => token(g, state, side, pieceType(state, side, f.letter), ...waiting(side, n), 19));
    g.globalAlpha = 1;
  }

  // While casting a spell, everything you can pick has a pink ring.
  if (ui.aim) {
    g.lineWidth = 4;
    g.strokeStyle = '#ff3fa4';
    for (const [x, y] of ui.aim.squares) { circle(g, ...centre(x, y), 29); g.stroke(); }
    for (const side of [0, 1])
      state.fallen.filter(f => f.side === side).forEach((f, n) => { if (ui.aim.ids.includes(f.id)) { circle(g, ...waiting(side, n), 23); g.stroke(); } });
  }

  const hover = ui.hover && state.pieces.find(p => p.x === ui.hover.x && p.y === ui.hover.y);
  if (hover) infoBox(g, state, hover);
}

function infoBox(g, state, p) {
  const type = pieceType(state, p.side, p.letter), style = { ground: 'on the ground', fly: 'flying', teleport: 'teleporting' }[type.style];
  const lines = [`Health ${p.health} of ${type.health}`, `Moves ${type.move}, ${style}`, type.copies ? 'Copies whatever it fights' : `Attack: ${type.attack.name}`];
  if (type.caster) lines.push('Can cast spells');
  if (p.jailed) lines.push('Imprisoned');
  g.font = `400 15px ${FONT}`;
  const w = Math.max(150, ...lines.map(l => g.measureText(l).width)) + 28, h = 40 + lines.length * 20;
  const [cx, cy] = centre(p.x, p.y);
  // Open towards the player's own end, so the box doesn't cover the squares they might move to.
  const x = Math.max(6, Math.min(894 - w, p.x > 4 ? cx + 34 : cx - w - 34)), y = Math.max(6, Math.min(614 - h, cy > 310 ? cy - h - 34 : cy + 34));
  g.fillStyle = '#fffdf5';
  g.strokeStyle = INK;
  g.lineWidth = 2;
  g.beginPath(); g.roundRect(x, y, w, h, 6); g.fill(); g.stroke();
  text(g, type.name, x + 14, y + 20, 18, INK, 'left', 700);
  lines.forEach((l, i) => text(g, l, x + 14, y + 43 + i * 20, 15, INK, 'left', 400));
}
