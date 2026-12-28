// The browser's job: draw what the server says is happening, and send the player's clicks and key presses.
import { connect } from './net.js';
import { drawBoard, drawArena, squareAt } from './draw.js';

const $ = id => document.getElementById(id);
const canvas = $('stage'), g = canvas.getContext('2d');
const ui = { selected: null, hover: null, slide: null };
const held = new Set(), sent = new Map(); // keys being pressed, and what we last told the server about them
let state = null, you = { seats: [], place: 0 }, online = false, choosing = true;
let fight = null, before = null, fightAt = 0, effects = [];

// A private ticket for this tab, so refreshing the page gets the same seat back.
const ticket = sessionStorage.ticket ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
$('name').value = localStorage.playerName ?? '';

const send = connect({
  onOpen() { online = true; send('Hello', ticket, $('name').value); },
  onLost() { online = false; held.clear(); sent.clear(); showWords(); },
  handlers: { state: newState, fight: newFrame },
});

function newState(next, me) {
  const old = state;
  state = next;
  you = me;
  if (!old && you.seats.length) choosing = false;
  if (old && next.lastMove && String(Object.values(next.lastMove)) !== String(Object.values(old.lastMove ?? {}))) startSlide(old, next);
  if (next.fight) {
    if (!old?.fight) { fight = before = null; effects = []; }
    newFrame(next.fight);
  } else { fight = before = null; held.clear(); sent.clear(); }
  if (!state.pieces.some(p => p.id === ui.selected && canMove(p))) ui.selected = null;
  showWords();
}

function startSlide(old, next) {
  const { fromX, fromY, toX, toY } = next.lastMove;
  const piece = next.pieces.find(p => p.x === toX && p.y === toY);
  if (next.fight || !piece) return;
  const was = old.pieces.find(p => p.id === piece.id);
  if (was && was.x === fromX && was.y === fromY) ui.slide = { id: piece.id, x: fromX, y: fromY, start: performance.now() };
}

function newFrame(frame) {
  const now = performance.now();
  before = fight ?? frame;
  fight = frame;
  fightAt = now;
  effects = effects.filter(e => now - e.start < e.life);
  for (const e of frame.events) {
    if (['swing', 'hit', 'bounce', 'fizzle'].includes(e.kind)) effects.push({ ...e, start: now, life: e.kind === 'hit' ? 550 : 200 });
  }
}

// ---- Words around the board ----

function showWords() {
  if (!state) { $('status').textContent = online ? '' : 'Connecting to the game...'; return; }
  document.title = $('title').textContent = state.title;
  document.body.style.setProperty('--sun', state.armies[0].color);
  document.body.style.setProperty('--legion', state.armies[1].color);

  for (const side of [0, 1]) {
    const box = $('army' + side), seat = state.seats[side], count = state.pieces.filter(p => p.side === side).length;
    box.classList.toggle('turn', state.turn === side && !state.over);
    box.querySelector('h2').textContent = state.armies[side].name;
    box.querySelector('.who').textContent = !seat ? 'Waiting for a player' : seat.name + (you.seats.includes(side) ? ' (you)' : '') + (seat.online ? '' : ', disconnected');
    box.querySelector('.count').textContent = `${count} piece${count === 1 ? '' : 's'} left`;
  }
  const whose = you.seats.length === 1 && you.seats[0] === state.turn ? 'Your turn.' : `${state.armies[state.turn].name}'s turn.`;
  $('status').textContent = !online ? 'Lost the connection. Trying again...'
    : state.over || state.fight ? state.message
    : !state.ready ? 'Waiting for both sides to have a player.'
    : `${state.message} ${whose}`;

  $('watchers').textContent = state.watchers.length ? `Watching: ${state.watchers.join(', ')}.` + (you.place ? ` You're number ${you.place} in line to play the winner.` : '') : '';
  $('new').disabled = !you.seats.length;
  $('join').hidden = !choosing;
  const taken = state.seats.map((seat, side) => seat?.online && !you.seats.includes(side));
  ['sun', 'night'].forEach((choice, side) => {
    const button = document.querySelector(`[data-choice=${choice}]`);
    button.disabled = taken[side];
    button.textContent = `Play ${state.armies[side].name}` + (taken[side] ? ` (${state.seats[side].name} is here)` : '');
  });
  document.querySelector('[data-choice=both]').disabled = taken[0] || taken[1];
  $('lan').textContent = state.lanUrls.length ? `To join from another PC in the house, open ${state.lanUrls.join(' or ')}` : '';
}

