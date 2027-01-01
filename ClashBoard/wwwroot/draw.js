// Paints the board. Battles are painted by fight.js. Nothing in here changes the game.
import { sprite } from './sprites.js';
import { calm, hex, blend, glow, tube, lines, ring, polygon, racers, bloom } from './neon.js';

const CELL = 66, LEFT = 153, TOP = 13, SIZE = 9, WHOLE = CELL * SIZE;
export const INK = '#04070f';
const FONT = 'Bahnschrift, "Segoe UI", system-ui, sans-serif', POWER = '#5dffb0', SPELL = '#ff4fd8', DANGER = '#ff3b52';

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

export function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, Math.PI * 2); }

// A picture file in wwwroot/art, such as "knight.png", is used instead of the one in sprites.js.
const pictures = new Map();
export function picture(state, name, side, armed = true) {
  name = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const file = name + '.png';
  if (!state.art.includes(file)) return sprite(name, state.armies[side].color, armed);
  if (!pictures.has(file)) { const img = new Image(); img.src = 'art/' + file; pictures.set(file, img); }
  const img = pictures.get(file);
  return img.complete && img.naturalWidth ? img : null;
}

/** Draws a creature with its feet at x, y. "size" is its height, not counting the glow around it. */
export function stand(g, img, x, y, size, facingLeft = false) {
  const wide = img.naturalWidth || img.width, high = img.naturalHeight || img.height, edge = img.edge ?? 0;
  const scale = size / (Math.max(wide, high) * (1 - 2 * edge));
  g.save();
  g.translate(x, y);
  if (facingLeft) g.scale(-1, 1);
  g.drawImage(img, -wide * scale / 2, -high * scale * (1 - edge), wide * scale, high * scale);
  g.restore();
}

// Sun pieces stand on a round pad and Night pieces on a six-sided one, so the sides differ by shape as well as colour.
function pad(g, side, color, x, y, r, now, busy) {
  const spin = calm.matches ? 0 : now / 2600 * (side ? -1 : 1);
  glow(g, x, y, r * 1.7, color, busy ? 0.7 : 0.38);
  const shape = side === 0 ? (() => { const p = new Path2D(); p.ellipse(x, y, r, r * 0.42, 0, 0, Math.PI * 2); return p; })() : polygon(x, y, r * 1.06, 6, 0, 0.45);
  g.fillStyle = blend('#060b18', color, 0.22); g.fill(shape);
  g.lineWidth = 2; g.strokeStyle = color; g.stroke(shape);
  g.fillStyle = blend(color, '#ffffff', 0.6);
  for (let i = 0; i < 3; i++) { const a = spin + i * Math.PI * 2 / 3; circle(g, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.42, 1.6); g.fill(); }
}

function token(g, state, side, { letter, name }, x, y, r, now = 0, { hover = 0, busy = false } = {}) {
  const color = hex(state.armies[side].color), img = picture(state, name, side);
  pad(g, side, color, x, y + r * 0.8, r * 0.98, now, busy);
  if (img) { stand(g, img, x, y + r * 0.9 - hover, r * 2.12, side === 1); return; }
  // No picture yet: a glowing letter.
  const p = side === 0 ? ring(x, y - 2 - hover, r * 0.72) : polygon(x, y - 2 - hover, r * 0.8, 6);
  g.fillStyle = blend('#060b18', color, 0.25); g.fill(p);
  tube(g, p, color, 2);
  text(g, letter, x, y - 1 - hover, r * 0.95, '#ffffff', 'center', 700);
}

export function bar(g, x, y, w, h, part, color) {
  part = Math.max(0, Math.min(1, part));
  g.fillStyle = INK;
  g.fillRect(x - 1.5, y - 1.5, w + 3, h + 3);
  g.fillStyle = '#22304b';
  g.fillRect(x, y, w, h);
  g.fillStyle = color;
  g.fillRect(x, y, w * part, h);
  g.fillStyle = 'rgba(255,255,255,.45)';
  g.fillRect(x, y, w * part, h * 0.3);
}
export const healthColor = part => part > 0.6 ? '#3dffa0' : part > 0.3 ? '#ffd23d' : '#ff3b52';

// ---- The board ----

