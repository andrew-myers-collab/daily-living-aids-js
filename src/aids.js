'use strict';
// Daily living aids: validate measurements, write preset files, print cards.
// Standard library only. The rule IDs, texts, and rounding match the Python original.
const fs = require('node:fs');
const path = require('node:path');
const { Num, repr, fixed, general } = require('./pyfmt');
const { parse } = require('./pyjson');

const BANNER = 'Daily living aids. Not a medical device. ' +
  'Check every aid with the user before regular use.';
const ROOT = path.join(__dirname, '..');
const PRESET_DIR = 'presets';

// Fixed design constants (mm).
const KEY_MARGIN = 8;
const KEY_WALL_MIN = 3.0;
const HOOK_OPENING_MIN = 4;
const JAR_BAR_THICKNESS = 12;
const JAR_STUB_LIMIT = 40;
const PEN_FLAT_FACTOR = 0.75;
const PEN_WALL_MIN = 2.0;
const PEN_SPLIT_MIN_PEN = 7;

const FLOAT = 'float';
const INT = 'int';
const BOOL = 'bool';
const CHOICE = 'choice';

// The range is a pair of strings: the text is part of the messages ("4.0", not "4").
const p = (name, kind, range, dflt) => ({ name, kind, range, default: dflt });
const PARAMS = {
  key_turner: [
    p('key_bow_width', FLOAT, ['15', '35'], 25),
    p('key_bow_thickness', FLOAT, ['1.5', '4.0'], 2.4),
    p('key_bow_depth', FLOAT, ['10', '30'], 18),
    p('slot_clearance', FLOAT, ['0.1', '0.5'], 0.25),
    p('handle_length', FLOAT, ['50', '120'], 80),
    p('handle_thickness', FLOAT, ['10', '25'], 16),
    p('screw_hole', BOOL, null, true),
  ],
  button_hook: [
    p('handle_diameter', FLOAT, ['15', '40'], 25),
    p('handle_length', FLOAT, ['60', '140'], 100),
    p('loop_width', FLOAT, ['8', '20'], 12),
    p('loop_length', FLOAT, ['20', '50'], 35),
    p('loop_thickness', FLOAT, ['2.5', '5.0'], 3.0),
  ],
  jar_opener: [
    p('lid_min', FLOAT, ['30', '100'], 45),
    p('lid_max', FLOAT, ['50', '130'], 90),
    p('step_count', INT, ['2', '6'], 4),
    p('step_height', FLOAT, ['6', '15'], 8),
    p('rib_count', INT, ['0', '24'], 12),
    p('handle_length', FLOAT, ['0', '150'], 100),
    p('wall', FLOAT, ['3', '6'], 4),
  ],
  pen_grip: [
    p('pen_diameter', FLOAT, ['6', '14'], 9),
    p('grip_diameter', FLOAT, ['15', '35'], 24),
    p('grip_length', FLOAT, ['25', '60'], 40),
    p('finger_dimples', CHOICE, ['0', '3'], 3),
    p('split', BOOL, null, true),
    p('fit_allowance', FLOAT, ['-0.3', '0.5'], 0.2),
  ],
};
const AIDS = Object.keys(PARAMS);

// preset name -> [aid, overrides of the defaults]
const PRESETS = new Map([
  ['KEY-M', ['key_turner', {}]],
  ['KEY-L', ['key_turner', { key_bow_width: 33, key_bow_thickness: 3.5, handle_length: 110 }]],
  ['HOOK-M', ['button_hook', {}]],
  ['HOOK-L', ['button_hook', { handle_diameter: 35, handle_length: 130 }]],
  ['JAR-M', ['jar_opener', {}]],
  ['JAR-NOHANDLE', ['jar_opener', { handle_length: 0 }]],
  ['PEN-M', ['pen_grip', {}]],
  ['PEN-THICK', ['pen_grip', { pen_diameter: 12, grip_diameter: 32, split: false }]],
]);

