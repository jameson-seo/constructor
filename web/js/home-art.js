// The home-screen artwork: a floating isometric campus board drawn as SVG, with
// textured tiles, tokens, a few pieces, callouts and the geese. Pure decoration; no game state.

const NS = "http://www.w3.org/2000/svg";
const S = 58; // hex radius
const SQUASH = 0.58; // isometric foreshortening
const THICK = 15;
const SQ3 = Math.sqrt(3);

// colours match the game's resource inks, brightened for the light stage
const INK = {
  BRICK: { top: "#d4552f", side: "#8f2f16", dark: "#6e220f", name: "Brick" },
  ENERGY: { top: "#8fbf3a", side: "#5a8421", dark: "#3f6015", name: "Energy" },
  GLASS: { top: "#76b4e6", side: "#3f7fb4", dark: "#2c5f8b", name: "Glass" },
  HEAT: { top: "#ff8a2b", side: "#c2570c", dark: "#8f3f08", name: "Heat" },
  WIFI: { top: "#8b6ce8", side: "#5a3fb8", dark: "#412c8c", name: "Wifi" },
  PARK: { top: "#4f9a62", side: "#2f6a40", dark: "#214b2d", name: "Park" },
};

// 19 tiles in the same shape as the game board (rows of 3-4-5-4-3)
const ROWS = [
  [["HEAT", 5], ["ENERGY", 2], ["GLASS", 6]],
  [["WIFI", 3], ["BRICK", 8], ["ENERGY", 10], ["HEAT", 9]],
  [["GLASS", 12], ["BRICK", 11], ["PARK", 0], ["WIFI", 4], ["ENERGY", 8]],
  [["HEAT", 10], ["GLASS", 9], ["BRICK", 4], ["WIFI", 5]],
  [["ENERGY", 6], ["HEAT", 3], ["GLASS", 11]],
];

const el = (tag, attrs = {}, kids = []) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};

const hex = (cx, cy, r = S) =>
  [30, 90, 150, 210, 270, 330].map((a) => {
    const t = (a * Math.PI) / 180;
    return [cx + r * Math.cos(t), cy + r * Math.sin(t) * SQUASH];
  });
const pts = (list) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

function patterns() {
  const defs = el("defs");
  const pat = (id, w, h, kids, transform = `scale(1 ${SQUASH})`) =>
    defs.append(el("pattern", { id, width: w, height: h, patternUnits: "userSpaceOnUse", patternTransform: transform }, kids));
  const line = (x1, y1, x2, y2, stroke, sw = 1.4) => el("line", { x1, y1, x2, y2, stroke, "stroke-width": sw, "stroke-linecap": "round" });
  pat("p-BRICK", 22, 14, [
    el("rect", { width: 22, height: 14, fill: "none" }),
    line(0, 7, 22, 7, "#8f2f16", 1.2), line(0, 0, 22, 0, "#8f2f16", 1.2),
    line(11, 0, 11, 7, "#8f2f16", 1.2), line(0, 7, 0, 14, "#8f2f16", 1.2), line(22, 7, 22, 14, "#8f2f16", 1.2),
  ]);
  pat("p-ENERGY", 14, 14, [line(-2, 16, 16, -2, "#b9e06a", 2.2), line(-2, 2, 2, -2, "#b9e06a", 2.2), line(12, 16, 16, 12, "#b9e06a", 2.2)]);
  pat("p-GLASS", 18, 18, [el("rect", { x: 1, y: 1, width: 16, height: 16, fill: "none", stroke: "#e6f4ff", "stroke-width": 1.4, opacity: 0.8 }), line(9, 1, 9, 17, "#e6f4ff", 1), line(1, 9, 17, 9, "#e6f4ff", 1)]);
  pat("p-HEAT", 24, 10, [el("path", { d: "M0 5 Q6 0 12 5 T24 5", fill: "none", stroke: "#ffd08a", "stroke-width": 1.8, "stroke-linecap": "round" })]);
  pat("p-WIFI", 20, 20, [el("circle", { cx: 10, cy: 10, r: 3, fill: "#d3c5ff" }), el("circle", { cx: 10, cy: 10, r: 8, fill: "none", stroke: "#d3c5ff", "stroke-width": 1.3, opacity: 0.8 })]);
  pat("p-PARK", 12, 12, [el("circle", { cx: 3, cy: 3, r: 1.5, fill: "#9be0ac" }), el("circle", { cx: 9, cy: 9, r: 1.5, fill: "#9be0ac" })]);
  return defs;
}

function tile(cx, cy, kind, num, delay) {
  const ink = INK[kind];
  const top = hex(cx, cy);
  const [v30, v90, v150] = [top[0], top[1], top[2]];
  const drop = ([x, y]) => [x, y + THICK];
  const g = el("g", { class: "t", style: `--d:${delay}ms; --b:${(delay % 5) * 0.7}s` });
  const inner = el("g", { class: "t-in" });
  inner.append(
    el("polygon", { points: pts([v150, v90, drop(v90), drop(v150)]), fill: ink.side }),
    el("polygon", { points: pts([v90, v30, drop(v30), drop(v90)]), fill: ink.dark }),
    el("polygon", { points: pts(top), fill: ink.top }),
    el("polygon", { points: pts(top), fill: `url(#p-${kind})` }),
    el("polygon", { points: pts(hex(cx, cy, S * 0.9)), fill: "none", stroke: "#fff", "stroke-opacity": 0.35, "stroke-width": 1.2 }),
  );
  if (kind === "PARK") {
    inner.append(el("use", { href: "#icon-PARK", x: cx - 15, y: cy - 22, width: 30, height: 30, color: "#e8fbe9" }));
  } else {
    inner.append(el("use", { href: `#icon-${kind}`, x: cx - 10, y: cy - 20, width: 20, height: 20, color: "#fff", opacity: 0.95 }));
    const hot = num === 6 || num === 8;
    inner.append(
      el("circle", { cx, cy: cy + 10, r: 11.5, fill: "#fbf3e2" }),
      el("text", { x: cx, y: cy + 14, "text-anchor": "middle", "font-size": 12, "font-weight": 600, fill: hot ? "#c0392b" : "#1a150e", class: "mono" }, [String(num)]),
    );
  }
  g.append(inner);
  return g;
}

