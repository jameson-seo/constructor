// The main menu shown before a game. It only reports which button was pressed;
// main.js decides what happens (start, load, continue).

import { store } from "./store.js";
import { play } from "./dots/dots.js";
import { goose } from "./dots/goose.js";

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

// The goose is decoration: if WebGL2 is missing the canvas stays dark and the menu still works.
function startGoose() {
  const canvas = $("goose");
  try {
    stopGoose = play(canvas, goose, { ground: "dark", motion: "repel", fit: 0.82 });
  } catch (err) {
    console.warn("goose unavailable", err);
  }
}

export function initHome(h) {
  startGoose();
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
