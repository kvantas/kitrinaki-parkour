// Chiptune songs: one per world (1–6), 'menu' and 'mini' (mini-games), played by music.js.
//
// Tracks are strings of space-separated tokens, one token per 16th step (16 per bar). Bars are
// separated by ' | ' for readability (the parser ignores '|'). A string shorter than its section
// is repeated to fill it.
//   Notes:  C4, F#3, Bb5 start a note · '-' holds it · '.' is silence
//           0–9 plays a tone of the current chord (0 = root, 1 = third, 2 = fifth, 3 = root an
//           octave up …), counted from the instrument's `low` note · '*' plays the whole chord
//           ~C5 slides up or down from the previous note · C5! is accented
//   Drums:  k kick, s snare, h hi-hat, o open hat, t tom, c crash, p clap; 'kh' = both together
//
// A song: { name, key (root note, tunes the jingles), bpm, swing (0..0.3),
//   level (dB, so all songs are equally loud: see tools/songs.html), intro (true = the first
//   section plays only once),
//   order: 'I A B', sections: { A: { bars, chords, lead, harm, chord, arp, bass, drums } },
//   sound: { lead: { wave, vol, … } } }   (instrument settings: see SOUND in music.js)
//   `chords` are spread evenly over the section: 'C G' in a one-bar section changes at half bar.

// ── 1 Εξοχή: a bouncy country tune in C ───────────────────
const C1 = {
  // The motif C–E–G–E and its answer; the second half climbs higher and comes home.
  theme: `C5! - E5 - G5 - E5 - C5 - D5 - E5 - - - | F5! - A5 - G5 - F5 - E5 - D5 - C5 - - - |
    A4! - C5 - E5 - - - G5 - E5 - D5 - C5 - | D5! - C5 - B4 - A4 - B4 - - - D5 - - - |
    C5! - E5 - G5 - E5 - C5 - D5 - E5 - - - | F5! - A5 - ~C6 - A5 - G5 - E5 - C5 - - - |
    F5! - E5 - D5 - F5 - D5 - B4 - G4 - B4 - | C5! - - - E5 - D5 - C5 - - - . . . .`,
  second: `G4 - C5 - E5 - C5 - G4 - B4 - C5 - - - | C5 - F5 - E5 - D5 - C5 - B4 - G4 - - - |
    E4 - A4 - C5 - - - E5 - C5 - G4 - E4 - | B4 - A4 - G4 - F4 - G4 - - - B4 - - - |
    G4 - C5 - E5 - C5 - G4 - B4 - C5 - - - | C5 - F5 - A5 - F5 - E5 - C5 - G4 - - - |
    D5 - C5 - A4 - D5 - B4 - G4 - D4 - G4 - | E4 - - - G4 - F4 - E4 - - - . . . .`,
  chords: 'C C | F C | Am C | G G | C C | F C | Dm G | C C',
  bass: '0 - . 0 2 - . . 0 - . 0 2 - 3 .',
  stabs: '. . * . . . * . . . * . . . * .',
  beat: 'k . h . s . h h k . k h s . h .',
  fill: 'k . h . s . h . k . s s t t s s',
};
// ── 2 Έρημος ──────────────────────────────────────────────
const D2 = {
  theme: `E4! - F4 - G#4 - A4 - B4 - - - A4 - G#4 - | C5! - B4 - A4 - G#4 - ~F4 - - - ~E4 - - - |
    E5! - - - D5 - C5 - B4 - A4 - G#4 - F4 - | G#4! - F4 - E4 - - - ~B4 - - - E4 - - - |
    ~E5! - - F5 E5 - D5 - E5 - - - B4 - - - | D5! - - E5 F5 - E5 - D5 - - - A4 - - - |
    C5! - - D5 C5 - B4 - A4 - B4 - C5 - A4 - | G#4! - A4 - B4 - G#4 - ~E4 - - - - - . .`,
  second: `B3 - D4 - E4 - F4 - G#4 - - - F4 - E4 - | A4 - G#4 - F4 - E4 - C4 - - - B3 - - - |
    C5 - - - B4 - A4 - G#4 - F4 - E4 - D4 - | E4 - D4 - B3 - - - G#4 - - - B3 - - - |
    G#4 - - A4 G#4 - F4 - G#4 - - - E4 - - - | F4 - - G4 A4 - G4 - F4 - - - D4 - - - |
    E4 - - F4 E4 - D4 - C4 - D4 - F4 - C4 - | E4 - F4 - G#4 - E4 - ~B3 - - - - - . .`,
  chords: 'E E | F F | Am E | E E | E E | Dm Dm | Am F | E E',
  bass: '0! - - 0 . . 2 - 0 - . . 3 - 2 -',
  pluck: '* . . * . . * . . . * . * . . .',
  beat: 'k . sh . h . s h k . h . s . h h',
  fill: 'k . s . t . s . k t s t k s t s',
};

