// The browser's job: draw what the server says is happening, and send the player's clicks and key presses.
import { connect } from './net.js';
import { drawBoard, squareAt, fallenAt } from './draw.js';
import { drawFight, fightEvents, resetFight, toArena, TWISTS } from './fight.js';
import { drawFirst, firstEvents, resetFirst } from './first.js';
import { play, playEvent, toggle, music, hum } from './sound.js';

const $ = id => document.getElementById(id);
const canvas = $('stage'), g = canvas.getContext('2d');
const ui = { selected: null, hover: null, slide: null, aim: null };
const held = new Set(), sent = new Map(); // keys being pressed, and what we last told the server about them
let state = null, you = { seats: [], place: 0 }, online = false, choosing = true;
let casting = null; // the spell being aimed: { spell, first }
// A battle arrives as a stream of pictures. "fight" is the newest; "frames" keeps the last few so we can slide between them.
let fight = null, frames = [], lead = -Infinity;
const look = [0, Math.PI]; // first person: where each of our fighters is looking. Kept here so turning feels instant.
let mouseAim = false, mouse = [450, 310], voteUntil = 0, lastPaint = 0, lastBeat = 0;
const whizzed = new Set(); // enemy shots that have already whistled past us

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
    if (!old?.fight) startFight(next.fight);
    newFrame(next.fight);
  } else {
    music(null); hum(0); fight = null; frames = []; held.clear(); sent.clear();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }
  if (next.vote) {
    voteUntil = performance.now() + next.vote.left * 1000;
    if (!old?.vote) play('vote');
  }
  if (old && !next.lastMove && !next.fight && next.message !== old.message) play('spell');
  casting = null;
  if (next.over && old && !old.over) play('win');
  if (!state.pieces.some(p => p.id === ui.selected && canMove(p))) ui.selected = null;
  showWords();
}

function startSlide(old, next) {
  const { fromX, fromY, toX, toY } = next.lastMove;
  const piece = next.pieces.find(p => p.x === toX && p.y === toY);
  if (next.fight || !piece) return;
  play('move');
  const was = old.pieces.find(p => p.id === piece.id);
  if (was && was.x === fromX && was.y === fromY) ui.slide = { id: piece.id, x: fromX, y: fromY, start: performance.now() };
}

function startFight(frame) {
  play('battle');
  fight = null; frames = []; lead = -Infinity; whizzed.clear();
  resetFight(); resetFirst();
  frame.fighters.forEach((f, side) => { look[side] = f.angle; });
  // Looking around with the mouse needs the browser's permission. If it says no, a click on the arena asks again.
  if (frame.firstPerson && you.seats.length === 1) grabMouse();
}

function newFrame(frame) {
  const now = performance.now(), before = fight ?? frame;
  if (!before.over && frame.over) play('knockout');
  fight = frame;
  // The server numbers its pictures. From the number we know exactly when each one belongs, even if it arrives a little late.
  const at = frame.frame * frame.step * 1000;
  lead = at - now > lead || lead - (at - now) > 250 ? at - now : lead - 0.02;
  if (frames.at(-1)?.at === at) frames.pop();
  frames.push({ at, frame });
  if (frames.length > 8) frames.shift();
  for (const e of frame.events) {
    playEvent(e, frame.fighters[e.who]?.look);
    // A shadow step lands us behind the enemy, so turn to face it.
    if (e.kind === 'blink' && e.amount && you.seats.includes(e.who)) look[e.who] = e.angle;
  }
  // A shot that has just flown past one of our fighters.
  for (const s of frame.shots) {
    if (whizzed.has(s.id) || !you.seats.includes(1 - s.owner)) continue;
    const me = frame.fighters[1 - s.owner], dx = me.x - s.x, dy = me.y - s.y;
    if (Math.hypot(dx, dy) < 70 && Math.cos(s.angle) * dx + Math.sin(s.angle) * dy < 0) { whizzed.add(s.id); play('whizz'); }
  }
  // The music: grander when a king, queen or wizard is fighting, faster when somebody is nearly beaten.
  const close = frame.suddenDeath || frame.fighters.some(f => f.health < f.maxHealth * 0.3);
  music(frame.over ? null : close ? 'frantic' : frame.fighters.some(f => f.powers.length > 1) ? 'duel' : 'battle');
  (frame.firstPerson ? firstEvents : fightEvents)(frame, before, state);
}

