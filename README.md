# daily-living-aids-js

[![ci](https://github.com/andrew-myers-collab/daily-living-aids-js/actions/workflows/ci.yml/badge.svg)](https://github.com/andrew-myers-collab/daily-living-aids-js/actions/workflows/ci.yml)

> **These aids are not medical devices. Test each print with the user. Stop use if a part cracks or the key, pen, or lid slips.**

Small aids such as a key turner, a button hook, a jar opener, and a pen grip help people with limited hand
strength, but one fixed size does not fit every key, jar, or pen. This project is a JavaScript (Node 22, no
dependencies) port of `daily-living-aids`, which is written in Python. It validates each measurement set with
the same rules (AID001 to AID018), writes the same OpenSCAD preset files, and prints the same summary cards.
It exists so that a reader can compare the two implementations on the same synthetic data.

## Quick start

```
node bin/cli.js demo                       # run the main commands on the samples
node bin/cli.js check samples/my_key.json  # check one key turner from its measurements
node bin/cli.js presets                    # validate the 8 presets and write presets/*.json
node bin/cli.js card KEY-M                 # print a summary card
node --test                                # tests
```

Exit codes: 0 OK, 1 validation failed, 2 usage error, unknown preset, or unreadable file.

## Sample output

```
$ node bin/cli.js presets
Daily living aids. Not a medical device. Check every aid with the user before regular use.
Wrote 4 preset files (8 synthetic presets, all valid)
  KEY-M: 41.0 x 80.0 x 16.0 mm, slot 25.5 x 2.9 x 18.0 mm
  KEY-L: 49.0 x 110.0 x 16.0 mm, slot 33.5 x 4.0 x 18.0 mm
  HOOK-M: 25.0 x 135.0 x 25.0 mm, loop opening 6.0 mm wide
  HOOK-L: 35.0 x 165.0 x 35.0 mm, loop opening 6.0 mm wide
  JAR-M: 198.0 x 98.0 x 36.0 mm, steps 90.0 / 75.0 / 60.0 / 45.0 mm
  JAR-NOHANDLE: 98.0 x 98.0 x 36.0 mm, steps 90.0 / 75.0 / 60.0 / 45.0 mm
  PEN-M: 22.4 x 21.0 x 40.0 mm, bore 9.2 mm
  PEN-THICK: 29.9 x 28.0 x 40.0 mm, bore 12.2 mm

$ node bin/cli.js check samples/invalid/AID010_key_turner_thin_slot_wall.json
AID010: slot walls are under 3 mm (handle_thickness minus slot thickness is 5.00 mm, needs 6)
```

## Parameters and rules

The ranges, defaults, and presets are the same as in the original. All lengths are in mm. Range checks
(AID001 to AID005) run first. Cross checks (AID010 to AID018) run only when all range checks pass.

| ID | Rule |
|---|---|
| AID001 | Unknown aid or key (keys of another aid are errors) |
| AID002 | Missing key |
| AID003 | Not a number, not whole where a whole number is needed (a true or false value is not a number) |
| AID004 | Out of range |
| AID005 | Choice not allowed (true or false, or 0 or 3) |
| AID010 | Key turner: handle_thickness - (key_bow_thickness + 2 * slot_clearance) < 6 (slot walls under 3 mm) |
| AID011 | Key turner: key_bow_depth > handle_length - 30 |
| AID012 | Button hook: loop_width - 2 * loop_thickness < 4 |
| AID013 | Button hook: loop_length < 2 * loop_width |
| AID014 | Jar opener: lid_max <= lid_min + 10 |
| AID015 | Jar opener: step drop (lid_max - lid_min) / (step_count - 1) < 6 |
| AID016 | Pen grip: (grip_diameter / 2 - bore / 2) * 0.75 < 2.0 |
| AID017 | Pen grip: split is true and pen_diameter < 7 |
| AID018 | Jar opener: handle_length above 0 and under 40 |

## Design notes

- `src/aids.js` holds the ranges, rules, geometry formulas, presets, and commands. Each command returns
  its exit code and lines, and `bin/cli.js` prints them.
- `src/pyfmt.js` and `src/pyjson.js` make the text equal to the Python original. Python prints `24.0` for a
  float and `24` for an int, rounds ties to even in `:.1f`, and accepts `NaN` in JSON. JavaScript does none
  of this, so a small JSON reader keeps the int or float kind of each number, and small formatters copy the
  Python rounding. The golden tests check the result.
- Tests run the real command line against the golden files in `golden/` (see `golden/README.md`). The golden
  files come from the Python original run on its synthetic samples and on added edge inputs.
- No dependency and no `package-lock.json`.

## Differences from the original

- `render` is not ported. It needs OpenSCAD and writes STL and PNG files. `node bin/cli.js render` exits with code 2.
- The OpenSCAD models (`*.scad`), the PNG renders, and the STL and PNG checks are not part of this port.
  The bounding box check of the original (`render`) is therefore missing; the expected size formulas are kept.
- `card` never reads `out/<preset>.stl`. It always prints "Mass (PLA): not known until the part is rendered".
  The text still names `python aids.py render`, as in the original, which is a command of the original.
- New command `demo`: it runs `check` on a valid and an invalid sample and a validate-only run of `presets`.
  The last line then says "Checked 4 preset files" in place of "Wrote", because it writes no file. The demo exits 0.
  The plain `presets` command writes the preset files and prints the same lines as the original.
- Messages on stderr (unreadable file, JSON syntax error, usage text) differ in wording. The exit code is the same (2).
- The original uses `argparse`. This port has a small argument reader with the same commands and exit codes.
  `--help` prints a short usage line.

## Limits

- All limits and constants are this project's design choices. No public standard sets sizes for these aids.
- The project makes no claim about torque, strength, or that an aid suits a condition.
- AID016 uses a fixed factor of 0.75 for the flat side of the pen grip. It is an estimate: the real flat-side wall is
  `0.375 * grip_diameter - bore / 2`, which is smaller for thick pens in a small grip. Check the printed wall.
- Finger dimples sink 2 mm into the corner wall. The wall under a dimple is 2 mm thinner than the rule value.
- The mass of the original is the mass of a solid PLA part; this port does not compute it.
- JSON integers beyond 2^53 lose precision in calculations. They are out of range for every parameter.
- Other aids, metal parts, springs, moving parts, and a GUI are out of scope.

## Data

All data is synthetic. The presets and samples are made-up measurements, not taken from any person, key, jar, or pen.

## License

MIT. See `LICENSE`.
