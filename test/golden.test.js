'use strict';
// Golden tests: the port output must equal the output of the Python original.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const GOLDEN = path.join(ROOT, 'golden');
const CLI = path.join(ROOT, 'bin', 'cli.js');
const text = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

const cases = fs.readdirSync(GOLDEN, { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(GOLDEN, d.name, 'args.json')))
  .map((d) => d.name);

test('golden folder has at least 3 cases', () => {
  assert.ok(cases.length >= 3);
});

for (const name of cases) {
  test(`golden case ${name}`, () => {
    const dir = path.join(GOLDEN, name);
    const args = JSON.parse(text(path.join(dir, 'args.json')));
    const run = spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: 'utf8' });
    assert.equal(run.stdout.replace(/\r\n/g, '\n'), text(path.join(dir, 'stdout.txt')));
    assert.equal(run.status, Number(text(path.join(dir, 'exit.txt'))));
  });
}

test('preset files written by the port equal the golden preset files', () => {
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'dla-'));
  try {
    const { writePresets, AIDS } = require('../src/aids');
    assert.deepEqual(writePresets(root), []);
    for (const aid of AIDS) {
      const name = `${aid}_presets.json`;
      assert.equal(text(path.join(root, 'presets', name)), text(path.join(GOLDEN, 'presets_files', name)));
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('committed presets folder equals the golden preset files', () => {
  for (const name of fs.readdirSync(path.join(GOLDEN, 'presets_files'))) {
    assert.equal(text(path.join(ROOT, 'presets', name)), text(path.join(GOLDEN, 'presets_files', name)));
  }
});
