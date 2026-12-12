// The home-screen artwork: a floating isometric building-site board drawn as SVG, with
// textured tiles, tokens, a few pieces, callouts and the geese. Pure decoration; no game state.
const NS = "http://www.w3.org/2000/svg";
const S = 58; // hex radius
const SQUASH = 0.58; // isometric foreshortening
const THICK = 15;
const SQ3 = Math.sqrt(3);
// colours match the game's resource inks, brightened for the light stage
const INK = {
    BRICK: { top: "#d4552f", side: "#8f2f16", dark: "#6e220f", name: "Concrete" },
    ENERGY: { top: "#8fbf3a", side: "#5a8421", dark: "#3f6015", name: "Steel" },
    GLASS: { top: "#76b4e6", side: "#3f7fb4", dark: "#2c5f8b", name: "Glass" },
    HEAT: { top: "#ff8a2b", side: "#c2570c", dark: "#8f3f08", name: "Timber" },
    WIFI: { top: "#8b6ce8", side: "#5a3fb8", dark: "#412c8c", name: "Power" },
    PARK: { top: "#4f9a62", side: "#2f6a40", dark: "#214b2d", name: "Plaza" },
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
    for (const [k, v] of Object.entries(attrs))
        n.setAttribute(k, v);
    n.append(...kids);
    return n;
};
const hex = (cx, cy, r = S) => [30, 90, 150, 210, 270, 330].map((a) => {
    const t = (a * Math.PI) / 180;
    return [cx + r * Math.cos(t), cy + r * Math.sin(t) * SQUASH];
});
const pts = (list) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
function patterns() {
    const defs = el("defs");
    const pat = (id, w, h, kids, transform = `scale(1 ${SQUASH})`) => defs.append(el("pattern", { id, width: w, height: h, patternUnits: "userSpaceOnUse", patternTransform: transform }, kids));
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
    const g = el("g", { class: "t", style: `--d:${delay}ms`, "data-kind": kind, "data-num": num, "data-cx": cx, "data-cy": cy });
    const inner = el("g", { class: "t-in" });
    inner.append(el("polygon", { points: pts([v150, v90, drop(v90), drop(v150)]), fill: ink.side, stroke: "#17120b", "stroke-width": 2.4, "stroke-linejoin": "round" }), el("polygon", { points: pts([v90, v30, drop(v30), drop(v90)]), fill: ink.dark, stroke: "#17120b", "stroke-width": 2.4, "stroke-linejoin": "round" }), el("polygon", { points: pts(top), fill: ink.top, stroke: "#17120b", "stroke-width": 2.4, "stroke-linejoin": "round" }), el("polygon", { points: pts(top), fill: `url(#p-${kind})` }), el("polygon", { points: pts(hex(cx, cy, S * 0.9)), fill: "none", stroke: "#fff", "stroke-opacity": 0.35, "stroke-width": 1.2 }));
    if (kind === "PARK") {
        inner.append(el("use", { href: "#icon-PARK", x: cx - 15, y: cy - 22, width: 30, height: 30, color: "#e8fbe9" }));
    }
    else {
        inner.append(el("use", { href: `#icon-${kind}`, x: cx - 10, y: cy - 20, width: 20, height: 20, color: "#fff", opacity: 0.95 }));
        const hot = num === 6 || num === 8;
        inner.append(el("circle", { cx, cy: cy + 10, r: 11.5, fill: "#fbf3e2" }), el("text", { x: cx, y: cy + 14, "text-anchor": "middle", "font-size": 12, "font-weight": 600, fill: hot ? "#c0392b" : "#1a150e", class: "mono" }, [String(num)]));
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
const road = (a, b, colour, dark) => el("g", { class: "piece" }, [
    el("line", { x1: a[0], y1: a[1] + 2, x2: b[0], y2: b[1] + 2, stroke: dark, "stroke-width": 7, "stroke-linecap": "round" }),
    el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: colour, "stroke-width": 5, "stroke-linecap": "round" }),
]);
export function buildBoard(host) {
    const svg = el("svg", { viewBox: "-24 -22 662 402", role: "img", "aria-label": "A floating building-site board with tiles, pieces and the Inspector", class: "art-board" });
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
    // the board sits on a thick isometric slab with a hard offset shadow
    const slab = (dx, dy, fill, extra = {}) => el("polygon", { points: pts([[-14 + dx, 172 + dy], [300 + dx, 6 + dy], [614 + dx, 172 + dy], [300 + dx, 338 + dy]]), fill, ...extra });
    const shadow = el("g", { class: "art-shadow" }, [
        slab(0, 22, "#a8791a", { stroke: "#17120b", "stroke-width": 3, "stroke-linejoin": "round" }),
        slab(0, 0, "#f6c82c", { stroke: "#17120b", "stroke-width": 3, "stroke-linejoin": "round" }),
        el("polygon", { points: pts([[16, 172], [300, 24], [584, 172], [300, 320]]), fill: "none", stroke: "#17120b", "stroke-width": 1.6, "stroke-dasharray": "2 7", "stroke-linecap": "round" }),
    ]);
    const board = el("g", { class: "board" });
    tiles.forEach((t, n) => board.append(tile(t.cx, t.cy, t.kind, t.num, 140 + n * 55)));
    // pieces on a few vertices near the middle
    const at = (r, i, k) => {
        const t = tiles.find((q) => q.r === r && q.i === i);
        const v = hex(t.cx, t.cy)[k];
        return [v[0], v[1] - 0];
    };
    const pieces = el("g", { class: "pieces" });
    const blue = ["#ff6b9d", "#b3315f"], red = ["#3b9be6", "#1f5e96"], white = ["#7a4fe0", "#47298f"], orange = ["#ff9d4d", "#b35a14"];
    pieces.append(road(at(2, 1, 4), at(2, 1, 5), ...blue), road(at(2, 3, 2), at(2, 3, 3), ...red), road(at(1, 1, 0), at(1, 1, 1), ...white), road(at(3, 1, 5), at(3, 1, 0), ...orange), house(...at(2, 1, 4), ...blue), house(...at(2, 3, 2), ...red), house(...at(1, 1, 1), ...white), house(...at(3, 1, 0), ...orange));
    // geese token on one tile
    const gt = tiles.find((q) => q.r === 1 && q.i === 2);
    const geese = el("g", { class: "geese" }, [
        el("g", { class: "goose", role: "button", tabindex: "0", "aria-label": "Send the Inspector to another tile", "data-cx": gt.cx + 14, "data-cy": gt.cy - 6 }, [
            el("circle", { cx: gt.cx + 14, cy: gt.cy - 6, r: 14, fill: "#17120b", stroke: "#fff", "stroke-width": 2 }),
            el("use", { href: "#icon-GEESE", x: gt.cx + 4, y: gt.cy - 16, width: 20, height: 20, color: "#fff" }),
        ]),
    ]);
    // the sea around the island, with harbour buoys
    const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    const seaPts = [[-96, 172], [300, -37], [696, 172], [300, 381]]; // the slab scaled about its centre, so the border is even
    const sea = el("g", { class: "art-sea" }, [
        el("polygon", { points: pts(seaPts), fill: "#7ec8e8", stroke: "#17120b", "stroke-width": 3, "stroke-linejoin": "round" }),
        el("polygon", { points: pts(seaPts.map(([x, y]) => [300 + (x - 300) * 0.93, 172 + (y - 172) * 0.93])), fill: "none", stroke: "#fff", "stroke-opacity": 0.6, "stroke-width": 2, "stroke-dasharray": "3 9", "stroke-linecap": "round" }),
    ]);
    const slabPts = [[-14, 172], [300, 6], [614, 172], [300, 338]];
    const buoys = el("g", { class: "art-buoys" });
    [[0, 1, 0.3, "3:1"], [0, 1, 0.72, "2:1"], [1, 2, 0.28, "2:1"], [1, 2, 0.7, "3:1"], [2, 3, 0.5, "3:1"], [3, 0, 0.5, "2:1"]].forEach(([i, j, t, txt]) => {
        const [x, y] = lerp(lerp(slabPts[i], slabPts[j], t), lerp(seaPts[i], seaPts[j], t), 0.55);
        buoys.append(el("circle", { cx: x, cy: y, r: 17, fill: "#fff4d6", stroke: "#17120b", "stroke-width": 3 }), Object.assign(el("text", { x, y: y + 4.5, "text-anchor": "middle", "font-weight": 800, "font-size": 12, fill: "#17120b", "font-family": "system-ui,sans-serif" }), { textContent: txt }));
    });
    // the tile the Inspector stands on is shut: it greys out
    board.querySelector(`.t[data-cx="${gt.cx}"][data-cy="${gt.cy}"]`)?.classList.add("shut");
    svg.append(shadow, board, pieces, geese);
    host.replaceChildren(svg);
}
// ---- backdrop: scattered Memphis shapes in three parallax layers, riso-style dot and stripe fills ----
const INKC = "#17120b";
export function buildBackdrop(host) {
    const svg = el("svg", { viewBox: "0 0 1600 900", preserveAspectRatio: "xMidYMid slice", class: "backdrop", "aria-hidden": "true" });
    const defs = el("defs");
    const dots = (id, color, gap = 10, r = 2.2) => defs.append(el("pattern", { id, width: gap, height: gap, patternUnits: "userSpaceOnUse" }, [el("circle", { cx: gap / 2, cy: gap / 2, r, fill: color })]));
    dots("d-violet", "#6a45d6");
    dots("d-pink", "#e5367f");
    dots("d-ink", INKC, 8, 1.6);
    defs.append(el("pattern", { id: "s-blue", width: 22, height: 22, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, [el("rect", { width: 11, height: 22, fill: "#3b82d6" })]), el("pattern", { id: "s-mint", width: 18, height: 18, patternUnits: "userSpaceOnUse", patternTransform: "rotate(-30)" }, [el("rect", { width: 9, height: 18, fill: "#18b59a" })]));
    svg.append(defs);
    const layer = (k) => { const g = el("g", { class: "px", style: "--k:" + k }); svg.append(g); return g; };
    const outline = { stroke: INKC, "stroke-width": 4, "stroke-linejoin": "round", "stroke-linecap": "round" };
    let bobN = 0;
    const solid = (g, tag, attrs, fill, shadow = 10) => {
        const grp = el("g", { class: "bob", style: "--i:" + bobN++ });
        if (shadow)
            grp.append(el(tag, { ...attrs, fill: INKC, transform: "translate(" + shadow + " " + shadow + ")" + (attrs.transform ? " " + attrs.transform : "") }));
        grp.append(el(tag, { ...attrs, fill, ...outline }));
        g.append(grp);
        return grp;
    };
    const far = layer(-10), mid = layer(18), near = layer(34);
    // far: big flat shapes
    solid(far, "polygon", { points: "70,70 430,120 150,420" }, "#cdbbff", 12).append(el("polygon", { points: "70,70 430,120 150,420", fill: "url(#d-violet)" }));
    solid(far, "rect", { x: 1180, y: 60, width: 330, height: 200, transform: "rotate(-11 1345 160)" }, "#bfe0ff", 12).append(el("rect", { x: 1180, y: 60, width: 330, height: 200, fill: "url(#s-blue)", transform: "rotate(-11 1345 160)", opacity: 0.85 }));
    solid(far, "path", { d: "M40 900 L40 700 A130 130 0 0 1 300 700 L300 900 Z" }, "#ff9d4d", 12).append(el("path", { d: "M92 900 L92 705 A78 78 0 0 1 248 705 L248 900", fill: "none", stroke: INKC, "stroke-width": 3 }));
    solid(far, "rect", { x: 1380, y: 600, width: 170, height: 170, transform: "rotate(14 1465 685)" }, "#ff6b9d", 12).append(el("rect", { x: 1380, y: 600, width: 170, height: 170, fill: "url(#d-ink)", transform: "rotate(14 1465 685)", opacity: 0.35 }));
    // mid: lines and bands
    mid.append(el("path", { d: "M340 850 q30 -50 60 0 t60 0 t60 0 t60 0 t60 0", fill: "none", stroke: INKC, "stroke-width": 16, "stroke-linecap": "round" }), el("path", { d: "M340 850 q30 -50 60 0 t60 0 t60 0 t60 0 t60 0", fill: "none", stroke: "#ff3d8b", "stroke-width": 9, "stroke-linecap": "round" }), el("path", { d: "M1000 150 l32 -40 l32 40 l32 -40 l32 40 l32 -40 l32 40", fill: "none", stroke: INKC, "stroke-width": 16, "stroke-linejoin": "round", "stroke-linecap": "round" }), el("path", { d: "M1000 150 l32 -40 l32 40 l32 -40 l32 40 l32 -40 l32 40", fill: "none", stroke: "#18c9a8", "stroke-width": 9, "stroke-linejoin": "round", "stroke-linecap": "round" }));
    solid(mid, "polygon", { points: "560,780 640,780 600,712" }, "#ffd23f", 6);
    solid(mid, "polygon", { points: "1030,110 1062,142 1030,174 998,142" }, "#18c9a8", 6);
    solid(mid, "rect", { x: 780, y: 36, width: 58, height: 22, transform: "rotate(-8 809 47)" }, "#ff6b9d", 5);
    const plus = (x, y, c, sz = 20) => solid(mid, "path", { d: "M" + (x - sz / 3) + " " + (y - sz) + " h" + (sz * 2 / 3) + " v" + (sz * 2 / 3) + " h" + (sz * 2 / 3) + " v" + (sz * 2 / 3) + " h-" + (sz * 2 / 3) + " v" + (sz * 2 / 3) + " h-" + (sz * 2 / 3) + " v-" + (sz * 2 / 3) + " h-" + (sz * 2 / 3) + " v-" + (sz * 2 / 3) + " h" + (sz * 2 / 3) + " z", transform: "translate(" + 0 + " " + 0 + ")" }, c, 4);
    plus(440, 640, "#ffd23f");
    plus(1160, 760, "#bfe0ff", 22);
    plus(260, 300, "#ffffff", 16);
    // near: sparkles and confetti that twinkle
    const spark = (x, y, sz, fill, d) => {
        const p = "M" + x + " " + (y - sz) + " Q" + x + " " + y + " " + (x + sz) + " " + y + " Q" + x + " " + y + " " + x + " " + (y + sz) + " Q" + x + " " + y + " " + (x - sz) + " " + y + " Q" + x + " " + y + " " + x + " " + (y - sz) + " Z";
        const g = el("g", { class: "twinkle", style: "--d:" + d + "s; transform-origin:" + x + "px " + y + "px" });
        g.append(el("path", { d: p, fill, ...outline, "stroke-width": 3 }));
        near.append(g);
    };
    spark(520, 190, 34, "#ffd23f", 0);
    spark(1100, 650, 28, "#ffffff", 0.8);
    spark(1480, 300, 24, "#ff6b9d", 1.4);
    spark(330, 760, 26, "#bfe0ff", 2.1);
    spark(900, 820, 18, "#ffd23f", 0.4);
    [[640, 110, "#ff3d8b"], [1330, 520, "#ffd23f"], [210, 450, "#18c9a8"], [980, 60, "#ffffff"], [1500, 800, "#3b82d6"], [720, 850, "#ff9d4d"]].forEach(([x, y, c]) => near.append(el("rect", { x, y, width: 14, height: 14, fill: c, stroke: INKC, "stroke-width": 3, transform: "rotate(" + ((x * 7) % 60) + " " + x + " " + y + ")" })));
    // fillers for the blank corners
    const rainbow = el("g", { class: "bob", style: "--i:9" });
    ["#ff3d8b", "#ffd23f", "#18c9a8", "#3b82d6"].forEach((c, i) => {
        const r = 190 - i * 34, cx = 1470, cy = 900;
        const d = "M" + (cx - r) + " " + cy + " A" + r + " " + r + " 0 0 1 " + (cx + r) + " " + cy;
        rainbow.append(el("path", { d, fill: "none", stroke: INKC, "stroke-width": 32, "stroke-linecap": "butt" }), el("path", { d, fill: "none", stroke: c, "stroke-width": 24 }));
    });
    mid.append(rainbow);
    for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++)
            near.append(el("circle", { cx: 70 + x * 26, cy: 500 + y * 26, r: 5, fill: (x + y) % 2 ? "#ff3d8b" : INKC }));
    solid(mid, "rect", { x: 1240, y: 420, width: 54, height: 54, transform: "rotate(20 1267 447)" }, "#18c9a8", 6);
    // more fillers for the sides and bottom: a donut, a half sun, a zig-zag, a checker block, triangles and dots
    const donut = el("g", { class: "bob", style: "--i:11" });
    donut.append(el("circle", { cx: 150, cy: 600, r: 82, fill: INKC, transform: "translate(10 10)" }), el("circle", { cx: 150, cy: 600, r: 82, fill: "#18c9a8", ...outline }), el("circle", { cx: 150, cy: 600, r: 30, fill: "#f4ead5", ...outline }));
    far.append(donut);
    const sun = el("g", { class: "bob", style: "--i:12" });
    sun.append(el("path", { d: "M1280 470 A110 110 0 0 1 1500 470 Z", fill: INKC, transform: "translate(10 10)" }), el("path", { d: "M1280 470 A110 110 0 0 1 1500 470 Z", fill: "#ffd23f", ...outline }), el("path", { d: "M1320 470 A70 70 0 0 1 1460 470", fill: "none", stroke: INKC, "stroke-width": 4 }));
    far.append(sun);
    mid.append(el("path", { d: "M80 140 l36 -44 l36 44 l36 -44 l36 44 l36 -44 l36 44", fill: "none", stroke: INKC, "stroke-width": 16, "stroke-linejoin": "round", "stroke-linecap": "round" }), el("path", { d: "M80 140 l36 -44 l36 44 l36 -44 l36 44 l36 -44 l36 44", fill: "none", stroke: "#ff6b9d", "stroke-width": 9, "stroke-linejoin": "round", "stroke-linecap": "round" }));
    const check = el("g", { class: "bob", style: "--i:13", transform: "rotate(-8 1420 150)" });
    check.append(el("rect", { x: 1360, y: 280, width: 120, height: 120, fill: INKC, transform: "translate(8 8)" }), el("rect", { x: 1360, y: 280, width: 120, height: 120, fill: "#fffaf0", ...outline }));
    for (let r = 0; r < 4; r++)
        for (let q = 0; q < 4; q++)
            if ((r + q) % 2 === 0)
                check.append(el("rect", { x: 1360 + q * 30, y: 280 + r * 30, width: 30, height: 30, fill: "#7a4fe0" }));
    check.append(el("rect", { x: 1360, y: 280, width: 120, height: 120, fill: "none", ...outline }));
    mid.append(check);
    solid(mid, "polygon", { points: "1090,840 1190,840 1140,752" }, "#3b9be6", 8);
    solid(mid, "polygon", { points: "170,860 250,860 210,790" }, "#ff6b9d", 6);
    solid(mid, "rect", { x: 20, y: 380, width: 70, height: 70, transform: "rotate(18 55 415)" }, "#ff9d4d", 7);
    for (let y = 0; y < 3; y++)
        for (let x = 0; x < 5; x++)
            near.append(el("circle", { cx: 1060 + x * 24, cy: 40 + y * 24, r: 5, fill: (x + y) % 2 ? "#7a4fe0" : INKC }));
    host.replaceChildren(svg);
}