/** Picks the two pictures either side of "now" and says how far between them we are. Showing things a moment late is what makes them smooth. */
function between(now) {
  const want = now + lead - 2.2 * fight.step * 1000;
  let n = frames.findIndex(f => f.at >= want);
  if (n < 0) n = frames.length - 1; // the next picture is late: carry on a little past the last one
  const b = frames[n], a = frames[n - 1] ?? b;
  return [b.frame, a.frame, a === b ? 1 : Math.max(0, Math.min(1.6, (want - a.at) / (b.at - a.at)))];
}

// ---- Words around the board ----

function showWords() {
  if (!state) { $('status').textContent = online ? '' : 'Connecting to the game...'; return; }
  document.body.className = state.isDay ? 'day' : 'night';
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
  $('pips').replaceChildren(...Array.from({ length: state.turnsPerPhase }, (_, i) => {
    const pip = document.createElement('i');
    pip.className = i < state.turnsUntilChange ? 'left' : '';
    return pip;
  }));
  const n = state.turnsUntilChange, strong = state.armies[state.isDay ? 0 : 1].name;
  $('phase').textContent = `${state.isDay ? 'Day' : 'Night'}: ${strong} +${state.dayNightBonus} health. ${state.isDay ? 'Night' : 'Day'} in ${n} turn${n === 1 ? '' : 's'}.`;

  const whose = you.seats.length === 1 && you.seats[0] === state.turn ? 'Your turn.' : `${state.armies[state.turn].name}'s turn.`;
  $('status').textContent = !online ? 'Lost the connection. Trying again...'
    : state.vote ? `${state.message} How shall they fight?`
    : state.fight?.twist in TWISTS ? `${state.message} ${TWISTS[state.fight.twist]}.`
    : state.over || state.fight ? state.message
    : !state.ready ? 'Waiting for both sides to have a player.'
    : casting ? `${casting.first ? casting.spell.hint2 : casting.spell.hint} (Esc to cancel)`
    : `${state.message} ${whose}`;
  showSpells();
  showVote();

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

// ---- The vote before a battle ----

function showVote() {
  const vote = state.vote, playing = you.seats.length > 0;
  $('vote').hidden = !vote || choosing;
  if (!vote) return;
  $('matchup').textContent = state.message;
  const mine = playing ? vote.firstPerson[you.seats[0]] : null;
  for (const button of document.querySelectorAll('[data-vote]')) {
    button.disabled = !playing;
    button.setAttribute('aria-pressed', mine === (button.dataset.vote === 'first'));
  }
  $('votes').replaceChildren(...[0, 1].map(side => {
    const line = document.createElement('span'), choice = vote.firstPerson[side];
    line.className = side ? 'night' : 'sun';
    line.textContent = `${state.seats[side]?.name ?? state.armies[side].name}: ${choice === null ? 'choosing...' : choice ? 'first person' : 'from above'}`;
    return line;
  }));
  $('voterule').textContent = !playing ? 'The players are choosing.' : you.seats.length === 2 ? 'Agree between you, then pick one.' : 'First person only happens if you both pick it.';
}
function castVote(firstPerson) {
  if (!state?.vote || choosing || !you.seats.length) return;
  play('pick');
  send('Vote', you.seats[0], firstPerson);
}
$('vote').addEventListener('click', e => {
  const choice = e.target.closest('[data-vote]')?.dataset.vote;
  if (choice) castVote(choice === 'first');
});
addEventListener('keydown', e => {
  if (!state?.vote || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
  if (e.code === 'KeyF' || e.code === 'Digit1') castVote(true);
  if (e.code === 'KeyT' || e.code === 'Digit2') castVote(false);
});

// ---- Spells ----

function showSpells() {
  const mine = state.ready && !choosing && you.seats.includes(state.turn) ? state.spells : [];
  $('spells').replaceChildren(...mine.map(spell => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = spell.name;
    button.title = spell.used ? 'Already used this game' : spell.hint;
    button.disabled = !spell.ready;
    button.className = spell.used ? 'used' : '';
    button.setAttribute('aria-pressed', casting?.spell.id === spell.id);
    button.addEventListener('click', () => {
      ui.selected = null;
      if (!spell.first) send('Cast', spell.id, 0, 0, 0);
      else casting = casting?.spell.id === spell.id ? null : { spell, first: null };
      showWords();
    });
    return button;
  }));
  // What gets a pink ring on the board.
  const first = casting?.first, piece = id => state.pieces.find(p => p.id === id);
  ui.aim = !casting ? null
    : !first ? { ids: casting.spell.first, squares: casting.spell.first.map(piece).filter(Boolean).map(p => [p.x, p.y]) }
    : { ids: [], squares: casting.spell.second.filter(([x, y]) => x !== first.x || y !== first.y) };
}

function aimSpell(sq, fallen) {
  const { spell, first } = casting;
  if (first) {
    if (sq && ui.aim.squares.some(([x, y]) => x === sq.x && y === sq.y)) send('Cast', spell.id, first.id, sq.x, sq.y);
    return;
  }
  const picked = sq ? state.pieces.find(p => p.x === sq.x && p.y === sq.y) : fallen;
  if (!picked || !spell.first.includes(picked.id)) return;
  if (spell.second) casting.first = picked;
  else send('Cast', spell.id, picked.id, 0, 0);
  showWords();
}
addEventListener('keydown', e => { if (e.key === 'Escape' && casting) { casting = null; showWords(); } });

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
$('sound').addEventListener('click', e => { e.target.textContent = `Sound: ${toggle() ? 'on' : 'off'}`; });

// ---- Board clicks ----

function canMove(p) { return state.ready && you.seats.includes(p.side) && p.side === state.turn && p.moves.length > 0; }
function point(e) {
  const r = canvas.getBoundingClientRect();
  return [(e.clientX - r.left) * 900 / r.width, (e.clientY - r.top) * 620 / r.height];
}
const pointed = e => squareAt(...point(e));
canvas.addEventListener('pointermove', e => {
  mouse = point(e);
  ui.hover = pointed(e);
  const p = state && !fight && ui.hover && state.pieces.find(p => p.x === ui.hover.x && p.y === ui.hover.y);
  canvas.style.cursor = p && canMove(p) ? 'pointer' : '';
});
canvas.addEventListener('pointerleave', () => { ui.hover = null; });
canvas.addEventListener('click', e => {
  const sq = pointed(e);
  if (!state || fight || choosing) return;
  if (casting) { aimSpell(sq, fallenAt(state, ...point(e))); return; }
  if (!sq) return;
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

// From above. Sharing a keyboard, each side has its own keys; on your own PC either set works, and so does the mouse.
// "power1" and "power2" are the special moves of the pieces that have them: kings, queens and wizards.
const LEFT_KEYS = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Space: 'fire', ShiftLeft: 'boost', KeyF: 'power1', KeyR: 'power2' };
const RIGHT_KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'fire', NumpadEnter: 'fire', ShiftRight: 'boost', Slash: 'power1', KeyM: 'power2' };
const OWN_KEYS = { ...LEFT_KEYS, ...RIGHT_KEYS, KeyE: 'power1', KeyQ: 'power2' };
// First person. "up" is forwards. Sharing a keyboard, you turn with the keys; on your own PC the mouse does the looking.
const LEFT_FIRST = { KeyW: 'up', KeyS: 'down', KeyA: 'turnLeft', KeyD: 'turnRight', KeyQ: 'left', KeyE: 'right', Space: 'fire', ShiftLeft: 'boost', KeyF: 'power1', KeyR: 'power2' };
const RIGHT_FIRST = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'turnLeft', ArrowRight: 'turnRight', Comma: 'left', Period: 'right', Enter: 'fire', NumpadEnter: 'fire', ShiftRight: 'boost', Slash: 'power1', KeyM: 'power2' };
const OWN_FIRST = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'turnLeft', ArrowRight: 'turnRight',
  Space: 'fire', Enter: 'fire', NumpadEnter: 'fire', ShiftLeft: 'boost', ShiftRight: 'boost', KeyE: 'power1', KeyQ: 'power2', KeyF: 'power1', KeyR: 'power2', Slash: 'power1', KeyM: 'power2' };
