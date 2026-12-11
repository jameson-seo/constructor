// The illustrated "How to play": a short slideshow of animated pictures. Every slide is
// rebuilt when it is shown, so its CSS animation starts from the beginning each time.
// Text only comes from this file; nothing from the server is inserted.
const C = { brick: "#d4552f", energy: "#8fbf3a", glass: "#76b4e6", heat: "#ff8a2b", wifi: "#8b6ce8", park: "#4f9a62", you: "#ff6b9d", ink: "#17120b", paper: "#fffaf0", gold: "#ffd23f" };
const RES = { BRICK: C.brick, ENERGY: C.energy, GLASS: C.glass, HEAT: C.heat, WIFI: C.wifi };
// ----- little drawing helpers (all return SVG strings) -----
const hexPts = (cx, cy, r) => [0, 1, 2, 3, 4, 5].map((i) => { const a = (Math.PI / 3) * i; return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a) * 0.86).toFixed(1)}`; }).join(" ");
const hex = (cx, cy, r, res, extra = "") => `<g class="t-hex ${extra}"><polygon points="${hexPts(cx, cy + 5, r)}" fill="${C.ink}" opacity=".55"/><polygon points="${hexPts(cx, cy, r)}" fill="${RES[res] ?? C.park}" stroke="${C.ink}" stroke-width="3" stroke-linejoin="round"/>` +
    `<use href="#icon-${res}" x="${cx - r * 0.34}" y="${cy - r * 0.62}" width="${r * 0.68}" height="${r * 0.68}" color="${C.paper}"/></g>`;
const token = (cx, cy, n, cls = "") => `<g class="${cls}"><circle cx="${cx}" cy="${cy}" r="11" fill="${C.paper}" stroke="${C.ink}" stroke-width="2.5"/><text x="${cx}" y="${cy + 4.5}" text-anchor="middle" font-weight="800" font-size="13" fill="${n === 6 || n === 8 ? "#d3202f" : C.ink}">${n}</text></g>`;
const cabin = (x, y, cls = "", col = C.you, s = 1) => `<g class="${cls}"><g transform="translate(${x} ${y}) scale(${s})"><polygon points="-9,7 -9,-1 0,-9 9,-1 9,7" fill="${col}" stroke="${C.ink}" stroke-width="2.5" stroke-linejoin="round"/></g></g>`;
const block = (x, y, cls = "", col = C.you, s = 1) => `<g class="${cls}"><g transform="translate(${x} ${y}) scale(${s})"><polygon points="-12,9 -12,-2 0,-13 12,-2 12,9" fill="${col}" stroke="${C.ink}" stroke-width="2.5" stroke-linejoin="round"/><rect x="-3" y="-1" width="6" height="10" fill="${C.gold}" stroke="${C.ink}" stroke-width="2"/></g></g>`;
const tower = (x, y, cls = "", col = C.you, s = 1) => `<g class="${cls}"><g transform="translate(${x} ${y}) scale(${s})"><polygon points="-9,10 -9,-12 -5,-12 -5,-8 -1.5,-8 -1.5,-12 1.5,-12 1.5,-8 5,-8 5,-12 9,-12 9,10" fill="${col}" stroke="${C.ink}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="0" cy="0" r="3.4" fill="${C.gold}" stroke="${C.ink}" stroke-width="1.5"/></g></g>`;
const chip = (x, y, res, cls = "", style = "") => `<g class="${cls}" style="${style}"><rect x="${x - 11}" y="${y - 13}" width="22" height="26" rx="3" fill="${RES[res]}" stroke="${C.ink}" stroke-width="2.5"/><use href="#icon-${res}" x="${x - 7}" y="${y - 7}" width="14" height="14" color="${C.paper}"/></g>`;
const label = (x, y, text, size = 12, anchor = "middle", fill = C.ink) => `<text x="${x}" y="${y}" text-anchor="${anchor}" font-weight="800" font-size="${size}" fill="${fill}" font-family="system-ui,sans-serif">${text}</text>`;
const dot = (x, y, cls = "") => `<circle class="t-dot ${cls}" cx="${x}" cy="${y}" r="5" fill="${C.paper}" stroke="#ff3d8b" stroke-width="2.5"/>`;
const die = (x, y, n, cls = "") => {
    const pips = { 1: [[0, 0]], 2: [[-6, -6], [6, 6]], 3: [[-6, -6], [0, 0], [6, 6]], 4: [[-6, -6], [6, -6], [-6, 6], [6, 6]], 5: [[-6, -6], [6, -6], [0, 0], [-6, 6], [6, 6]], 6: [[-6, -6], [6, -6], [-6, 0], [6, 0], [-6, 6], [6, 6]] }[n];
    return `<g class="${cls}"><rect x="${x - 14}" y="${y - 14}" width="28" height="28" rx="5" fill="${C.paper}" stroke="${C.ink}" stroke-width="3"/>${pips.map(([a, b]) => `<circle cx="${x + a}" cy="${y + b}" r="2.6" fill="${C.ink}"/>`).join("")}</g>`;
};
const arrow = (x1, y1, x2, y2, cls = "") => `<path class="${cls}" d="M${x1} ${y1}L${x2} ${y2}" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" marker-end="url(#t-arrow)"/>`;
const inspector = (x, y, cls = "") => `<g class="${cls}"><g transform="translate(${x} ${y})"><circle r="15" fill="${C.ink}"/><use href="#icon-GEESE" x="-11" y="-11" width="22" height="22" color="${C.paper}"/></g></g>`;
const defs = `<defs><marker id="t-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="${C.ink}"/></marker></defs>`;
const svg = (body) => `<svg class="t-art" viewBox="0 0 320 190" role="img" aria-hidden="true">${defs}${body}</svg>`;
// ----- the slides -----
const SLIDES = [
    {
        title: "The goal: reach 10 points",
        art: svg(`<rect x="8" y="150" width="304" height="18" rx="9" fill="${C.paper}" stroke="${C.ink}" stroke-width="3"/><rect class="t-fill" x="11" y="153" width="298" height="12" rx="6" fill="${C.gold}"/>` +
            `${cabin(70, 80, "t-pop d1", C.you, 2.2)}${label(70, 122, "Cabin = 1")}` +
            `${block(160, 76, "t-pop d2", C.you, 2.2)}${label(160, 122, "Block = 2")}` +
            `${tower(250, 76, "t-pop d3", C.you, 2.2)}${label(250, 122, "Tower = 3")}` +
            `${label(160, 28, "First firm to 10 wins", 16)}`),
        points: [
            "You run a construction firm. The three computer firms race you to build up the plot.",
            "Every building is worth points: a Cabin 1, a Block 2, a Tower 3. Bonuses and hidden cards add more.",
        ],
    },
    {
        title: "What you build",
        art: svg(`<rect x="14" y="14" width="292" height="162" rx="6" fill="${C.paper}" stroke="${C.ink}" stroke-width="3"/>` +
            `<g class="t-pop d1"><line x1="38" y1="66" x2="70" y2="50" stroke="${C.ink}" stroke-width="14" stroke-linecap="round"/><line x1="38" y1="66" x2="70" y2="50" stroke="${C.you}" stroke-width="8" stroke-linecap="round"/>${label(54, 98, "Road", 13)}${label(54, 114, "links spots", 10)}</g>` +
            `<g class="t-pop d2">${cabin(120, 62, "", C.you, 2)}${label(120, 98, "Cabin", 13)}${label(120, 114, "1 pt, pays 1", 10)}</g>` +
            `<g class="t-pop d3">${block(188, 60, "", C.you, 2)}${label(188, 98, "Block", 13)}${label(188, 114, "2 pts, pays 2", 10)}</g>` +
            `<g class="t-pop d4">${tower(256, 58, "", C.you, 2)}${label(256, 98, "Tower", 13)}${label(256, 114, "3 pts, pays 3", 10)}</g>` +
            `${arrow(142, 62, 166, 62, "t-pop d3")}${arrow(210, 62, 234, 62, "t-pop d4")}` +
            `${label(160, 148, "Upgrade a Cabin into a Block, then a Tower", 11)}${label(160, 164, "Bigger buildings = more points and more cards per roll", 10)}`),
        points: [
            "Roads are the paths between building spots. They score nothing alone, but you can only build a Cabin on a spot your road touches, and 5 connected roads earn the Longest Road bonus.",
            "A Cabin is worth 1 point and pays you 1 card whenever a tile next to it is rolled. Upgrade it to a Block (2 points, pays 2), then a Tower (3 points, pays 3).",
            "More buildings means more points and more cards every turn: that is how you get ahead.",
        ],
    },
    {
        title: "Setup: place your first two cabins",
        art: svg(`${hex(116, 86, 44, "ENERGY")}${hex(182, 53.229598720796844, 44, "GLASS")}${hex(182.00000000000003, 118.77040127920316, 44, "BRICK")}` +
            `${token(108, 94, 9)}${token(190, 59.229598720796844, 5)}${token(190.00000000000003, 112.77040127920316, 8)}` +
            `${dot(160, 86, "t-pulse")}` +
            `${cabin(160, 82, "t-drop", C.you, 1.6)}` +
            `${chip(160, 86, "ENERGY", "t-fly a")}${chip(160, 86, "GLASS", "t-fly b")}${chip(160, 86, "BRICK", "t-fly c")}` +
            `${label(160, 184, "A cabin on a corner touches up to 3 tiles", 11)}`),
        points: [
            "Before the game starts, each firm places 2 cabins and a road beside each, taking turns. Click a glowing dot, then an edge next to it.",
            "A cabin touches the tiles around its corner. Whenever one of those tiles' numbers is rolled, you get its material. Tiles with 6 and 8 come up most.",
            "Your second cabin pays out at once: one card from each tile it touches. Pick a corner by good numbers and a mix of materials. Cabins must be two corners apart.",
        ],
    },
    {
        title: "2. Roll the dice, collect materials",
        art: svg(`${die(60, 52, 3, "t-roll")}${die(100, 52, 5, "t-roll d2")}${label(80, 98, "= 8", 20)}` +
            `${hex(215, 78, 50, "GLASS", "t-glow")}${token(215, 96, 8, "t-glow")}${cabin(190, 112, "", C.you, 1.3)}${cabin(246, 112, "", "#3b9be6", 1.3)}` +
            `${chip(215, 78, "GLASS", "t-fly2")}${label(160, 176, "Every tile showing 8 pays the cabins touching it", 11)}`),
        points: [
            "Each turn begins with a roll. Every tile showing the rolled number pays out: 1 card for a Cabin, 2 for a Block, 3 for a Tower.",
            "Numbers with more dots (6 and 8 are red) come up most often. Your cards appear in the Hand panel on the left.",
        ],
    },
    {
        title: "3. Spend cards to build",
        art: svg([["Road", { HEAT: 1, WIFI: 1 }, 42], ["Cabin", { BRICK: 1, ENERGY: 1, GLASS: 1, WIFI: 1 }, 121], ["Block", { GLASS: 2, HEAT: 3 }, 200], ["Tower", { BRICK: 3, ENERGY: 2, GLASS: 2, HEAT: 2, WIFI: 1 }, 279]]
            .map(([n, cost, x], i) => {
            const piece = [`<line x1="${x - 15}" y1="${60}" x2="${x + 15}" y2="${40}" stroke="${C.ink}" stroke-width="13" stroke-linecap="round"/><line x1="${x - 15}" y1="${60}" x2="${x + 15}" y2="${40}" stroke="${C.you}" stroke-width="7" stroke-linecap="round"/>`, cabin(x, 50, "", C.you, 1.5), block(x, 50, "", C.you, 1.3), tower(x, 50, "", C.you, 1.2)][i];
            const items = Object.entries(cost).map(([r, k], m) => {
                const cx = x - 26 + (m % 2) * 34, cy = 108 + Math.floor(m / 2) * 17;
                return `<g><text x="${cx}" y="${cy + 4}" text-anchor="middle" font-weight="800" font-size="11" fill="${C.ink}">${k}</text><rect x="${cx + 7}" y="${cy - 7}" width="14" height="14" rx="2" fill="${RES[r]}" stroke="${C.ink}" stroke-width="1.6"/><use href="#icon-${r}" x="${cx + 9}" y="${cy - 5}" width="10" height="10" color="${C.paper}"/></g>`;
            }).join("");
            return `<g class="t-pop d${i + 1}"><rect x="${x - 37}" y="22" width="74" height="132" rx="5" fill="${C.paper}" stroke="${C.ink}" stroke-width="3"/>${piece}${label(x, 90, n, 12)}${items}</g>`;
        }).join("") +
            `${label(160, 172, "Prices are always in the Costs panel", 10.5)}${label(160, 186, "Upgrade a Cabin to a Block, then a Tower", 10.5)}`),
        points: [
            "On your turn use the buttons at the bottom: Road, Cabin, Upgrade. A button is dimmed if you can't afford it or have no legal spot.",
            "Click a button, then click a glowing dot or edge on the board. Roads must connect to your own roads or buildings. Press Esc to cancel.",
            "The Costs panel on the right always shows the prices.",
        ],
    },
    {
        title: "Rolling a 7: the Inspector",
        art: svg(`${hex(160, 100, 56, "ENERGY", "t-shut")}${token(160, 118, 6, "t-shut")}${inspector(160, 98, "t-inspect")}` +
            `<g class="t-cross"><path d="M130 85 190 135M190 85 130 135" stroke="#d3202f" stroke-width="7" stroke-linecap="round"/></g>` +
            `${label(60, 168, "No cards from this tile", 12, "start")}`),
        points: [
            "A 7 pays nobody. Anyone holding 10 or more cards loses half of them.",
            "The roller then moves the Inspector onto any tile. That tile stops paying until the Inspector moves again, and you steal one random card from a firm next to it.",
        ],
    },
    {
        title: "Trading",
        art: svg(`<g class="t-pop d1"><rect x="8" y="20" width="98" height="140" rx="5" fill="${C.paper}" stroke="${C.ink}" stroke-width="3"/>${label(57, 40, "With a firm", 11)}${chip(35, 90, "BRICK", "t-swap l")}${chip(79, 90, "WIFI", "t-swap r")}${label(57, 138, "1 for 1", 12)}</g>` +
            `<g class="t-pop d2"><rect x="111" y="20" width="98" height="140" rx="5" fill="${C.paper}" stroke="${C.ink}" stroke-width="3"/>${label(160, 40, "With the bank", 11)}${chip(130, 72, "GLASS")}${chip(150, 72, "GLASS")}${chip(170, 72, "GLASS")}${chip(190, 72, "GLASS")}${arrow(160, 92, 160, 112)}${chip(160, 130, "HEAT")}${label(160, 156, "4 for 1", 12)}</g>` +
            `<g class="t-pop d3"><rect x="214" y="20" width="98" height="140" rx="5" fill="${C.paper}" stroke="${C.ink}" stroke-width="3"/>${label(263, 40, "At a harbour", 11)}<circle cx="263" cy="72" r="15" fill="${C.paper}" stroke="${C.ink}" stroke-width="2.5"/>${label(263, 77, "2:1", 12)}${chip(263, 112, "ENERGY")}${label(263, 156, "2 or 3 for 1", 12)}</g>`),
        points: [
            "Trade: click Trade, pick a firm and swap one card for one card. They may say no.",
            "Bank: click Bank to turn 4 of one card into 1 of any other.",
            "Harbours: build a cabin on a corner touching a harbour buoy on the coast. A 3:1 buoy lowers every card to 3 for 1, and a 2:1 buoy with a material icon makes that one material 2 for 1.",
        ],
    },
    {
        title: "Blueprints (development cards)",
        art: svg([["Inspector", "#ff9d4d", 40], ["Fast-track", "#18c9a8", 100], ["Stockpile", "#bfe0ff", 160], ["Corner", "#cdbbff", 220], ["Landmark", "#ffd23f", 280]]
            .map(([n, c, x], i) => `<g class="t-fan f${i}"><rect x="${x - 27}" y="34" width="54" height="86" rx="5" fill="${c}" stroke="${C.ink}" stroke-width="3"/>${label(x, 84, n, 9.5)}</g>`).join("") +
            `${label(160, 150, "Cost: Steel + Glass + Timber", 12)}${label(160, 172, "Play one a turn, never the turn you buy it", 11)}`),
        points: [
            "Click Blueprint to buy a mystery card. Your cards are listed under your Hand.",
            "Inspector: move the Inspector and steal. Fast-track: two roads for free. Stockpile: take any 2 cards from the bank. Corner: name a material and every other firm hands you all of theirs.",
            "Landmark cards are worth 1 hidden point each. Nobody sees them until they win the game.",
        ],
    },
    {
        title: "Bonus points",
        art: svg(`<polyline class="t-draw" points="20,120 64,90 108,116 152,86 196,112" fill="none" stroke="${C.you}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>` +
            `<polyline class="t-draw" points="20,120 64,90 108,116 152,86 196,112" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".5"/>` +
            `<g class="t-pop d4"><rect x="206" y="64" width="102" height="30" rx="5" fill="${C.gold}" stroke="${C.ink}" stroke-width="3"/>${label(257, 84, "Longest Road +2", 11)}</g>` +
            `${inspector(50, 38, "t-pop d1")}${inspector(95, 38, "t-pop d2")}${inspector(140, 38, "t-pop d3")}` +
            `<g class="t-pop d4"><rect x="170" y="22" width="108" height="30" rx="5" fill="#18c9a8" stroke="${C.ink}" stroke-width="3"/>${label(224, 42, "Largest Crew +2", 11)}</g>` +
            `${label(160, 168, "Both can be taken away by a rival", 11)}`),
        points: [
            "Longest Road: 5 or more connected roads in a row earns +2. A rival's building on your path cuts it.",
            "Largest Crew: play 3 or more Inspector cards, more than anyone else, to earn +2.",
            "If another firm beats your record, they take the bonus. Watch the Road and Crew badges in the Firms panel.",
        ],
    },
    {
        title: "Your turn at a glance",
        art: svg([["Roll", "#ffd23f", 12, 78], ["Trade & build", "#18c9a8", 122, 102], ["End turn", "#ff6b9d", 252, 58]]
            .map(([n, c, x, w], i) => `<g class="t-pop d${i + 1}"><rect x="${x}" y="50" width="${w}" height="46" rx="5" fill="${c}" stroke="${C.ink}" stroke-width="3"/>${label(x + w / 2, 78, n, 12)}</g>`).join("") +
            `${arrow(94, 73, 116, 73, "t-pop d2")}${arrow(226, 73, 248, 73, "t-pop d3")}` +
            `${label(160, 134, "Bots play fast on their own turns", 12)}${label(160, 156, "First to 10 points wins", 12)}`),
        points: [
            "1. Roll the dice.  2. Trade, build or buy blueprints as much as you can afford.  3. End turn.",
            "Use the Menu chip (top left) to save, change bot speed or open this guide again.",
            "Tip: the turn banner at the top always says what to do next.",
        ],
    },
];
export function initTutorial() {
    const dialog = document.getElementById("help-dialog");
    const art = document.getElementById("tut-art");
    const title = document.getElementById("tut-title");
    const list = document.getElementById("tut-points");
    const dots = document.getElementById("tut-dots");
    const back = document.getElementById("tut-back");
    const next = document.getElementById("tut-next");
    let i = 0;
    const show = (n) => {
        i = Math.max(0, Math.min(SLIDES.length - 1, n));
        const s = SLIDES[i];
        art.innerHTML = s.art; // our own constant markup, never server data
        title.textContent = s.title;
        list.replaceChildren(...s.points.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
        dots.querySelectorAll("button").forEach((d, k) => d.setAttribute("aria-current", k === i ? "true" : "false"));
        back.disabled = i === 0;
        next.textContent = i === SLIDES.length - 1 ? "Got it" : "Next";
    };
    dots.replaceChildren(...SLIDES.map((s, k) => {
        const b = document.createElement("button");
        b.type = "button";
        b.setAttribute("aria-label", `Step ${k + 1}: ${s.title}`);
        b.addEventListener("click", () => show(k));
        return b;
    }));
    back.addEventListener("click", () => show(i - 1));
    next.addEventListener("click", () => (i === SLIDES.length - 1 ? dialog.close() : show(i + 1)));
    dialog.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight")
            show(i + 1);
        if (e.key === "ArrowLeft")
            show(i - 1);
    });
    return () => { show(0); if (!dialog.open)
        dialog.showModal(); };
}
