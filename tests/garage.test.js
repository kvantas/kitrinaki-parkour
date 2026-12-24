// Garage: the car on show is the one you drive, no extra button.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, html } from '../src/ui/garage.js';
import { defaultSave } from '../src/core/save.js';
import { CAR_LIST } from '../src/cars/specs.js';

const at = id => CAR_LIST.findIndex(c => c.id === id);

test('the arrows select a car you own, and leave the choice alone on one you do not', () => {
  const s = defaultSave();
  s.cars.owned.push('mini');                                   // order: kitrinaki, tzip, mini, …
  let { car } = act(s, 'carNext', '', { car: at('kitrinaki') });
  assert.equal(CAR_LIST[car].id, 'tzip');
  assert.equal(s.cars.selected, 'kitrinaki', 'the jeep is not owned');
  ({ car } = act(s, 'carNext', '', { car }));
  assert.equal(s.cars.selected, 'mini');
  ({ car } = act(s, 'carPrev', '', { car }));
  assert.equal(s.cars.selected, 'mini');
  act(s, 'carPrev', '', { car });
  assert.equal(s.cars.selected, 'kitrinaki');
});

test('a car just bought is selected; a purchase that fails changes nothing', () => {
  const s = defaultSave();
  assert.equal(act(s, 'carBuy', '', { car: at('tzip') }).flash.result, 'bad');
  assert.equal(s.cars.selected, 'kitrinaki');
  s.coins = CAR_LIST[at('tzip')].price;
  assert.equal(act(s, 'carBuy', '', { car: at('tzip') }).flash.result, 'good');
  assert.equal(s.cars.selected, 'tzip');
});

test('no pick button is left', () => {
  const s = defaultSave();
  CAR_LIST.forEach((_, car) => assert.ok(!html(s, { car }).includes('carPick')));
});