const TURN = 2.7, MOUSE_TURN = 0.0026; // how fast the keys and the mouse turn you

function keyMaps(side) {
  const shared = you.seats.length === 2;
  if (fight?.firstPerson) return shared ? [side === 0 ? LEFT_FIRST : RIGHT_FIRST] : [OWN_FIRST];
  return shared ? [side === 0 ? LEFT_KEYS : RIGHT_KEYS] : [OWN_KEYS];
}
/** What to press for a side's two powers, for showing on the screen. Null if that side isn't ours. */
function powerKeys(side) {
  if (!you.seats.includes(side)) return null;
  return you.seats.length === 1 ? ['E', 'Q'] : side === 0 ? ['F', 'R'] : ['/', 'M'];
}
/** Everything a side is doing right now, such as "up" and "fire". */
function doing(side) {
  const down = new Set(keyMaps(side).flatMap(m => Object.keys(m).filter(k => held.has(k)).map(k => m[k])));
  if (held.has('Mouse0') && you.seats.length === 1) down.add('fire');
  if (held.has('Mouse2') && you.seats.length === 1) down.add('power1');
  return down;
}
const locked = () => document.pointerLockElement === canvas;
function grabMouse() {
  try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* the browser wants a click first */ }
}

function steer() {
  if (!fight) return;
  for (const side of you.seats) {
    const down = doing(side), me = fight.fighters[side];
    // Where we are aiming. First person: where we are looking. From above: at the mouse, once it has been clicked.
    let aim = null;
    if (fight.firstPerson) aim = look[side];
    else if (mouseAim && you.seats.length === 1) { const [x, y] = toArena(...mouse); aim = Math.atan2(y - me.y, x - me.x); }
    const order = [side, down.has('right') - down.has('left'), down.has('down') - down.has('up'), down.has('fire'), aim === null ? null : Math.round(aim * 400) / 400, down.has('boost'),
      down.has('power1') + 2 * down.has('power2')];
    if (sent.get(side) === String(order)) continue;
    sent.set(side, String(order));
    send('Steer', ...order);
  }
}
addEventListener('keydown', e => {
  if (!fight || choosing || e.ctrlKey || e.metaKey || e.altKey || !you.seats.some(side => keyMaps(side).some(m => e.code in m))) return;
  e.preventDefault();
  if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') mouseAim = false; // attacking with the keys: face the way we walk again
  held.add(e.code);
  steer();
});
addEventListener('keyup', e => { if (held.delete(e.code)) steer(); });
addEventListener('blur', () => { held.clear(); if (fight) steer(); });

