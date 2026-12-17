import test from 'node:test';
import assert from 'node:assert/strict';
import { noteFreq, parseTrack, parseDrums, parseSong } from '../src/audio/music.js';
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

test('every song parses with bars x 16 steps', () => {
  const keys = Object.keys(SONGS);
  assert.ok(keys.length >= 1);
  for (const k of keys) {
    const s = parseSong(SONGS[k]);
    assert.equal(s.steps, SONGS[k].bars * 16, `song ${k}`);
    assert.equal(s.lead.length, s.steps);
    assert.equal(s.drums.length, s.steps);
    assert.ok(s.stepSec > 0);
  }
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
