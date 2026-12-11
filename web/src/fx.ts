// Roll feedback and Inspector effects. Purely cosmetic; everything is skipped for prefers-reduced-motion.

import { resIcon } from "./panels.js";
import type { Resource } from "./types.js";

const reduced = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** make the tiles that just paid out flash */
export function flashTiles(ids: number[]): void {
  if (reduced()) return;
  for (const id of ids) {
    const g = document.querySelector(`.tile[data-tile="${id}"]`);
    if (!g) continue;
    g.classList.add("rolled");
    setTimeout(() => g.classList.remove("rolled"), 1500);
  }
}

/** a little resource card that flies from a tile to the firm that was paid */
export function flyCard(from: Element, to: Element, resource: Resource, delay: number, onLand?: () => void): void {
  if (reduced()) { onLand?.(); return; }
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const chip = document.createElement("div");
  chip.className = "fly-card";
  chip.style.setProperty("--res", `var(--r-${resource.toLowerCase()})`);
  chip.append(resIcon(resource));
  document.body.append(chip);
  const sx = a.left + a.width / 2 - 14, sy = a.top + a.height / 2 - 14;
  const ex = b.left + b.width / 2 - 14, ey = b.top + b.height / 2 - 14;
  const anim = chip.animate(
    [
      { transform: `translate(${sx}px, ${sy}px) scale(.5) rotate(-12deg)`, opacity: 0 },
      { transform: `translate(${sx + (ex - sx) * 0.15}px, ${sy - 30}px) scale(1.15) rotate(6deg)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${ex}px, ${ey}px) scale(.8) rotate(0deg)`, opacity: 1 },
    ],
    { duration: 800, delay, easing: "cubic-bezier(.45,.05,.3,1)", fill: "both" },
  );
  anim.onfinish = () => { chip.remove(); onLand?.(); };
}

/** the Inspector wobbles when it lands on its new tile */
export function shakeInspector(): void {
  if (reduced()) return;
  const g = document.querySelector(".geese");
  if (!g) return;
  g.classList.remove("shake");
  setTimeout(() => {
    g.classList.add("shake");
    setTimeout(() => g.classList.remove("shake"), 800);
  }, 450); // after the slide to the new tile
}
