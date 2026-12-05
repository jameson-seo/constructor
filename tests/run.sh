#!/bin/bash
# Build the engine (everything in src/order.txt except main.cc) plus each
# tests/*_tests.cc in build/tests, run them, validate the JSON the engine emits.
# usage: bash tests/run.sh
# Uses CXX if set, else g++ on PATH. (ASan/UBSan: pass EXTRA_CXXFLAGS="-fsanitize=address,undefined"
# on Linux/WSL/Docker; MinGW on Windows does not ship ASan.)
set -e
root="$(cd "$(dirname "$0")/.." && pwd)"
build="$root/build/tests"
rm -rf "$build"; mkdir -p "$build"; cd "$build"

cxx="${CXX:-g++}"
flags="-std=c++20 -fmodules-ts -Wall -Wextra -g ${EXTRA_CXXFLAGS}"

for x in $(tr -d '\r' < "$root/src/syslibs.txt"); do
  $cxx $flags -x c++-system-header -c "$x" || exit 1
done
for f in $(tr -d '\r' < "$root/src/order.txt"); do
  [ "$f" = "main.cc" ] && continue
  $cxx $flags -c "$root/src/$f" || exit 1
done
# library objects are shared; each tests/*_tests.cc becomes its own executable
mkdir -p lib && mv *.o lib/
for t in "$root"/tests/*_tests.cc; do
  name="$(basename "$t" .cc)"
  $cxx $flags -c "$t" -o "$name.o" || exit 1
  $cxx "$name.o" lib/*.o -o "$name" $EXTRA_LDFLAGS || exit 1
  bin="./$name"; [ -x "$bin" ] || bin="./$name.exe"
  echo "== $name"
  $bin || exit 1
done

# the JSON the engine emits must parse
if command -v node >/dev/null; then
  for j in state.json state_setup.json events.json topology.json; do
    node -e "JSON.parse(require('fs').readFileSync('$j','utf8')); console.log('$j: valid JSON')"
  done
else
  echo "node not found: skipping JSON validity check"
fi