const PRINT_NOTES = {
  key_turner: [
    'Stand the paddle on its closed end so the slot points up. This needs no supports.',
    'Suggested start: 0.2 mm layers, 4 perimeters, 30 percent infill. Adjust for your printer.',
    'Test the key in the slot before use. Print a larger slot_clearance if it is tight.',
  ],
  button_hook: [
    'Lay the handle on its side and add support under the loop, or print with a brim.',
    'Suggested start: 0.2 mm layers, 4 perimeters, 30 percent infill. Adjust for your printer.',
    'Check the loop for burrs and sand them off before use.',
  ],
  jar_opener: [
    'Print with the floor on the bed and the pocket facing up. This needs no supports.',
    'Suggested start: 0.2 mm layers, 4 perimeters, 30 percent infill. Adjust for your printer.',
    'A lid fits a step when its diameter is 3 mm under the step diameter, up to the step diameter.',
  ],
  pen_grip: [
    'Print upright with the axis vertical. This needs no supports.',
    'Suggested start: 0.15 mm layers, 3 perimeters, 20 percent infill. Adjust for your printer.',
    'Test the pen in the bore. Change fit_allowance by 0.1 mm steps if it is loose or tight.',
  ],
};

// ---------------------------------------------------------------- validation

const isNumber = (v) => v instanceof Num && Number.isFinite(v.value);

// a < b with a small guard against float noise (same result as round(a - b, 9) < 0).
const less = (a, b) => a - b < -5e-10;

function rangeText(spec) {
  return `${spec.range[0]}..${spec.range[1]}`;
}

// Checks AID001..AID005 on one parameter set (a Map).
function rangeErrors(aid, data) {
  const errors = [];
  const specs = PARAMS[aid];
  const names = specs.map((s) => s.name);
  for (const key of data.keys()) {
    if (key !== 'aid' && !names.includes(key)) {
      errors.push(`AID001: unknown key '${key}' for ${aid}`);
    }
  }
  for (const spec of specs) {
    const { name, kind } = spec;
    if (!data.has(name)) {
      errors.push(`AID002: missing key '${name}'`);
      continue;
    }
    const v = data.get(name);
    if (kind === BOOL) {
      if (typeof v !== 'boolean') errors.push(`AID005: ${name} must be true or false, got ${repr(v)}`);
    } else if (!isNumber(v)) {
      errors.push(`AID003: ${name} must be a number, got ${repr(v)}`);
    } else if (kind === CHOICE) {
      if (!spec.range.some((c) => Number(c) === v.value)) {
        errors.push(`AID005: ${name} must be one of [${spec.range.join(', ')}], got ${repr(v)}`);
      }
    } else if (kind === INT && !Number.isInteger(v.value)) {
      errors.push(`AID003: ${name} must be a whole number, got ${repr(v)}`);
    } else if (!(Number(spec.range[0]) <= v.value && v.value <= Number(spec.range[1]))) {
      errors.push(`AID004: ${name} ${repr(v)} is out of range ${rangeText(spec)}`);
    }
  }
  return errors;
}

// Plain object of numbers and booleans from a valid Map.
function toParams(data) {
  const out = {};
  for (const [k, v] of data) out[k] = v instanceof Num ? v.value : v;
  return out;
}

const hookOpening = (q) => q.loop_width - 2 * q.loop_thickness;
const penBore = (q) => q.pen_diameter + q.fit_allowance;
// Wall at the flat side. The 0.75 factor is a design constant of the hull shape.
const penWall = (q) => (q.grip_diameter / 2 - penBore(q) / 2) * PEN_FLAT_FACTOR;

// Checks AID010..AID018. Call only when all range checks pass.
function crossErrors(aid, q) {
  const errors = [];
  if (aid === 'key_turner') {
    const wall = q.handle_thickness - (q.key_bow_thickness + 2 * q.slot_clearance);
    if (less(wall, 2 * KEY_WALL_MIN)) {
      errors.push(`AID010: slot walls are under ${general(KEY_WALL_MIN)} mm ` +
        `(handle_thickness minus slot thickness is ${fixed(wall, 2)} mm, needs ${general(2 * KEY_WALL_MIN)})`);
    }
    if (q.key_bow_depth > q.handle_length - 30) {
      errors.push('AID011: key_bow_depth is more than handle_length minus 30 (too little handle left)');
    }
  } else if (aid === 'button_hook') {
    const opening = hookOpening(q);
    if (less(opening, HOOK_OPENING_MIN)) {
      errors.push(`AID012: loop opening is ${general(opening)} mm, under ${HOOK_OPENING_MIN} mm ` +
        '(too small for a button thread)');
    }
    if (less(q.loop_length, 2 * q.loop_width)) {
      errors.push('AID013: loop_length is under 2 times loop_width');
    }
  } else if (aid === 'jar_opener') {
    if (q.lid_max <= q.lid_min + 10) errors.push('AID014: lid_max must be more than lid_min + 10');
    const drop = (q.lid_max - q.lid_min) / (q.step_count - 1);
    if (less(drop, 6)) {
      errors.push(`AID015: step drop is ${fixed(drop, 2)} mm, under 6 mm (steps too small to tell apart)`);
    }
    if (q.handle_length > 0 && q.handle_length < JAR_STUB_LIMIT) {
      errors.push('AID018: a handle shorter than 40 mm gives no lever; use 0 or 40 or more');
    }
  } else if (aid === 'pen_grip') {
    const wall = penWall(q);
    if (less(wall, PEN_WALL_MIN)) {
      errors.push(`AID016: wall at the flat side is ${fixed(wall, 2)} mm, under 2.0 mm`);
    }
    if (q.split && q.pen_diameter < PEN_SPLIT_MIN_PEN) {
      errors.push('AID017: split with pen_diameter under 7 mm cuts too much of a thin bore');
    }
  }
  return errors;
}

