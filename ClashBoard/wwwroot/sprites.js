// The creatures, drawn as glowing armour. Each one is a list of shapes on a 100 x 100 square, facing right,
// with the feet near the bottom (y = 96). "M" moves the pen, "L" draws a line, "Q" draws a curve, "Z" joins back to the start.
//   body  - a dark plate with a glowing edge
//   line  - a glowing line
//   light - a solid patch of light, such as an eye
//   blade - a light sword. In a battle fight.js swings it, so it is left out of the picture there.
// A colour at the end is optional. Without one, a shape uses the army's colour.
import { hex, blend } from './neon.js';

const W = '#ffffff', PINK = '#ff4fd8', GREEN = '#6bff8f', GOLD = '#ffd34d', VIOLET = '#a77bff', RED = '#ff4a5f', ICE = '#a8f0ff';
const dot = (x, y, r) => `M${x - r} ${y} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
const LEGS = ['body', 'M38 62 L33 95 L46 95 L49 73 L53 95 L66 95 L60 62Z'];
const KNEES = ['line', 'M37 80 L46 80 M54 80 L63 80'];

const CREATURES = {
  knight: [
    LEGS, KNEES,
    ['line', 'M50 6 Q34 -1 24 12 M48 8 Q36 6 29 18'],
    ['body', 'M32 33 L66 33 L71 46 L61 65 L38 65 L29 46Z'], ['line', 'M49 38 L49 61 M38 41 L49 49 L62 41'],
    ['body', 'M37 12 Q50 1 61 12 L64 25 L57 33 L43 33 L36 25Z'], ['light', 'M47 15 L64 15 L62 22 L48 22Z', W],
    ['body', 'M64 35 L74 42 L81 54 L75 60 L66 51 L60 46Z'],
    ['body', 'M11 40 L27 33 L42 40 L40 59 L27 73 L13 59Z'], ['line', 'M27 41 L27 64 M18 50 L36 50'],
    ['blade', 'M78 57 L91 5'],
  ],
  archer: [
    ['body', 'M38 36 L20 78 L31 73 L36 84 L46 58Z'],
    ['body', 'M41 62 L37 95 L47 95 L50 74 L53 95 L63 95 L58 62Z'], ['line', 'M39 80 L47 80 M53 80 L61 80'],
    ['body', 'M37 35 L61 35 L64 47 L57 64 L41 64 L34 47Z'], ['line', 'M41 40 L56 60 M45 38 L59 55'],
    ['body', 'M33 31 Q32 6 53 4 Q65 10 64 24 L57 34 L42 35Z'], ['light', 'M51 17 L64 16 L62 22 L52 23Z', W],
    ['line', 'M76 10 Q100 45 76 82'], ['line', 'M76 10 L64 45 L76 82', W],
    ['body', 'M57 38 L79 42 L80 49 L57 51Z'],
    ['light', 'M60 44 L92 44 L92 41 L99 45.5 L92 50 L92 47 L60 47Z', W],
  ],
  golem: [
    ['body', 'M28 66 L22 96 L44 96 L47 75 L53 75 L56 96 L78 96 L72 66Z'], ['line', 'M26 84 L45 84 M55 84 L75 84'],
    ['body', 'M19 32 L5 44 L3 74 L10 82 L20 76 L25 50Z'], ['line', 'M5 66 L20 66'],
    ['body', 'M19 28 L80 28 L85 46 L72 70 L28 70 L15 46Z'], ['line', 'M24 34 L38 46 M76 34 L62 46 M34 64 L66 64'],
    ['light', dot(50, 48, 8), W], ['line', dot(50, 48, 13)],
    ['body', 'M36 9 L62 9 L66 27 L33 27Z'], ['light', 'M45 15 L65 15 L65 20 L45 20Z', W],
    ['body', 'M81 32 L95 44 L98 72 L91 80 L81 75 L75 50Z'], ['line', 'M81 65 L97 65'],
    ['body', 'M68 8 L97 8 L97 26 L68 26Z'], ['light', dot(91, 17, 5), W], ['line', 'M73 13 L82 13 M73 21 L82 21'],
  ],
  unicorn: [
    ['line', 'M13 50 Q-2 58 4 86 M14 53 Q5 64 11 82', PINK],
    ['body', 'M12 50 Q30 42 51 46 L65 24 L73 13 L82 21 L96 36 L93 43 L81 41 L75 56 L71 68 L74 95 L64 95 L59 73 L42 73 L41 95 L31 95 L30 75 L22 70 L20 95 L10 95 L12 66Z'],
    ['line', 'M22 56 L53 57 L64 46 L68 34 M33 66 L56 66'],
    ['line', 'M70 14 Q53 20 50 42 M66 21 Q46 28 43 44', PINK],
    ['light', 'M77 16 L98 -4 L84 22Z', W], ['light', 'M78 26 L86 28 L82 32Z', W],
  ],
  valkyrie: [
    ['body', 'M40 38 L6 6 L10 28 L0 30 L10 46 L3 50 L36 62Z'], ['line', 'M36 42 L13 19 M36 48 L11 37 M36 54 L14 51'],
    ['body', 'M40 60 L31 80 L42 80 L42 95 L49 95 L50 82 L53 95 L60 95 L60 80 L69 80 L60 60Z'],
    ['body', 'M36 35 L62 35 L66 46 L59 63 L40 63 L33 46Z'], ['line', 'M40 40 L49 52 L59 40 M49 52 L49 60'],
    ['line', 'M42 12 L28 -1 L48 7'],
    ['body', 'M39 11 Q50 1 60 11 L62 25 L56 33 L44 33 L38 25Z'], ['light', 'M48 15 L62 15 L61 21 L49 21Z', W],
    ['body', 'M60 38 L81 46 L82 54 L58 51Z'],
    ['line', dot(87, 42, 11.5), GOLD], ['line', dot(87, 42, 7), GOLD], ['light', dot(87, 42, 3), W],
  ],
  djinni: [
    ['body', 'M33 58 L67 58 Q76 71 58 79 Q71 87 49 100 Q56 89 40 82 Q26 72 33 58Z'], ['line', 'M38 66 Q52 74 66 66 M42 78 Q52 82 58 79 M50 88 L56 88'],
    ['body', 'M25 35 L6 50 L16 68 L25 63 L20 52 L32 46Z'],
    ['body', 'M24 34 L75 34 L80 47 L65 60 L35 60 L20 47Z'], ['line', 'M50 38 L50 56 M34 42 Q42 50 50 46 Q58 50 66 42'],
    ['line', 'M49 12 Q48 -2 32 4 Q26 8 30 14'],
    ['body', 'M39 13 L59 13 L62 26 L55 34 L44 34 L38 26Z'], ['light', 'M47 18 L62 18 L61 23 L48 23Z', W],
    ['body', 'M74 36 L88 43 L97 24 L89 19 L84 31 L72 34Z'], ['light', dot(92, 11, 6), W], ['line', dot(92, 11, 10)],
  ],
  phoenix: [
    ['line', 'M46 70 L32 98 M50 74 L50 100 M54 70 L68 98', GOLD],
    ['body', 'M44 42 L24 16 L2 3 L7 26 L0 30 L12 45 L6 51 L26 63 L44 63Z'], ['line', 'M40 46 L13 14 M40 52 L12 34 M38 58 L16 51', GOLD],
    ['body', 'M56 42 L76 16 L98 3 L93 26 L100 30 L88 45 L94 51 L74 63 L56 63Z'], ['line', 'M60 46 L87 14 M60 52 L88 34 M62 58 L84 51', GOLD],
    ['body', 'M42 36 L58 36 L63 58 L50 78 L37 58Z'], ['light', 'M50 46 L56 57 L50 68 L44 57Z', W],
    ['line', 'M47 16 L41 2 M52 14 L53 -2 M57 16 L66 3', GOLD],
    ['body', 'M43 37 L41 20 L52 13 L61 19 L74 26 L60 30 L58 38Z'], ['light', dot(54, 22, 2.6), W],
  ],
  wizard: [
    ['body', 'M38 35 L61 35 L74 96 L24 96Z'], ['line', 'M49 40 L49 90 M40 54 L34 88 M58 54 L65 88 M29 84 L70 84'],
    ['light', 'M42 28 L62 28 L60 37 L44 37Z', W], ['line', 'M46 39 L50 56 L57 39', W],
    ['body', 'M30 24 L42 4 L30 0 L54 -2 L68 24Z'], ['body', 'M22 23 L76 23 L72 30 L27 30Z'], ['line', 'M36 17 L63 17'],
    ['line', 'M85 27 L85 96'], ['light', dot(85, 16, 7), PINK], ['line', dot(85, 16, 11)],
    ['body', 'M58 39 L86 50 L87 58 L70 62 L56 54Z'],
  ],
  goblin: [
    ['body', 'M34 70 L29 95 L43 95 L47 81 L53 81 L57 95 L71 95 L64 70Z'],
    ['body', 'M30 48 L64 46 L69 60 L61 74 L36 74 L27 62Z'], ['line', 'M36 54 L60 53 M38 62 L60 61 M41 69 L57 69'],
    ['body', 'M32 31 L3 18 L28 46Z'], ['body', 'M65 29 L92 15 L69 44Z'], ['line', 'M29 36 L14 26 M69 34 L82 24'],
    ['body', 'M30 28 Q48 11 65 27 L69 40 L59 51 L38 51 L29 40Z'],
    ['light', 'M42 29 L51 33 L43 36Z', W], ['light', 'M66 29 L57 33 L65 36Z', W], ['line', 'M43 44 L47 41 L51 45 L55 41 L59 45 L63 41'],
    ['body', 'M62 49 L77 56 L80 64 L72 68 L60 60Z'],
    ['blade', 'M60 100 L93 27'],
  ],
  manticore: [
    ['line', 'M15 60 Q-6 38 10 18 Q20 5 34 11'], ['line', 'M21 58 Q4 40 16 24 Q23 15 34 17'], ['light', 'M32 3 L56 13 L33 24Z', W],
    ['body', 'M14 57 L58 50 L73 60 L74 95 L63 95 L59 77 L34 79 L33 95 L22 95 L20 80 L10 72Z'], ['line', 'M24 64 L52 60 M66 72 L66 88 M27 82 L27 90'],
    ['body', 'M52 28 L62 20 L64 12 L74 18 L86 14 L87 24 L98 40 L88 56 L74 64 L58 60 L50 46Z'], ['line', 'M58 32 L66 36 M55 44 L64 45 M62 55 L69 50 M76 21 L76 28'],
    ['body', 'M70 30 L87 30 L98 42 L87 51 L71 48Z'], ['light', 'M76 34 L87 36 L79 40Z', W], ['line', 'M84 46 L94 44'],
  ],
  troll: [
    ['body', 'M30 68 L24 96 L44 96 L47 78 L56 78 L59 96 L79 96 L74 66Z'],
    ['body', 'M16 36 L1 60 L3 88 L22 88 L23 64 L32 50Z'], ['line', 'M4 78 L21 78 M5 60 L20 64'],
    ['line', 'M18 32 L10 18 L28 25 M30 25 L28 8 L42 20'],
    ['body', 'M13 38 Q32 17 66 24 L87 41 L78 70 L26 72Z'], ['line', 'M30 40 L46 58 L72 56 M34 64 L70 63 M26 34 L42 34'],
    ['body', 'M49 15 L73 10 L87 23 L84 39 L60 42 L48 30Z'], ['light', 'M66 18 L82 21 L69 26Z', W], ['light', 'M67 40 L70 28 L74 39Z', W], ['light', 'M77 39 L80 28 L83 37Z', W],
    ['body', 'M84 43 L99 62 L98 86 L79 86 L79 63 L71 53Z'], ['line', 'M80 76 L97 76 M81 63 L96 60'],
  ],
  basilisk: [
    ['line', 'M14 90 Q-4 70 8 52 Q12 46 18 50'],
    ['body', 'M56 28 L50 7 L63 15 L67 0 L75 14 L86 4 L83 24Z'],
    ['body', 'M12 96 Q-1 74 22 70 Q43 66 43 54 Q42 36 56 25 L80 20 L98 36 L93 47 L74 47 Q66 52 66 63 Q70 77 86 82 L95 96Z'],
    ['line', 'M52 42 L62 45 M49 52 L60 56 M46 62 L60 67 M38 71 L62 78 M26 76 L56 88 M70 86 L80 91'],
    ['light', dot(80, 31, 5), GREEN], ['line', dot(80, 31, 8.5), GREEN], ['light', 'M82 47 L85 55 L87 47Z', W], ['light', 'M90 47 L92 53 L93 46Z', W],
  ],
  banshee: [
    ['body', 'M31 42 L6 28 L1 40 L9 42 L7 49 L30 62Z'], ['body', 'M76 40 L96 26 L100 38 L93 41 L96 47 L79 60Z'],
    ['body', 'M29 32 Q32 3 54 2 Q76 6 76 32 L79 60 L90 86 L75 80 L67 99 L56 84 L44 100 L38 82 L18 92 L27 60Z'],
    ['line', 'M38 60 L32 78 M50 62 L46 84 M62 62 L65 82 M72 58 L79 76 M34 26 Q38 10 54 9 Q70 12 71 26', VIOLET],
    ['light', dot(46, 28, 5), W], ['light', dot(63, 28, 5), W], ['light', 'M48 42 Q55 36 62 42 Q63 57 55 58 Q47 57 48 42Z', VIOLET],
  ],
  shapeshifter: [
    ['line', 'M22 10 L40 10 M14 38 L24 38 M80 20 L94 20 M76 72 L92 72 M6 60 L18 60', PINK], ['line', 'M80 30 L88 30 M10 24 L20 24 M80 84 L88 84', GREEN],
    ['body', 'M34 46 L12 58 L4 80 L14 72 L16 84 L24 70 L36 62Z'], ['body', 'M66 46 L88 58 L96 80 L86 72 L84 84 L76 70 L64 62Z'],
    ['body', 'M34 46 L66 46 L74 64 L64 97 L54 82 L46 82 L36 97 L26 64Z'], ['line', 'M34 46 L50 66 L66 46 M26 64 L50 66 L74 64 M50 66 L50 82'],
    ['body', 'M50 2 L71 13 L75 33 L61 45 L39 45 L25 33 L29 13Z'], ['line', 'M29 13 L50 18 L71 13 M50 18 L50 2 M50 34 L50 45'],
    ['light', 'M34 24 L47 29 L36 34Z', PINK], ['light', 'M66 24 L53 29 L64 34Z', GREEN],
  ],
  dragon: [
    ['body', 'M22 64 Q-2 68 2 94 L11 94 Q10 80 30 78Z'],
    ['body', 'M40 50 L2 6 L24 12 L34 -1 L48 8 L62 2 L58 42Z'], ['line', 'M42 46 L10 12 M46 44 L34 6 M52 42 L55 10', RED],
    ['body', 'M18 66 Q32 44 54 46 L62 26 L69 13 L90 15 L100 28 L97 37 L81 37 L75 56 L71 74 L78 95 L63 95 L56 80 L43 80 L43 95 L28 95 L27 78Z'],
    ['line', 'M66 46 L74 44 M62 56 L73 54 M57 66 L70 65 M34 60 L48 56 M69 88 L74 88 M33 88 L40 88'],
    ['line', 'M71 14 L58 -1 M79 14 L74 -3'], ['light', 'M78 20 L89 23 L80 26Z', W], ['light', 'M86 33 L99 32 L97 37 L87 37Z', RED],
  ],
  sorceress: [
    ['body', 'M38 11 Q25 28 27 62 L36 56 L44 34Z'],
    ['body', 'M42 36 L60 36 L58 56 L78 96 L22 96 L43 56Z'], ['line', 'M50 40 L50 90 M43 56 L58 56 M44 66 L36 90 M57 66 L65 90', PINK],
    ['body', 'M39 12 L59 12 L62 26 L56 35 L45 35 L38 26Z'], ['light', 'M48 18 L62 18 L61 23 L49 23Z', W],
    ['light', 'M38 12 L35 -1 L44 6 L49 -4 L55 6 L64 -1 L61 12Z', PINK],
    ['line', 'M79 66 L87 28'], ['light', 'M88 5 L91 14 L100 17 L91 20 L88 30 L85 20 L76 17 L85 14Z', W],
    ['body', 'M58 38 L82 48 L81 56 L57 52Z'],
  ],
  // The kings and queens. Their names in pieces.json have a space, which becomes a dash here.
  'sun-king': [
    ['body', 'M36 34 L18 50 L12 92 L30 86 L40 60Z'],
    LEGS, KNEES,
    ['body', 'M30 33 L68 33 L74 47 L63 66 L36 66 L26 47Z'], ['line', 'M49 38 L49 62 M36 42 L49 50 L64 42', GOLD],
    ['body', 'M38 13 Q50 4 61 13 L63 26 L57 33 L43 33 L37 26Z'], ['light', 'M47 17 L63 17 L61 23 L48 23Z', W],
    ['light', 'M36 13 L33 -3 L42 5 L49 -7 L56 5 L65 -3 L62 13Z', GOLD],
    ['body', 'M66 35 L77 42 L84 54 L78 60 L68 51 L62 46Z'],
    ['body', 'M22 31 L37 27 L41 39 L31 46 L20 42Z'],
    ['blade', 'M81 57 L96 -4', GOLD],
  ],
  'sun-queen': [
    ['line', 'M32 40 Q12 30 6 6 M32 46 Q8 44 0 24 M32 52 Q12 58 4 46', GOLD],
    ['body', 'M40 36 L60 36 L58 56 L72 88 L50 99 L28 88 L42 56Z'], ['line', 'M50 40 L50 94 M42 56 L58 56 M44 66 L36 86 M56 66 L64 86', GOLD],
    ['body', 'M40 12 L58 12 L61 25 L55 34 L45 34 L38 25Z'], ['light', 'M48 17 L61 17 L60 22 L49 22Z', W],
    ['light', 'M38 12 L36 -1 L43 5 L49 -7 L55 5 L62 -1 L60 12Z', GOLD],
    ['body', 'M58 38 L80 44 L80 52 L57 52Z'],
    ['light', 'M88 36 L91 45 L100 48 L91 51 L88 60 L85 51 L76 48 L85 45Z', W],
  ],
  'dark-king': [
    ['body', 'M34 34 L14 46 L6 94 L20 84 L28 92 L40 60Z'],
    ['body', 'M36 62 L30 95 L45 95 L49 74 L53 95 L68 95 L62 62Z'], ['line', 'M35 80 L45 80 M54 80 L65 80'],
    ['body', 'M28 32 L70 32 L76 48 L64 67 L34 67 L24 48Z'], ['line', 'M36 40 L49 54 L64 40 M49 54 L49 64', RED],
    ['body', 'M38 14 L26 -3 L45 9Z'], ['body', 'M61 14 L74 -3 L55 9Z'],
    ['body', 'M37 14 Q50 6 62 14 L64 27 L57 34 L43 34 L36 27Z'], ['light', 'M47 19 L63 18 L61 23 L48 24Z', RED],
    ['body', 'M68 34 L80 42 L86 54 L80 60 L70 51 L64 46Z'],
    ['blade', 'M83 57 L97 -4', RED],
  ],
  'dark-queen': [
    ['line', 'M32 44 Q10 40 2 58 M32 52 Q14 58 8 78', VIOLET],
    ['body', 'M40 36 L60 36 L60 56 L76 84 L64 80 L60 98 L50 84 L40 98 L36 80 L24 84 L40 56Z'], ['line', 'M50 40 L50 82 M41 56 L59 56 M44 64 L38 78 M56 64 L62 78', VIOLET],
    ['body', 'M36 10 Q50 0 62 10 L64 26 L56 35 L44 35 L36 26Z'],
    ['light', 'M46 18 L53 21 L46 24Z', VIOLET], ['light', 'M63 18 L56 21 L63 24Z', VIOLET],
    ['light', 'M38 10 L33 -6 L43 3 L50 -8 L57 3 L67 -6 L62 10Z', VIOLET],
    ['body', 'M58 38 L82 46 L81 54 L57 52Z'],
    ['light', dot(89, 48, 6), VIOLET], ['line', dot(89, 48, 10.5), VIOLET],
  ],
  'fire-elemental': [
    ['body', 'M50 97 Q14 94 16 62 Q18 50 28 40 Q28 52 36 52 Q32 24 54 2 Q52 22 64 32 Q70 26 69 18 Q86 40 84 64 Q84 94 50 97Z', '#ff7a2e'],
    ['line', 'M50 88 Q30 84 32 68 Q40 74 42 62 Q42 50 52 40 Q52 54 62 60 Q70 66 68 74 Q66 86 50 88', GOLD], ['light', 'M36 64 L47 69 L37 73Z', W], ['light', 'M64 64 L54 69 L63 73Z', W],
  ],
  'water-elemental': [
    ['body', 'M50 97 Q12 96 14 64 Q18 42 50 3 Q82 42 86 64 Q88 96 50 97Z', '#3f9dff'],
    ['line', 'M22 60 Q36 50 50 60 Q64 70 78 60 M20 74 Q36 64 50 74 Q64 84 80 74 M50 14 Q38 32 32 42', ICE], ['light', dot(40, 48, 4.5), W], ['light', dot(60, 48, 4.5), W],
  ],
  'earth-elemental': [
    ['body', 'M22 96 L10 70 L22 48 L36 60 L40 96Z', '#8dff5a'], ['body', 'M64 96 L62 56 L80 40 L92 66 L82 96Z', '#8dff5a'],
    ['body', 'M30 96 L26 46 L48 6 L72 40 L70 96Z', '#8dff5a'], ['line', 'M48 6 L50 50 L26 46 M50 50 L72 40 M50 50 L50 74 M22 48 L22 80 M80 40 L80 76', '#d8ff9a'], ['light', 'M34 58 L46 62 L36 67Z', W], ['light', 'M66 58 L54 62 L64 67Z', W],
  ],
  'air-elemental': [
    ['body', 'M8 16 Q50 0 92 16 Q88 34 74 40 Q78 54 64 62 Q66 76 50 98 Q46 80 36 66 Q24 56 28 42 Q12 34 8 16Z', '#dff6ff'],
    ['line', 'M14 20 Q50 34 86 20 M28 42 Q50 52 74 40 M36 64 Q50 70 64 62 M44 80 Q50 83 56 80', ICE], ['light', dot(41, 30, 4), W], ['light', dot(60, 30, 4), W],
  ],
};

// Prefer drawing with squares? Add a piece here as rows of letters, up to 16 x 16, and it becomes glowing blocks.
// "1" is the army's colour, "2" is white and "3" is pink. For example:
//   'robot': `
//   ..111..
//   .12121.
//   ..111..`,
const BLOCKS = {
};

