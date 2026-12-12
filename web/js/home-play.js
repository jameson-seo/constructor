// Interactions on the home-screen art: click tiles to gather, roll the dice to pay out matching tiles,
// shoo the geese, drag the cards, spin the badge. All decoration; nothing here touches the game.
import { sfx } from "./sound.js";
const NS = "http://www.w3.org/2000/svg";
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const el = (tag, attrs = {}, kids = []) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs))
        n.setAttribute(k, v);
    n.append(...kids);
    return n;
};
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const COLOUR = { BRICK: "#d4552f", ENERGY: "#8fbf3a", GLASS: "#76b4e6", HEAT: "#ff8a2b", WIFI: "#8b6ce8" };
export function initPlay(root) {
    const svg = root.querySelector(".art-board");
    if (!svg)
        return;
    const tiles = [...svg.querySelectorAll(".t")];
    const cards = new Map([...root.querySelectorAll(".card[data-kind]")].map((c) => [c.dataset.kind, c]));
    const counts = {};
    const floaters = el("g", { class: "floaters", "pointer-events": "none" });
    svg.append(floaters);
    // ---- gathering: a +1 pops off the tile and the matching card counts up ----
    function gain(tile, delay = 0) {
        const kind = tile.dataset.kind;
        if (kind === "PARK" || tile.classList.contains("shut"))
            return; // a shut tile pays nothing
        setTimeout(() => {
            sfx.pluck();
            const x = +tile.dataset.cx, y = +tile.dataset.cy;
            const g = el("g", { class: "floater", style: `transform-origin:${x}px ${y}px` }, [
                el("rect", { x: x - 22, y: y - 44, width: 44, height: 22, fill: COLOUR[kind], stroke: "#17120b", "stroke-width": 2.5 }),
                el("use", { href: `#icon-${kind}`, x: x - 19, y: y - 42, width: 18, height: 18, color: "#fff" }),
                el("text", { x: x + 8, y: y - 28, "text-anchor": "middle", "font-size": 13, "font-weight": 800, fill: "#fff", class: "mono" }, ["+1"]),
            ]);
            floaters.append(g);
            g.addEventListener("animationend", () => g.remove());
            counts[kind] = (counts[kind] || 0) + 1;
            const card = cards.get(kind);
            if (card) {
                card.querySelector(".count").textContent = counts[kind];
                card.classList.remove("pop");
                void card.offsetWidth;
                card.classList.add("pop");
            }
        }, delay);
    }
    tiles.forEach((t) => {
        t.addEventListener("click", () => gain(t));
    });
    // ---- the geese ----
    const goose = svg.querySelector(".goose");
    let at = { x: 0, y: 0 };
    function honk() {
        const x = +goose.dataset.cx + at.x, y = +goose.dataset.cy + at.y;
        const b = el("g", { class: "honk", "pointer-events": "none" }, [
            el("rect", { x: x - 6, y: y - 52, width: 70, height: 24, fill: "#fff", stroke: "#17120b", "stroke-width": 2.5 }),
            el("path", { d: `M${x + 4} ${y - 28} l6 10 l6 -10`, fill: "#fff", stroke: "#17120b", "stroke-width": 2.5, "stroke-linejoin": "round" }),
            el("text", { x: x + 29, y: y - 35, "text-anchor": "middle", "font-size": 12, "font-weight": 800, fill: "#17120b" }, ["CLOSED!"]),
        ]);
        floaters.append(b);
        setTimeout(() => b.remove(), 1500);
    }
    function shoo() {
        const spots = tiles.filter((t) => t.dataset.kind !== "PARK" && !t.classList.contains("shut"));
        const t = spots[Math.floor(Math.random() * spots.length)];
        tiles.forEach((q) => q.classList.toggle("shut", q === t));
        sfx.hop();
        const to = { x: +t.dataset.cx + 14 - goose.dataset.cx, y: +t.dataset.cy - 6 - goose.dataset.cy };
        const from = at;
        at = to;
        const frame = (p, lift = 0) => ({ transform: `translate(${from.x + (to.x - from.x) * p}px, ${from.y + (to.y - from.y) * p - lift}px)` });
        if (!reduced()) {
            goose.animate([frame(0), frame(0.5, 38), frame(1)], { duration: 650, easing: "cubic-bezier(.3,.7,.4,1)" });
        }
        goose.style.transform = `translate(${to.x}px, ${to.y}px)`;
        setTimeout(honk, reduced() ? 0 : 600);
    }
    goose.addEventListener("click", shoo);
    goose.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        shoo();
    } });
    // ---- dice ----
    const dice = root.querySelector("#home-dice");
    if (dice) {
        const dies = [...dice.querySelectorAll(".hdie")];
        const sum = dice.querySelector("b");
        dies.forEach((d) => d.replaceChildren(...Array.from({ length: 9 }, () => document.createElement("i"))));
        const face = (d, v) => { d.dataset.v = v; [...d.children].forEach((p, i) => p.classList.toggle("on", PIPS[v].includes(i))); };
        dies.forEach((d) => face(d, 1 + Math.floor(Math.random() * 6)));
        let rolling = false;
        dice.addEventListener("click", () => {
            if (rolling)
                return;
            rolling = true;
            sfx.roll();
            dice.classList.add("rolling");
            sum.textContent = "…";
            const ticks = reduced() ? 1 : 9;
            let n = 0;
            const spin = setInterval(() => {
                dies.forEach((d) => face(d, 1 + Math.floor(Math.random() * 6)));
                if (++n >= ticks) {
                    clearInterval(spin);
                    const a = 1 + Math.floor(Math.random() * 6), b = 1 + Math.floor(Math.random() * 6);
                    face(dies[0], a);
                    face(dies[1], b);
                    const total = a + b;
                    sum.textContent = `= ${total}`;
                    dice.classList.remove("rolling");
                    rolling = false;
                    sfx.land();
                    if (total === 7) {
                        shoo();
                        return;
                    }
                    const hits = tiles.filter((t) => +t.dataset.num === total && !t.classList.contains("shut"));
                    hits.forEach((t, i) => {
                        t.classList.add("hit");
                        setTimeout(() => t.classList.remove("hit"), 1600);
                        gain(t, 150 + i * 140);
                    });
                }
            }, 75);
        });
    }
    // ---- cards: drag them anywhere ----
    root.querySelectorAll(".card").forEach((card) => {
        let sx = 0, sy = 0, ox = 0, oy = 0, drag = false;
        card.addEventListener("pointerdown", (e) => {
            drag = true;
            sx = e.clientX;
            sy = e.clientY;
            ox = parseFloat(card.style.getPropertyValue("--dx")) || 0;
            oy = parseFloat(card.style.getPropertyValue("--dy")) || 0;
            card.setPointerCapture(e.pointerId);
            card.classList.add("held");
        });
        card.addEventListener("pointermove", (e) => {
            if (!drag)
                return;
            card.style.setProperty("--dx", `${ox + e.clientX - sx}px`);
            card.style.setProperty("--dy", `${oy + e.clientY - sy}px`);
        });
        const end = () => { drag = false; card.classList.remove("held"); };
        card.addEventListener("pointerup", end);
        card.addEventListener("pointercancel", end);
    });
    // ---- callout chips: stickers in the open columns, each with a leader line to what it names ----
    const layer = root.querySelector("#chips");
    const lines = layer.querySelector(".chip-lines");
    const stage = layer.parentElement;
    function drawLines() {
        const sb = stage.getBoundingClientRect();
        lines.setAttribute("viewBox", `0 0 ${sb.width} ${sb.height}`);
        lines.replaceChildren();
        layer.querySelectorAll(".chip[data-target]").forEach((chip) => {
            const target = root.querySelector(chip.dataset.target);
            if (!target || getComputedStyle(chip).display === "none")
                return;
            const c = chip.getBoundingClientRect(), t = target.getBoundingClientRect();
            const tx = t.left + t.width / 2 - sb.left, ty = t.top + t.height / 2 - sb.top;
            const left = c.left + c.width / 2 < sb.left + sb.width / 2;
            const ax = (left ? c.right : c.left) - sb.left, ay = c.top + c.height / 2 - sb.top;
            lines.append(el("path", { d: `M${ax} ${ay} L${(ax + tx) / 2} ${ay} L${tx} ${ty}`, fill: "none", stroke: "#17120b", "stroke-width": 2, "stroke-linejoin": "round" }), el("rect", { x: tx - 4.5, y: ty - 4.5, width: 9, height: 9, fill: "#ff3d8b", stroke: "#17120b", "stroke-width": 2 }));
        });
    }
    new ResizeObserver(drawLines).observe(stage);
    setTimeout(drawLines, 3600); // after the tiles have dropped in
    const moveEnd = () => setTimeout(drawLines, reduced() ? 50 : 700);
    goose.addEventListener("click", moveEnd);
    goose.addEventListener("keydown", moveEnd);
    // ---- badge: a click gives it a spin ----
    const badge = root.querySelector(".starburst");
    badge?.addEventListener("click", () => {
        sfx.spin();
        if (!reduced())
            badge.animate([{ rotate: "0deg" }, { rotate: "720deg" }], { duration: 1000, easing: "cubic-bezier(.2,.8,.2,1)", composite: "add" });
    });
}