// The mouse. From above it aims and a click attacks. In first person the first click lets it look around; after that a click attacks.
// The right button is the first power.
canvas.addEventListener('mousedown', e => {
  if (!fight || choosing || you.seats.length !== 1 || (e.button !== 0 && e.button !== 2)) return;
  e.preventDefault();
  if (fight.firstPerson && !locked()) { grabMouse(); return; }
  if (!fight.firstPerson) { mouseAim = true; mouse = point(e); }
  held.add('Mouse' + e.button);
  steer();
});
addEventListener('mouseup', e => { if (held.delete('Mouse' + e.button)) steer(); });
document.addEventListener('mousemove', e => {
  if (locked() && fight?.firstPerson && you.seats.length === 1) look[you.seats[0]] += e.movementX * MOUSE_TURN;
});
canvas.addEventListener('contextmenu', e => { if (fight) e.preventDefault(); });

function hints() {
  if (!you.seats.length) return ['Enjoy the show!'];
  const shared = you.seats.length === 2;
  // Powers are only mentioned to the players whose fighter has some.
  const powers = you.seats.map(side => {
    const list = fight?.fighters[side].powers ?? [], keys = powerKeys(side);
    return list.length ? ' ' + list.map((p, n) => `${keys[n]}: ${p.name}.`).join(' ') : '';
  });
  if (fight?.firstPerson) return shared
    ? ['Left: W S to move, A D to turn, Space to attack, Shift to boost.' + powers[0], 'Right: arrow keys to move and turn, Enter to attack, Shift to boost.' + powers[1]]
    : ['Move with W A S D. Look with the mouse or the arrow keys.', 'Hold the mouse button or Space to attack. Shift to boost.' + powers[0]];
  return shared ? ['Left: W A S D, Space to attack, Shift to boost.' + powers[0], 'Right: arrow keys, Enter to attack, Shift to boost.' + powers[1]]
    : ['Move with W A S D. Space attacks the way you walk, or aim and click with the mouse.', 'Shift to boost.' + powers[0]];
}

