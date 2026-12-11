// Draws the board as SVG from the server state + the computed layout.
// The engine decides everything (what is legal, who owns what); this file only
// renders it and reports clicks. The flat hex layout is squashed a little in y and each
// tile gets a visible thickness so the board reads like a chunky tabletop slab.
// Layers: slab + base (tiles, roads, residences, rebuilt on every render), geese
// (persistent, so it can slide between tiles), hotspots.

import { CORNERS } from "./geometry.js";
import { RESOURCE_NAMES } from "./store.js";
import type { Colour, GameState, Layout, LayoutTile, Tile } from "./types.js";

const NS = "http://www.w3.org/2000/svg";
export const COLOUR_VAR: Record<Colour, string> = {
  Blue: "var(--p-blue)",
  Red: "var(--p-red)",
  Orange: "var(--p-orange)",
  Yellow: "var(--p-yellow)",
};

const K = 0.8; // vertical squash
const DEPTH = 9; // tile thickness
const INKC = "#17120b";

type Attrs = Record<string, string | number>;
function el(tag: string, attrs: Attrs = {}, children: Element[] = []): SVGElement {
  const node = document.createElementNS(NS, tag) as SVGElement;
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  for (const c of children) node.append(c);
  return node;
}

// dice-probability dots under a token (decorative; purely display)
const pipsFor = (value: number) => (value >= 2 && value <= 12 && value !== 7 ? 6 - Math.abs(7 - value) : 0);

function icon(name: string, x: number, y: number, size: number, cls: string): SVGElement {
  return el("use", { href: `#icon-${name}`, x: x - size / 2, y: y - size / 2, width: size, height: size, class: cls });
}

const ORDER = [0, 1, 3, 5, 4, 2];
function hex(cx: number, cy: number, size: number, scale = 1, dy = 0): string {
  return ORDER.map((ci) => `${(cx + CORNERS[ci]![0] * size * scale).toFixed(1)},${(cy + CORNERS[ci]![1] * size * scale * K + dy).toFixed(1)}`).join(" ");
}

function patterns() {
  const defs = el("defs");
  const pat = (id: string, w: number, h: number, kids: Element[], rot = 0) =>
    defs.append(el("pattern", { id, width: w, height: h, patternUnits: "userSpaceOnUse", patternTransform: `rotate(${rot})` }, kids));
  const ln = (x1: number, y1: number, x2: number, y2: number, c = INKC, o = 0.3, w = 2) => el("path", { d: `M${x1} ${y1}L${x2} ${y2}`, stroke: c, "stroke-opacity": o, "stroke-width": w, "stroke-linecap": "round" });
  pat("gp-BRICK", 22, 14, [ln(0, 7, 22, 7, "#6e1f0c", 0.55, 1.6), ln(0, 0, 22, 0, "#6e1f0c", 0.55, 1.6), ln(11, 0, 11, 7, "#6e1f0c", 0.55, 1.6), ln(0, 7, 0, 14, "#6e1f0c", 0.55, 1.6), ln(22, 7, 22, 14, "#6e1f0c", 0.55, 1.6)]);
  pat("gp-ENERGY", 12, 12, [ln(0, 0, 0, 12, "#d6f58a", 0.85, 3)], 35);
  pat("gp-GLASS", 16, 16, [el("rect", { x: 1, y: 1, width: 14, height: 14, fill: "none", stroke: "#fff", "stroke-opacity": 0.7, "stroke-width": 1.6 }), ln(8, 1, 8, 15, "#fff", 0.5, 1.2), ln(1, 8, 15, 8, "#fff", 0.5, 1.2)]);
  pat("gp-HEAT", 24, 10, [el("path", { d: "M0 5 q6 -6 12 0 t12 0", fill: "none", stroke: "#ffe0aa", "stroke-opacity": 0.9, "stroke-width": 2.2, "stroke-linecap": "round" })]);
  pat("gp-WIFI", 20, 20, [el("circle", { cx: 10, cy: 10, r: 3, fill: "#e4d9ff", "fill-opacity": 0.9 }), el("circle", { cx: 10, cy: 10, r: 8.5, fill: "none", stroke: "#e4d9ff", "stroke-opacity": 0.7, "stroke-width": 1.5 })]);
  pat("gp-PARK", 13, 13, [el("circle", { cx: 3, cy: 3, r: 1.6, fill: "#fff", "fill-opacity": 0.45 }), el("circle", { cx: 9.5, cy: 9.5, r: 1.6, fill: "#fff", "fill-opacity": 0.45 })]);
  return defs;
}

