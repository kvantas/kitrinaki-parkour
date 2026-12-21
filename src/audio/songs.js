// Chiptune songs, one per world, played by music.js.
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
// Simple song:     { name, bpm, bars, lead, arp, bass, drums } looped as it is.
// Song with parts: { name, bpm, swing (0..0.3), intro (true = the first section plays only once),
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
const bars = (...list) => list.join(' | ');
const times = (n, bar) => Array(n).fill(bar).join(' | ');

export const SONGS = {
  1: { name: 'Εξοχή', bpm: 132, swing: 0.14, intro: true, order: 'I A B A2 C',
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
  2: { name: 'Έρημος', bpm: 118, bars: 4,
       lead:  'E4 - F4 - G#4 - A4 - B4 - - - A4 - G#4 - | C5 - B4 - A4 - G#4 - F4 - - - E4 - - - | E5 - - - D5 - C5 - B4 - A4 - G#4 - F4 - | G#4 - F4 - E4 - - - B4 - - - E4 - - -',
       bass:  'E2 - E2 - E3 - E2 - B2 - B2 - E2 - E2 - | F2 - F2 - F2 - C3 - G#2 - G#2 - E2 - E2 - | A2 - A2 - A2 - E3 - B2 - B2 - E2 - E3 - | G#2 - G#2 - B2 - B2 - E2 - E2 - E2 - B2 -',
       drums: 'k . h . s . h . k . h . s . h . | k . h . s . h . k . h . s . h . | k . h . s . h . k . h . s . h . | k . h k s . h . k . h . s . h s' },
  3: { name: 'Χιόνια', bpm: 110, bars: 4,
       lead:  'E5 - - G5 A5 - - - G5 - E5 - D5 - - - | C5 - - E5 G5 - - - F5 - - - E5 - - - | A5 - - - G5 - - F5 E5 - - - D5 - - - | C5 - D5 - E5 - - - D5 - - - C5 - - -',
       arp:   'C5 G5 D6 G5 C5 G5 D6 G5 E5 A5 E6 A5 E5 A5 E6 A5 | F5 C6 F5 C6 F5 C6 F5 C6 G5 D6 G5 D6 G5 D6 G5 D6 | A5 E6 A5 E6 A5 E6 A5 E6 G5 D6 G5 D6 F5 C6 F5 C6 | C5 G5 D6 G5 C5 G5 D6 G5 D5 A5 D6 A5 D5 A5 D6 A5',
       bass:  'C3 - - - C3 - - - G2 - - - G2 - - - | F2 - - - F2 - - - G2 - - - G2 - - - | A2 - - - A2 - - - F2 - - - F2 - - - | C3 - - - G2 - - - D3 - - - G2 - - -',
       drums: 'k . h . . . h . . . s . . . h . | k . h . . . h . . . s . . . h . | k . h . . . h . . . s . . . h . | k . h . . . h . . . s . . . h .' },
  4: { name: 'Πόλη', bpm: 140, bars: 4,
       lead:  'A4 . C5 . E5 . C5 . A4 . G4 . A4 . - . | D5 . D5 - C5 . A4 . G4 . A4 . C5 . D5 . | E5 . - - D5 . C5 . B4 . - - A4 . G#4 . | A4 . C5 . E5 . A5 . G5 . E5 . C5 . A4 .',
       bass:  'A2 A2 . A3 A2 . C3 . A2 A2 . G2 . A2 . . | D3 D3 . D3 D3 . C3 . A2 . G2 G2 . A2 . C3 | E2 E2 . E3 E2 . G2 . B2 . E2 E2 . F2 . G2 | A2 A2 . A3 A2 . E2 . A2 . C3 C3 . B2 . A2',
       drums: 'k . h . s . h k k . h . s . h . | k . h . s . h k k . h . s . h . | k . h . s . h k k . h . s . h . | k . h . s . h k k . h . s . h .' },
  5: { name: 'Φεγγάρι', bpm: 92, bars: 4,
       lead:  'D5 - - - - - - - F#5 - - - - - - - | A#4 - - - - - - - G#4 - - - - - - - | F#4 - - - - - - - E4 - - - - - - - | G#4 - - - - - - - D5 - - - - - - -',
       arp:   '. . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . .',
       bass:  'D2 - - - - - - - A2 - - - - - - - | A#2 - - - - - - - G#2 - - - - - - - | F#2 - - - - - - - E2 - - - - - - - | G#2 - - - - - - - D2 - - - - - - -',
       drums: 'k . . . . . . . s . . . . . . . | k . . . . . . . s . . . . . . . | k . . . . . . . s . . . . . . . | k . . . . . . . s . . . . . . .' },
  6: { name: 'Ηφαίστειο', bpm: 156, bars: 4,
       lead:  'E5 - B4 - E5 - G5 - F#5 - E5 - D5 - B4 - | C5 - C5 - D5 - E5 - F5 - - - D5 - C5 - | G4 - B4 - D5 - G5 - B5 - A5 - G5 - E5 - | F#5 - E5 - D5 - B4 - E5 - - - - - - -',
       arp:   '. . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . .',
       bass:  'E2 - E2 - E3 - E2 - E2 - E2 - E3 - E2 - | C2 - C2 - C3 - C2 - D2 - D2 - D3 - D2 - | G2 - G2 - G3 - G2 - B2 - B2 - B3 - B2 - | C3 - C3 - B2 - B2 - E2 - E2 - E3 - E3 -',
       drums: 'k h s h k h s h k h s h k h s k | k h s h k h s h k h s h k h s k | k h s h k h s h k h s h k h s h | k h s h k h s h k h s h k h s s' }
};
