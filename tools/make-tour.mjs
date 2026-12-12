// Draws the pictures for the "How to play" guide as static, crisp SVG files in web/img/tour/.
// usage: node tools/make-tour.mjs        (no dependencies; the output is committed, so nothing needs building to play)
// Style: flat isometric models in three tones, thin dark outlines, square corners, no animation.
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../web/img/tour");
mkdirSync(out, { recursive: true });

const INK = "#17120b", PAPER = "#fffaf0", BG = "#f3eee3", YOU = "#ff6b9d", RED = "#3b9be6", VIO = "#7a4fe0", ORG = "#ff9d4d", GOLD = "#ffd23f", TEAL = "#18c9a8";
const RES = { BRICK: "#d4552f", ENERGY: "#8fbf3a", GLASS: "#5aa2dc", HEAT: "#f08a2b", WIFI: "#8b6ce8" };
const NAME = { BRICK: "Concrete", ENERGY: "Steel", GLASS: "Glass", HEAT: "Timber", WIFI: "Power" };
const FONT = "Switzer, system-ui, -apple-system, 'Segoe UI', sans-serif";

// ---------- colour helpers ----------
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex2 = (a) => "#" + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
const mix = (h, t, k) => hex2(rgb(h).map((v, i) => v + (rgb(t)[i] - v) * k));
const light = (h, k = 0.28) => mix(h, "#ffffff", k);
const dark = (h, k = 0.3) => mix(h, "#000000", k);

// ---------- svg helpers ----------
const f1 = (n) => Math.round(n * 10) / 10;
const pts = (a) => a.map(([x, y]) => `${f1(x)},${f1(y)}`).join(" ");
const poly = (a, fill, extra = "") => `<polygon points="${pts(a)}" fill="${fill}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" ${extra}/>`;
const text = (x, y, s, size = 14, fill = INK, weight = 700, anchor = "middle", extra = "") =>
  `<text x="${f1(x)}" y="${f1(y)}" text-anchor="${anchor}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" ${extra}>${s}</text>`;
const line = (x1, y1, x2, y2, w = 1.6, stroke = INK, extra = "") => `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" ${extra}/>`;
const rect = (x, y, w, h, fill, extra = "") => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="${fill}" stroke="${INK}" stroke-width="1.6" ${extra}/>`;
const circle = (x, y, r, fill, stroke = INK) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`;
const arrow = (x1, y1, x2, y2, c = INK) => {
  const a = Math.atan2(y2 - y1, x2 - x1), s = 8;
  const h = [[x2, y2], [x2 - s * Math.cos(a - 0.45), y2 - s * Math.sin(a - 0.45)], [x2 - s * Math.cos(a + 0.45), y2 - s * Math.sin(a + 0.45)]];
  return `${line(x1, y1, x2 - 3 * Math.cos(a), y2 - 3 * Math.sin(a), 2, c)}<polygon points="${pts(h)}" fill="${c}"/>`;
};
const tag = (x, y, s, fill = GOLD, size = 13) => {
  const w = s.length * size * 0.56 + 18;
  return `${rect(x - w / 2, y - size * 0.95, w, size * 1.9, fill)}${text(x, y + size * 0.36, s, size)}`;
};
const wrap = (body, w = 640, h = 400) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img">` +
  `<defs><pattern id="g" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="${INK}" stroke-opacity=".06"/></pattern></defs>` +
  `<rect width="${w}" height="${h}" fill="${BG}"/><rect width="${w}" height="${h}" fill="url(#g)"/>${body}</svg>\n`;

