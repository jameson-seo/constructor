#!/bin/bash
# Builds the game engine for the browser: web/wasm/engine.js + engine.wasm (committed, so hosting needs no build).
# usage: bash tools/build-wasm.sh        (needs Emscripten: set EMSDK to its folder, or have emcc on PATH)
set -e
root="$(cd "$(dirname "$0")/.." && pwd)"
if ! command -v emcc >/dev/null 2>&1; then
  [ -n "$EMSDK" ] || { echo "emcc not found: install Emscripten (https://emscripten.org) and 'source emsdk_env.sh', or set EMSDK" >&2; exit 1; }
  source "$EMSDK/emsdk_env.sh" >/dev/null
fi
node "$root/tools/make-unity.mjs"
mkdir -p "$root/web/wasm"
em++ -std=c++20 -O2 -fexceptions "$root/build/wasm/engine_unity.cc" -o "$root/web/wasm/engine.js" \
  -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web -sALLOW_MEMORY_GROWTH=1 \
  -sEXPORTED_FUNCTIONS=_uwc_request,_uwc_free -sEXPORTED_RUNTIME_METHODS=cwrap,UTF8ToString
ls -l "$root/web/wasm"
