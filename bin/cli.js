#!/usr/bin/env node
'use strict';
const path = require('node:path');
const aids = require('../src/aids');

const USAGE = 'usage: cli.js [-h] {check,presets,card,demo} ...';
const ROOT = path.join(__dirname, '..');

function emit(result) {
  if (result.out.length) process.stdout.write(result.out.join('\n') + '\n');
  if (result.err.length) process.stderr.write(result.err.join('\n') + '\n');
  return result.code;
}

function usageError(message) {
  process.stderr.write(`${USAGE}\ncli.js: error: ${message}\n`);
  return 2;
}

// Run the main commands on the sample data and print a short summary.
function demo() {
  const steps = [
    ['check samples/my_key.json', () => aids.cmdCheck(path.join(ROOT, 'samples', 'my_key.json'))],
    ['check samples/invalid/AID010_key_turner_thin_slot_wall.json',
      () => aids.cmdCheck(path.join(ROOT, 'samples', 'invalid', 'AID010_key_turner_thin_slot_wall.json'))],
    ['presets (validate only, no files written)', () => aids.cmdPresets({ write: false })],
  ];
  process.stdout.write(`${aids.BANNER}\n`);
  for (const [label, run] of steps) {
    process.stdout.write(`\n$ node bin/cli.js ${label}\n`);
    emit(run()); // the invalid sample gives exit code 1 by design; the demo itself exits 0
  }
  return 0;
}

function main(argv) {
  if (argv.length === 0) return usageError('the following arguments are required: command');
  const [command, ...rest] = argv;
  if (command === '-h' || command === '--help') {
    process.stdout.write(`${USAGE}\n\n${aids.BANNER}\n`);
    return 0;
  }
  const count = { check: 1, card: 1, presets: 0, demo: 0 }[command];
  if (command === 'render') return usageError("'render' needs OpenSCAD and is not part of this port");
  if (count === undefined) return usageError(`argument command: invalid choice: '${command}'`);
  if (rest.length < count) return usageError(`the following arguments are required: ${command === 'check' ? 'file' : 'preset'}`);
  if (rest.length > count || rest.some((a) => a.startsWith('-'))) {
    return usageError(`unrecognized arguments: ${rest.slice(count).join(' ') || rest.join(' ')}`);
  }
  if (command === 'check') return emit(aids.cmdCheck(rest[0]));
  if (command === 'card') return emit(aids.cmdCard(rest[0]));
  if (command === 'presets') return emit(aids.cmdPresets());
  return demo();
}

process.exitCode = main(process.argv.slice(2));