// ---------- material icons (paths from the game's own symbol sheet) ----------
const ICON = {
  BRICK: (c) => `<g fill="${c}"><rect x="3" y="16" width="18" height="5"/><rect x="5" y="10" width="16" height="5"/><rect x="3.5" y="4" width="14" height="5"/></g>`,
  ENERGY: (c) => `<g fill="${c}"><rect x="3" y="3.5" width="18" height="4"/><rect x="3" y="16.5" width="18" height="4"/><rect x="9.8" y="7" width="4.4" height="10"/></g>`,
  GLASS: (c) => `<circle cx="12" cy="12" r="9.5" fill="none" stroke="${c}" stroke-width="2"/><path d="M14.8 9.2c-.5-1.3-1.6-1.9-2.9-1.9-1.5 0-2.7.8-2.7 2.1 0 3.1 6 1.5 6 4.700 0 1.300-1.300 2.200-3 2.200-1.500 0-2.700-.7-3.100-2.100M12 5.2v2M12 16.8v2" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>`,
  HEAT: (c) => `<g fill="${c}"><rect x="2.5" y="5" width="19" height="4.5"/><rect x="2.5" y="10" width="19" height="4.5" opacity=".7"/><rect x="2.5" y="15" width="19" height="4.5"/></g>`,
  WIFI: (c) => `<path fill="${c}" d="M13.5 1.5 4.5 13.5h6l-1.5 9 10.5-13h-6.5z"/>`,
  GEESE: (c) => `<g fill="${c}"><path d="M4.5 17a7.5 7.5 0 0 1 15 0z"/><rect x="2" y="17" width="20" height="3.5"/><rect x="10.5" y="5" width="3" height="6" opacity=".55"/></g>`,
};
const icon = (k, x, y, s, c = PAPER) => `<g transform="translate(${f1(x - 12 * s)} ${f1(y - 12 * s)}) scale(${s})">${ICON[k](c)}</g>`;

// a material card: tinted face, big icon, count
const card = (x, y, k, n, w = 46, h = 62, rot = 0) =>
  `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot})">` +
  `<rect x="${-w / 2 + 3}" y="${-h / 2 + 3}" width="${w}" height="${h}" fill="${INK}" opacity=".18"/>` +
  rect(-w / 2, -h / 2, w, h, light(RES[k], 0.78)) +
  `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="9" fill="${RES[k]}" stroke="${INK}" stroke-width="1.6"/>` +
  icon(k, 0, -2, (w * 0.5) / 24, RES[k]) +
  (n === "" ? "" : text(0, h / 2 - 7, String(n), 14, INK, 800)) + `</g>`;
// a small chip: icon with a count, used for prices
const chip = (x, y, k, n) =>
  `<g transform="translate(${f1(x)} ${f1(y)})">${rect(-17, -13, 34, 26, light(RES[k], 0.72))}${icon(k, -6, 0, 0.62, dark(RES[k], 0.15))}${text(8, 5, String(n), 13, INK, 800)}</g>`;

