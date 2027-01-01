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

// A rush of hiss, for blasts and swishes. It slides from one pitch to another.
let hiss;
function noise(from, to, seconds, volume = 0.1, delay = 0) {
  if (!on || audio?.state !== 'running') return;
  if (!hiss) {
    hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = audio.currentTime + delay, source = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
  source.buffer = hiss; source.loop = true;
  filter.type = 'bandpass'; filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + seconds);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(t);
  source.stop(t + seconds);
}

const sounds = {
  move: () => { tone(220, 660, 0.16, 'sine', 0.13); tone(440, 1320, 0.14, 'triangle', 0.05, 0.04); },
  battle: () => { tone(55, 220, 0.7, 'sawtooth', 0.1); tone(110, 440, 0.7, 'square', 0.04); noise(200, 4000, 0.7, 0.08); },
  spell: () => [523, 659, 880, 1175, 1568].forEach((f, i) => tone(f, f * 1.2, 0.18, 'sine', 0.1, i * 0.05)),
  swing: () => { tone(130, 95, 0.24, 'sawtooth', 0.09); tone(196, 330, 0.12, 'sawtooth', 0.05); tone(330, 140, 0.14, 'sawtooth', 0.05, 0.1); noise(700, 2600, 0.2, 0.09); },
  shot: () => tone(1900, 220, 0.16, 'sawtooth', 0.06),
  dash: () => { tone(160, 620, 0.18, 'sawtooth', 0.06); noise(500, 3000, 0.2, 0.08); },
  wave: () => { tone(140, 38, 0.6, 'sawtooth', 0.13); noise(2600, 160, 0.6, 0.16); },
  bounce: () => tone(1400, 2100, 0.06, 'triangle', 0.09),
  hit: () => { tone(300, 55, 0.2, 'square', 0.09); noise(3200, 400, 0.16, 0.16); },
  knockout: () => { [1320, 1100, 880, 660, 440, 330, 220, 110].forEach((f, i) => tone(f, f * 0.7, 0.13, 'square', 0.05, i * 0.07)); noise(5000, 120, 1, 0.16); tone(90, 28, 0.9, 'sine', 0.2); },
  vote: () => [330, 440, 660].forEach((f, i) => tone(f, f * 1.01, 0.12, 'triangle', 0.09, i * 0.09)),
  pick: () => { tone(660, 990, 0.09, 'square', 0.05); tone(990, 1320, 0.1, 'triangle', 0.06, 0.07); },
  boost: () => { noise(600, 3200, 0.22, 0.13); tone(180, 620, 0.2, 'sawtooth', 0.05); },
  deflect: () => { tone(2600, 900, 0.12, 'square', 0.07); tone(1300, 2000, 0.16, 'sawtooth', 0.05, 0.03); noise(5000, 2000, 0.12, 0.1); },
  zap: () => { [0, 0.04, 0.08].forEach(d => noise(4000, 900, 0.07, 0.14, d)); tone(160, 60, 0.3, 'sawtooth', 0.1); },
  boom: () => { tone(1600, 60, 0.35, 'sawtooth', 0.08); tone(80, 26, 0.7, 'sine', 0.22); noise(1800, 90, 0.6, 0.2); },
  // Two light swords meeting: a crack, a buzz and a ring.
  clash: () => { noise(6000, 1200, 0.16, 0.22); tone(2400, 400, 0.2, 'sawtooth', 0.09); tone(180, 70, 0.4, 'sawtooth', 0.12); tone(3100, 3000, 0.35, 'sine', 0.05, 0.02); },
  whizz: () => { noise(3800, 700, 0.18, 0.1); tone(1500, 500, 0.16, 'sine', 0.04); },
  heart: () => { tone(70, 40, 0.12, 'sine', 0.24); tone(64, 38, 0.14, 'sine', 0.18, 0.17); },
  slam: () => { tone(120, 30, 0.35, 'sine', 0.26); noise(900, 120, 0.3, 0.2); },
  // Powers.
  blink: () => { noise(400, 6000, 0.12, 0.12); tone(300, 2400, 0.12, 'sine', 0.08); tone(2400, 500, 0.2, 'triangle', 0.06, 0.1); },
  bolt: () => { [0, 0.03, 0.06, 0.1, 0.15, 0.21].forEach(d => { noise(7000, 1200, 0.06, 0.2, d); tone(2400 * Math.random() + 300, 90, 0.06, 'square', 0.06, d); }); tone(110, 40, 0.5, 'sawtooth', 0.12); },
  push: () => { tone(220, 36, 0.5, 'sine', 0.26); noise(300, 2600, 0.14, 0.16); noise(2600, 200, 0.4, 0.14, 0.1); },
  pull: () => { noise(2400, 300, 0.4, 0.15); tone(90, 260, 0.4, 'sawtooth', 0.1); tone(95, 270, 0.4, 'square', 0.04); },
  throw: () => [0, 0.09, 0.18, 0.27].forEach(d => { noise(900, 3000, 0.08, 0.1, d); tone(240, 420, 0.08, 'sawtooth', 0.05, d); }),
  catch: () => { tone(900, 300, 0.08, 'square', 0.07); tone(140, 100, 0.2, 'sawtooth', 0.08, 0.04); },
  bubble: () => { tone(300, 900, 0.25, 'sine', 0.12); tone(450, 1350, 0.25, 'triangle', 0.06); noise(1000, 4000, 0.25, 0.06); },
  heal: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f * 1.01, 0.22, 'sine', 0.1, i * 0.07)),
  storm: () => { tone(70, 50, 0.9, 'sawtooth', 0.1); noise(200, 900, 0.9, 0.12); },
  strike: () => { [0, 0.04, 0.09].forEach(d => noise(7000, 800, 0.08, 0.22, d)); tone(100, 30, 0.6, 'sine', 0.24); noise(1500, 100, 0.5, 0.16, 0.05); },
  freeze: () => { tone(2000, 3600, 0.3, 'sine', 0.07); tone(2500, 4500, 0.3, 'triangle', 0.05, 0.05); noise(5000, 9000, 0.35, 0.08); },
  win: () => [392, 494, 587, 784, 988].forEach((f, i) => { tone(f, f * 1.001, 0.3, 'triangle', 0.13, i * 0.12); tone(f / 2, f / 2, 0.3, 'sawtooth', 0.03, i * 0.12); }),
  // Each kind of weapon can have its own sound. The names are the "look" words in pieces.json.
  laser: () => { tone(2400, 260, 0.17, 'sawtooth', 0.06); tone(1200, 130, 0.17, 'square', 0.03); },
  prism: () => [0, 1, 2].forEach(i => tone(1500 + i * 500, 500 + i * 200, 0.2, 'triangle', 0.06, i * 0.03)),
  lance: () => { tone(500, 1500, 0.08, 'sawtooth', 0.05); tone(1500, 300, 0.22, 'sawtooth', 0.05, 0.07); },
  pulse: () => [0, 0.06].forEach(d => tone(1500, 500, 0.07, 'square', 0.05, d)),
  eyebeam: () => { tone(880, 860, 0.24, 'sawtooth', 0.05); tone(1330, 1290, 0.24, 'square', 0.03); },
  torpedo: () => { tone(90, 420, 0.22, 'sine', 0.2); tone(420, 120, 0.4, 'triangle', 0.13, 0.12); noise(300, 1800, 0.45, 0.1); },
  plasma: () => { tone(260, 900, 0.1, 'sine', 0.13); tone(900, 160, 0.28, 'triangle', 0.1, 0.08); },
  flame: () => { noise(400, 1500, 0.4, 0.2); tone(120, 60, 0.35, 'sawtooth', 0.06); },
  lightning: () => [0, 0.03, 0.07, 0.12].forEach(d => { noise(6000, 1500, 0.05, 0.16, d); tone(1800 * Math.random() + 400, 120, 0.05, 'square', 0.05, d); }),
  vortex: () => { noise(500, 2400, 0.35, 0.13); tone(300, 760, 0.3, 'sine', 0.07); },
  disc: () => { tone(700, 1400, 0.25, 'sine', 0.08); tone(705, 1410, 0.25, 'triangle', 0.05); noise(2500, 5000, 0.2, 0.05); },
  sonic: () => { tone(1100, 180, 0.4, 'sine', 0.1); tone(1160, 190, 0.4, 'sine', 0.1); noise(3000, 300, 0.4, 0.09); },
  leech: () => { tone(500, 180, 0.3, 'sawtooth', 0.06); tone(510, 190, 0.3, 'sine', 0.08); noise(1500, 500, 0.25, 0.06); },
};

