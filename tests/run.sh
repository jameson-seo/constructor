#!/bin/bash
# Build the engine (everything in src/order.txt except main.cc) plus
# tests/engine_tests.cc in build/tests, run the unit tests, validate JSON output.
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
$cxx $flags -c "$root/tests/engine_tests.cc" || exit 1
$cxx *.o -o engine_tests $EXTRA_LDFLAGS || exit 1

bin=./engine_tests; [ -x "$bin" ] || bin=./engine_tests.exe
$bin

# the JSON the engine emits must parse
if command -v node >/dev/null; then
  for j in state.json state_setup.json; do
    node -e "JSON.parse(require('fs').readFileSync('$j','utf8')); console.log('$j: valid JSON')"
  done
else
  echo "node not found: skipping JSON validity check"
fi