// ---------- isometric models ----------
const A = 22; // half the width of one ground unit
const proj = (ox, oy) => (x, y, z = 0) => [ox + (x - y) * A, oy + (x + y) * A * 0.5 - z];
function box(P, x, y, w, d, h, c, z0 = 0, opts = {}) {
  const top = [P(x, y, z0 + h), P(x + w, y, z0 + h), P(x + w, y + d, z0 + h), P(x, y + d, z0 + h)];
  const left = [P(x, y + d, z0), P(x + w, y + d, z0), P(x + w, y + d, z0 + h), P(x, y + d, z0 + h)];
  const right = [P(x + w, y, z0), P(x + w, y + d, z0), P(x + w, y + d, z0 + h), P(x + w, y, z0 + h)];
  return poly(left, opts.left ?? c) + poly(right, opts.right ?? dark(c, 0.3)) + poly(top, opts.top ?? light(c, 0.3));
}
// window grid on the two visible faces of a box
function windows(P, x, y, w, d, h, z0, cols, rows, glass) {
  let s = "";
  const quad = (a, b, c, d2) => `<polygon points="${pts([a, b, c, d2])}" fill="${glass}" opacity=".92"/>`;
  const gap = 0.16;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const u0 = (k + gap) / cols, u1 = (k + 1 - gap) / cols, v0 = z0 + h * ((r + 0.22) / rows), v1 = z0 + h * ((r + 0.78) / rows);
    s += quad(P(x + u0 * w, y + d, v0), P(x + u1 * w, y + d, v0), P(x + u1 * w, y + d, v1), P(x + u0 * w, y + d, v1));
    s += `<g opacity=".8">${quad(P(x + w, y + u0 * d, v0), P(x + w, y + u1 * d, v0), P(x + w, y + u1 * d, v1), P(x + w, y + u0 * d, v1)).replace(glass, dark(glass, 0.12))}</g>`;
  }
  return s;
}
const GLASSY = "#bfe3f7";
function cabin(P, x, y, c) {
  const w = 1.6, d = 1.4, h = 17, r = 13;
  const body = box(P, x, y, w, d, h, PAPER, 0, { left: "#f1e9d8", right: "#cfc6b0", top: "#fffaf0" });
  const roofFront = [P(x - 0.12, y + d + 0.12, h), P(x + w + 0.12, y + d + 0.12, h), P(x + w + 0.12, y + d / 2, h + r), P(x - 0.12, y + d / 2, h + r)];
  const gable = [P(x + w, y, h), P(x + w, y + d, h), P(x + w, y + d / 2, h + r)];
  const door = [P(x + 0.5, y + d, 0), P(x + 0.95, y + d, 0), P(x + 0.95, y + d, 11), P(x + 0.5, y + d, 11)];
  const win = [P(x + 1.15, y + d, 6), P(x + 1.45, y + d, 6), P(x + 1.45, y + d, 12), P(x + 1.15, y + d, 12)];
  return body + poly(gable, dark(c, 0.35)) + poly(roofFront, c) + `<polygon points="${pts(door)}" fill="${dark(c, 0.25)}"/><polygon points="${pts(win)}" fill="${GLASSY}"/>`;
}
function block(P, x, y, c) {
  const w = 1.9, d = 1.9, h = 36;
  return box(P, x, y, w, d, h, c, 0, { left: c, right: dark(c, 0.3), top: light(c, 0.32) }) + windows(P, x, y, w, d, h, 0, 3, 3, GLASSY) +
    box(P, x + 0.6, y + 0.6, 0.7, 0.7, 7, dark(c, 0.1), h, { top: light(c, 0.2) });
}
function tower(P, x, y, c) {
  const w = 1.5, d = 1.5, h1 = 46, h2 = 36;
  return box(P, x, y, w, d, h1, "#4a5568", 0, { left: "#56637a", right: "#3a4457", top: "#7c8aa3" }) + windows(P, x, y, w, d, h1, 0, 3, 4, "#a9d2ec") +
    box(P, x + 0.2, y + 0.2, w - 0.4, d - 0.4, h2, "#56637a", h1, { left: "#6a7891", right: "#465268", top: "#9aa8c0" }) + windows(P, x + 0.2, y + 0.2, w - 0.4, d - 0.4, h2, h1, 2, 3, "#c9e6f7") +
    box(P, x + 0.15, y + 0.15, w - 0.3, d - 0.3, 5, c, h1 + h2, { top: light(c, 0.3) }) + line(...P(x + w / 2, y + d / 2, h1 + h2 + 5), ...P(x + w / 2, y + d / 2, h1 + h2 + 24), 2) +
    `<polygon points="${pts([P(x + w / 2, y + d / 2, h1 + h2 + 24), P(x + w / 2, y + d / 2, h1 + h2 + 16), P(x + w / 2 + 0.6, y + d / 2 - 0.6, h1 + h2 + 20)])}" fill="${c}" stroke="${INK}" stroke-width="1.2"/>`;
}
const pad = (P, x, y, w, d) => box(P, x, y, w, d, 5, "#e2dccb", 0, { left: "#d8d1bd", right: "#bfb8a2", top: "#efe9d9" });