$('join').addEventListener('submit', e => e.preventDefault());
$('join').addEventListener('click', e => {
  const choice = e.target.dataset?.choice;
  if (!choice) return;
  localStorage.playerName = $('name').value.trim();
  choosing = false;
  sent.clear();
  send('Sit', choice, $('name').value);
});
$('seat').addEventListener('click', () => { choosing = !choosing; showWords(); });
$('new').addEventListener('click', () => { if (state.over || confirm('Start again from the beginning?')) send('NewGame'); });

// ---- Board clicks ----

function canMove(p) { return state.ready && you.seats.includes(p.side) && p.side === state.turn && p.moves.length > 0; }
function pointed(e) {
  const r = canvas.getBoundingClientRect();
  return squareAt((e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height);
}
canvas.addEventListener('pointermove', e => {
  ui.hover = pointed(e);
  const p = state && !fight && ui.hover && state.pieces.find(p => p.x === ui.hover.x && p.y === ui.hover.y);
  canvas.style.cursor = p && canMove(p) ? 'pointer' : '';
});
canvas.addEventListener('pointerleave', () => { ui.hover = null; });
canvas.addEventListener('click', e => {
  const sq = pointed(e);
  if (!state || fight || choosing || !sq) return;
  const chosen = state.pieces.find(p => p.id === ui.selected);
  if (chosen?.moves.some(([x, y]) => x === sq.x && y === sq.y)) {
    send('Move', chosen.id, sq.x, sq.y);
    ui.selected = ui.hover = null;
    return;
  }
  const piece = state.pieces.find(p => p.x === sq.x && p.y === sq.y);
  ui.selected = piece && piece.id !== ui.selected && canMove(piece) ? piece.id : null;
});

// ---- Arena keys ----

const LEFT_KEYS = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Space: 'fire' };
const RIGHT_KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'fire', NumpadEnter: 'fire' };

function steer() {
  for (const side of you.seats) {
    // Sharing a keyboard: each side has its own keys. On your own PC, either set works.
    const maps = you.seats.length === 2 ? [side === 0 ? LEFT_KEYS : RIGHT_KEYS] : [LEFT_KEYS, RIGHT_KEYS];
    const down = new Set(maps.flatMap(m => Object.keys(m).filter(k => held.has(k)).map(k => m[k])));
    const order = [side, down.has('right') - down.has('left'), down.has('down') - down.has('up'), down.has('fire')];
    if (sent.get(side) === String(order)) continue;
    sent.set(side, String(order));
    send('Steer', ...order);
  }
}
addEventListener('keydown', e => {
  if (!fight || choosing || !(e.code in LEFT_KEYS || e.code in RIGHT_KEYS) || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  held.add(e.code);
  steer();
});
addEventListener('keyup', e => { if (held.delete(e.code)) steer(); });
addEventListener('blur', () => { held.clear(); if (fight) steer(); });

const hints = () => you.seats.length === 2 ? 'Left: W A S D and Space.  Right: arrow keys and Enter.'
  : you.seats.length ? 'Move with W A S D, attack with Space.' : 'Enjoy the show!';

// ---- Draw, about 60 times a second ----

function paint(now) {
  if (state) {
    // Frames arrive 30 times a second; sliding between the last two makes movement smooth.
    if (fight) drawArena(g, state, fight, before, Math.max(0, Math.min(1, (now - fightAt) / 33)), effects, now, hints());
    else drawBoard(g, state, ui, now);
  }
  requestAnimationFrame(paint);
}
showWords();
requestAnimationFrame(paint);