// Return a list of 'AIDxxx: message' lines. An empty list means the set is valid.
// Range checks run first. Cross checks run only when all range checks pass.
function validate(data) {
  const aid = data instanceof Map && data.has('aid') ? data.get('aid') : null;
  if (typeof aid !== 'string' || !Object.hasOwn(PARAMS, aid)) {
    return [`AID001: unknown or missing aid ${repr(aid)}; use one of ${AIDS.join(', ')}`];
  }
  const errors = rangeErrors(aid, data);
  return errors.length ? errors : crossErrors(aid, toParams(data));
}

// ---------------------------------------------------------------- geometry

function presetParams(name) {
  const [aid, overrides] = PRESETS.get(name);
  const q = { aid };
  for (const spec of PARAMS[aid]) q[spec.name] = spec.default;
  return Object.assign(q, overrides);
}

// A Map in the shape of a parsed file, so that presets use the same validate().
function asData(q) {
  return new Map(Object.entries(q).map(([k, v]) => [k, typeof v === 'number' ? Num.of(v) : v]));
}

function slotSize(q) {
  const c = q.slot_clearance;
  return [q.key_bow_width + 2 * c, q.key_bow_thickness + 2 * c, q.key_bow_depth];
}

// Inner diameters of the steps, largest first (at the open face).
function jarSteps(q) {
  const n = Math.trunc(q.step_count);
  const drop = (q.lid_max - q.lid_min) / (n - 1);
  return Array.from({ length: n }, (_, i) => q.lid_max - i * drop);
}

// Expected bounding box size [x, y, z] in mm, from the formulas of the .scad models.
function expectedSize(aid, q) {
  if (aid === 'key_turner') return [q.key_bow_width + 2 * KEY_MARGIN, q.handle_length, q.handle_thickness];
  if (aid === 'button_hook') {
    return [Math.max(q.handle_diameter, q.loop_width), q.handle_length + q.loop_length,
      Math.max(q.handle_diameter, q.loop_thickness)];
  }
  if (aid === 'jar_opener') {
    const r = q.lid_max / 2 + q.wall;
    const height = q.step_count * q.step_height + q.wall;
    return [2 * r + q.handle_length, 2 * r, Math.max(height, q.handle_length > 0 ? JAR_BAR_THICKNESS : 0)];
  }
  const ring = q.grip_diameter / 4; // corner circles of radius g / 4 on a circle of radius g / 4
  const width = 2 * (ring * Math.cos(30 * (Math.PI / 180)) + ring);
  const height = ring + ring + (ring / 2 + ring);
  return [width, height, q.grip_length];
}

const sizeText = (size) => size.map((v) => fixed(v, 1)).join(' x ') + ' mm';

// One line of derived values for an aid.
function summary(aid, q) {
  const text = sizeText(expectedSize(aid, q));
  if (aid === 'key_turner') return `${text}, slot ${sizeText(slotSize(q))}`;
  if (aid === 'button_hook') return `${text}, loop opening ${fixed(hookOpening(q), 1)} mm wide`;
  if (aid === 'jar_opener') return `${text}, steps ${jarSteps(q).map((d) => fixed(d, 1)).join(' / ')} mm`;
  return `${text}, bore ${fixed(penBore(q), 1)} mm`;
}

// ---------------------------------------------------------------- preset files

// OpenSCAD parameter set values are strings.
const fmtValue = (v) => (typeof v === 'boolean' ? String(v) : general(v));