// a hex tile prism (pointy top, flattened like the board)
const SQ = 0.62, TH = 10;
const hv = (cx, cy, r) => [0, 1, 2, 3, 4, 5].map((i) => { const a = Math.PI / 6 + (Math.PI / 3) * i; return [cx + r * Math.cos(a), cy + r * Math.sin(a) * SQ]; });
function tile(cx, cy, r, res, n, o = {}) {
  const v = hv(cx, cy, r), base = o.grey ? "#aaa79e" : RES[res] ?? "#4f9a62";
  const side = (i) => poly([v[i], v[i + 1], [v[i + 1][0], v[i + 1][1] + TH], [v[i][0], v[i][1] + TH]], dark(base, i === 0 ? 0.42 : 0.28));
  let s = side(0) + side(1) + poly(v, base) +
    `<polygon points="${pts(hv(cx, cy, r * 0.84))}" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.2"/>`;
  if (res) s += icon(res, cx, cy - r * 0.27, (r * 0.3) / 12, o.grey ? "#e9e6dc" : PAPER);
  if (n) {
    s += circle(cx, cy + r * 0.2, 11.5, PAPER) + text(cx, cy + r * 0.2 + 4.5, String(n), 13, n === 6 || n === 8 ? "#c0392b" : INK, 800);
    const dots = 6 - Math.abs(7 - n);
    for (let i = 0; i < dots; i++) s += `<circle cx="${f1(cx + (i - (dots - 1) / 2) * 3.4)}" cy="${f1(cy + r * 0.2 + 8.2)}" r="0.9" fill="${n === 6 || n === 8 ? "#c0392b" : INK}"/>`;
  }
  return s;
}
const house = (x, y, c, s = 1) => `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s})"><ellipse cx="0" cy="3" rx="11" ry="4" fill="${INK}" opacity=".18"/><polygon points="-8,0 -8,-8 0,-16 8,-8 8,0" fill="${c}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/><rect x="-2.2" y="-6" width="4.4" height="6" fill="${INK}" opacity=".35"/></g>`;
const roadSeg = (x1, y1, x2, y2, c, w = 9) => line(x1, y1, x2, y2, w + 3.4, INK) + line(x1, y1, x2, y2, w, c);
const dice = (x, y, n, rot = 0, s = 1) => {
  const P = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }[n];
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})"><rect x="-23" y="-20" width="46" height="46" fill="${INK}" opacity=".16"/>${rect(-26, -26, 52, 52, PAPER)}${P.map(([a, b]) => circle(a * 13, b * 13, 4.4, INK, "none")).join("")}</g>`;
};
const inspector = (x, y, r = 15) => circle(x, y, r, INK) + icon("GEESE", x, y, (r * 1.45) / 24, PAPER);
const glow = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${GOLD}" opacity=".35"/><circle cx="${x}" cy="${y}" r="${r * 0.7}" fill="${GOLD}" opacity=".35"/>`;
const ring = (x, y) => `<circle cx="${x}" cy="${y}" r="7.5" fill="${PAPER}" stroke="${YOU}" stroke-width="2.4" stroke-dasharray="3 2.4"/>`;
const caption = (s, y = 372) => text(320, y, s, 15, INK, 700, "middle", 'letter-spacing=".02em"');

const scaled = (x, y, s, body) => `<g transform="translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})">${body}</g>`;
const files = {};