function house(x, y, colour, dark) {
  return el("g", { class: "piece" }, [
    el("ellipse", { cx: x, cy: y + 2, rx: 9, ry: 3.5, fill: "#000", opacity: 0.22 }),
    el("polygon", { points: `${x - 7},${y} ${x + 7},${y} ${x + 7},${y - 9} ${x - 7},${y - 9}`, fill: colour }),
    el("polygon", { points: `${x - 9},${y - 9} ${x},${y - 17} ${x + 9},${y - 9}`, fill: dark }),
  ]);
}
const road = (a, b, colour, dark) =>
  el("g", { class: "piece" }, [
    el("line", { x1: a[0], y1: a[1] + 2, x2: b[0], y2: b[1] + 2, stroke: dark, "stroke-width": 7, "stroke-linecap": "round" }),
    el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: colour, "stroke-width": 5, "stroke-linecap": "round" }),
  ]);

export function buildBoard(host) {
  const svg = el("svg", { viewBox: "-20 -40 640 400", role: "img", "aria-label": "A floating campus board with tiles, pieces and the geese", class: "art-board" });
  svg.append(patterns());

  // centre every row horizontally
  const tiles = [];
  ROWS.forEach((row, r) => {
    row.forEach(([kind, num], i) => {
      const cx = 300 + (i - (row.length - 1) / 2) * SQ3 * S;
      const cy = 160 + (r - 2) * S * 1.5 * SQUASH;
      tiles.push({ kind, num, cx, cy, r, i });
    });
  });
  tiles.sort((a, b) => a.cy - b.cy);

  const shadow = el("ellipse", { cx: 300, cy: 312, rx: 250, ry: 38, fill: "#2a1d0a", opacity: 0.16, class: "art-shadow" });
  const board = el("g", { class: "board" });
  tiles.forEach((t, n) => board.append(tile(t.cx, t.cy, t.kind, t.num, 140 + n * 55)));

  // pieces on a few vertices near the middle
  const at = (r, i, k) => {
    const t = tiles.find((q) => q.r === r && q.i === i);
    const v = hex(t.cx, t.cy)[k];
    return [v[0], v[1] - 0];
  };
  const pieces = el("g", { class: "pieces" });
  const blue = ["#3f78e0", "#254a96"], red = ["#e0463a", "#8f251d"], white = ["#f4efe4", "#a8a090"], orange = ["#f19a2a", "#9c5e0c"];
  pieces.append(
    road(at(2, 1, 4), at(2, 1, 5), ...blue), road(at(2, 3, 2), at(2, 3, 3), ...red),
    road(at(1, 1, 0), at(1, 1, 1), ...white), road(at(3, 1, 5), at(3, 1, 0), ...orange),
    house(...at(2, 1, 4), ...blue), house(...at(2, 3, 2), ...red), house(...at(1, 1, 1), ...white), house(...at(3, 1, 0), ...orange),
  );

  // geese token on one tile
  const gt = tiles.find((q) => q.r === 1 && q.i === 2);
  const geese = el("g", { class: "geese" }, [
    el("circle", { cx: gt.cx + 14, cy: gt.cy - 6, r: 14, fill: "#17120b" }),
    el("use", { href: "#icon-GEESE", x: gt.cx + 4, y: gt.cy - 16, width: 20, height: 20, color: "#fff" }),
  ]);

  // callouts: thin leader lines to mono labels outside the board
  const call = (x1, y1, x2, y2, text, anchor = "start") => {
    const g = el("g", { class: "callout" });
    g.append(
      el("circle", { cx: x1, cy: y1, r: 3, fill: "#17120b" }),
      el("path", { d: `M${x1} ${y1} L${x2} ${y2} L${x2 + (anchor === "start" ? 26 : -26)} ${y2}`, fill: "none", stroke: "#17120b", "stroke-width": 1 }),
      el("text", { x: x2 + (anchor === "start" ? 32 : -32), y: y2 + 3.5, "text-anchor": anchor, class: "mono", "font-size": 10.5, fill: "#17120b" }, [text]),
    );
    return g;
  };
  const rt = tiles.find((q) => q.r === 0 && q.i === 2);
  const lt = tiles.find((q) => q.r === 3 && q.i === 0);
  const callouts = el("g", { class: "callouts" }, [
    call(gt.cx + 24, gt.cy - 14, 505, -12, "THE GEESE BLOCK A TILE"),
    call(...at(2, 1, 4), 70, 250, "RESIDENCE · 1 POINT", "end"),
    call(rt.cx + 30, rt.cy - 6, 540, 70, "ROLL A 6 OR 8, GET PAID"),
    call(lt.cx - 24, lt.cy + 6, 40, 330, "TRADE WITH THE BANK 4:1", "end"),
  ]);

  svg.append(shadow, board, pieces, geese, callouts);
  host.replaceChildren(svg);
}
