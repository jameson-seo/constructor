#!/bin/bash
# Copies only what the live site needs (no TypeScript sources, no dev gallery) into build/site,
# ready to upload to a static host. usage: bash tools/make-site.sh
set -e
root="$(cd "$(dirname "$0")/.." && pwd)"
site="$root/build/site"
rm -rf "$site"; mkdir -p "$site"
cp "$root/web/index.html" "$site/"
cp -r "$root/web/css" "$root/web/js" "$root/web/fonts" "$root/web/img" "$root/web/wasm" "$site/"
echo "ready: $site"; du -sh "$site"; find "$site" -type f | wc -l
