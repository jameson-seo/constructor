// The main menu shown before a game. It only reports which button was pressed;
// main.js decides what happens (start, load, continue).

import { store } from "./store.js";
import { play } from "./dots/dots.js";
import { goose } from "./dots/goose.js";
import { startGoose3d } from "./goose3d.js";

const $ = (id) => document.getElementById(id);

export function setView(view) {
  document.body.dataset.view = view; // "home" or "game"; CSS shows one of them
  if (view === "home") $("menu-continue").hidden ? $("menu-solo").focus() : $("menu-continue").focus();
}

export const currentView = () => document.body.dataset.view;

function updateContinue(s) {
  const g = s.game;
  const button = $("menu-continue");
  button.hidden = !g;
  if (!g) return;
  const leader = [...g.state.builders].sort((a, b) => b.points - a.points)[0];
  const hint = $("menu-continue-hint");
  hint.textContent =
    g.state.phase === "GAME_OVER"
      ? `${g.state.winner} won this game`
      : `${leader.colour} leads with ${leader.points} ${leader.points === 1 ? "point" : "points"}`;
}

let stopGoose = null;

const fine = () => matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches;

// pointer parallax: the grid and ghost word drift on --mx/--my, eased so they never snap
function parallax(root) {
  if (!fine()) return;
  let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
  const loop = () => {
    x += (tx - x) * 0.08; y += (ty - y) * 0.08;
    root.style.setProperty("--mx", x.toFixed(4));
    root.style.setProperty("--my", y.toFixed(4));
    raf = Math.abs(tx - x) > 0.0005 || Math.abs(ty - y) > 0.0005 ? requestAnimationFrame(loop) : 0;
  };
  addEventListener("pointermove", (e) => {
    tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5;
    if (!raf) raf = requestAnimationFrame(loop);
  }, { passive: true });
}

// magnetic buttons: drift a third of the way toward the cursor when it is close
function magnetic(button, padding = 60, strength = 4) {
  if (!fine()) return;
  let active = false;
  addEventListener("pointermove", (e) => {
    if (button.hidden || document.body.dataset.view !== "home") return;
    const r = button.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const inside = Math.abs(dx) < r.width / 2 + padding && Math.abs(dy) < r.height / 2 + padding;
    if (inside) {
      if (!active) { active = true; button.style.transition = "transform .3s ease-out"; }
      button.style.transform = `translate3d(${dx / strength / 2}px, ${dy / strength}px, 0)`;
    } else if (active) {
      active = false; button.style.transition = "transform .6s ease-in-out"; button.style.transform = "";
    }
  }, { passive: true });
}

// decode the coordinates line on load
function scramble(el) {
  const final = el.dataset.scramble;
  if (!final || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const glyphs = "0123456789NW.°";
  const start = performance.now() + 900, dur = 1100;
  const tick = (now) => {
    const k = Math.min(1, Math.max(0, (now - start) / dur));
    el.textContent = [...final].map((c, i) => (i / final.length < k || c === " " ? c : glyphs[(Math.random() * glyphs.length) | 0])).join("");
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// The goose is decoration: if WebGL2 is missing the canvas stays dark and the menu still works.
function startGoose() {
  const canvas = $("goose");
  try {
    stopGoose = startGoose3d(canvas);
    if (stopGoose) return;
  } catch (err) {
    console.warn("3D goose unavailable, using dots", err);
  }
  try {
    stopGoose = play(canvas, goose, { ground: "dark", motion: "repel", fit: 0.92 });
  } catch (err) {
    console.warn("goose unavailable", err);
  }
}

export function initHome(h) {
  startGoose();
  parallax($("home-view"));
  magnetic($("menu-solo"));
  magnetic($("menu-continue"));
  document.querySelectorAll("[data-scramble]").forEach(scramble);
  $("menu-continue").addEventListener("click", h.onContinue);
  $("menu-solo").addEventListener("click", () => h.onNew("solo"));
  $("menu-hotseat").addEventListener("click", () => h.onNew("hotseat2"));
  $("menu-watch").addEventListener("click", () => h.onNew("watch"));
  $("menu-load").addEventListener("click", h.onLoad);
  $("menu-help").addEventListener("click", h.onHelp);
  store.subscribe(updateContinue);
  updateContinue(store.get());
}

export function showHomeStatus(message, retry) {
  const p = $("home-status");
  p.replaceChildren(message);
  if (retry) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn btn-primary";
    b.textContent = "Try again";
    b.addEventListener("click", retry);
    p.append(" ", b);
  }
  p.hidden = false;
}