function drawTile(tile: LayoutTile, info: Tile, size: number, selectable: boolean, onTile: (id: number) => void, blocked: boolean): SVGElement {
  const g = el("g", { class: `tile ${info.resource}${selectable ? " selectable" : ""}${blocked ? " blocked" : ""}`, "data-tile": tile.id });
  g.append(el("polygon", { class: "tile-side", points: hex(tile.cx, tile.cy, size, 0.98, DEPTH) }));
  g.append(el("polygon", { class: "tile-hex", points: hex(tile.cx, tile.cy, size, 0.98) }));
  g.append(el("polygon", { class: "tile-tex", points: hex(tile.cx, tile.cy, size, 0.98), fill: `url(#gp-${info.resource})` }));
  g.append(el("polygon", { class: "tile-inner", points: hex(tile.cx, tile.cy, size, 0.8) }));

  const name = info.resource === "PARK" ? RESOURCE_NAMES.PARK : `${RESOURCE_NAMES[info.resource]} ${info.value}`;
  if (info.resource === "PARK") {
    g.append(icon("PARK", tile.cx, tile.cy, size * 0.5, "tile-icon"));
  } else {
    g.append(icon(info.resource, tile.cx, tile.cy - size * 0.3, size * 0.4, "tile-icon"));
  }

  if (info.resource !== "PARK") {
    const hot = info.value === 6 || info.value === 8;
    const ty = tile.cy + size * 0.34;
    g.append(el("circle", { class: "token-bg", cx: tile.cx, cy: ty, r: size * 0.25 }));
    const num = el("text", { class: `token-num${hot ? " hot" : ""}`, x: tile.cx, y: ty - 1.5 });
    num.textContent = String(info.value);
    g.append(num);
    const n = pipsFor(info.value ?? 0);
    for (let i = 0; i < n; i++) {
      g.append(el("circle", { class: `pip${hot ? " hot" : ""}`, cx: tile.cx + (i - (n - 1) / 2) * 4.2, cy: ty + 8.2, r: 1.25 }));
    }
  }

  if (selectable) {
    g.setAttribute("role", "button");
    g.setAttribute("tabindex", "0");
    g.setAttribute("aria-label", `Move the Inspector to ${name}`);
    activate(g, () => onTile(tile.id));
  }
  return g;
}

// residences: dorm (small house), suite (big house), tower (tall, with a gold roof)
function drawPiece(type: string, colour: Colour, x: number, y: number, fresh: boolean): SVGElement {
  const fill = COLOUR_VAR[colour];
  const g = el("g", { transform: `translate(${x} ${y}) scale(1.15)` });
  const body = el("g", { class: `piece-wrap${fresh ? " pop" : ""}` });
  if (type === "B") {
    body.append(el("polygon", { class: "piece", fill, points: "-9,7 -9,-1 0,-9 9,-1 9,7" }));
  } else if (type === "H") {
    body.append(el("polygon", { class: "piece", fill, points: "-12,9 -12,-2 0,-13 12,-2 12,9" }));
    body.append(el("rect", { class: "piece-gold", x: -3, y: -1, width: 6, height: 10 }));
  } else {
    body.append(el("polygon", { class: "piece", fill, points: "-9,10 -9,-12 -5,-12 -5,-8 -1.5,-8 -1.5,-12 1.5,-12 1.5,-8 5,-8 5,-12 9,-12 9,10" }));
    body.append(el("circle", { class: "piece-gold", cx: 0, cy: 0, r: 3.4 }));
    body.append(el("rect", { class: "piece-gold", x: -2, y: 4, width: 4, height: 6 }));
  }
  g.append(body);
  return g;
}

function activate(node: Element, handler: () => void): void {
  node.addEventListener("click", handler);
  node.addEventListener("keydown", (e) => {
    if ((e as KeyboardEvent).key === "Enter" || (e as KeyboardEvent).key === " ") {
      e.preventDefault();
      handler();
    }
  });
}

// grow a set of points outwards by r (r in y is scaled by K) so the border is the same width on every side
type Pt = [number, number];
function inflate(points: Pt[], r: number): Pt[] {
  const out: Pt[] = [];
  for (const [x, y] of points) for (let i = 0; i < 24; i++) { const a = (Math.PI * 2 * i) / 24; out.push([x + r * Math.cos(a), y + r * K * Math.sin(a)]); }
  return hull(out);
}