// The parts that never move are painted once for day and once for night.
const boards = new Map();
function board(light, detail) {
  const key = light + detail;
  if (boards.has(key)) return boards.get(key);
  if (boards.size > 5) boards.clear();
  const image = document.createElement('canvas'), g = image.getContext('2d');
  image.width = 900 * detail; image.height = 620 * detail;
  g.scale(detail, detail);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const px = LEFT + x * CELL, py = TOP + y * CELL, pale = (x + y) % 2 === 0;
      const tile = g.createLinearGradient(px, py, px + CELL, py + CELL);
      tile.addColorStop(0, blend(pale ? '#14233d' : '#070d1a', light, pale ? 0.13 : 0.04));
      tile.addColorStop(1, blend(pale ? '#0e1a30' : '#050914', light, pale ? 0.06 : 0.02));
      g.fillStyle = tile; g.fillRect(px, py, CELL, CELL);
      if (pale) { // a scrap of circuit in the corner
        g.strokeStyle = light + '30'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(px + 7, py + 20); g.lineTo(px + 7, py + 7); g.lineTo(px + 20, py + 7);
        g.moveTo(px + CELL - 7, py + CELL - 20); g.lineTo(px + CELL - 7, py + CELL - 7); g.lineTo(px + CELL - 20, py + CELL - 7); g.stroke();
      }
    }
  g.globalAlpha = 0.5;
  for (let i = 1; i < SIZE; i++) {
    g.strokeStyle = light; g.lineWidth = 1;
    g.beginPath(); g.moveTo(LEFT + i * CELL, TOP); g.lineTo(LEFT + i * CELL, TOP + WHOLE); g.moveTo(LEFT, TOP + i * CELL); g.lineTo(LEFT + WHOLE, TOP + i * CELL); g.stroke();
  }
  g.globalAlpha = 1;
  const edge = new Path2D(); edge.rect(LEFT - 2, TOP - 2, WHOLE + 4, WHOLE + 4);
  tube(g, edge, light, 2.5);
  for (const [x, y, sx, sy] of [[LEFT, TOP, 1, 1], [LEFT + WHOLE, TOP, -1, 1], [LEFT, TOP + WHOLE, 1, -1], [LEFT + WHOLE, TOP + WHOLE, -1, -1]])
    tube(g, lines([x - 8 * sx, y + 44 * sy], [x - 8 * sx, y - 8 * sy], [x + 44 * sx, y - 8 * sy]), light, 2.5);
  boards.set(key, image);
  return image;
}

export function drawBoard(g, state, ui, now) {
  const light = hex(state.armies[state.isDay ? 0 : 1].color), still = calm.matches;
  const pulse = still ? 0.5 : 0.5 + 0.5 * Math.sin(now / 600);
  g.clearRect(0, 0, 900, 620);
  g.lineJoin = g.lineCap = 'round';
  g.drawImage(board(light, g.canvas.width / 900), 0, 0, 900, 620);
  racers(g, now, light, { left: LEFT, top: TOP, width: WHOLE, height: WHOLE, cell: CELL, count: 8 });

  for (const [x, y] of state.power) {
    const [cx, cy] = centre(x, y), turn = still ? 0 : now / 3000;
    const taken = state.pieces.some(p => p.x === x && p.y === y); // quieter under a piece, so the piece stands out
    glow(g, cx, cy, CELL * 0.75, POWER, (0.35 + 0.35 * pulse) * (taken ? 0.4 : 1));
    tube(g, polygon(cx, cy, 41, 4, Math.PI / 4), POWER, 1.6, 0.9);
    if (taken) continue;
    tube(g, polygon(cx, cy, 20 + pulse * 3, 3, turn), POWER, 1.3, 0.7);
    tube(g, polygon(cx, cy, 20 + pulse * 3, 3, -turn), POWER, 1.3, 0.7);
  }

  if (state.lastMove) {
    const { fromX, fromY, toX, toY } = state.lastMove, [x, y] = centre(fromX, fromY), [ex, ey] = centre(toX, toY);
    g.setLineDash([3, 9]); g.lineDashOffset = still ? 0 : -now / 40;
    g.strokeStyle = 'rgba(210,235,255,.4)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
    g.setLineDash([]);
  }

  const chosen = state.pieces.find(p => p.id === ui.selected);
  if (chosen) {
    const color = hex(state.armies[chosen.side].color);
    g.fillStyle = color + '38';
    g.fillRect(LEFT + chosen.x * CELL + 1, TOP + chosen.y * CELL + 1, CELL - 2, CELL - 2);
    for (const [x, y] of chosen.moves) {
      const [cx, cy] = centre(x, y);
      if (state.pieces.some(p => p.x === x && p.y === y)) { // an enemy: lock on
        const r = 29 + pulse * 3, turn = still ? 0 : now / 900;
        glow(g, cx, cy, 46, DANGER, 0.5);
        for (let i = 0; i < 4; i++) tube(g, ring(cx, cy, r, turn + i * Math.PI / 2, turn + i * Math.PI / 2 + 0.9), DANGER, 3);
      } else {
        glow(g, cx, cy, 24, color, 0.6);
        const spot = polygon(cx, cy, 8 + pulse * 2, 4);
        g.fillStyle = '#ffffff'; g.fill(spot);
        tube(g, polygon(cx, cy, 15, 4), color, 1.5, 0.8);
      }
    }
  }

  // Further down the board is nearer, so draw from top to bottom.
  for (const p of [...state.pieces].sort((a, b) => a.y - b.y)) {
    let [x, y] = centre(p.x, p.y);
    const color = hex(state.armies[p.side].color);
    const slide = ui.slide?.id === p.id ? Math.min(1, (now - ui.slide.start) / 320) : 1;
    if (ui.slide?.id === p.id && !still) {
      const [fx, fy] = centre(ui.slide.x, ui.slide.y), ease = 1 - (1 - slide) ** 3;
      const start = ui.slide.start;
      x = fx + (x - fx) * ease;
      y = fy + (y - fy) * ease;
      const age = (now - start) / 1100;
      if (age < 1) tube(g, lines([fx, fy + 18], [x, y + 18]), color, 5 * (1 - age) + 0.5, 1 - age);
    }
    const type = pieceType(state, p.side, p.letter), busy = p.id === ui.selected || p.moves.length > 0;
    const hover = still ? 0 : (type.style === 'ground' ? 0 : 3 + 2 * Math.sin(now / 420 + p.id)) + (p.id === ui.selected ? 4 : 0);
    if (p.id === ui.selected) { // a column of light
      const beam = g.createLinearGradient(0, y + 20, 0, y - 44);
      beam.addColorStop(0, color + 'aa'); beam.addColorStop(1, color + '00');
      g.fillStyle = beam; g.fillRect(x - 25, y - 44, 50, 64);
    }
    token(g, state, p.side, type, x, y - 5, 25, now, { hover, busy });
    if (p.jailed) { // a cage of light
      for (let i = -2; i <= 2; i++) tube(g, lines([x + i * 12, y - 28], [x + i * 12, y + 19]), SPELL, 1.8);
      tube(g, lines([x - 27, y - 29], [x + 27, y - 29]), SPELL, 2.5);
    }
    const part = p.health / type.health;
    bar(g, x - 21, y + 25, 42, 4, part, healthColor(part));
  }

  // Beaten pieces wait at the sides of the board.
  for (const side of [0, 1]) {
    const gone = state.fallen.filter(f => f.side === side);
    if (!gone.length) continue;
    text(g, 'BEATEN', side === 0 ? 76 : 824, 24, 13, '#93a9c4');
    g.globalAlpha = 0.5;
    gone.forEach((f, n) => token(g, state, side, pieceType(state, side, f.letter), ...waiting(side, n), 19));
    g.globalAlpha = 1;
  }

  // While casting a spell, everything you can pick has a pink ring.
  if (ui.aim) {
    const turn = still ? 0 : now / 700, target = (x, y, r) => { glow(g, x, y, r * 1.6, SPELL, 0.4); tube(g, polygon(x, y, r + pulse * 2, 6, turn), SPELL, 2.5); };
    for (const [x, y] of ui.aim.squares) target(...centre(x, y), 27);
    for (const side of [0, 1])
      state.fallen.filter(f => f.side === side).forEach((f, n) => { if (ui.aim.ids.includes(f.id)) target(...waiting(side, n), 21); });
  }
  bloom(g, 0.38);

  const hover = ui.hover && state.pieces.find(p => p.x === ui.hover.x && p.y === ui.hover.y);
  if (hover) infoBox(g, state, hover);
}