// 1. the goal ----------------------------------------------------------------
{
  let s = "";
  [[130, "Cabin", "1 point", cabin, -0.8, -0.7], [320, "Block", "2 points", block, -0.95, -0.95], [510, "Tower", "3 points", tower, -0.75, -0.75]].forEach(([cx, nm, pt, fn, ox, oy]) => {
    const P = proj(cx, 214);
    s += scaled(cx, 214, 1.2, pad(P, -1.8, -1.8, 3.6, 3.6) + fn(P, ox, oy, YOU));
    s += text(cx, 306, nm, 18, INK, 800) + text(cx, 327, pt, 14, "#5a5346", 600);
  });
  s += arrow(218, 206, 250, 206) + arrow(408, 206, 440, 206);
  s += tag(320, 40, "FIRST FIRM TO 10 POINTS WINS", GOLD, 13);
  s += rect(70, 352, 500, 10, GOLD);
  for (let i = 0; i <= 10; i++) s += line(70 + i * 50, 348, 70 + i * 50, 366, i === 10 ? 2.4 : 1.2, INK) + text(70 + i * 50, 384, String(i), 12, INK, 800);
  files["1-goal"] = wrap(s);
}

// 2. your turn ------------------------------------------------------------------
{
  let s = "";
  const steps = [["1", "Roll", "Every tile with that number pays out", GOLD], ["2", "Build and trade", "Spend cards, swap with firms or the bank", TEAL], ["3", "End turn", "The other firms take theirs", YOU]];
  steps.forEach(([n, t, sub, c], i) => {
    const x = 28 + i * 204;
    s += `<rect x="${x + 5}" y="105" width="184" height="210" fill="${INK}" opacity=".16"/>` + rect(x, 100, 184, 210, PAPER) + `<rect x="${x}" y="100" width="184" height="46" fill="${c}" stroke="${INK}" stroke-width="1.6"/>`;
    s += text(x + 16, 131, n, 24, INK, 800, "start") + text(x + 44, 131, t, 17, INK, 800, "start");
    s += wrapText(x + 92, 262, sub, 20, 13);
  });
  // icons
  s += dice(78, 190, 5, -8, 0.7) + dice(126, 205, 3, 10, 0.7);
  const P = proj(327, 200);
  s += pad(P, -1.6, -1.2, 3.2, 2.4) + block(P, -0.95, -0.95, YOU);
  s += `<g transform="translate(520 196)">${circle(0, 0, 34, PAPER)}<path d="M-14 0 l10 11 l19 -22" stroke="${INK}" stroke-width="6" fill="none" stroke-linecap="square"/></g>`;
  s += caption("Roll first. After that, do as much as you can afford.");
  files["2-turn"] = wrap(s);
}
function wrapText(x, y, str, lineH = 18, size = 13, fill = "#3a3328", max = 21) {
  const words = str.split(" "), lines = [];
  let cur = "";
  for (const w of words) { if ((cur + " " + w).trim().length > max) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim(); }
  lines.push(cur);
  return lines.map((l, i) => text(x, y + i * lineH, l, size, fill, 600)).join("");
}

// 3. setup ---------------------------------------------------------------------
{
  let s = "";
  const r = 60, dx = Math.sqrt(3) * r, dy = 1.5 * r * SQ, cx = 320, cy = 190;
  const T = [[0, 0, "WIFI", 5], [1, 0, "BRICK", 9], [-1, 0, "GLASS", 6], [0.5, -1, "ENERGY", 8], [-0.5, -1, "HEAT", 4], [0.5, 1, "GLASS", 10], [-0.5, 1, "ENERGY", 3]];
  T.sort((a, b) => a[1] - b[1]);
  for (const [i, j, k, n] of T) s += tile(cx + i * dx, cy + j * dy, r, k, n);
  const c0 = hv(cx, cy, r);
  // cabin A at the right-upper corner of the centre tile, road to the top
  s += roadSeg(c0[5][0], c0[5][1], c0[4][0], c0[4][1], YOU) + house(c0[5][0], c0[5][1], YOU, 1.25);
  // cabin B at the lower-left corner with its starting cards
  const b = c0[2];
  s += house(b[0], b[1], YOU, 1.25) + roadSeg(b[0], b[1], c0[3][0], c0[3][1], YOU);
  [c0[0], c0[1], hv(cx + dx, cy, r)[4], hv(cx - dx, cy, r)[5], hv(cx, cy - dy * 2, r)[1]].forEach(([x, y]) => (s += ring(x, y)));
  s += `<g>${card(90, 290, "GLASS", 1, 40, 54, -8)}${card(132, 296, "WIFI", 1, 40, 54, 2)}${card(174, 290, "ENERGY", 1, 40, 54, 9)}</g>` + arrow(168, 262, b[0] - 14, b[1] + 12, "#5a5346");
  s += tag(520, 318, "glowing dots = legal spots", PAPER, 11);
  s += caption("Place two cabins, each with a road. The second one pays out straight away.");
  files["3-setup"] = wrap(s);
}

