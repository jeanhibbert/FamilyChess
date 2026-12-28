// Everything that gets painted on the canvas. Nothing in here changes the game.
const CELL = 66, LEFT = 153, TOP = 13, SIZE = 9;
const INK = '#171a2b';
const FONT = 'Bahnschrift, "Segoe UI", system-ui, sans-serif';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const centre = (x, y) => [LEFT + (x + 0.5) * CELL, TOP + (y + 0.5) * CELL];
const pieceType = (state, side, letter) => state.armies[side].pieces.find(p => p.letter === letter);

export function squareAt(px, py) {
  const x = Math.floor((px - LEFT) / CELL), y = Math.floor((py - TOP) / CELL);
  return x >= 0 && x < SIZE && y >= 0 && y < SIZE ? { x, y } : null;
}

function text(g, words, x, y, size, color, align = 'center', weight = 600) {
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(words, x, y);
}

function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); }

// Sun tokens have a wavy sunburst edge and Night tokens have sharp spikes, so the sides differ by shape as well as colour.
function token(g, state, side, letter, x, y, r) {
  g.beginPath();
  if (side === 0)
    for (let i = 0; i <= 72; i++) {
      const a = i / 72 * Math.PI * 2, rr = r * (0.97 + 0.04 * Math.cos(a * 14));
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
  else
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2 - Math.PI / 2, rr = r * (i % 2 ? 0.8 : 1.13);
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
  g.closePath();
  g.fillStyle = state.armies[side].color;
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = INK;
  g.stroke();
  circle(g, x, y, r * 0.68);
  g.fillStyle = side === 0 ? '#fff4d6' : '#241a52';
  g.fill();
  text(g, letter, x, y + 1, r * 0.95, side === 0 ? '#3a2500' : '#efeaff', 'center', 700);
}

function bar(g, x, y, w, h, part, color) {
  g.fillStyle = INK;
  g.fillRect(x - 1.5, y - 1.5, w + 3, h + 3);
  g.fillStyle = '#4a4f6b';
  g.fillRect(x, y, w, h);
  g.fillStyle = color;
  g.fillRect(x, y, w * Math.max(0, Math.min(1, part)), h);
}
const healthColor = part => part > 0.6 ? '#4fc96b' : part > 0.3 ? '#f5c542' : '#f0563f';

// ---- The board ----

export function drawBoard(g, state, ui, now) {
  g.clearRect(0, 0, 900, 620);
  const tiles = ['#f6e7bd', '#e5cd92'];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      g.fillStyle = tiles[(x + y) % 2];
      g.fillRect(LEFT + x * CELL, TOP + y * CELL, CELL, CELL);
    }

  const pulse = calm.matches ? 0.5 : 0.5 + 0.5 * Math.sin(now / 600);
  for (const [x, y] of state.power) {
    const [cx, cy] = centre(x, y), glow = g.createRadialGradient(cx, cy, 8, cx, cy, CELL * 0.62);
    glow.addColorStop(0, '#17b6a8');
    glow.addColorStop(1, '#17b6a800');
    g.globalAlpha = 0.55 + 0.4 * pulse;
    g.fillStyle = glow;
    g.fillRect(LEFT + x * CELL, TOP + y * CELL, CELL, CELL);
    g.globalAlpha = 1;
    g.strokeStyle = '#08766d';
    g.lineWidth = 2.5;
    g.strokeRect(LEFT + x * CELL + 4, TOP + y * CELL + 4, CELL - 8, CELL - 8);
  }
  g.strokeStyle = '#5d4a1f';
  g.lineWidth = 3;
  g.strokeRect(LEFT - 1.5, TOP - 1.5, CELL * SIZE + 3, CELL * SIZE + 3);

  if (state.lastMove) {
    const { fromX, fromY, toX, toY } = state.lastMove;
    g.strokeStyle = 'rgba(60,40,0,.45)';
    g.lineWidth = 2;
    g.setLineDash([5, 5]);
    for (const [x, y] of [[fromX, fromY], [toX, toY]]) g.strokeRect(LEFT + x * CELL + 2, TOP + y * CELL + 2, CELL - 4, CELL - 4);
    g.setLineDash([]);
  }

  const chosen = state.pieces.find(p => p.id === ui.selected);
  if (chosen) {
    g.fillStyle = 'rgba(20,90,200,.28)';
    g.fillRect(LEFT + chosen.x * CELL, TOP + chosen.y * CELL, CELL, CELL);
    for (const [x, y] of chosen.moves) {
      const [cx, cy] = centre(x, y);
      if (state.pieces.some(p => p.x === x && p.y === y)) {
        g.strokeStyle = '#e8321f'; g.lineWidth = 5;
        g.strokeRect(LEFT + x * CELL + 3, TOP + y * CELL + 3, CELL - 6, CELL - 6);
      } else {
        circle(g, cx, cy, 10);
        g.fillStyle = '#1657c4';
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
    token(g, state, p.side, p.letter, x, y - 3, 24);
    const part = p.health / pieceType(state, p.side, p.letter).health;
    bar(g, x - 20, y + 23, 40, 5, part, healthColor(part));
  }

  // Beaten pieces wait at the sides of the board.
  for (const side of [0, 1]) {
    const gone = state.fallen.filter(f => f.side === side);
    if (!gone.length) continue;
    const x0 = side === 0 ? 34 : 782;
    text(g, 'Beaten', x0 + 42, 24, 15, '#40566a');
    g.globalAlpha = 0.6;
    gone.forEach((f, i) => token(g, state, side, f.letter, x0 + 18 + (i % 2) * 48, 58 + Math.floor(i / 2) * 48, 18));
    g.globalAlpha = 1;
  }

  const hover = ui.hover && state.pieces.find(p => p.x === ui.hover.x && p.y === ui.hover.y);
  if (hover) infoBox(g, state, hover);
}

function infoBox(g, state, p) {
  const type = pieceType(state, p.side, p.letter), style = { ground: 'on the ground', fly: 'flying', teleport: 'teleporting' }[type.style];
  const lines = [`Health ${p.health} of ${type.health}`, `Moves ${type.move}, ${style}`, `Attack: ${type.attack.name}`];
  g.font = `400 15px ${FONT}`;
  const w = Math.max(150, ...lines.map(l => g.measureText(l).width)) + 28, h = 100;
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

// ---- The arena ----

const mix = (a, b, t) => a + (b - a) * t;
const ATTACK_COLOR = ['#ffd257', '#c9a8ff'];

export function drawArena(g, state, fight, before, t, effects, now, hints) {
  g.clearRect(0, 0, 900, 620);
  g.save();
  g.beginPath(); g.roundRect(0, 0, 900, 620, 8); g.clip();
  g.fillStyle = INK;
  g.fillRect(0, 0, 900, 620);

  // The fighting area is 900x600 and is shrunk slightly to leave room for the health bars.
  g.save();
  const scale = 555 / 600;
  g.translate((900 - 900 * scale) / 2, 60);
  g.scale(scale, scale);
  g.beginPath(); g.rect(0, 0, 900, 600); g.clip();
  g.fillStyle = fight.suddenDeath ? '#e0926a' : '#d9c48b';
  g.fillRect(0, 0, 900, 600);
  g.strokeStyle = 'rgba(90,65,15,.16)';
  g.lineWidth = 2;
  for (let x = 75; x < 900; x += 75) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 600); g.stroke(); }
  for (let y = 75; y < 600; y += 75) { g.beginPath(); g.moveTo(0, y); g.lineTo(900, y); g.stroke(); }

  for (const [x, y, r] of fight.rocks) {
    circle(g, x, y + 5, r); g.fillStyle = 'rgba(0,0,0,.3)'; g.fill();
    circle(g, x, y, r); g.fillStyle = '#85786a'; g.fill();
    g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
    circle(g, x - r * 0.25, y - r * 0.3, r * 0.4); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill();
  }

  for (const w of fight.waves) {
    circle(g, w.x, w.y, w.r);
    g.globalAlpha = Math.max(0.15, 1 - w.r / w.max);
    g.lineWidth = 12; g.strokeStyle = ATTACK_COLOR[w.owner]; g.stroke();
    g.globalAlpha = 1;
  }

  fight.fighters.forEach((f, i) => {
    const old = before.fighters[i], x = mix(old.x, f.x, t), y = mix(old.y, f.y, t);
    g.globalAlpha = f.health <= 0 ? 0.35 : 1;
    if (f.slowed) { circle(g, x, y, 31); g.fillStyle = 'rgba(120,215,255,.55)'; g.fill(); }
    if (f.dashing) { circle(g, x, y, 30); g.lineWidth = 5; g.strokeStyle = ATTACK_COLOR[i]; g.stroke(); }
    if (f.shielded) { circle(g, x, y, 36); g.fillStyle = 'rgba(255,255,255,.6)'; g.fill(); }
    token(g, state, i, f.letter, x, y, 24);
    // The little arrow shows which way the next attack will go.
    g.save();
    g.translate(x, y); g.rotate(f.angle);
    g.beginPath(); g.moveTo(40, 0); g.lineTo(29, -7); g.lineTo(29, 7); g.closePath();
    g.fillStyle = f.ready >= 1 ? '#ffffff' : 'rgba(255,255,255,.35)'; g.fill();
    g.lineWidth = 2; g.strokeStyle = INK; g.stroke();
    g.restore();
    g.globalAlpha = 1;
  });

  for (const s of fight.shots) {
    const old = before.shots.find(o => o.id === s.id) ?? s, x = mix(old.x, s.x, t), y = mix(old.y, s.y, t);
    g.fillStyle = ATTACK_COLOR[s.owner]; g.strokeStyle = INK; g.lineWidth = 2;
    if (s.size >= 14 || s.homing) {
      circle(g, x, y, s.size); g.fill(); g.stroke();
      if (s.homing) { g.fillStyle = INK; circle(g, x - 4, y - 2, 2.5); g.fill(); circle(g, x + 4, y - 2, 2.5); g.fill(); }
    } else {
      g.save();
      g.translate(x, y); g.rotate(s.angle);
      g.beginPath(); g.moveTo(s.size + 8, 0); g.lineTo(-s.size - 6, -s.size); g.lineTo(-s.size - 6, s.size); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
  }

  for (const e of effects) {
    const age = (now - e.start) / e.life;
    if (age < 0 || age >= 1) continue;
    g.globalAlpha = 1 - age;
    if (e.kind === 'swing') {
      g.beginPath(); g.moveTo(e.x, e.y); g.arc(e.x, e.y, e.range, e.angle - e.arc / 2, e.angle + e.arc / 2); g.closePath();
      g.fillStyle = ATTACK_COLOR[e.who]; g.globalAlpha *= 0.75; g.fill();
    } else if (e.kind === 'hit') {
      circle(g, e.x, e.y, 26 + age * 22); g.lineWidth = 5; g.strokeStyle = '#ff4a36'; g.stroke();
      text(g, `-${e.amount}`, e.x, e.y - 38 - age * 22, 24, '#8f1405', 'center', 700);
    } else {
      circle(g, e.x, e.y, 4 + age * 12); g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.stroke();
    }
    g.globalAlpha = 1;
  }

  const big = (words, under) => {
    g.fillStyle = 'rgba(23,26,43,.82)';
    g.fillRect(0, 80, 900, under ? 150 : 120);
    text(g, words, 450, under ? 135 : 142, 60, '#ffffff', 'center', 700);
    if (under) text(g, under, 450, 196, 20, '#d5d9f5', 'center', 400);
  };
  if (!state.ready) big('Paused', 'Waiting for a player to come back');
  else if (fight.over) {
    const left = fight.fighters.findIndex(f => f.health > 0);
    big(left < 0 ? 'Double knockout!' : `${state.armies[left].name} wins the fight!`);
  } else if (fight.countdown > 0) big(fight.countdown > 2 ? 'BATTLE!' : String(Math.ceil(fight.countdown)), hints);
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
    g.fillStyle = '#8f1405';
    g.fillRect(350, 72, 200, 28);
    text(g, 'SUDDEN DEATH', 450, 87, 18, '#ffffff', 'center', 700);
  }
  g.restore();
}