// The hum of a light sword that is switched on. It runs all the time, turned right down when no sword is out.
let humming = null;
/** level: 0 is silent, 1 is a sword held ready. swing: above 0 lifts the pitch for a moment, as the blade moves. */
export function hum(level, swing = 0) {
  if (audio?.state !== 'running') return;
  if (!humming) {
    if (level <= 0) return;
    const low = audio.createOscillator(), high = audio.createOscillator(), wobble = audio.createOscillator(), depth = audio.createGain();
    const filter = audio.createBiquadFilter(), gain = audio.createGain();
    low.type = 'sawtooth'; low.frequency.value = 46;
    high.type = 'square'; high.frequency.value = 93;
    wobble.frequency.value = 27; depth.gain.value = 3; // the flutter that makes it sound alive
    wobble.connect(depth); depth.connect(low.frequency); depth.connect(high.frequency);
    filter.type = 'lowpass'; filter.frequency.value = 520;
    gain.gain.value = 0;
    low.connect(filter); high.connect(filter); filter.connect(gain).connect(audio.destination);
    for (const osc of [low, high, wobble]) osc.start();
    humming = { low, high, filter, gain };
  }
  const t = audio.currentTime, lift = 1 + 0.45 * swing;
  humming.gain.gain.setTargetAtTime(on ? 0.05 * level * (1 + swing) : 0, t, 0.06);
  humming.low.frequency.setTargetAtTime(46 * lift, t, 0.05);
  humming.high.frequency.setTargetAtTime(93 * lift, t, 0.05);
  humming.filter.frequency.setTargetAtTime(520 + 900 * swing, t, 0.05);
}
export function play(name) { sounds[name]?.(); }
/** The sound for something that happened in a battle. A weapon uses its own sound if it has one. */
export function playEvent(event, look) {
  // A power that found nothing to grab or freeze makes a small dud noise instead.
  if ((event.kind === 'pull' || event.kind === 'freeze') && !event.amount) return play('bounce');
  play((event.kind === 'shot' || event.kind === 'wave') && sounds[look] ? look : event.kind);
}

