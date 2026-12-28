// The browser's job: draw what the referee says is happening, and ask for moves when you click.
import { connect } from './net.js';

const canvas = document.getElementById('stage'), g = canvas.getContext('2d');
const status = document.getElementById('status');
const SIZE = 9, CELL = 70;
let state = null, selected = null, flashUntil = 0;

const send = connect({
  onOpen() {},
  onLost() { status.textContent = 'Lost the connection. Trying again...'; },
  handlers: {
    state(next) {
      if (state && next.battles > state.battles) flashUntil = performance.now() + 1200;
      state = next;
      selected = null;
      status.textContent = state.over ? state.message : `${state.message} ${state.armies[state.turn].name}'s turn.`;
    },
  },
});

function draw(now) {
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      g.fillStyle = (x + y) % 2 === 0 ? '#f6e7bd' : '#e5cd92';
      g.fillRect(x * CELL, y * CELL, CELL, CELL);
    }
  if (state) {
    for (const [x, y] of state.power) {
      g.fillStyle = '#17b6a8';
      g.fillRect(x * CELL + 5, y * CELL + 5, CELL - 10, CELL - 10);
    }
    for (const p of state.pieces) drawPiece(p);
    for (const [x, y] of selected?.moves ?? []) drawHint(x, y);
    if (now < flashUntil) drawBattle();
  }
  requestAnimationFrame(draw);
}

function drawPiece(p) {
  const cx = (p.x + 0.5) * CELL, cy = (p.y + 0.5) * CELL;
  g.beginPath();
  g.arc(cx, cy, 25, 0, Math.PI * 2);
  g.fillStyle = state.armies[p.side].color;
  g.fill();
  g.lineWidth = p === selected ? 6 : 2;
  g.strokeStyle = '#171a2b';
  g.stroke();
  g.fillStyle = '#171a2b';
  g.font = '700 26px Bahnschrift, "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(p.letter, cx, cy + 1);
}

// A blue dot means "you can move here". A red box means "you can attack this".
function drawHint(x, y) {
  if (state.pieces.some(p => p.x === x && p.y === y)) {
    g.strokeStyle = '#e8321f';
    g.lineWidth = 5;
    g.strokeRect(x * CELL + 4, y * CELL + 4, CELL - 8, CELL - 8);
  } else {
    g.beginPath();
    g.arc((x + 0.5) * CELL, (y + 0.5) * CELL, 10, 0, Math.PI * 2);
    g.fillStyle = '#1657c4';
    g.fill();
  }
}

function drawBattle() {
  g.fillStyle = 'rgba(23, 26, 43, .85)';
  g.fillRect(0, 240, 630, 150);
  g.fillStyle = '#ffffff';
  g.font = '700 90px Bahnschrift, "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('BATTLE!', 315, 320);
}

canvas.addEventListener('click', e => {
  if (!state) return;
  const box = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - box.left) / box.width * SIZE), y = Math.floor((e.clientY - box.top) / box.height * SIZE);
  if (selected?.moves.some(([mx, my]) => mx === x && my === y)) { send('Move', selected.id, x, y); return; }
  const piece = state.pieces.find(p => p.x === x && p.y === y && p.side === state.turn);
  selected = piece === selected ? null : piece ?? null;
});
document.getElementById('new').addEventListener('click', () => send('NewGame'));

requestAnimationFrame(draw);