// 4. roll and collect --------------------------------------------------------------
{
  let s = "";
  s += dice(100, 140, 5, -10) + dice(178, 160, 3, 8) + text(139, 236, "= 8", 38, INK, 800);
  s += arrow(220, 150, 292, 150);
  const r = 62, dx = Math.sqrt(3) * r;
  s += glow(370, 148, 78);
  s += tile(370 - dx / 2, 205, r, "ENERGY", 4) + tile(370 + dx / 2, 205, r, "GLASS", 11) + tile(370, 148, r, "BRICK", 8);
  const v = hv(370, 148, r);
  s += house(v[1][0], v[1][1], YOU, 1.3) + house(v[3][0], v[3][1], RED, 1.3);
  s += `${card(380, 330, "BRICK", "", 46, 62, -6)}${card(440, 332, "BRICK", "", 46, 62, 4)}` + tag(520, 300, "+1 for you", GOLD, 13);
  s += text(160, 300, "A Cabin pays 1 card.", 14, "#3a3328", 600) + text(160, 322, "A Block pays 2, a Tower 3.", 14, "#3a3328", 600);
  s += caption("6 and 8 come up the most. The dots show how often.", 384);
  files["4-roll"] = wrap(s);
}

// 5. build ---------------------------------------------------------------------------
{
  let s = "";
  const cols = [
    { x: 110, name: "Road", model: (P) => `<g>${line(...P(-1.4, 0.4, 3), ...P(1.4, -0.4, 3), 17, INK)}${line(...P(-1.4, 0.4, 3), ...P(1.4, -0.4, 3), 12, "#6b6f78")}${line(...P(-1.4, 0.4, 3), ...P(1.4, -0.4, 3), 2, "#fff", 'stroke-dasharray="7 7"')}</g>`, rows: [[null, [["HEAT", 1], ["WIFI", 1]]]] },
    { x: 320, name: "Cabin", model: (P) => cabin(P, -0.8, -0.7, YOU), rows: [[null, [["BRICK", 1], ["ENERGY", 1], ["GLASS", 1], ["WIFI", 1]]]] },
    { x: 530, name: "Upgrade", model: (P) => block(P, -2.2, -0.3, YOU) + tower(P, 0.55, -0.3, YOU), rows: [["cabin to block", [["GLASS", 2], ["HEAT", 3]]], ["block to tower", [["BRICK", 3], ["ENERGY", 2], ["GLASS", 2], ["HEAT", 2], ["WIFI", 1]]]] },
  ];
  cols.forEach((c) => {
    const P = proj(c.x, 150);
    s += `<rect x="${c.x - 92}" y="34" width="184" height="296" fill="${INK}" opacity=".12" transform="translate(5 5)"/>` + rect(c.x - 92, 34, 184, 296, PAPER);
    s += pad(P, -2.3, -1.5, 4.6, 3.0) + c.model(P) + text(c.x, 214, c.name, 18, INK, 800);
    let y = c.rows.length === 1 ? 260 : 238;
    c.rows.forEach(([lab, list]) => {
      if (lab) { s += text(c.x, y, lab, 11.5, "#5a5346", 700); y += 18; }
      const n = list.length, w = 35;
      list.forEach(([k, q], i) => (s += chip(c.x + (i - (n - 1) / 2) * w, y, k, q)));
      y += c.rows.length === 1 ? 40 : 30;
    });
  });
  s += caption("Pick a button, then click a glowing spot on the board.", 378);
  files["5-build"] = wrap(s);
}

