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
  if (reduced()) return;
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
    if (e.target.closest("button, a, .t, .card, .goose, .starburst, .chip, .plane, nav")) return;
    const r = root.getBoundingClientRect();
    burst(e.clientX - r.left, e.clientY - r.top);
  });

  // pointer sparkle trail
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    let last = 0, lx = 0, ly = 0;
    root.addEventListener("pointermove", (e) => {
      const now = performance.now();
      if (now - last < 70 || Math.hypot(e.clientX - lx, e.clientY - ly) < 28) return;
      last = now; lx = e.clientX; ly = e.clientY;
      const r = root.getBoundingClientRect();
      const s = bit(layer, e.clientX - r.left, e.clientY - r.top, "star", COLORS[(now / 70 | 0) % COLORS.length]);
      s.animate([{ transform: "translate(-50%,-50%) scale(.3) rotate(0)", opacity: 0.9 }, { transform: "translate(-50%,-10%) scale(1) rotate(90deg)", opacity: 0.9, offset: 0.4 }, { transform: "translate(-50%,60%) scale(0) rotate(180deg)", opacity: 0 }], { duration: 750, easing: "ease-out" }).onfinish = () => s.remove();
    }, { passive: true });
  }

  // paper plane
  const plane = document.createElement("button");
  plane.type = "button";
  plane.className = "plane";
  plane.setAttribute("aria-label", "Paper plane");
  plane.innerHTML = `<svg viewBox="0 0 64 40" width="64" height="40"><path d="M2 20 L62 2 L40 38 L30 24 Z" fill="#fff" stroke="#17120b" stroke-width="3" stroke-linejoin="round"/><path d="M30 24 L62 2" stroke="#17120b" stroke-width="3" fill="none"/><path d="M30 24 L32 36 L40 38" fill="#bfe0ff" stroke="#17120b" stroke-width="3" stroke-linejoin="round"/></svg>`;
  layer.append(plane);
  let flying = false;
  const fly = () => {
    if (flying || document.body.dataset.view !== "home") return;
    flying = true;
    const r = root.getBoundingClientRect(), y0 = r.height * (0.12 + Math.random() * 0.2), y1 = y0 + 40 + Math.random() * 90;
    const a = plane.animate([
      { transform: `translate(-90px, ${y0}px) rotate(8deg)` },
      { transform: `translate(${r.width * 0.5}px, ${(y0 + y1) / 2 - 30}px) rotate(-6deg)`, offset: 0.5 },
      { transform: `translate(${r.width + 90}px, ${y1}px) rotate(6deg)` },
    ], { duration: 11000, easing: "linear" });
    plane.style.visibility = "visible";
    a.onfinish = () => { flying = false; plane.style.visibility = "hidden"; };
    plane._a = a;
  };
  plane.addEventListener("click", () => {
    plane.animate([{ rotate: "0deg" }, { rotate: "-360deg" }], { duration: 700, easing: "cubic-bezier(.3,.7,.3,1)", composite: "add" });
    const b = plane.getBoundingClientRect(), r = root.getBoundingClientRect();
    burst(b.left - r.left + 32, b.top - r.top + 20);
  });
  setTimeout(fly, 5000);
  setInterval(fly, 22000);
}