// ── 3 Χιόνια ──────────────────────────────────────────────
const S3 = {
  theme: `E5 - - G5 A5 - - - G5 - E5 - D5 - - - | C5 - - E5 G5 - - - F5 - - - E5 - - - |
    A5 - - - G5 - - F5 E5 - - - D5 - - - | C5 - D5 - E5 - - - D5 - - - C5 - - - |
    E5 - - G5 A5 - - - B5 - G5 - E5 - - - | A5 - - G5 F5 - - - A5 - F5 - C5 - - - |
    D5 - - F5 A5 - G5 - F5 - E5 - D5 - - - | C5 - - - - - - - . . . . G4 - - -`,
  second: `C5 - - E5 F5 - - - E5 - C5 - B4 - - - | G4 - - C5 E5 - - - A4 - - - C5 - - - |
    F5 - - - E5 - - D5 C5 - - - B4 - - - | A4 - B4 - C5 - - - B4 - - - G4 - - - |
    C5 - - E5 F5 - - - G5 - E5 - B4 - - - | C5 - - C5 A4 - - - F5 - C5 - A4 - - - |
    A4 - - D5 F5 - E5 - D5 - B4 - G4 - - - | G4 - - - - - - - . . . . . . . .`,
  chords: 'C C | C F | F C | Am G | C Em | F F | Dm G7 | C C',
  pad: '* - - - - - - -', glitter: '0 2 3 4 5 4 3 2', bass: '0 - - - - - - - 0 - - - 2 - - -',
  beat: 'k . h . h . h . s . h . h . h h',
};

// ── 4 Πόλη ────────────────────────────────────────────────
const C4 = {
  theme: `A4! . C5 . E5 . C5 . A4 . G4 . A4 . . . | D5! . D5 - C5 . A4 . G4 . A4 . C5 . D5 . |
    E5! . . . D5 . C5 . B4 . . . A4 . G#4 . | A4! . C5 . E5 . A5 . G5 . E5 . C5 . A4 . |
    A4! . C5 . E5 . C5 D5 ~E5 - . E5 D5 . C5 . | D5! . F#5 - . E5 D5 . C5 . A4 . C5 . D5 . |
    F5! . E5 . C5 . A4 . G4 . B4 . D5 . G5 . | G#5! - - - E5 . D5 . B4 - - - . . . .`,
  second: `E4 . A4 . C5 . A4 . E4 . D4 . E4 . . . | A4 . A4 - A4 . F4 . D4 . E4 . G4 . B4 . |
    C5 . . . B4 . A4 . G#4 . . . E4 . D4 . | E4 . A4 . C5 . E5 . E5 . C5 . G4 . E4 . |
    E4 . A4 . C5 . A4 B4 C5 - . C5 B4 . A4 . | A4 . D5 - . C5 A4 . F#4 . F#4 . A4 . A4 . |
    A4 . C5 . A4 . F4 . D4 . G4 . B4 . D5 . | E5 - - - B4 . B4 . G#4 - - - . . . .`,
  chords: 'Am Am | Dm G | Am E7 | Am C | Am Am | D7 D7 | F G | E7 E7',
  bass: '0! . 0 3 . 0 . 2 0 . 3 . 0 . 2 3', stabs: '. . . * . . * . . . . * . . * .',
  beat: 'kh . h h sh . h k h k h . sh . h o', fill: 'kh . h h sh . s . k . s s t t s s',
};

// ── 5 Φεγγάρι ─────────────────────────────────────────────
const M5 = {
  theme: `D5 - - - - - - - F#5 - - - - - E5 - | A#4 - - - - - - - G#4 - - - - - - - |
    F#4 - - - - - A4 - E4 - - - - - - - | G#4 - - - - - - - ~D5 - - - - - - - |
    F#5 - - - - - - - A5 - - - - - F#5 - | F5 - - - - - D5 - E5 - - - - - B4 - |
    C#5 - - - - - A4 - B4 - - - - - D5 - | C#5 - - - - - - - E4 - - - A4 - - -`,
  second: `A4 - - - - - - - D5 - - - - - - - | F4 - - - - - - - E4 - - - - - - - |
    C#4 - - - - - - - B3 - - - - - - - | E4 - - - - - - - A#4 - - - - - - - |
    D5 - - - - - - - F#5 - - - - - - - | D5 - - - - - - - G#4 - - - - - - - |
    A4 - - - - - - - F#4 - - - - - - - | E4 - - - - - - - C#4 - - - - - - -`,
  chords: 'D D | Bb E | F#m E | E Bb | D D | Bb E | F#m Bm | A A',
  pad: '* - - - - - - -', stars: '0 . . 2 . . 3 . . 4 . . 5 . 4 .', bass: '0 - - - - - - -',
  beat: 'k . . . . . h . . . s . . h . .',
};

