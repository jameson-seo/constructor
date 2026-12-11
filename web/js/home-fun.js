// Ambient play around the board: a confetti pop wherever you click empty space, a sparkle trail
// behind the pointer, and a paper plane that flies across now and then (click it for a loop).
// Decoration only; nothing here touches the game.
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const COLORS = ["#ff3d8b", "#ffd23f", "#18c9a8", "#3b82d6", "#ff9d4d", "#6a45d6"];
const NS = "http://www.w3.org/2000/svg";
function bit(root, x, y, kind, c) {
    const e = document.createElement("i");
    e.className = "bit bit-" + kind;
    e.style.cssText = `left:${x}px;top:${y}px;--c:${c}`;
    root.append(e);
    return e;
}
export function initFun(root) {
    if (reduced())
        return;
    const layer = document.createElement("div");
    layer.className = "fun-layer";
    layer.setAttribute("aria-hidden", "true");
    root.append(layer);
    // confetti
    const burst = (x, y) => {
        for (let i = 0; i < 14; i++) {
            const e = bit(layer, x, y, ["sq", "tri", "dot"][i % 3], COLORS[(Math.random() * COLORS.length) | 0]);
            const a = Math.random() * Math.PI * 2, d = 50 + Math.random() * 90;
            const a1 = e.animate([
                { transform: "translate(-50%,-50%) scale(.2) rotate(0)", opacity: 1 },
                { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d - 30}px)) scale(1) rotate(${Math.random() * 540}deg)`, opacity: 1, offset: 0.55 },
                { transform: `translate(calc(-50% + ${Math.cos(a) * d * 1.1}px), calc(-50% + ${Math.sin(a) * d + 60}px)) scale(.8) rotate(${Math.random() * 720}deg)`, opacity: 0 },
            ], { duration: 900 + Math.random() * 400, easing: "cubic-bezier(.2,.7,.3,1)" });
            a1.onfinish = () => e.remove();
        }
    };
    root.addEventListener("click", (e) => {
        if (e.target.closest("button, a, .t, .card, .goose, .starburst, .chip, .plane, nav"))
            return;
        const r = root.getBoundingClientRect();
        burst(e.clientX - r.left, e.clientY - r.top);
    });
    // pointer sparkle trail
    if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
        let last = 0, lx = 0, ly = 0;
        root.addEventListener("pointermove", (e) => {
            const now = performance.now();
            if (now - last < 70 || Math.hypot(e.clientX - lx, e.clientY - ly) < 28)
                return;
            last = now;
            lx = e.clientX;
            ly = e.clientY;
            const r = root.getBoundingClientRect();
            const s = bit(layer, e.clientX - r.left, e.clientY - r.top, "star", COLORS[(now / 70 | 0) % COLORS.length]);
            s.animate([{ transform: "translate(-50%,-50%) scale(.3) rotate(0)", opacity: 0.9 }, { transform: "translate(-50%,-10%) scale(1) rotate(90deg)", opacity: 0.9, offset: 0.4 }, { transform: "translate(-50%,60%) scale(0) rotate(180deg)", opacity: 0 }], { duration: 750, easing: "ease-out" }).onfinish = () => s.remove();
        }, { passive: true });
    }
    // fliers: a random one crosses from a random side at a random height and pace
    const K = 'stroke="#17120b" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
    const FLIERS = [
        { name: "Paper plane", w: 64, h: 40, flip: true, ms: [9000, 13000], bob: 40,
            svg: `<path d="M2 20 L62 2 L40 38 L30 24 Z" fill="#fff" ${K}/><path d="M30 24 L62 2" fill="none" ${K}/><path d="M30 24 L32 36 L40 38" fill="#bfe0ff" ${K}/>` },
        { name: "Hot air balloon", w: 60, h: 80, flip: false, ms: [18000, 26000], bob: 22,
            svg: `<path d="M30 2 C8 2 2 22 12 38 L22 52 H38 L48 38 C58 22 52 2 30 2Z" fill="#ff6b9d" ${K}/><path d="M30 2 C20 12 20 40 24 52 M30 2 C40 12 40 40 36 52" fill="none" ${K}/><path d="M6 20 H54" stroke="#ffd23f" stroke-width="6"/><path d="M22 52 L24 64 M38 52 L36 64" ${K} fill="none"/><rect x="21" y="64" width="18" height="12" fill="#ffd23f" ${K}/>` },
        { name: "Rocket", w: 76, h: 36, flip: true, ms: [4500, 6500], bob: 70,
            svg: `<path d="M0 18 L16 8 L16 28Z" fill="#ff9d4d" ${K}/><path d="M16 6 H50 C64 6 74 14 74 18 C74 22 64 30 50 30 H16Z" fill="#fff" ${K}/><circle cx="48" cy="18" r="6" fill="#bfe0ff" ${K}/><path d="M22 6 L12 -2 L30 6 M22 30 L12 38 L30 30" fill="#ff3d8b" ${K}/>` },
        { name: "Flying saucer", w: 70, h: 44, flip: false, ms: [10000, 15000], bob: 90, zig: true,
            svg: `<path d="M22 20 C22 4 48 4 48 20Z" fill="#bfe0ff" ${K}/><ellipse cx="35" cy="24" rx="32" ry="10" fill="#18c9a8" ${K}/><circle cx="16" cy="25" r="2.5" fill="#ffd23f"/><circle cx="35" cy="28" r="2.5" fill="#ffd23f"/><circle cx="54" cy="25" r="2.5" fill="#ffd23f"/><path d="M26 34 L20 44 M44 34 L50 44" ${K} fill="none"/>` },
        { name: "Kite", w: 54, h: 80, flip: false, ms: [13000, 19000], bob: 50, sway: true,
            svg: `<path d="M27 2 L50 26 L27 52 L4 26Z" fill="#ffd23f" ${K}/><path d="M27 2 V52 M4 26 H50" fill="none" ${K}/><path d="M27 52 C20 60 34 66 27 74 M24 62 H30 M24 70 H30" fill="none" ${K}/>` },
    ];
    const rnd = (a, b) => a + Math.random() * (b - a);
    let flying = false, lastKind = -1;
    const fly = () => {
        if (flying || document.hidden || document.body.dataset.view !== "home" || document.querySelector("dialog[open]"))
            return;
        flying = true;
        let k;
        do
            k = (Math.random() * FLIERS.length) | 0;
        while (k === lastKind);
        lastKind = k;
        const F = FLIERS[k], fromLeft = Math.random() < 0.5, r = root.getBoundingClientRect();
        const el = document.createElement("button");
        el.type = "button";
        el.className = "plane";
        el.setAttribute("aria-label", F.name);
        el.innerHTML = `<svg viewBox="-4 -6 ${F.w + 8} ${F.h + 12}" width="${F.w}" height="${F.h}" style="overflow:visible;transform:scaleX(${F.flip && !fromLeft ? -1 : 1})">${F.svg}</svg>`;
        layer.append(el);
        const dir = fromLeft ? 1 : -1, W = r.width, pad = 120;
        const x0 = fromLeft ? -pad : W + pad, x1 = fromLeft ? W + pad : -pad;
        const y0 = rnd(r.height * 0.08, r.height * 0.78), y1 = Math.min(r.height * 0.85, Math.max(r.height * 0.05, y0 + rnd(-F.bob, F.bob)));
        const n = 8, frames = [];
        for (let i = 0; i <= n; i++) {
            const t = i / n;
            let y = y0 + (y1 - y0) * t, rot = (y1 - y0) / W * 20 * dir;
            if (F.zig)
                y += Math.sin(t * Math.PI * 6) * 26;
            if (F.sway)
                rot += Math.sin(t * Math.PI * 8) * 12;
            if (F.name === "Hot air balloon")
                y += Math.sin(t * Math.PI * 4) * 14;
            frames.push({ transform: `translate(${x0 + (x1 - x0) * t}px, ${y}px) rotate(${rot}deg)`, offset: t });
        }
        const a = el.animate(frames, { duration: rnd(...F.ms), easing: "linear" });
        a.onfinish = () => { el.remove(); flying = false; schedule(); };
        el.addEventListener("click", () => {
            if (a.playState !== "running")
                return;
            el.animate([{ rotate: "0deg", scale: 1 }, { rotate: dir * 360 + "deg", scale: 1.35, offset: 0.5 }, { rotate: dir * 720 + "deg", scale: 1 }], { duration: 800, easing: "cubic-bezier(.3,.7,.3,1)", composite: "add" });
            const b = el.getBoundingClientRect();
            burst(b.left - r.left + F.w / 2, b.top - r.top + F.h / 2);
        });
    };
    const schedule = () => setTimeout(fly, rnd(5000, 17000));
    setTimeout(fly, rnd(2500, 5000));
}
