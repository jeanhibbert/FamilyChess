// Sound effects made from simple tones, so there are no audio files.
let audio, on = true;

export function toggle() { return on = !on; }

// Browsers only allow sound after the player has clicked or pressed something.
for (const type of ['pointerdown', 'keydown'])
  addEventListener(type, () => { audio ??= new AudioContext(); audio.resume(); }, { capture: true });

function tone(from, to, seconds, shape = 'square', volume = 0.08, delay = 0) {
  if (!on || audio?.state !== 'running') return;
  const t = audio.currentTime + delay, osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = shape;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + seconds);
}

const sounds = {
  move: () => tone(260, 390, 0.12, 'triangle', 0.15),
  battle: () => { tone(196, 98, 0.35, 'sawtooth'); tone(294, 147, 0.35, 'sawtooth', 0.06, 0.12); },
  spell: () => [523, 659, 880, 1175].forEach((f, i) => tone(f, f * 1.2, 0.16, 'sine', 0.12, i * 0.06)),
  swing: () => tone(700, 180, 0.1, 'sawtooth', 0.05),
  shot: () => tone(880, 330, 0.12, 'square', 0.05),
  dash: () => tone(160, 520, 0.18, 'sawtooth', 0.06),
  wave: () => tone(120, 40, 0.4, 'sawtooth', 0.12),
  bounce: () => tone(600, 800, 0.05, 'triangle', 0.1),
  hit: () => tone(220, 60, 0.18, 'square', 0.1),
  knockout: () => tone(400, 60, 0.6, 'sawtooth', 0.1),
  boom: () => { tone(110, 30, 0.5, 'sawtooth', 0.16); tone(70, 25, 0.6, 'square', 0.1); },
  win: () => [392, 494, 587, 784].forEach((f, i) => tone(f, f * 1.001, 0.25, 'triangle', 0.15, i * 0.14)),
};
export function play(name) { sounds[name]?.(); }

// ---- Battle music ----
// Our own tunes, 16 steps each, written as notes of a scale. "." is a rest. Change them and listen!
const TUNES = {
  battle: { beat: 130, bass: '0.0.0.3.4.4.2.1.', lead: '................', drum: 'x...o...x...o...' },
};
const SCALE = [0, 2, 3, 5, 7, 8, 11, 12, 14, 15, 17, 19];
const note = (root, step) => root * 2 ** (SCALE[parseInt(step, 16)] / 12);
let playing = null, timer = 0;

export function music(name) {
  if (name === playing) return;
  playing = name;
  clearInterval(timer);
  if (!name) return;
  const tune = TUNES[name];
  let step = 0;
  timer = setInterval(() => {
    const i = step++ % 16, lift = step % 64 > 32 ? 1.1892 : 1; // moves up a key half-way through
    if (tune.bass[i] !== '.') tone(note(73 * lift, tune.bass[i]), note(72 * lift, tune.bass[i]), 0.14, 'sawtooth', 0.045);
    if (tune.lead[i] !== '.') tone(note(220 * lift, tune.lead[i]), note(220 * lift, tune.lead[i]) * 1.002, 0.12, 'square', 0.022);
    if (tune.drum[i] === 'x') tone(130, 40, 0.09, 'sine', 0.16);
    if (tune.drum[i] === 'o') tone(900, 120, 0.06, 'sawtooth', 0.035);
  }, tune.beat);
}
