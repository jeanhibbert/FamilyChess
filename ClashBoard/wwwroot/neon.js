// The light workshop: everything that glows is made here. draw.js and fight.js both use it.
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
const TAU = Math.PI * 2;

// Turns any colour, such as "orange", into #rrggbb, so it can be faded and mixed.
const known = new Map(), tester = document.createElement('canvas').getContext('2d');
export function hex(color) {
  if (!known.has(color)) { tester.fillStyle = '#ffffff'; tester.fillStyle = color; known.set(color, tester.fillStyle.startsWith('#') ? tester.fillStyle : '#ffffff'); }
  return known.get(color);
}
/** Mixes two colours. 0 is all the first, 1 is all the second. */
export function blend(a, b, t) {
  const [x, y] = [hex(a), hex(b)].map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/** A soft ball of light. Each colour is painted once and then reused. */
const lights = new Map();
export function glow(g, x, y, r, color, alpha = 1) {
  color = hex(color);
  if (!lights.has(color)) {
    const image = document.createElement('canvas'), c = image.getContext('2d');
    image.width = image.height = 128;
    const light = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, strength] of [[0, 'ff'], [0.2, '99'], [0.5, '33'], [1, '00']]) light.addColorStop(at, color + strength);
    c.fillStyle = light; c.fillRect(0, 0, 128, 128);
    lights.set(color, image);
  }
  const mode = g.globalCompositeOperation, was = g.globalAlpha;
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = was * Math.max(0, Math.min(1, alpha));
  g.drawImage(lights.get(color), x - r, y - r, r * 2, r * 2);
  g.globalAlpha = was; g.globalCompositeOperation = mode;
}

/** Strokes a path like a neon tube: a wide faint glow, the colour, then a white-hot middle. */
export function tube(g, path, color, width = 3, alpha = 1) {
  color = hex(color);
  const was = g.globalAlpha, mode = g.globalCompositeOperation;
  g.globalCompositeOperation = 'lighter';
  for (const [w, c, a] of [[width * 4, color, 0.13], [width * 2.1, color, 0.3], [width, color, 1], [width * 0.4, '#ffffff', 0.85]]) {
    g.globalAlpha = was * alpha * a; g.lineWidth = w; g.strokeStyle = c; g.stroke(path);
  }
  g.globalAlpha = was; g.globalCompositeOperation = mode;
}
export function lines(...points) {
  const p = new Path2D();
  points.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y));
  return p;
}
export function ring(x, y, r, from = 0, to = TAU) { const p = new Path2D(); p.arc(x, y, Math.max(0, r), from, to); return p; }
export function polygon(x, y, r, sides, turn = 0, squash = 1) {
  const p = new Path2D();
  for (let i = 0; i < sides; i++) p.lineTo(x + Math.cos(i / sides * TAU + turn) * r, y + Math.sin(i / sides * TAU + turn) * r * squash);
  p.closePath();
  return p;
}

/** Little lights that race along the lines of a grid. */
export function racers(g, now, color, { left, top, width, height, cell, count = 10 }) {
  if (calm.matches) return;
  const across = Math.round(width / cell), down = Math.round(height / cell);
  g.save();
  g.beginPath(); g.rect(left, top, width, height); g.clip();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const flat = i % 2 === 0, far = flat ? width : height, speed = 0.09 + (i * 37 % 11) * 0.012, tail = 90;
    const trip = (now * speed + i * 377) / (far + tail * 2), lap = Math.floor(trip), back = i % 4 > 1;
    let at = (trip - lap) * (far + tail * 2) - tail;
    if (back) at = far - at;
    const lane = 1 + (i * 7 + lap * 5) % ((flat ? down : across) - 1), end = at + (back ? tail : -tail);
    const [x, y, ex, ey] = flat ? [left + at, top + lane * cell, left + end, top + lane * cell] : [left + lane * cell, top + at, left + lane * cell, top + end];
    const fade = g.createLinearGradient(x, y, ex, ey);
    fade.addColorStop(0, hex(color)); fade.addColorStop(1, hex(color) + '00');
    g.strokeStyle = fade; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
    glow(g, x, y, 9, color, 0.9);
  }
  g.restore();
}

/** Makes bright things spill light: adds a small, blurry copy of the whole picture on top of itself. */
const copies = [document.createElement('canvas'), document.createElement('canvas')];
export function bloom(g, strength = 0.5) {
  let from = g.canvas;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'lighter';
  g.imageSmoothingQuality = 'high';
  copies.forEach((c, i) => {
    const w = Math.ceil(900 / (i ? 14 : 5)), h = Math.ceil(620 / (i ? 14 : 5));
    if (c.width !== w) { c.width = w; c.height = h; }
    const s = c.getContext('2d');
    s.globalCompositeOperation = 'copy'; s.imageSmoothingQuality = 'high';
    s.drawImage(from, 0, 0, w, h);
    from = c;
  });
  g.globalAlpha = strength * 0.55;
  for (const c of copies) g.drawImage(c, 0, 0, g.canvas.width, g.canvas.height);
  g.restore();
}
