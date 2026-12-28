// An empty board: 9 squares across and 9 squares down.
const canvas = document.getElementById('stage'), g = canvas.getContext('2d');
const SIZE = 9, CELL = 70;

for (let y = 0; y < SIZE; y++)
  for (let x = 0; x < SIZE; x++) {
    g.fillStyle = (x + y) % 2 === 0 ? '#f6e7bd' : '#e5cd92';
    g.fillRect(x * CELL, y * CELL, CELL, CELL);
  }
