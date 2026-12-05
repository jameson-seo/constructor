// Tests web/js/geometry.js against the real topology exported by the C++ engine tests.
// usage: bash tests/run.sh && node tests/geometry_test.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { computeLayout } from "../web/js/geometry.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = path.join(root, "build/tests/topology.json");
if (!existsSync(file)) {
  console.error("missing build/tests/topology.json: run `bash tests/run.sh` first");
  process.exit(1);
}
const topology = JSON.parse(readFileSync(file, "utf8"));

let checks = 0;
let failures = 0;
const check = (c, label) => {
  checks++;
  if (!c) {
    failures++;
    console.error("FAIL:", label);
  }
};

const SIZE = 60;
const layout = computeLayout(topology, SIZE);
check(layout.tiles.length === 19, "19 tiles");
check(layout.vertices.length === 54, "54 vertices placed");
check(layout.edges.length === 72, "72 edges");

// every edge is one hexagon side long
const sides = layout.edges.map((e) => Math.hypot(e.x2 - e.x1, e.y2 - e.y1));
check(sides.every((d) => Math.abs(d - SIZE) < 1e-6), "all edges have length = hexagon radius");

// vertices never collide, tile centres are one tile apart at minimum
let minV = Infinity;
for (let i = 0; i < layout.vertices.length; i++)
  for (let j = i + 1; j < layout.vertices.length; j++)
    minV = Math.min(minV, Math.hypot(layout.vertices[i].x - layout.vertices[j].x, layout.vertices[i].y - layout.vertices[j].y));
check(minV > SIZE - 1e-6, `vertices are at least one side apart (min ${minV.toFixed(2)})`);

let minT = Infinity;
for (let i = 0; i < 19; i++)
  for (let j = i + 1; j < 19; j++)
    minT = Math.min(minT, Math.hypot(layout.tiles[i].cx - layout.tiles[j].cx, layout.tiles[i].cy - layout.tiles[j].cy));
check(Math.abs(minT - SIZE * Math.sqrt(3)) < 1e-6, "neighbouring tile centres are sqrt(3)*size apart");

// each vertex belongs to 1-3 tiles, and 54 = interior + boundary count matches the 19-tile board
const owners = new Array(54).fill(0);
topology.tiles.forEach((t) => t.forEach((v) => owners[v]++));
check(owners.every((n) => n >= 1 && n <= 3), "vertex owner counts are 1..3");

// the shape is centred horizontally enough to draw (bounds are finite and non-degenerate)
const { minX, maxX, minY, maxY } = layout.bounds;
check(maxX - minX > 5 * SIZE && maxY - minY > 5 * SIZE, "board has a sensible extent");
console.log(`  board extent ${(maxX - minX).toFixed(0)} x ${(maxY - minY).toFixed(0)} for size ${SIZE}`);

console.log(`${checks} checks, ${failures} failures`);
process.exit(failures ? 1 : 0);