// ---- Battle music ----
// Our own tunes, 16 steps each, written as notes of a scale. "." is a rest. Change them and listen!
const TUNES = {
  battle: { beat: 112, bass: '0000000033335544', lead: '5.7.9.7.5.7.a.9.', drum: 'x...o...x.x.o...' },
  // For kings, queens and wizards: slower and heavier, like a march.
  duel: { beat: 124, bass: '0.0.0.003.3.5.54', lead: '7...9.7.5...4.5.', drum: 'x..xo...x..xo.o.', low: true },
  // When somebody is nearly beaten.
  frantic: { beat: 86, bass: '0000333300005544', lead: '7.9.b.9.7.9.a.b.', drum: 'x.o.x.o.x.o.xxo.' },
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
    if (tune.low && tune.bass[i] !== '.') tone(note(36.5 * lift, tune.bass[i]), note(36 * lift, tune.bass[i]), 0.3, 'triangle', 0.09);
    if (tune.lead[i] !== '.') tone(note(220 * lift, tune.lead[i]), note(220 * lift, tune.lead[i]) * 1.002, 0.12, 'square', 0.022);
    if (tune.drum[i] === 'x') tone(130, 40, 0.09, 'sine', 0.16);
    if (tune.drum[i] === 'o') tone(900, 120, 0.06, 'sawtooth', 0.035);
  }, tune.beat);
}