// 6. the 7 ---------------------------------------------------------------------------
{
  let s = "";
  s += dice(80, 92, 4, -8, 0.7) + dice(132, 104, 3, 9, 0.7) + text(106, 160, "= 7", 28, INK, 800);
  s += tag(106, 188, "nobody is paid", PAPER, 11);
  const r = 74, cx = 330, cy = 172;
  s += tile(cx, cy, r, "BRICK", 8, { grey: true }) + inspector(cx + 28, cy - 12, 18);
  const v = hv(cx, cy, r);
  s += house(v[2][0], v[2][1], RED, 1.3) + arrow(v[2][0] - 8, v[2][1] + 10, 235, 262, "#5a5346");
  s += `${card(210, 290, "GLASS", "", 40, 54, -8)}` + tag(212, 336, "steal 1 card", GOLD, 12);
  s += tag(330, 288, "the tile stops paying", PAPER, 11) ;
  // halving
  s += `<g>${[0, 1, 2, 3, 4].map((i) => card(498 + i * 9, 130 - i * 3, i % 2 ? "ENERGY" : "BRICK", "", 40, 54, i * 2 - 4)).join("")}</g>`;
  s += text(520, 188, "10+ cards", 15, INK, 800) + arrow(520, 202, 520, 232) + `<g>${[0, 1].map((i) => card(504 + i * 14, 275 - i * 3, i % 2 ? "ENERGY" : "BRICK", "", 40, 54, i * 4 - 2)).join("")}</g>` + text(520, 322, "drop half", 15, INK, 800);
  s += caption("The roller moves the Inspector and steals a card from a firm next to the tile.", 378);
  files["6-seven"] = wrap(s);
}

// 7. trading ------------------------------------------------------------------------------
{
  let s = "";
  const hand = (x, label, c, list) => {
    let g = `<rect x="${x - 120 + 5}" y="55" width="240" height="150" fill="${INK}" opacity=".14"/>` + rect(x - 120, 50, 240, 150, PAPER) + `<rect x="${x - 120}" y="50" width="240" height="30" fill="${c}" stroke="${INK}" stroke-width="1.6"/>` + text(x - 106, 71, label, 14, INK, 800, "start");
    list.forEach(([k, n], i) => (g += card(x - 80 + i * 54, 136, k, n, 44, 64)));
    return g;
  };
  s += hand(150, "You", YOU, [["BRICK", 2], ["GLASS", 1], ["HEAT", 3]]) + hand(490, "Crimson", RED, [["ENERGY", 2], ["WIFI", 1], ["GLASS", 1]]);
  s += card(268, 112, "HEAT", "", 40, 56, -6) + arrow(294, 112, 392, 112) + card(372, 176, "ENERGY", "", 40, 56, 6) + arrow(346, 176, 248, 176);
  s += text(320, 234, "1 card for 1 card. They can say no.", 14, "#3a3328", 600);
  [[116, "4:1", "Bank", ""], [320, "3:1", "Harbour", "any material"], [524, "2:1", "Harbour", "one material"]].forEach(([x, r, t, sub]) => {
    s += circle(x - 62, 305, 27, "#fff4d6") + text(x - 62, 311, r, 17, INK, 800) + text(x - 26, 300, t, 14, INK, 800, "start") + (sub ? text(x - 26, 318, sub, 12, "#5a5346", 600, "start") : text(x - 26, 318, "any material", 12, "#5a5346", 600, "start"));
  });
  s += caption("Build a cabin next to a harbour to improve your bank rate.", 378);
  files["7-trade"] = wrap(s);
}