// ── 6 Ηφαίστειο ───────────────────────────────────────────
const V6 = {
  theme: `E5! - B4 - E5 - G5 - F#5 - E5 - D5 - B4 - | C5! - C5 - D5 - E5 - F5 - - - D5 - C5 - |
    G4! - B4 - D5 - G5 - B5 - A5 - G5 - E5 - | F#5! - E5 - D5 - B4 - E5 - - - - - - - |
    E5! E5 . E5 G5 - E5 - B5 - A5 - G5 - F#5 - | E5! E5 . E5 G5 - C6 - A5 - F#5 - D5 - F#5 - |
    C5! - E5 - A5 - G5 - F#5 - D#5 - B4 - D#5 - | E5! - - - B4 - - - E4 - - - . . . .`,
  second: `B4 - G4 - B4 - E5 - D5 - B4 - A4 - F#4 - | G4 - G4 - A4 - C5 - C5 - - - A4 - A4 - |
    D4 - G4 - B4 - D5 - G5 - F#5 - D5 - B4 - | D5 - B4 - B4 - F#4 - B4 - - - - - - - |
    B4 B4 . B4 E5 - B4 - G5 - F#5 - E5 - D5 - | C5 C5 . C5 E5 - G5 - F#5 - D5 - A4 - D5 - |
    A4 - C5 - E5 - E5 - D#5 - B4 - F#4 - B4 - | G4 - - - G4 - - - B3 - - - . . . .`,
  chords: 'Em D | C F | G G | Bm Em | Em Em | C D | Am B7 | Em Em',
  bass: '0 . 0 0 3 . 0 0 0 . 0 0 3 . 2 .', hits: '* - . . . . * . . . . . * - . .', run: '0 1 2 3 2 1 0 1 2 3 4 3 2 1 2 1',
  beat: 'kh . h k sh . kh . kh . h k sh . kh k', fill: 'kh . h k sh . k . s s t t s s t t',
};

const bars = (...list) => list.join(' | ');
const times = (n, bar) => Array(n).fill(bar).join(' | ');

