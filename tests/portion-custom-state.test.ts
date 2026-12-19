/**
 * Custom portion state machine (servings <-> grams) edge-case suite.
 *
 * These tests import the SAME functions the LogFoodView component calls, so they
 * exercise the real mode-transition logic, not an imitation of it.
 *
 * Regression anchor (verified in preview): "Rice and Stew", 550 kcal / 400 g.
 * Save Small (0.5) -> 275 kcal / 200 g. Reload -> Edit -> Custom -> By Grams must
 * keep 275 kcal / 200 g. It previously produced "0 plate (1g)" and ~1 kcal because
 * the servings value (0.5) was read as grams (0.5 / 400 = 0.00125).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateScaledNutrients,
  createCustomPortionState,
  editCustomGrams,
  editCustomServings,
  formatGramsText,
  formatServingsText,
  formatServingDescription,
  parseLivePortionInput,
  stepCustomGrams,
  stepCustomServings,
  switchCustomPortionMode,
  type CustomPortionState
} from '../src/lib/nutritionScaling';

const RICE_AND_STEW = { calories: 550, protein: 20, carbs: 80, fat: 14, servingSizeText: '1 plate (400g)' };
const BASE = 400;

const kcal = (s: CustomPortionState) =>
  s.multiplier === null ? null : calculateScaledNutrients(RICE_AND_STEW, s.multiplier).calories;

test('REGRESSION: reload 0.5 serving, switch to By Grams keeps 275 kcal / 200 g (not ~1 kcal / 1 g)', () => {
  const reloaded = createCustomPortionState(0.5, BASE, 'servings');
  assert.equal(kcal(reloaded), 275);

  const grams = switchCustomPortionMode(reloaded, 'grams', BASE);
  assert.equal(grams.mode, 'grams');
  assert.equal(grams.grams, '200');
  assert.equal(grams.multiplier, 0.5, 'multiplier must stay 0.5, never 0.5 / 400');
  assert.equal(kcal(grams), 275);
  assert.ok((grams.multiplier as number) > 0.01, 'must not collapse to the 0.00125 failure value');
  assert.equal(formatServingDescription(RICE_AND_STEW.servingSizeText, grams.multiplier as number, BASE), '½ plate (200g)');
});

test('switching servings -> grams -> servings is lossless for awkward values and bases', () => {
  const bases = [50, 70, 100, 150, 250, 300, 350, 400, 1000];
  const multipliers = [0.1, 0.25, 0.333, 0.37, 0.5, 0.75, 1, 1.234, 1.5, 2, 2.5, 3.333, 7.77, 12, 1 / 3, 2 / 3];
  for (const base of bases) {
    for (const m of multipliers) {
      const start = createCustomPortionState(m, base, 'servings');
      const toGrams = switchCustomPortionMode(start, 'grams', base);
      const back = switchCustomPortionMode(toGrams, 'servings', base);
      assert.equal(toGrams.multiplier, m, `base ${base}, m ${m}: multiplier changed entering grams`);
      assert.equal(back.multiplier, m, `base ${base}, m ${m}: multiplier changed after round trip`);
      assert.equal(back.servings, start.servings, `base ${base}, m ${m}: servings text drifted`);
      assert.equal(
        calculateScaledNutrients(RICE_AND_STEW, back.multiplier as number).calories,
        calculateScaledNutrients(RICE_AND_STEW, m).calories,
        `base ${base}, m ${m}: calories changed after round trip`
      );
    }
  }
});

test('switching grams -> servings -> grams preserves the typed grams exactly', () => {
  for (const g of ['133', '4', '200', '399', '401', '1234', '75.5']) {
    const typed = editCustomGrams(createCustomPortionState(1, BASE, 'grams'), g, BASE);
    const before = kcal(typed);
    const toServings = switchCustomPortionMode(typed, 'servings', BASE);
    const back = switchCustomPortionMode(toServings, 'grams', BASE);
    assert.equal(toServings.multiplier, typed.multiplier, `g=${g}: multiplier changed entering servings`);
    assert.equal(kcal(toServings), before, `g=${g}: calories changed when switching to servings`);
    assert.equal(back.grams, formatGramsText(parseFloat(g)), `g=${g}: grams text drifted`);
  }
});

test('edits in either mode calculate from the VISIBLE value, not a stale hidden field', () => {
  let s = createCustomPortionState(0.5, BASE, 'grams'); // shows 200
  s = editCustomGrams(s, '300', BASE);
  assert.equal(s.multiplier, 0.75);
  assert.equal(kcal(s), Math.round(550 * 0.75));
  assert.equal(s.servings, '0.75', 'hidden servings text must follow the grams edit');

  s = switchCustomPortionMode(s, 'servings', BASE);
  s = editCustomServings(s, '1.25', BASE);
  assert.equal(s.multiplier, 1.25);
  assert.equal(s.grams, '500', 'hidden grams text must follow the servings edit');

  s = switchCustomPortionMode(s, 'grams', BASE);
  assert.equal(s.grams, '500');
  assert.equal(kcal(s), Math.round(550 * 1.25));
});

test('live typing: comma decimals, trailing dot and leading dot are accepted; junk is rejected', () => {
  const ok: Array<[string, number]> = [['1,5', 1.5], ['1.', 1], ['.5', 0.5], [' 2 ', 2], ['0.25', 0.25], ['10', 10]];
  for (const [raw, want] of ok) assert.equal(parseLivePortionInput(raw), want, `"${raw}" should parse to ${want}`);

  const bad = ['', '   ', '0', '0.0', '-1', '-0.5', '+1', 'abc', '1e3', '1e309', 'Infinity', '-Infinity', 'NaN', '1.2.3', '1 2', '1,2,3', '--1', '.', ','];
  for (const raw of bad) assert.equal(parseLivePortionInput(raw), null, `"${raw}" must be rejected`);

  assert.equal(parseLivePortionInput(NaN), null);
  assert.equal(parseLivePortionInput(Infinity), null);
  assert.equal(parseLivePortionInput(-3), null);
  assert.equal(parseLivePortionInput(undefined), null);
  assert.equal(parseLivePortionInput(null), null);
});

test('invalid entries yield a null multiplier and never fall back to a stale value', () => {
  const start = createCustomPortionState(1.5, BASE, 'servings');
  for (const raw of ['', '0', '-2', 'abc', '1e3', 'Infinity']) {
    const s = editCustomServings(start, raw, BASE);
    assert.equal(s.multiplier, null, `servings "${raw}"`);
    assert.equal(s.grams, '', `servings "${raw}" must blank the grams text`);
    const g = editCustomGrams(start, raw, BASE);
    assert.equal(g.multiplier, null, `grams "${raw}"`);
    assert.equal(g.servings, '', `grams "${raw}" must blank the servings text`);
  }
  // switching from an invalid entry must not resurrect old text
  const invalid = editCustomServings(start, 'abc', BASE);
  const sw = switchCustomPortionMode(invalid, 'grams', BASE);
  assert.deepEqual({ ...sw }, { mode: 'grams', servings: '', grams: '', multiplier: null });
  // and the user can recover by typing a valid value
  const recovered = editCustomGrams(sw, '100', BASE);
  assert.equal(recovered.multiplier, 0.25);
});

test('foods without a reliable gram basis stay in servings mode and never invent grams', () => {
  for (const base of [null, undefined, 0, -5, NaN, Infinity] as Array<number | null | undefined>) {
    const s = createCustomPortionState(1.5, base, 'grams');
    assert.equal(s.mode, 'servings', `base ${String(base)} must force servings mode`);
    assert.equal(s.grams, '', `base ${String(base)} must not fabricate grams`);
    assert.equal(switchCustomPortionMode(s, 'grams', base).mode, 'servings');
    assert.equal(editCustomGrams(s, '200', base), s, 'grams edits are ignored without a basis');
    assert.equal(stepCustomGrams(s, 25, base), s, 'grams stepper is inert without a basis');
    assert.equal(editCustomServings(s, '2', base).grams, '', 'servings edits must not create grams');
  }
});

test('minimum portion: values that would display as 0 are rejected, boundary is accepted', () => {
  assert.equal(editCustomServings(createCustomPortionState(1, BASE), '0.001', BASE).multiplier, null);
  assert.equal(editCustomServings(createCustomPortionState(1, BASE), '0.01', BASE).multiplier, 0.01);
  assert.equal(editCustomGrams(createCustomPortionState(1, BASE, 'grams'), '3', BASE).multiplier, null, '3 g of 400 g is < 1%');
  assert.equal(editCustomGrams(createCustomPortionState(1, BASE, 'grams'), '4', BASE).multiplier, 0.01);
  assert.notEqual(formatServingsText(0.01), '0');
  assert.equal(formatServingsText(0), '');
  assert.equal(formatServingsText(-1), '');
  assert.equal(formatServingsText(NaN), '');
  assert.equal(formatGramsText(0), '');
});

test('large portions are never silently capped and stay finite', () => {
  const s = editCustomServings(createCustomPortionState(1, BASE), '1000000', BASE);
  assert.equal(s.multiplier, 1_000_000);
  const n = calculateScaledNutrients(RICE_AND_STEW, s.multiplier as number);
  assert.ok(Number.isFinite(n.calories) && n.calories === 550_000_000);
  const g = editCustomGrams(createCustomPortionState(1, BASE, 'grams'), '999999', BASE);
  assert.ok(Number.isFinite(g.multiplier as number));
});

test('steppers: step sizes, floors, and recovery from an invalid entry', () => {
  let s = createCustomPortionState(1, BASE, 'servings');
  s = stepCustomServings(s, 0.25, BASE);
  assert.equal(s.multiplier, 1.25);
  assert.equal(s.grams, '500');
  for (let i = 0; i < 20; i++) s = stepCustomServings(s, -0.25, BASE);
  assert.equal(s.multiplier, 0.1, 'servings floor is 0.1');
  assert.equal(stepCustomServings(createCustomPortionState(0.1, BASE), 0.25, BASE).multiplier, 0.35, 'no float noise (0.1 + 0.25)');

  const invalid = editCustomServings(createCustomPortionState(1, BASE), 'abc', BASE);
  assert.equal(stepCustomServings(invalid, 0.25, BASE).multiplier, 1.25, 'invalid entry restarts from 1');

  let g = createCustomPortionState(0.5, BASE, 'grams'); // 200 g
  g = stepCustomGrams(g, 25, BASE);
  assert.equal(g.grams, '225');
  assert.equal(g.multiplier, 225 / BASE);
  for (let i = 0; i < 50; i++) g = stepCustomGrams(g, -25, BASE);
  assert.equal(g.grams, '10', 'gram floor is 10 g');
  const gInvalid = editCustomGrams(createCustomPortionState(1, BASE, 'grams'), '', BASE);
  assert.equal(stepCustomGrams(gInvalid, 25, BASE).grams, '425', 'invalid entry restarts from the basis');
});

test('save -> reload -> save is idempotent (no double scaling, no drift) for arbitrary portions', () => {
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  for (let i = 0; i < 500; i++) {
    const m = Math.max(0.01, Math.round(rnd() * 6 * 1000) / 1000);
    const saved = calculateScaledNutrients(RICE_AND_STEW, m); // what handleLogFood stores
    const record = { ...saved, servings: m };
    const reloaded = createCustomPortionState(record.servings, BASE, 'grams');
    const resaved = calculateScaledNutrients(RICE_AND_STEW, reloaded.multiplier as number);
    assert.deepEqual(resaved, saved, `portion ${m} drifted after reload`);
  }
});

test('catalogue sanity: tiny base grams and fractional bases behave', () => {
  const s = createCustomPortionState(2, 15, 'grams'); // 1 tbsp (15g)
  assert.equal(s.grams, '30');
  const e = editCustomGrams(s, '7.5', 15);
  assert.equal(e.multiplier, 0.5);
  assert.equal(switchCustomPortionMode(e, 'servings', 15).servings, '0.5');
});