// Parameter sets of one aid in OpenSCAD set format "1".
function presetSets(aid) {
  const parameterSets = {};
  for (const [name, [a]] of PRESETS) {
    if (a !== aid) continue;
    const q = presetParams(name);
    parameterSets[name] = Object.fromEntries(PARAMS[aid].map((s) => [s.name, fmtValue(q[s.name])]));
  }
  return { fileFormatVersion: '1', parameterSets };
}

// Validate all presets and write one file per aid. Return the list of errors.
function writePresets(root = ROOT) {
  const errors = [];
  for (const name of PRESETS.keys()) {
    errors.push(...validate(asData(presetParams(name))).map((e) => `${name}: ${e}`));
  }
  if (errors.length) return errors;
  fs.mkdirSync(path.join(root, PRESET_DIR), { recursive: true });
  for (const aid of AIDS) {
    const file = path.join(root, PRESET_DIR, `${aid}_presets.json`);
    fs.writeFileSync(file, JSON.stringify(presetSets(aid), null, 2) + '\n');
  }
  return [];
}

// ---------------------------------------------------------------- commands
// Each command returns { code, out, err }: exit code, stdout lines, stderr lines.

function cmdCheck(file) {
  let data;
  try {
    const bytes = fs.readFileSync(file);
    data = parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes));
  } catch (exc) {
    return { code: 2, out: [], err: [`Cannot read ${file}: ${exc.message}`] };
  }
  const errors = validate(data);
  if (errors.length) return { code: 1, out: errors, err: [] };
  const aid = data.get('aid');
  const q = toParams(data);
  const out = ['OK', `  aid: ${aid}`, `  expected size: ${sizeText(expectedSize(aid, q))}`];
  if (aid === 'key_turner') out.push(`  slot: ${sizeText(slotSize(q))}`);
  else if (aid === 'button_hook') out.push(`  loop opening: ${fixed(hookOpening(q), 1)} mm`);
  else if (aid === 'jar_opener') out.push(`  step diameters: ${jarSteps(q).map((d) => fixed(d, 1)).join(', ')} mm`);
  else out.push(`  bore: ${fixed(penBore(q), 1)} mm, flat-side wall estimate: ${fixed(penWall(q), 2)} mm`);
  return { code: 0, out, err: [] };
}

// write: true writes the preset files into root. The demo passes false.
function cmdPresets({ write = true, root = ROOT } = {}) {
  const out = [BANNER];
  const errors = write ? writePresets(root) :
    [...PRESETS.keys()].flatMap((n) => validate(asData(presetParams(n))).map((e) => `${n}: ${e}`));
  if (errors.length) return { code: 1, out: [...out, ...errors], err: [] };
  const verb = write ? 'Wrote' : 'Checked';
  out.push(`${verb} ${AIDS.length} preset files (${PRESETS.size} synthetic presets, all valid)`);
  for (const name of PRESETS.keys()) out.push(`  ${name}: ${summary(PRESETS.get(name)[0], presetParams(name))}`);
  return { code: 0, out, err: [] };
}

// Plain text card for one preset.
function cardText(name) {
  const aid = PRESETS.get(name)[0];
  const q = presetParams(name);
  const lines = [`${name}`, `Aid:           ${aid}`, 'Key sizes:'];
  for (const { name: key, kind } of PARAMS[aid]) {
    lines.push(`  ${(key + ':').padEnd(20)}${fmtValue(q[key])}${kind === FLOAT ? ' mm' : ''}`);
  }
  lines.push(`Expected size: ${sizeText(expectedSize(aid, q))}`);
  lines.push('Mass (PLA):    not known until the part is rendered (python aids.py render)');
  lines.push('Print notes:');
  lines.push(...PRINT_NOTES[aid].map((n) => `  - ${n}`));
  lines.push('Not a medical device. Check the aid with the user before regular use. ' +
    'Stop use if a part cracks or the key, pen, or lid slips.');
  return lines.join('\n');
}

function cmdCard(name) {
  if (!PRESETS.has(name)) {
    return { code: 2, out: [], err: [`Unknown preset '${name}'. Presets: ${[...PRESETS.keys()].join(', ')}`] };
  }
  return { code: 0, out: [cardText(name)], err: [] };
}

module.exports = {
  BANNER, PARAMS, PRESETS, AIDS, validate, presetParams, asData, expectedSize, summary,
  presetSets, writePresets, cmdCheck, cmdPresets, cmdCard, cardText, sizeText, slotSize, jarSteps,
};