export const SONGS = {
  1: { name: 'Εξοχή', key: 'C', bpm: 132, level: -1.6, swing: 0.14, intro: true, order: 'I A B A2 C',
       sound: {
         lead: { vol: 0.12, attack: 0.004, decay: 0.12, sustain: 0.7, release: 0.05, vibrato: 14, echo: 0.3 },
         harm: { wave: 'pulse12', vol: 0.062, decay: 0.12, sustain: 0.6, release: 0.05, pan: 0.35, echo: 0.2 },
         chord: { wave: 'square', vol: 0.028, attack: 0.003, decay: 0.09, sustain: 0.35, release: 0.03, low: 'G3', pan: -0.3 },
         arp: { wave: 'pulse12', vol: 0.04, attack: 0.003, decay: 0.08, sustain: 0.3, release: 0.05, low: 'C4', pan: 0.3, echo: 0.4 },
         bass: { vol: 0.25, attack: 0.004, decay: 0.15, sustain: 0.8, release: 0.03, low: 'F2' },
       },
       sections: {
         I: { bars: 4, chords: 'C C | F C | C C | G G',
              lead: '. . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | C5 - E5 - G5 - E5 - C5 - - - . . . . | G4 - A4 - B4 - C5 - D5 - - - G5 - - -',
              arp: '0 . 2 . 3 . 2 . 4 . 3 . 2 . 3 .', chord: C1.stabs,
              bass: bars('. . . . . . . . . . . . . . . .', '. . . . . . . . . . . . . . . .', C1.bass, C1.bass),
              drums: bars(times(2, 'h . h . h . h . h . h . h . h h'), 'k . h . k . h . k . h . k . h .', C1.fill) },
         A: { bars: 8, chords: C1.chords, lead: C1.theme, chord: C1.stabs, bass: C1.bass,
              drums: bars('kc . h . s . h h k . k h s . h .', times(6, C1.beat), C1.fill) },
         // Calmer middle part in A minor: long notes, soft chords, a flowing arpeggio.
         B: { bars: 8, chords: 'Am Am | Em Em | F F | C C | Am Am | Em Em | F G | G G',
              lead: `E5! - - - - - C5 - A4 - - - B4 - C5 - | B4! - - - - - G4 - E4 - - - - - . . |
                A4! - - - C5 - - - F5 - - - E5 - D5 - | E5! - - - - - D5 - C5 - - - G4 - - - |
                E5! - - - - - A5 - ~C6 - - - B5 - A5 - | G5! - - - - - E5 - B4 - - - E5 - - - |
                A5! - G5 - F5 - C5 - D5 - G5 - F5 - D5 - | G5! - - - - - - - . . G4 - B4 - D5 -`,
              chord: '* - - - - - - - * - - - - - - .', arp: '0 . 2 . 3 . 2 . 4 . 2 . 3 . 2 .',
              bass: '0 - - - - - 2 - 0 - - - 2 - - .',
              drums: bars(times(3, 'k . h . . . h . s . h . . . h .'), 'k . h . . . h . s . h . k . o .', times(3, 'k . h . . . h . s . h . . . h h'), 'k . h . s . h . s . s . s s s s') },
         A2: { bars: 8, chords: C1.chords, lead: C1.theme, harm: C1.second, chord: C1.stabs, bass: C1.bass,
               arp: '3 . 4 . 5 . 4 .',
               drums: bars('kc . h . s . h h k . k h s . h .', times(3, C1.beat), 'kc . h . s . h h k . k h s . h .', times(2, C1.beat), C1.fill) },
         // Dance: the motif turned around, handed from chord to chord, with claps.
         C: { bars: 8, chords: 'F F | G G | Em Em | Am Am | F F | G G | C G | C G',
              lead: `A5! . A5 . F5 - C5 - A5 - G5 - F5 - . . | B5! . B5 . G5 - D5 - B5 - A5 - G5 - . . |
                G5! . G5 . E5 - B4 - G5 - F5 - E5 - . . | A5! - G5 - E5 - C5 - A4 - C5 - E5 - . . |
                F5! - - - A5 - F5 - ~C6 - - - A5 - F5 - | D5! - - - G5 - D5 - ~B5 - - - G5 - D5 - |
                E5! - G5 - ~C6 - G5 - B5 - A5 - G5 - F5 - | E5! - D5 - C5 - - - D5 - . . G4 - B4 -`,
              harm: `F5 . F5 . C5 - A4 - F5 - E5 - C5 - . . | G5 . G5 . D5 - B4 - G5 - F5 - D5 - . . |
                E5 . E5 . B4 - G4 - E5 - D5 - B4 - . . | E5 - E5 - C5 - A4 - E4 - A4 - C5 - . . |
                A4 - - - C5 - A4 - F5 - - - C5 - A4 - | B4 - - - D5 - B4 - G5 - - - D5 - B4 - |
                C5 - E5 - G5 - E5 - G5 - F5 - D5 - D5 - | C5 - B4 - G4 - - - B4 - . . . . . .`,
              chord: '* . . * . . * . . . * . * . . .', bass: '0 - 3 . 0 - 3 . 0 - 3 . 2 - 3 .',
              drums: bars(times(3, 'k . h . kp . h . k . h . kp . h h'), 'k . h . kp . h . k . k . ps . s .', times(3, 'k . h . kp . h . k . h . kp . o .'), C1.fill) },
       } },

  // Phrygian dominant on E: reed lead with slides, plucked chords, hand-drum groove.
  2: { name: 'Έρημος', key: 'E', bpm: 118, level: -1.4, intro: true, order: 'I A B A2',
       sound: {
         lead: { wave: 'pulse12', vol: 0.125, attack: 0.012, decay: 0.15, sustain: 0.75, release: 0.06, vibrato: 24, echo: 0.35 },
         harm: { wave: 'pulse25', vol: 0.05, attack: 0.015, decay: 0.15, sustain: 0.7, release: 0.06, pan: 0.35, echo: 0.2 },
         chord: { wave: 'pulse25', vol: 0.03, attack: 0.003, decay: 0.12, sustain: 0.1, release: 0.05, low: 'E3', pan: -0.35, echo: 0.25 },
         arp: { wave: 'triangle', vol: 0.07, attack: 0.003, decay: 0.12, sustain: 0.15, release: 0.06, low: 'E4', pan: 0.35, echo: 0.4 },
         bass: { vol: 0.27, attack: 0.004, decay: 0.2, sustain: 0.6, release: 0.04, low: 'E2' },
       },
       sections: {
         I: { bars: 4, chords: 'E E E E E E F E', lead: bars('. . . . . . . . . . . . . . . .', '. . . . . . . . . . . . . . . .', 'E4 - - F4 G#4 - - - ~B4 - - - A4 - G#4 -', '~F4 - - - ~E4 - - - . . . . . . . .'),
              chord: D2.pluck, bass: D2.bass, drums: bars('k . . . . . t . k . . . t . . .', times(3, D2.beat)) },
         A: { bars: 8, chords: D2.chords, lead: D2.theme, chord: D2.pluck, bass: D2.bass, drums: bars(times(7, D2.beat), D2.fill) },
         B: { bars: 8, chords: 'Am Am | Dm Dm | E E | E7 E7 | F F | Dm Dm | E7 E7 | E E',
              lead: `A4 - - - C5 - B4 - A4 - - - . . E4 - | F4 - - - A4 - G4 - F4 - - - . . D4 - |
                G#4! . G#4 A4 B4 - A4 G#4 B4 - - - . . . . | D5! . D5 C5 B4 - A4 G#4 E4 - - - . . . . |
                C5 - - - ~F5 - E5 - C5 - - - A4 - C5 - | D5 - - - ~F5 - D5 - A4 - - - F4 - A4 - |
                B4! - C5 B4 A4 - G#4 - B4 - C5 D5 E5 - D5 - | ~E5! - - - - - - - . . B4 - G#4 - F4 -`,
              arp: '. . 3 . . . 4 . . . 5 . 4 . 3 .', bass: '0 - - - - - 2 - 0 - - - . . 2 -',
              drums: bars(times(4, 'k . . h . . t . k . h . t . . h'), times(3, D2.beat), D2.fill) },
         A2: { bars: 8, chords: D2.chords, lead: D2.theme, harm: D2.second, chord: D2.pluck, arp: '3 . 5 4 . 3 . 4 5 . 4 . 3 . 2 .', bass: D2.bass,
               drums: bars(times(3, 'kh . sh h h . s h kh . h h s . h h'), D2.fill, times(3, 'kh . sh h h . s h kh . h h s . h h'), D2.fill) },
       } },

  // Music box and bells over soft pads, with a glittering arpeggio.
  3: { name: 'Χιόνια', key: 'C', bpm: 110, level: -2.3, intro: true, order: 'I A B A2',
       sound: {
         lead: { wave: 'triangle', vol: 0.21, attack: 0.003, decay: 0.5, sustain: 0.3, release: 0.18, vibrato: 8, echo: 0.6 },
         harm: { wave: 'sine', vol: 0.12, attack: 0.004, decay: 0.5, sustain: 0.35, release: 0.18, pan: 0.35, echo: 0.4 },
         chord: { wave: 'triangle', vol: 0.045, attack: 0.12, decay: 0.3, sustain: 0.8, release: 0.2, gap: 0, low: 'G3', pan: -0.2 },
         arp: { wave: 'pulse12', vol: 0.028, attack: 0.002, decay: 0.09, sustain: 0.15, release: 0.06, low: 'C5', pan: 0.4, echo: 0.5 },
         bass: { vol: 0.22, attack: 0.01, decay: 0.3, sustain: 0.7, release: 0.08, low: 'F2' },
       },
       sections: {
         I: { bars: 2, chords: 'C F', arp: S3.glitter, chord: S3.pad, drums: 'h . . . h . . . h . . . h . . h' },
         A: { bars: 8, chords: S3.chords, lead: S3.theme, chord: S3.pad, arp: S3.glitter, bass: S3.bass, drums: S3.beat },
         B: { bars: 8, chords: 'Am Am | F F | C C | G G | Am Em | F C | Dm G | G G',
              lead: `C6 - - - - - B5 - A5 - - - E5 - - - | A5 - - - - - G5 - F5 - - - C5 - - - |
                G5 - - - - - E5 - G5 - - - C6 - - - | B5 - - - A5 - G5 - D5 - - - - - . . |
                C6 - - - B5 - A5 - G5 - - - E5 - - - | A5 - - - G5 - F5 - E5 - - - C5 - - - |
                D5 - F5 - A5 - F5 - B5 - - - D5 - - - | G5 - - - - - - - . . . . D5 - - -`,
              chord: S3.pad, arp: '0 . 2 . 3 . 2 . 4 . 2 . 3 . 2 .', bass: '0 - - - - - - - 0 - - - 2 - - -',
              drums: bars(times(4, 'k . . . h . . . . . . . h . . .'), times(3, S3.beat), 'k . . . h . . . s . . s h . s s') },
         A2: { bars: 8, chords: S3.chords, lead: S3.theme, harm: S3.second, chord: S3.pad, arp: S3.glitter, bass: '0 - - 0 . . 2 - 0 - - . 2 - 3 -',
               drums: bars(times(7, 'k . h . sh . h . k . h k sh . h h'), 'k . h . sh . h . k . s . s . s s') },
       } },

  // Funk in A minor: slapped octaves, syncopated stabs, busy hats.
  4: { name: 'Πόλη', key: 'A', bpm: 140, level: 1.2, swing: 0.08, intro: true, order: 'I A B A2 C',
       sound: {
         lead: { vol: 0.13, attack: 0.004, decay: 0.1, sustain: 0.65, release: 0.04, vibrato: 16, echo: 0.3 },
         harm: { wave: 'pulse12', vol: 0.066, decay: 0.1, sustain: 0.6, release: 0.04, pan: 0.35, echo: 0.2 },
         chord: { wave: 'pulse25', vol: 0.03, attack: 0.003, decay: 0.07, sustain: 0.3, release: 0.03, low: 'A3', pan: -0.35 },
         arp: { wave: 'square', vol: 0.022, attack: 0.002, decay: 0.05, sustain: 0.2, release: 0.03, low: 'A4', pan: 0.35, echo: 0.4 },
         bass: { wave: 'pulse25', vol: 0.15, attack: 0.003, decay: 0.12, sustain: 0.55, release: 0.02, low: 'E2' },
       },
       sections: {
         I: { bars: 4, chords: 'Am Am Am E7', bass: C4.bass, chord: bars(times(2, '. . . . . . . . . . . . . . . .'), times(2, C4.stabs)), drums: bars(times(3, 'kh . h h kh . h h kh . h h kh . h o'), C4.fill) },
         A: { bars: 8, chords: C4.chords, lead: C4.theme, chord: C4.stabs, bass: C4.bass, drums: bars(times(7, C4.beat), C4.fill) },
         B: { bars: 8, chords: 'F F | G G | Am Am | Am Am | F F | G G | C C | E7 E7',
              lead: `A5! - - - - - G5 - F5 - . F5 E5 - C5 - | D5 - - - - - B4 - G4 - . G4 B4 - D5 - |
                E5! - - - - - D5 - C5 - . C5 B4 - A4 - | A4 - - - . . E5 . ~A5 - - - G5 - E5 - |
                F5! - - - A5 - - - C6 - . A5 F5 - A5 - | G5! - - - B5 - - - ~D6 - . B5 G5 - B5 - |
                C6! - - - G5 - - - E5 - . G5 C6 - B5 - | B5! - - - G#5 - - - E5 - . . E4 . G#4 .`,
              chord: '* - - - . . * . . . * - - . . .', arp: '0 . 2 3 . 2 3 . 4 . 3 2 . 3 2 .', bass: '0 - . 0 . . 0 - . . 2 . 3 - 2 .',
              drums: bars(times(3, 'kh . h . sh . h . h k kh . sh . h .'), 'kh . h . sh . h . h k kh . sh . o .', times(3, 'kh . h . sh . h . h k kh . sh . h .'), C4.fill) },
         A2: { bars: 8, chords: C4.chords, lead: C4.theme, harm: C4.second, chord: C4.stabs, arp: '3 . 3 . 5 . 4 3 . 3 . 4 5 . 4 .', bass: C4.bass,
               drums: bars('kch . h h sh . h k h k h . sh . h o', times(6, C4.beat), C4.fill) },
         // Breakdown: the bass leads, the melody answers.
         C: { bars: 8, chords: 'Am Am | Am Am | F F | G G | Am Am | Am Am | F G | E7 E7',
              lead: `. . . . E5! . E5 . . . D5 . C5 . . . | . . . . A4 . C5 . E5 . D5 . C5 . . . |
                . . . . A5! . A5 . . . G5 . F5 . . . | . . . . B4 . D5 . G5 . F5 . D5 . . . |
                . . . . E5! . E5 . . . D5 . C5 . . . | . . . . A4 . C5 . E5 . D5 . C5 . . . |
                . . F5 . A5 . C6 - B5 - A5 - G5 - D5 - | E5! - - - G#5 - - - B5 - - - E5 . G#4 .`,
              chord: '* . . . . . . . . . . . . . * .', bass: '0! . 0 3 . 0 . 2 0 . 3 . 0 2 3 .',
              drums: bars(times(3, 'k . . . p . . k . k . . p . . .'), 'k . . . p . . k . k . . p . s s', times(3, 'kh . h . ph . h k h k h . ph . h .'), C4.fill) },
       } },

  // Weightless: slow third-related chords, long tones with echo, hardly any drums.
  5: { name: 'Φεγγάρι', key: 'D', bpm: 92, level: -3.9, order: 'A B A2',
       sound: {
         lead: { wave: 'triangle', vol: 0.2, attack: 0.05, decay: 0.4, sustain: 0.75, release: 0.25, gap: 0, vibrato: 16, echo: 0.7 },
         harm: { wave: 'sine', vol: 0.12, attack: 0.08, decay: 0.4, sustain: 0.8, release: 0.3, gap: 0, vibrato: 12, pan: 0.4, echo: 0.5 },
         chord: { wave: 'triangle', vol: 0.055, attack: 0.3, decay: 0.3, sustain: 0.85, release: 0.35, gap: 0, low: 'F3', pan: -0.25 },
         arp: { wave: 'pulse12', vol: 0.034, attack: 0.003, decay: 0.16, sustain: 0.15, release: 0.1, low: 'D4', pan: 0.4, echo: 0.8 },
         bass: { vol: 0.24, attack: 0.03, decay: 0.4, sustain: 0.75, release: 0.15, low: 'E2' },
       },
       sections: {
         A: { bars: 8, chords: M5.chords, lead: M5.theme, chord: M5.pad, arp: M5.stars, bass: M5.bass, drums: bars(times(4, 'k . . . . . . . . . . . . . . .'), times(4, M5.beat)) },
         B: { bars: 8, chords: 'Bm G D A Bm G Em A',
              lead: `D5 - F#5 - B5 - - - - - A5 - F#5 - - - | G5 - - - D5 - - - B4 - - - - - - - |
                A4 - D5 - F#5 - - - - - E5 - D5 - - - | E5 - - - C#5 - - - A4 - - - - - - - |
                B5 - - - - - C#6 - ~D6 - - - B5 - - - | B5 - - - A5 - G5 - D5 - - - - - - - |
                E5 - - - G5 - - - B5 - - - A5 - G5 - | A5 - - - - - - - . . . . A4 - C#5 -`,
              chord: '* - - - - - - - - - - - - - - -', arp: '0 . 2 . 3 . 4 . 5 . 4 . 3 . 2 .', bass: '0 - - - - - - - - - 2 - 3 - - -',
              drums: bars(times(7, 'k . h . . . h . s . . . h . k .'), 'k . h . . . h . s . . t . t . t') },
         A2: { bars: 8, chords: M5.chords, lead: M5.theme, harm: M5.second, chord: M5.pad, arp: '0 2 . 3 . 2 4 . 3 . 5 . 4 3 . 2', bass: M5.bass, drums: M5.beat },
       } },

  // Driving E minor: galloping bass, hard accents, a tense half-time middle.
  6: { name: 'Ηφαίστειο', key: 'E', bpm: 156, level: 1.7, intro: true, order: 'I A B A2 C',
       sound: {
         lead: { vol: 0.115, attack: 0.003, decay: 0.12, sustain: 0.7, release: 0.03, vibrato: 18, echo: 0.25 },
         harm: { wave: 'pulse25', vol: 0.06, decay: 0.12, sustain: 0.65, release: 0.03, pan: 0.35, echo: 0.15 },
         chord: { wave: 'sawtooth', vol: 0.03, attack: 0.004, decay: 0.14, sustain: 0.35, release: 0.04, low: 'E3', pan: -0.3 },
         arp: { wave: 'pulse12', vol: 0.034, attack: 0.002, decay: 0.06, sustain: 0.25, release: 0.02, low: 'E4', pan: 0.35, echo: 0.3 },
         bass: { wave: 'pulse25', vol: 0.15, attack: 0.003, decay: 0.08, sustain: 0.6, release: 0.015, low: 'E2' },
       },
       sections: {
         I: { bars: 4, chords: 'Em Em C B7', bass: V6.bass, arp: bars(times(2, '. . . . . . . . . . . . . . . .'), times(2, V6.run)), drums: bars(times(2, 't . . t . . t . t . . t . . t .'), times(1, 'kt . t k t . kt . kt . t k t . kt k'), V6.fill) },
         A: { bars: 8, chords: V6.chords, lead: V6.theme, chord: V6.hits, bass: V6.bass, drums: bars('kch . h k sh . kh . kh . h k sh . kh k', times(6, V6.beat), V6.fill) },
         B: { bars: 8, chords: 'Em C Am B7 Em C Am B7',
              lead: `B4! - - - - - - - E5 - - - D5 - B4 - | C5! - - - - - - - G4 - - - A4 - B4 - |
                A4! - - - - - C5 - E5 - - - D5 - C5 - | B4! - - - - - D#5 - F#5 - - - - - . . |
                G5! - - - - - F#5 - E5 - - - B4 - - - | E5! - - - - - D5 - C5 - - - G4 - - - |
                C5! - - - E5 - - - A5 - - - G5 - E5 - | F#5! - - - D#5 - - - B4 - D#5 - F#5 - A5 -`,
              chord: '* - - - - - - . . . . . * - . .', arp: '0 . 1 . 2 . 3 . 2 . 1 . 0 . 1 .', bass: '0 - - - 0 . 0 . 0 - - - 0 0 0 0',
              drums: bars(times(3, 'kc . . . h . . . s . . . h . t t'), 'k . . . h . . . s . . . t t t t', times(3, 'k . h . h . k . s . h . h . k k'), V6.fill) },
         A2: { bars: 8, chords: V6.chords, lead: V6.theme, harm: V6.second, chord: V6.hits, arp: V6.run, bass: V6.bass, drums: bars('kch . h k sh . kh . kh . h k sh . kh k', times(6, V6.beat), V6.fill) },
         C: { bars: 8, chords: 'Em Em G D C Am B7 B7',
              lead: `E5! . E5 F#5 G5 . E5 . B5 . G5 . E5 . B4 . | E5! . E5 F#5 G5 . A5 . G5 . F#5 . E5 . . . |
                G5! . G5 A5 B5 . G5 . D6 . B5 . G5 . D5 . | F#5! . F#5 G5 A5 . F#5 . D5 . F#5 . A5 . . . |
                E5! . G5 . C6 . G5 . E5 . G5 . C6 . . . | E5! . A5 . C6 . A5 . E5 . C5 . A4 . . . |
                D#5! - F#5 - A5 - F#5 - B5 - A5 - F#5 - D#5 - | B5! - - - A5 - - - F#5 - - - D#5 - B4 -`,
              chord: '* . . * . . * . * . . * . . * .', arp: '3 . 2 . 3 . 4 . 5 . 4 . 3 . 2 .', bass: '0 0 0 3 0 0 3 0 0 0 0 3 0 3 2 3',
              drums: bars(times(3, 'kh . kh . sh . h k kh k h . sh . h .'), 'kh . kh . sh . h k kh k h . sh . o .', times(2, 'kh . kh . sh . h k kh k h . sh . h .'), times(2, V6.fill)) },
       } },

  // Title screen and menus: the main theme, taken easy.
  menu: { name: 'Μενού', key: 'C', bpm: 96, level: -3, swing: 0.2, order: 'A B A2',
       sound: {
         lead: { wave: 'triangle', vol: 0.2, attack: 0.006, decay: 0.25, sustain: 0.55, release: 0.1, vibrato: 12, echo: 0.45 },
         harm: { wave: 'sine', vol: 0.12, attack: 0.01, decay: 0.25, sustain: 0.6, release: 0.1, pan: 0.35, echo: 0.3 },
         chord: { wave: 'triangle', vol: 0.05, attack: 0.03, decay: 0.25, sustain: 0.5, release: 0.12, low: 'G3', pan: -0.3 },
         arp: { wave: 'pulse12', vol: 0.022, attack: 0.003, decay: 0.1, sustain: 0.2, release: 0.06, low: 'C5', pan: 0.35, echo: 0.6 },
         bass: { vol: 0.24, attack: 0.008, decay: 0.25, sustain: 0.65, release: 0.06, low: 'F2' },
       },
       sections: {
         A: { bars: 8, chords: C1.chords, lead: C1.theme, chord: '. . . . * - . . . . . . * - . .', bass: '0 - - - - - . 2 0 - - - 2 - . .', drums: 'k . . . h . . . k . . . h . . h' },
         B: { bars: 8, chords: 'F F | C C | Dm G | C C | F F | Em Am | Dm G | G G',
              lead: `A4 - C5 - F5 - - - A5 - G5 - F5 - - - | G5 - E5 - C5 - - - E5 - D5 - C5 - - - |
                D5 - F5 - A5 - - - G5 - F5 - D5 - - - | E5 - - - - - - - . . G4 - C5 - E5 - |
                F5 - E5 - F5 - A5 - C6 - - - A5 - - - | B5 - G5 - E5 - - - A5 - E5 - C5 - - - |
                D5 - - - F5 - - - B4 - - - D5 - - - | G4 - - - - - - - . . . . . . . .`,
              chord: '* - - - - - . . * - - - - - . .', arp: '. . 0 . 2 . 3 . . . 4 . 3 . 2 .', bass: '0 - - - - - - . 0 - - - - - 2 .', drums: 'k . . . h . . . s . . . h . . .' },
         A2: { bars: 8, chords: C1.chords, lead: C1.theme, harm: C1.second, chord: '. . . . * - . . . . . . * - . .', arp: '3 . . 2 . . 3 . 4 . . 3 . . 2 .', bass: '0 - - - 2 - . 2 0 - - - 2 - 3 .', drums: 'k . . h s . h . k . . h s . h h' },
       } },

  // Mini-games: a quick arcade tune in G.
  mini: { name: 'Μίνι παιχνίδια', key: 'G', bpm: 150, level: -0.7, order: 'A B A C',
       sound: {
         lead: { vol: 0.105, attack: 0.003, decay: 0.09, sustain: 0.6, release: 0.03, vibrato: 12, echo: 0.25 },
         chord: { wave: 'square', vol: 0.024, attack: 0.003, decay: 0.07, sustain: 0.3, release: 0.02, low: 'G3', pan: -0.35 },
         arp: { wave: 'pulse12', vol: 0.034, attack: 0.002, decay: 0.05, sustain: 0.2, release: 0.02, low: 'G4', pan: 0.35, echo: 0.3 },
         bass: { vol: 0.27, attack: 0.003, decay: 0.12, sustain: 0.7, release: 0.02, low: 'E2' },
       },
       sections: {
         A: { bars: 8, chords: 'G G | C D | G G | C D | Em Em | C C | Am D | G G',
              lead: `G5! . D5 . B4 . D5 . G5 . A5 . B5 . . . | C6! . B5 . A5 . G5 . A5 - F#5 - D5 - - - |
                G5! . D5 . B4 . D5 . G5 . A5 . B5 . D6 . | E6! . D6 . C6 . B5 . A5 - D5 - F#5 - A5 - |
                B5! - G5 - E5 - G5 - B5 - C6 - B5 - G5 - | C6! - G5 - E5 - G5 - C6 - D6 - C6 - G5 - |
                A5! - C6 - E6 - C6 - D6 - A5 - F#5 - A5 - | G5! . G5 . G5 - - - D5 . E5 . F#5 . . .`,
              chord: '. . * . . . * . . . * . . . * .', arp: '3 . 2 3 . 2 3 . 4 . 3 4 . 3 2 .', bass: '0 . 3 . 0 . 3 . 0 . 3 . 0 . 3 .', drums: bars(times(7, 'kh . h . sh . h . kh . kh . sh . h h'), 'kh . h . sh . h . k s s . s . s s') },
         B: { bars: 8, chords: 'Em Bm C G Em Bm C D',
              lead: `E5! - - E5 G5 - B5 - - - A5 - G5 - - - | F#5! - - F#5 D5 - B4 - - - D5 - F#5 - - - |
                E5! - - E5 G5 - C6 - - - B5 - A5 - - - | B5! - - A5 G5 - D5 - G5 - - - - - . . |
                E5! - - E5 G5 - B5 - - - A5 - G5 - - - | F#5! - - G5 F#5 - D5 - B4 - - - D5 - - - |
                C5! - E5 - G5 - C6 - E6 - D6 - C6 - G5 - | D6! - - - C6 - - - A5 - - - F#5 - D5 -`,
              chord: '* . . * . . * . . . * . * . . .', arp: '0 2 3 2 4 2 3 2 0 2 3 2 4 2 3 2', bass: '0 - . 0 . . 0 - . . 0 . 2 - 3 .', drums: bars(times(7, 'k . h k s . h . k . h k s . h h'), 'k . s . s . s . s s s s s s s s') },
         C: { bars: 8, chords: 'C D Bm Em C D G D',
              lead: `C5! E5 G5 . C6 . G5 . E5 . G5 . C6 . . . | D5! F#5 A5 . D6 . A5 . F#5 . A5 . D6 . . . |
                B4! D5 F#5 . B5 . F#5 . D5 . F#5 . B5 . . . | E5! G5 B5 . E6 . B5 . G5 . B5 . E6 . . . |
                C6! . B5 . A5 . G5 . E5 . G5 . C6 . . . | D6! . C6 . B5 . A5 . F#5 . A5 . D6 . . . |
                B5! . G5 . D5 . G5 . B5 . D6 . ~G6 - - - | F#5! . F#5 . A5 . A5 . D5 . E5 . F#5 . . .`,
              chord: '* . . . * . . . * . . . * . . .', arp: '. . . . . . . . 3 4 5 4 3 4 5 6', bass: '0 . 0 0 . 0 0 . 0 . 0 0 . 2 3 .', drums: bars(times(4, 'k . k . p . . . k . k . p . h h'), times(3, 'kh . kh . ph . h . kh . kh . ph . h o'), 'k s k s k s k s s s s s s s s s') },
       } },
};