/** The sounds that carry on: the hum of a drawn light sword, and a heartbeat when we are nearly beaten. */
function murmur(frame, now) {
  const live = !frame.over && frame.countdown <= 1.5 && state.ready, ours = you.seats.length ? you.seats : [0, 1];
  const swords = live ? ours.map(side => frame.fighters[side]).filter(f => f.kind === 'swing' && f.health > 0 && !f.disarmed) : [];
  hum(swords.length ? 1 : 0, swords.some(f => f.ready < 0.4) ? 0.5 : 0);
  const weak = live && you.seats.length === 1 && frame.fighters[you.seats[0]].health < frame.fighters[you.seats[0]].maxHealth * 0.3;
  if (weak && now - lastBeat > 620) { lastBeat = now; play('heart'); }
}

// ---- Draw, about 60 times a second ----

// Everything is drawn on a 900 x 620 sheet. On a big or sharp screen the sheet gets more dots, so lines stay crisp.
// If the computer can't keep up, it goes back to fewer dots.
let detail = 1, most = 2, slow = 0, last = 0;
function sharpen(now) {
  const gap = now - last;
  last = now;
  if (gap < 200) slow = Math.max(0, slow + (gap > 26 ? 1 : -0.5)); // a long gap only means the page was hidden
  if (slow > 90 && most > 1) { most = Math.max(1, most - 0.5); slow = 0; }
  const want = Math.max(1, Math.min(most, Math.round((canvas.clientWidth || 900) / 900 * devicePixelRatio * 4) / 4));
  if (want !== detail) { detail = want; canvas.width = 900 * detail; canvas.height = 620 * detail; }
  g.setTransform(detail, 0, 0, detail, 0, 0);
}

function paint(now) {
  sharpen(now);
  const dt = Math.min(0.1, (now - lastPaint) / 1000);
  lastPaint = now;
  if (state?.vote) $('voteclock').style.setProperty('--left', Math.max(0, (voteUntil - now) / (state.vote.seconds * 1000)));
  if (state) {
    if (fight) {
      // Pictures arrive 60 times a second; sliding between two of them makes movement smooth.
      const [frame, before, t] = between(now);
      murmur(frame, now);
      if (fight.firstPerson) {
        for (const side of you.seats) { const down = doing(side); look[side] += (down.has('turnRight') - down.has('turnLeft')) * TURN * dt; }
        steer();
        const note = you.seats.length === 1 && !locked() ? 'Click to look around with the mouse' : null;
        drawFirst(g, state, frame, before, t, now, { seats: you.seats, look, hints: hints(), note, keys: powerKeys });
      } else {
        const aiming = mouseAim && you.seats.length === 1;
        if (aiming) steer();
        drawFight(g, state, frame, before, t, now, { hints: hints(), reticle: aiming ? [you.seats[0], ...toArena(...mouse)] : null, keys: powerKeys });
      }
      canvas.style.cursor = hideCursor(frame) ? 'none' : '';
    } else { hum(0); drawBoard(g, state, ui, now); }
  }
  requestAnimationFrame(paint);
}
// While aiming with the mouse the arena draws its own crosshair, so the arrow is hidden.
const hideCursor = frame => !frame.firstPerson && mouseAim && you.seats.length === 1 && !frame.over;
showWords();
requestAnimationFrame(paint);