// 8. blueprints ------------------------------------------------------------------------------
{
  let s = "";
  const defs = [
    ["Inspector", TEAL, (x, y) => inspector(x, y, 16)],
    ["Fast-track", GOLD, (x, y) => `<path d="M${x - 14} ${y - 12} l12 12 l-12 12 M${x} ${y - 12} l12 12 l-12 12" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="square"/>`],
    ["Stockpile", YOU, (x, y) => icon("BRICK", x, y, 1.5, INK)],
    ["Corner", VIO, (x, y) => `<path d="M${x - 14} ${y + 14} V${y - 14} H${x + 14}" stroke="${INK}" stroke-width="6" fill="none"/><circle cx="${x + 8}" cy="${y + 8}" r="4" fill="${INK}"/>`],
    ["Landmark", ORG, (x, y) => `<path d="M${x - 10} ${y + 16} V${y - 16} L${x + 14} ${y - 8} L${x - 10} ${y}" fill="${INK}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`],
  ];
  const sub = ["move it, steal a card", "2 roads for free", "any 2 cards", "all of one material", "1 hidden point"];
  defs.forEach(([name, c, ic], i) => {
    const x = 90 + i * 115, y = 190 + Math.abs(i - 2) * 8, rot = (i - 2) * 6;
    s += `<g transform="translate(${x} ${y}) rotate(${rot})"><rect x="-47" y="-77" width="100" height="148" fill="${INK}" opacity=".16"/>${rect(-52, -82, 100, 148, PAPER)}<rect x="-52" y="-82" width="100" height="64" fill="${c}" stroke="${INK}" stroke-width="1.6"/>${ic(-2, -50)}${text(-2, 10, name, 14, INK, 800)}${wrapText(-2, 34, sub[i], 15, 11, "#3a3328", 15)}</g>`;
  });
  s += chip(250, 350, "ENERGY", 1) + chip(290, 350, "GLASS", 1) + chip(330, 350, "HEAT", 1) + text(354, 355, "buys a blueprint", 14, INK, 800, "start");
  s += text(320, 386, "One per turn, and not on the turn you bought it.", 13, "#5a5346", 600);
  files["8-blueprints"] = wrap(s);
}

// 9. bonuses ----------------------------------------------------------------------------------
{
  let s = "";
  const pts5 = [[44, 200], [96, 168], [148, 202], [200, 166], [252, 198], [304, 164]];
  for (let i = 0; i < 5; i++) s += roadSeg(...pts5[i], ...pts5[i + 1], YOU, 9);
  pts5.forEach(([x, y], i) => i % 2 === 0 || true ? (s += circle(x, y, 5.5, PAPER)) : "");
  [1, 2, 3, 4, 5].forEach((n, i) => (s += text((pts5[i][0] + pts5[i + 1][0]) / 2, (pts5[i][1] + pts5[i + 1][1]) / 2 - 16, String(n), 12, INK, 800)));
  s += tag(174, 250, "LONGEST ROAD +2", GOLD, 14) + text(174, 280, "5 or more roads in a row.", 13, "#3a3328", 600) + text(174, 298, "A rival's building cuts it.", 13, "#3a3328", 600);
  s += line(328, 90, 328, 330, 1.6, "#cfc6b0", 'stroke-dasharray="4 5"');
  [0, 1, 2].forEach((i) => (s += inspector(412 + i * 62, 182, 22)));
  s += tag(474, 250, "LARGEST CREW +2", TEAL, 14) + text(474, 280, "Play 3 or more Inspectors,", 13, "#3a3328", 600) + text(474, 298, "more than anyone else.", 13, "#3a3328", 600);
  s += caption("Beat the record and the bonus moves to you.", 366);
  files["9-bonus"] = wrap(s);
}

for (const [name, svg] of Object.entries(files)) writeFileSync(path.join(out, `${name}.svg`), svg);
console.log(`wrote ${Object.keys(files).length} pictures to ${out}`);