function infoBox(g, state, p) {
  const type = pieceType(state, p.side, p.letter), style = { ground: 'on the ground', fly: 'flying', teleport: 'teleporting' }[type.style], color = hex(state.armies[p.side].color);
  const words = [`Health ${p.health} of ${type.health}`, `Moves ${type.move}, ${style}`, type.copies ? 'Copies whatever it fights' : `Weapon: ${type.attack.name}`];
  if (type.powers.length) words.push(`Powers: ${type.powers.map(power => power.name).join(', ')}`);
  if (type.armor) words.push(`Armour: every hit hurts ${type.armor} less`);
  if (type.inspires) words.push(`Friends fighting beside it: +${type.inspires} health`);
  if (type.dread) words.push(`Enemies fighting beside it: -${type.dread} health`);
  if (type.mends) words.push(`Mends hurt friends beside it: +${type.mends} a turn`);
  if (type.feeds) words.push('Wins a battle: back to full health');
  if (type.caster) words.push('Can cast spells');
  if (p.jailed) words.push('Imprisoned');
  g.font = `400 15px ${FONT}`;
  const w = Math.max(150, ...words.map(l => g.measureText(l).width)) + 30, h = 42 + words.length * 20;
  const [cx, cy] = centre(p.x, p.y);
  // Open towards the player's own end, so the box doesn't cover the squares they might move to.
  const x = Math.max(6, Math.min(894 - w, p.x > 4 ? cx + 34 : cx - w - 34)), y = Math.max(6, Math.min(614 - h, cy > 310 ? cy - h - 34 : cy + 34));
  const box = lines([x, y], [x + w, y], [x + w, y + h - 14], [x + w - 14, y + h], [x, y + h]); box.closePath();
  g.fillStyle = 'rgba(6,11,23,.95)'; g.fill(box);
  tube(g, box, color, 1.5, 0.9);
  text(g, type.name.toUpperCase(), x + 15, y + 21, 17, blend(color, '#ffffff', 0.35), 'left', 700);
  words.forEach((l, i) => text(g, l, x + 15, y + 45 + i * 20, 15, '#eaf6ff', 'left', 400));
}