const SIZE = 256, SCALE = 2, EDGE = 28; // 28 pixels of room all round for the glow
const ready = new Map();
/** Turns the shapes into a picture in the army's colour. Returns null if there is no such creature. */
export function sprite(name, color, armed = true) {
  color = hex(color);
  const key = `${name}${color}${armed}`;
  if (ready.has(key)) return ready.get(key);
  if (!CREATURES[name] && !BLOCKS[name]) return null;
  const image = document.createElement('canvas'), g = image.getContext('2d');
  image.width = image.height = SIZE;
  image.edge = EDGE / SIZE;
  g.translate(EDGE, EDGE); g.scale(SCALE, SCALE);
  g.lineJoin = g.lineCap = 'round';
  (CREATURES[name] ? drawShapes : drawBlocks)(g, CREATURES[name] ?? BLOCKS[name], color, armed);
  ready.set(key, image);
  return image;
}

function drawShapes(g, shapes, army, armed) {
  for (const [kind, d, own] of shapes) {
    const path = new Path2D(d), color = hex(own ?? army);
    g.shadowColor = color;
    if (kind === 'body') {
      const metal = g.createLinearGradient(30, 0, 70, 100);
      metal.addColorStop(0, blend('#16233d', color, 0.3)); metal.addColorStop(0.5, blend('#0b1326', color, 0.1)); metal.addColorStop(1, blend('#050914', color, 0.16));
      g.shadowBlur = 0; g.fillStyle = metal; g.fill(path);
      g.save(); g.clip(path); // a soft shine just inside the edge
      g.globalAlpha = 0.28; g.lineWidth = 9; g.strokeStyle = color; g.stroke(path);
      g.restore();
      g.shadowBlur = 12; g.lineWidth = 2.1; g.strokeStyle = color; g.stroke(path);
      g.shadowBlur = 0; g.lineWidth = 0.7; g.strokeStyle = blend(color, W, 0.75); g.stroke(path);
    } else if (kind === 'line') {
      g.shadowBlur = 10; g.lineWidth = 1.8; g.strokeStyle = color; g.stroke(path);
      g.shadowBlur = 0; g.lineWidth = 0.6; g.strokeStyle = blend(color, W, 0.7); g.stroke(path);
    } else if (kind === 'light') {
      g.shadowColor = own === W ? hex(army) : color;
      g.shadowBlur = 16; g.fillStyle = color; g.fill(path); g.fill(path);
    } else if (armed) {
      for (const [width, c] of [[6, color], [4, color], [2.2, W]]) { g.shadowBlur = 16; g.lineWidth = width; g.strokeStyle = c; g.stroke(path); }
    }
  }
}

function drawBlocks(g, picture, army) {
  const rows = picture.trim().split('\n').map(r => r.trim()), wide = Math.max(...rows.map(r => r.length)), size = 96 / Math.max(rows.length, wide);
  const colors = { 1: army, 2: W, 3: PINK };
  rows.forEach((row, y) => [...row].forEach((letter, x) => {
    const color = colors[letter];
    if (!color) return;
    const px = 50 + (x - wide / 2) * size, py = 96 - (rows.length - y) * size;
    g.shadowColor = color; g.shadowBlur = 8;
    g.fillStyle = blend('#0b1326', color, 0.35); g.fillRect(px + 0.6, py + 0.6, size - 1.2, size - 1.2);
    g.lineWidth = 0.9; g.strokeStyle = color; g.strokeRect(px + 0.9, py + 0.9, size - 1.8, size - 1.8);
  }));
}
