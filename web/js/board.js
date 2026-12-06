// Draws the board as SVG from the server state + the computed layout.
// The engine decides everything (what is legal, who owns what); this file only
// renders it and reports clicks. Layers: base (tiles, roads, residences, rebuilt
// on every render), geese (persistent, so it can slide between tiles), hotspots.

import { hexPoints } from "./geometry.js";

const NS = "http://www.w3.org/2000/svg";
export const COLOUR_VAR = {
  Blue: "var(--p-blue)",
  Red: "var(--p-red)",
  Orange: "var(--p-orange)",
  Yellow: "var(--p-yellow)",
};

function el(tag, attrs = {}, children = []) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  for (const c of children) node.append(c);
  return node;
}

// dice-probability dots under a token (decorative; purely display)
const pipsFor = (value) => (value >= 2 && value <= 12 && value !== 7 ? 6 - Math.abs(7 - value) : 0);

function icon(name, x, y, size, cls) {
  return el("use", { href: `#icon-${name}`, x: x - size / 2, y: y - size / 2, width: size, height: size, class: cls });
}

function drawTile(tile, info, size, selectable, onTile) {
  const g = el("g", { class: `tile ${info.resource}${selectable ? " selectable" : ""}`, "data-tile": tile.id });
  g.append(el("polygon", { class: "tile-hex", points: hexPoints(tile.cx, tile.cy, size, 0.96) }));
  g.append(el("polygon", { class: "tile-inner", points: hexPoints(tile.cx, tile.cy, size, 0.78) }));

  if (info.resource === "PARK") {
    g.append(icon("PARK", tile.cx, tile.cy, size * 0.62, "tile-icon"));
  } else {
    g.append(icon(info.resource, tile.cx, tile.cy - size * 0.38, size * 0.44, "tile-icon"));
    const hot = info.value === 6 || info.value === 8;
    const ty = tile.cy + size * 0.22;
    const half = size * 0.25;
    g.append(el("rect", { class: "token-bg", x: tile.cx - half * 1.1, y: ty - half * 1.15, width: half * 2.2, height: half * 2.3 }));
    const num = el("text", { class: `token-num${hot ? " hot" : ""}`, x: tile.cx, y: ty - 3 });
    num.textContent = String(info.value);
    g.append(num);
    const n = pipsFor(info.value);
    for (let i = 0; i < n; i++) {
      g.append(el("rect", { class: `pip${hot ? " hot" : ""}`, x: tile.cx + (i - (n - 1) / 2) * 5 - 1.4, y: ty + 9.6, width: 2.8, height: 2.8 }));
    }
  }

  if (selectable) {
    g.setAttribute("role", "button");
    g.setAttribute("tabindex", "0");
    g.setAttribute("aria-label", `Move the geese to ${info.resource.toLowerCase()} tile ${info.value ?? ""}`.trim());
    activate(g, () => onTile(tile.id));
  }
  return g;
}

// residence icons: basement (small house), house (big house), tower (tall, with a gold roof)
function drawPiece(type, colour, x, y, fresh) {
  const fill = COLOUR_VAR[colour];
  const g = el("g", { transform: `translate(${x} ${y}) scale(1.3)` });
  const body = el("g", { class: fresh ? "pop" : "" });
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

function activate(node, handler) {
  node.addEventListener("click", handler);
  node.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handler();
    }
  });
}

let layers = null; // { base, geese, hot, gooseEl }

function ensureLayers(svg) {
  if (layers && layers.base.isConnected) return layers;
  svg.replaceChildren();
  const base = el("g", { id: "layer-base" });
  const geese = el("g", { id: "layer-geese", "pointer-events": "none" });
  const hot = el("g", { id: "layer-hot" });
  const gooseEl = el("g", { class: "geese" }, [
    el("rect", { class: "geese-bg", x: -16, y: -16, width: 32, height: 32 }),
    icon("GEESE", 0, 0, 26, "geese-icon"),
  ]);
  geese.append(gooseEl);
  svg.append(base, geese, hot);
  layers = { base, geese, hot, gooseEl };
  return layers;
}

/**
 * @param svg      the <svg> element
 * @param layout   output of computeLayout()
 * @param state    server state
 * @param ui       { hotspots: {vertices:[], edges:[], tiles:[]}, fresh:{vertices:Set,edges:Set},
 *                   onVertex(id), onEdge(id), onTile(id) }
 */
export function renderBoard(svg, layout, state, ui) {
  const { base, hot, gooseEl } = ensureLayers(svg);
  const { size, bounds } = layout;
  const pad = size * 0.75;
  svg.setAttribute(
    "viewBox",
    `${bounds.minX - pad} ${bounds.minY - pad} ${bounds.maxX - bounds.minX + pad * 2} ${bounds.maxY - bounds.minY + pad * 2}`,
  );

  const vById = new Map(layout.vertices.map((v) => [v.id, v]));
  const eById = new Map(layout.edges.map((e) => [e.id, e]));
  const selectableTiles = new Set(ui.hotspots.tiles);

  base.replaceChildren();
  for (const t of layout.tiles) {
    base.append(drawTile(t, state.tiles[t.id], size, selectableTiles.has(t.id), ui.onTile));
  }

  // roads (inset a little so the pieces at the ends stay visible)
  for (const road of state.roads) {
    const e = eById.get(road.id);
    const dx = e.x2 - e.x1;
    const dy = e.y2 - e.y1;
    const len = Math.hypot(dx, dy);
    const k = 11 / len;
    const attrs = { x1: e.x1 + dx * k, y1: e.y1 + dy * k, x2: e.x2 - dx * k, y2: e.y2 - dy * k };
    const g = el("g", { class: ui.fresh.edges.has(road.id) ? "pop" : "" });
    g.append(el("line", { ...attrs, class: "road-under", "stroke-width": 13 }));
    g.append(el("line", { ...attrs, class: "road", "stroke-width": 8, stroke: COLOUR_VAR[road.owner] }));
    base.append(g);
  }

  for (const v of state.vertices) {
    const p = vById.get(v.id);
    base.append(drawPiece(v.type, v.owner, p.x, p.y, ui.fresh.vertices.has(v.id)));
  }

  // geese slide to the new tile
  const tile = layout.tiles[state.geese];
  if (tile) gooseEl.style.transform = `translate(${tile.cx + size * 0.42}px, ${tile.cy - size * 0.3}px)`;

  // hotspots: where the player may click right now
  hot.replaceChildren();
  for (const id of ui.hotspots.vertices) {
    const p = vById.get(id);
    const c = el("rect", {
      class: "hotspot-v",
      x: p.x - 9,
      y: p.y - 9,
      width: 18,
      height: 18,
      role: "button",
      tabindex: 0,
      "aria-label": `Place here (spot ${id})`,
    });
    activate(c, () => ui.onVertex(id));
    hot.append(c);
  }
  for (const id of ui.hotspots.edges) {
    const e = eById.get(id);
    const attrs = { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2 };
    const g = el("g", { role: "button", tabindex: 0, "aria-label": `Build a road here (road ${id})` });
    g.append(el("line", { ...attrs, class: "hotspot-e-hit", "stroke-width": 24 }));
    g.append(el("line", { ...attrs, class: "hotspot-e-show", "stroke-width": 9, "stroke-dasharray": "2 12" }));
    activate(g, () => ui.onEdge(id));
    hot.append(g);
  }
}
