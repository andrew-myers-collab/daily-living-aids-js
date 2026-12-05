# Golden files

Each folder is one case, made by running the Python original (`daily-living-aids`) on synthetic input.

- `args.json`: the arguments for `node bin/cli.js`, run with the case folder as the working directory.
- `input.json`: the input file, when the case has one.
- `stdout.txt` and `exit.txt`: the output and exit code of the original.

Groups: `clean_*` (valid sets), `defect_*` (the nine planted-defect samples), `edge_*` (limits, number kinds,
text of unusual values), `input_*` and `usage_*` (exit code 2), `card_*` and `presets_summary` (other commands).
`presets_files/` holds the preset files that the original writes. Messages on stderr are not compared.
