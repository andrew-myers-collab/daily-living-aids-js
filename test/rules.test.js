'use strict';
// Rule tests: each rule ID fires and does not fire.
const test = require('node:test');
const assert = require('node:assert/strict');
const { parse } = require('../src/pyjson');
const { validate, presetParams } = require('../src/aids');

const check = (base, changes = {}) => {
  const q = { ...presetParams(base), ...changes };
  return validate(parse(JSON.stringify(q)));
};
const ids = (errors) => errors.map((e) => e.slice(0, 6));

test('valid presets give no errors', () => {
  for (const n of ['KEY-M', 'KEY-L', 'HOOK-M', 'HOOK-L', 'JAR-M', 'JAR-NOHANDLE', 'PEN-M', 'PEN-THICK']) {
    assert.deepEqual(check(n), [], n);
  }
});

test('AID001 fires for an unknown aid and an unknown key', () => {
  assert.deepEqual(validate(parse('{"aid":"toaster"}')), [
    "AID001: unknown or missing aid 'toaster'; use one of key_turner, button_hook, jar_opener, pen_grip"]);
  assert.deepEqual(validate(parse('[]')), [
    'AID001: unknown or missing aid None; use one of key_turner, button_hook, jar_opener, pen_grip']);
  assert.deepEqual(check('KEY-M', { loop_width: 12 }), ["AID001: unknown key 'loop_width' for key_turner"]);
});

test('AID001 does not fire for known keys', () => {
  assert.ok(!ids(check('HOOK-M')).includes('AID001'));
});

test('AID002 fires for a missing key', () => {
  const q = presetParams('PEN-M');
  delete q.split;
  assert.deepEqual(validate(parse(JSON.stringify(q))), ["AID002: missing key 'split'"]);
});

test('AID003 fires for text, a boolean, and a fraction where a whole number is needed', () => {
  assert.deepEqual(check('KEY-M', { handle_length: 'long' }), ["AID003: handle_length must be a number, got 'long'"]);
  assert.deepEqual(check('KEY-M', { handle_length: true }), ['AID003: handle_length must be a number, got True']);
  assert.deepEqual(check('JAR-M', { step_count: 4.5 }), ['AID003: step_count must be a whole number, got 4.5']);
  assert.deepEqual(check('JAR-M', { step_count: 4.0 }), []);
});

test('AID004 fires out of range and not on the limits', () => {
  assert.deepEqual(check('KEY-M', { key_bow_depth: 31 }), ['AID004: key_bow_depth 31 is out of range 10..30']);
  assert.deepEqual(check('KEY-M', { key_bow_thickness: 4 }).filter((e) => e.startsWith('AID004')), []);
  assert.deepEqual(check('HOOK-M', { loop_thickness: 5.5 }), ['AID004: loop_thickness 5.5 is out of range 2.5..5.0']);
});

test('AID005 fires for a bad choice and a non-boolean', () => {
  assert.deepEqual(check('PEN-M', { finger_dimples: 2 }), ['AID005: finger_dimples must be one of [0, 3], got 2']);
  assert.deepEqual(check('PEN-M', { split: 1 }), ['AID005: split must be true or false, got 1']);
  assert.deepEqual(check('PEN-M', { finger_dimples: 0 }), []);
});

test('range errors stop the cross checks', () => {
  assert.deepEqual(ids(check('KEY-M', { handle_thickness: 10, key_bow_thickness: 4, slot_clearance: 0.5, handle_length: 49 })),
    ['AID004']);
});

test('AID010 fires under 6 mm of wall and not at exactly 6 mm', () => {
  assert.deepEqual(check('KEY-M', { key_bow_thickness: 4, slot_clearance: 0.5, handle_thickness: 10 }), [
    'AID010: slot walls are under 3 mm (handle_thickness minus slot thickness is 5.00 mm, needs 6)']);
  assert.deepEqual(check('KEY-M', { key_bow_thickness: 3.5, slot_clearance: 0.25, handle_thickness: 10 }), []);
});

test('AID011 fires when the bow depth leaves less than 30 mm of handle', () => {
  assert.deepEqual(check('KEY-M', { key_bow_depth: 30, handle_length: 59 }), [
    'AID011: key_bow_depth is more than handle_length minus 30 (too little handle left)']);
  assert.deepEqual(check('KEY-M', { key_bow_depth: 30, handle_length: 60 }), []);
});

test('AID012 fires for a loop opening under 4 mm', () => {
  assert.deepEqual(check('HOOK-M', { loop_width: 8, loop_thickness: 2.5, loop_length: 30 }), [
    'AID012: loop opening is 3 mm, under 4 mm (too small for a button thread)']);
  assert.deepEqual(check('HOOK-M', { loop_width: 10, loop_thickness: 3, loop_length: 20 }), []);
});

test('AID013 fires when the loop is shorter than 2 times its width', () => {
  assert.deepEqual(check('HOOK-M', { loop_length: 20 }), ['AID013: loop_length is under 2 times loop_width']);
  assert.deepEqual(check('HOOK-M', { loop_length: 24 }), []);
});

test('AID014 fires when lid_max is not more than lid_min + 10', () => {
  assert.deepEqual(ids(check('JAR-M', { lid_min: 60, lid_max: 70 })), ['AID014', 'AID015']);
  assert.deepEqual(check('JAR-M', { lid_min: 60, lid_max: 71, step_count: 2 }), []);
});

test('AID015 fires for a step drop under 6 mm', () => {
  assert.deepEqual(check('JAR-M', { lid_min: 40, lid_max: 69, step_count: 6 }), [
    'AID015: step drop is 5.80 mm, under 6 mm (steps too small to tell apart)']);
  assert.deepEqual(check('JAR-M', { lid_min: 40, lid_max: 70, step_count: 6 }), []);
});

test('AID016 fires for a thin pen grip wall', () => {
  assert.deepEqual(check('PEN-M', { pen_diameter: 14, grip_diameter: 15, fit_allowance: 0.5 }), [
    'AID016: wall at the flat side is 0.19 mm, under 2.0 mm']);
  assert.deepEqual(check('PEN-M'), []);
});

test('AID017 fires for a split grip with a thin pen', () => {
  assert.deepEqual(check('PEN-M', { pen_diameter: 6.5 }), [
    'AID017: split with pen_diameter under 7 mm cuts too much of a thin bore']);
  assert.deepEqual(check('PEN-M', { pen_diameter: 6.5, split: false }), []);
  assert.deepEqual(check('PEN-M', { pen_diameter: 7 }), []);
});

test('AID018 fires for a stub handle and not for 0 or 40', () => {
  assert.deepEqual(check('JAR-M', { handle_length: 39 }), [
    'AID018: a handle shorter than 40 mm gives no lever; use 0 or 40 or more']);
  assert.deepEqual(check('JAR-M', { handle_length: 0 }), []);
  assert.deepEqual(check('JAR-M', { handle_length: 40 }), []);
});

test('errors come in the order of the original: unknown keys, then the table order', () => {
  const errors = check('KEY-M', { zzz: 1, key_bow_width: 99, screw_hole: 'x' });
  assert.deepEqual(ids(errors), ['AID001', 'AID004', 'AID005']);
});
