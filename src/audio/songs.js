// Chiptune loops, one per world. Format read by src/audio/music.js:
//   bpm, steps = 16th-note steps per bar (always 16), bars = how many bars the loop has.
//   Each track is a string of space-separated tokens, one token per 16th step, for the whole loop
//   (so exactly bars × 16 tokens). Tokens: a note like C4, F#3, Bb5 (octaves 1–7) starts a note;
//   '-' holds the previous note; '.' is silence. Drum track tokens: k (kick), s (snare), h (hi-hat), '.' rest.
//   Bars are separated by ' | ' for readability (the parser ignores '|').
export const SONGS = {
  1: { name: 'Εξοχή', bpm: 132, bars: 4,
       lead:  'C5 - E5 - G5 - E5 - C5 - D5 - E5 - - - | F5 - A5 - G5 - F5 - E5 - D5 - C5 - - - | A4 - C5 - E5 - - - G5 - E5 - D5 - C5 - | D5 - C5 - B4 - A4 - G4 - - - C5 - - -',
       bass:  'C3 - - - G2 - - - C3 - - - G2 - - - | F2 - - - C3 - - - G2 - - - C3 - - - | A2 - - - E2 - - - F2 - - - G2 - - - | G2 - - - C3 - - - G2 - - - C3 - - -',
       drums: 'k . h . s . h . k . h . s . h . | k . h . s . h . k . h . s . h . | k . h . s . h . k . h . s . h . | k . h . s . h . k . h . s . h .' },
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
