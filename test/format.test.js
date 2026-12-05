'use strict';
// Tests of the text helpers and the JSON reader, input errors, and the demo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { Num, repr, fixed, general } = require('../src/pyfmt');
const { parse } = require('../src/pyjson');
const { cardText, expectedSize, presetParams } = require('../src/aids');

const CLI = path.join(__dirname, '..', 'bin', 'cli.js');
const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });

test('fixed rounds exact ties to even like Python', () => {
  assert.equal(fixed(0.25, 1), '0.2');
  assert.equal(fixed(0.35, 1), '0.3'); // 0.35 is below the tie in binary
  assert.equal(fixed(2.5, 0), '2');
  assert.equal(fixed(3.5, 0), '4');
  assert.equal(fixed(5, 2), '5.00');
  assert.equal(fixed(-0.04, 1), '-0.0');
});

test('general formats like the Python g format', () => {
  assert.equal(general(25), '25');
  assert.equal(general(0.25), '0.25');
  assert.equal(general(3.0), '3');
  assert.equal(general(1234567), '1.23457e+06');
  assert.equal(general(0.00001), '1e-05');
});

test('repr formats values like Python', () => {
  assert.equal(repr(parse('[1, 2.0, "a", null, true, {"k": false}]')), "[1, 2.0, 'a', None, True, {'k': False}]");
  assert.equal(repr(parse('1e-5')), '1e-05');
  assert.equal(repr(parse('1e16')), '1e+16');
  assert.equal(repr(parse('"it\'s"')), '"it\'s"');
});

test('json reader keeps int and float kind, order, and duplicate keys', () => {
  const m = parse('{"b": 1, "a": 2.0, "b": 3}');
  assert.deepEqual([...m.keys()], ['b', 'a']);
  assert.ok(m.get('a') instanceof Num && m.get('a').isFloat);
  assert.equal(m.get('b').value, 3);
});

test('json reader accepts NaN and Infinity and rejects bad text', () => {
  assert.ok(Number.isNaN(parse('NaN').value));
  assert.equal(parse('-Infinity').value, -Infinity);
  for (const bad of ['', '{', '{"a":}', '[1,]', "{'a':1}", '01', '{"a":1} x', '"\u0001"']) {
    assert.throws(() => parse(bad), SyntaxError, JSON.stringify(bad));
  }
});

test('card text has the safety line and no known mass', () => {
  const card = cardText('KEY-M');
  assert.match(card, /^KEY-M\nAid:           key_turner\nKey sizes:\n/);
  assert.match(card, /Mass \(PLA\):    not known until the part is rendered/);
  assert.match(card, /Not a medical device\. Check the aid with the user before regular use\./);
});

test('expected size of the pen grip uses the hull formula', () => {
  const [w, h, z] = expectedSize('pen_grip', presetParams('PEN-M'));
  assert.equal(w.toFixed(2), '22.39');
  assert.equal(h.toFixed(2), '21.00');
  assert.equal(z, 40);
});

test('input: missing file gives exit code 2', () => {
  const r = run('check', path.join(os.tmpdir(), 'no-such-file-dla.json'));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Cannot read/);
});

test('input: empty file gives exit code 2', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dla-'));
  try {
    const file = path.join(dir, 'empty.json');
    fs.writeFileSync(file, '');
    assert.equal(run('check', file).status, 2);
    assert.equal(run('check', dir).status, 2); // a folder is not a file
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('input: wrong option or command gives exit code 2', () => {
  assert.equal(run().status, 2);
  assert.equal(run('frobnicate').status, 2);
  assert.equal(run('check').status, 2);
  assert.equal(run('check', '--bogus').status, 2);
  assert.equal(run('card', 'NOPE').status, 2);
  assert.equal(run('render').status, 2);
});

test('help gives exit code 0', () => {
  const r = run('--help');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /Not a medical device/);
});

test('demo exits 0 and prints the summary', () => {
  const r = run('demo');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^Daily living aids\. Not a medical device\./);
  assert.match(r.stdout, /AID010: slot walls are under 3 mm/);
  assert.match(r.stdout, /Checked 4 preset files \(8 synthetic presets, all valid\)/);
});

test('check exit codes: 0 for a valid file, 1 for a finding', () => {
  const root = path.join(__dirname, '..', 'samples');
  assert.equal(run('check', path.join(root, 'my_key.json')).status, 0);
  assert.equal(run('check', path.join(root, 'invalid', 'AID016_pen_grip_thin_wall.json')).status, 1);
});