// outline of the whole island: convex hull of the corners, pushed outwards
function hull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower.at(-2)!, lower.at(-1)!, q) <= 0) lower.pop(); lower.push(q); }
  const upper: Pt[] = [];
  for (const q of p.reverse()) { while (upper.length >= 2 && cross(upper.at(-2)!, upper.at(-1)!, q) <= 0) upper.pop(); upper.push(q); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

interface Layers { slab: SVGElement; base: SVGElement; geese: SVGElement; hot: SVGElement; gooseEl: SVGElement }
let layers: Layers | null = null;

function ensureLayers(svg: SVGSVGElement): Layers {
  if (layers && layers.base.isConnected) return layers;
  svg.replaceChildren();
  const slab = el("g", { id: "layer-slab" });
  const base = el("g", { id: "layer-base" });
  const geese = el("g", { id: "layer-geese", "pointer-events": "none" });
  const hot = el("g", { id: "layer-hot" });
  const gooseEl = el("g", { class: "geese" }, [
    el("circle", { class: "geese-bg", cx: 0, cy: 0, r: 15 }),
    icon("GEESE", 0, 0, 22, "geese-icon"),
  ]);
  geese.append(gooseEl);
  svg.append(patterns(), slab, base, geese, hot);
  layers = { slab, base, geese, hot, gooseEl };
  return layers;
}

/**
 * @param svg      the <svg> element
 * @param layout   output of computeLayout()
 * @param state    server state
 * @param ui       { hotspots: {vertices:[], edges:[], tiles:[]}, fresh:{vertices:Set,edges:Set},
 *                   onVertex(id), onEdge(id), onTile(id) }
 */
export interface BoardUi {
  hotspots: { vertices: number[]; edges: number[]; tiles: number[] };
  fresh: { vertices: Set<number>; edges: Set<number> };
  onVertex: (id: number) => void;
  onEdge: (id: number) => void;
  onTile: (id: number) => void;
}
export function renderBoard(svg: SVGSVGElement, layout: Layout, state: GameState, ui: BoardUi): void {
  const { slab, base, hot, gooseEl } = ensureLayers(svg);
  const { size } = layout;
  const tiles = layout.tiles.map((t) => ({ ...t, cy: t.cy * K }));
  const vertices = layout.vertices.map((v) => ({ ...v, y: v.y * K }));
  const edges = layout.edges.map((e) => ({ ...e, y1: e.y1 * K, y2: e.y2 * K }));
  const minX = Math.min(...vertices.map((v) => v.x)), maxX = Math.max(...vertices.map((v) => v.x));
  const minY = Math.min(...vertices.map((v) => v.y)), maxY = Math.max(...vertices.map((v) => v.y));
  const corners: Pt[] = vertices.map((v): Pt => [v.x, v.y]);
  const seaPoly = inflate([...corners, ...corners.map(([x, y]): Pt => [x, y + DEPTH + 12])], size * 1.0); // extra room below for the slab thickness and shadow
  const sx = seaPoly.map((p) => p[0]), sy = seaPoly.map((p) => p[1]);
  const m = 6;
  const x0 = Math.min(...sx) - m, y0 = Math.min(...sy) - m, w = Math.max(...sx) - Math.min(...sx) + m * 2, h = Math.max(...sy) - Math.min(...sy) + m * 2 + DEPTH + 18;
  svg.setAttribute("viewBox", `${x0} ${y0} ${w} ${h}`);

  const vById = new Map(vertices.map((v) => [v.id, v]));
  const eById = new Map(edges.map((e) => [e.id, e]));
  const selectableTiles = new Set(ui.hotspots.tiles);

  const cx = (Math.min(...corners.map((c) => c[0])) + Math.max(...corners.map((c) => c[0]))) / 2;
  const cy = (Math.min(...corners.map((c) => c[1])) + Math.max(...corners.map((c) => c[1]))) / 2;
  const out = inflate(corners, size * 0.36);
  const pts = (dy: number) => out.map(([x, y]) => `${x.toFixed(1)},${(y + dy).toFixed(1)}`).join(" ");
  const seaPts = seaPoly.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  slab.replaceChildren(
    el("polygon", { class: "sea", points: seaPts, "stroke-linejoin": "round" }),
    el("polygon", { class: "slab-shadow", points: pts(DEPTH + 16), transform: "translate(10 0)" }),
    el("polygon", { class: "slab-side", points: pts(DEPTH + 7) }),
    el("polygon", { class: "slab-top", points: pts(0) }),
  );

  base.replaceChildren();
  // lower tiles are drawn later so their thickness never gets covered
  [...tiles].sort((a, b) => a.cy - b.cy).forEach((t) => {
    const info = state.tiles[t.id]!;
    base.append(drawTile(t, info, size, selectableTiles.has(t.id), ui.onTile, state.geese === t.id));
  });

  // harbours on the sea: a dock to each end of the coast edge, with the rate on a buoy
  for (const port of state.ports ?? []) {
    const e = eById.get(port.edge)!;
    const mx = (e.x1 + e.x2) / 2, my = (e.y1 + e.y2) / 2;
    const dx = mx - cx, dy = my - cy, d = Math.hypot(dx, dy) || 1;
    const px = mx + (dx / d) * size * 0.72, py = my + (dy / d) * size * 0.72 * K;
    const a = vById.get(port.a)!, b = vById.get(port.b)!;
    const g = el("g", { class: "port" });
    for (const v of [a, b]) {
      g.append(el("line", { class: "dock-under", x1: v.x, y1: v.y, x2: px, y2: py, "stroke-width": 7 }));
    }
    for (const v of [a, b]) {
      g.append(el("line", { class: "dock", x1: v.x, y1: v.y, x2: px, y2: py, "stroke-width": 3.5 }));
    }
    g.append(el("circle", { class: "buoy", cx: px, cy: py, r: 17 }));
    if (port.resource) {
      g.append(icon(port.resource, px, py - 5, 14, "port-icon"));
      const t = el("text", { class: "port-rate", x: px, y: py + 11, "text-anchor": "middle" });
      t.textContent = "2:1";
      g.append(t);
    } else {
      const t = el("text", { class: "port-rate big", x: px, y: py + 4, "text-anchor": "middle" });
      t.textContent = "3:1";
      g.append(t);
    }
    const title = el("title");
    title.textContent = port.resource ? `Harbour: 2 of one material for 1` : "Harbour: 3 of any one material for 1";
    g.append(title);
    base.append(g);
  }

  // roads (inset a little so the pieces at the ends stay visible)
  for (const road of state.roads) {
    const e = eById.get(road.id)!;
    const dx = e.x2 - e.x1;
    const dy = e.y2 - e.y1;
    const len = Math.hypot(dx, dy);
    const k = 10 / len;
    const attrs = { x1: e.x1 + dx * k, y1: e.y1 + dy * k, x2: e.x2 - dx * k, y2: e.y2 - dy * k };
    const g = el("g", { class: ui.fresh.edges.has(road.id) ? "pop" : "" });
    g.append(el("line", { ...attrs, class: "road-under", "stroke-width": 12 }));
    g.append(el("line", { ...attrs, class: "road", "stroke-width": 7, stroke: COLOUR_VAR[road.owner] }));
    base.append(g);
  }

  for (const v of state.vertices) {
    const p = vById.get(v.id)!;
    base.append(drawPiece(v.type, v.owner, p.x, p.y, false));
  }

  // geese slide to the new tile
  const tile = tiles[state.geese];
  if (tile) (gooseEl as SVGElement).style.transform = `translate(${tile.cx + size * 0.7}px, ${tile.cy - size * 0.3}px)`;

  // hotspots: where the player may click right now
  hot.replaceChildren();
  for (const id of ui.hotspots.vertices) {
    const p = vById.get(id)!;
    const g = el("g", { class: "hotspot-v", role: "button", tabindex: 0, "aria-label": `Place here (spot ${id})` });
    g.append(el("circle", { class: "hs-hit", cx: p.x, cy: p.y, r: 12 }), el("circle", { class: "hs-ring hs-ring-under", cx: p.x, cy: p.y, r: 6 }), el("circle", { class: "hs-ring", cx: p.x, cy: p.y, r: 6 }), el("circle", { class: "hs-dot", cx: p.x, cy: p.y, r: 6 }));
    activate(g, () => ui.onVertex(id));
    hot.append(g);
  }
  for (const id of ui.hotspots.edges) {
    const e = eById.get(id)!;
    // same inset as a built road, so the cabins at the ends stay visible; white until hovered, then it previews the road
    const dx = e.x2 - e.x1, dy = e.y2 - e.y1, k = 10 / Math.hypot(dx, dy);
    const attrs = { x1: e.x1 + dx * k, y1: e.y1 + dy * k, x2: e.x2 - dx * k, y2: e.y2 - dy * k };
    const g = el("g", { class: "hotspot-e", role: "button", tabindex: 0, "aria-label": `Build a road here (road ${id})` });
    g.append(el("line", { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, class: "hotspot-e-hit", "stroke-width": 22 }));
    g.append(el("line", { ...attrs, class: "hotspot-e-under", "stroke-width": 11 }));
    g.append(el("line", { ...attrs, class: "hotspot-e-show", "stroke-width": 6 }));
    activate(g, () => ui.onEdge(id));
    hot.append(g);
  }
}
