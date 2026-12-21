import test from 'node:test';
import assert from 'node:assert/strict';
import { noteFreq, chordTones, parseTrack, parseDrums, parseSong, stepLength, PARTS } from '../src/audio/music.js';
import { SONGS } from '../src/audio/songs.js';
import { enginePitch, IDLE_HZ, TOP_HZ } from '../src/audio/engine.js';
import { coinStep, semitones, landParams } from '../src/audio/sfx.js';

const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test('note frequencies', () => {
  near(noteFreq('A4'), 440);
  near(noteFreq('C4'), 261.63);
  near(noteFreq('F#3'), 185);
  near(noteFreq('Bb5'), noteFreq('A#5'), 1e-9);
  assert.throws(() => noteFreq('H4'));
});

test('parseTrack: holds extend notes, rests are silent', () => {
  const t = parseTrack('C4 - . A4 | - - .', 7);
  assert.equal(t[0].steps, 2);
  assert.equal(t[1], null);
  assert.equal(t[2], null);
  assert.equal(t[3].steps, 3);
  near(t[3].freq, 440);
  assert.equal(t[6], null);
  assert.throws(() => parseTrack('C4 -', 3));
});

test('parseDrums', () => {
  assert.deepEqual(parseDrums('k . h s', 4), ['k', null, 'h', 's']);
  assert.throws(() => parseDrums('k x', 2));
});

test('every song parses: all parts cover the same whole number of bars', () => {
  const keys = Object.keys(SONGS);
  assert.ok(keys.length >= 1);
  for (const k of keys) {
    const s = parseSong(SONGS[k]);
    if (!SONGS[k].sections) assert.equal(s.steps, SONGS[k].bars * 16, `song ${k}`);
    assert.ok(s.steps > 0 && s.steps % 16 === 0, `song ${k}`);
    for (const part of [...PARTS, 'drums', 'chords']) assert.equal(s[part].length, s.steps, `song ${k} ${part}`);
    assert.ok(s.stepSec > 0);
  }
});

test('parseTrack: chord tokens, slides and accents', () => {
  const am = chordTones('Am'), g7 = chordTones('G7');
  const t = parseTrack('0 1! ~3 *', 4, [am, am, am, g7], 60);   // from C4 up
  near(t[0].freq, noteFreq('A4'));
  near(t[1].freq, noteFreq('C5'));
  assert.ok(t[1].accent && !t[0].accent);
  near(t[2].freq, noteFreq('A5'));
  near(t[2].from, noteFreq('C5'));
  near(t[3].freq, noteFreq('G4'));
  assert.equal(t[3].more.length, 3);
  assert.throws(() => parseTrack('0', 1), /no chords/);
  assert.throws(() => chordTones('Hm'));
});

test('parseSong: sections follow the order, short patterns repeat, the intro plays once', () => {
  const s = parseSong({ name: 't', bpm: 120, intro: true, order: 'I A A', sections: {
    I: { bars: 1, drums: 'k . . .' }, A: { bars: 2, chords: 'C G', bass: '0 - - -', drums: 'kh . s .' } } });
  assert.equal(s.steps, 80);
  assert.equal(s.loopStart, 16);
  assert.equal(s.drums[16], 'kh');
  near(s.bass[16].freq, noteFreq('C3'));
  near(s.bass[32].freq, noteFreq('G2'));
  assert.throws(() => parseSong({ bpm: 120, order: 'X', sections: { A: { bars: 1 } } }), /unknown section/);
});

// Songs written in sections are the finished ones; the others are still four-bar loops.
const full = Object.entries(SONGS).filter(([, song]) => song.sections);

test('full songs last at least 45 s before they repeat', () => {
  assert.ok(full.length >= 1);
  for (const [k, song] of full) {
    const s = parseSong(song);
    assert.ok((s.steps - s.loopStart) * s.stepSec >= 45, `song ${k}`);
  }
});

test('full songs: melody and second voice start each half bar on a tone of the chord', () => {
  const pitch = f => Math.round(12 * Math.log2(f / noteFreq('C4')) + 1200) % 12;
  for (const [k, song] of full) {
    const s = parseSong(song);
    for (const part of ['lead', 'harm']) for (let i = 0; i < s.steps; i += 8) {
      const n = s[part][i];
      if (n) assert.ok(s.chords[i].some(c => c % 12 === pitch(n.freq)), `song ${k} ${part} bar ${Math.floor(i / 16) + 1} step ${i % 16}`);
    }
  }
});

test('swing keeps the length of a beat', () => {
  const s = { stepSec: 0.1, swing: 0.2 };
  near([0, 1, 2, 3].reduce((sum, i) => sum + stepLength(s, i), 0), 0.4, 1e-9);
});

test('engine pitch follows wheel speed and slow motion', () => {
  assert.equal(enginePitch(0, 45), IDLE_HZ);
  assert.equal(enginePitch(-45, 45), TOP_HZ);
  assert.equal(enginePitch(100, 45), TOP_HZ);
  assert.ok(enginePitch(20, 45, 0.55) < enginePitch(20, 45, 1));
});

test('coin pitch steps up within the window and resets after', () => {
  assert.equal(coinStep(0, 0.2), 1);
  assert.equal(coinStep(3, 0.39), 4);
  assert.equal(coinStep(8, 0.1), 8);
  assert.equal(coinStep(5, 0.5), 0);
  near(semitones(12), 2, 1e-9);
});

test('landing sound is silent for soft touchdowns and louder when harder', () => {
  assert.equal(landParams(1.9), null);
  assert.ok(landParams(12).gain > landParams(4).gain);
  assert.ok(landParams(12).rate < landParams(4).rate);
});
