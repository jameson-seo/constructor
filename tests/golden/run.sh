#!/bin/bash
# Golden-transcript regression test for the CLI.
# usage: bash tests/golden/run.sh [--update]
# Runs src/constructor with a fixed seed and scripted input, compares to cli_game.out.
set -e
root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root/src"
bin=./constructor; [ -x "$bin" ] || bin=./constructor.exe
out="$(mktemp)"
$bin -seed 42 < ../tests/golden/cli_game.in 2>&1 | tr -d '\r' > "$out" || true
rm -f backup.sv
if [ "$1" = "--update" ]; then cp "$out" ../tests/golden/cli_game.out; echo "golden updated"; exit 0; fi
if diff -u ../tests/golden/cli_game.out "$out" > "$out.diff"; then echo "golden: PASS"; else head -40 "$out.diff"; echo "golden: FAIL"; exit 1; fi
