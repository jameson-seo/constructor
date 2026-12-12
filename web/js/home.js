// The main menu shown before a game. It only reports which button was pressed;
// main.js decides what happens (start, load, continue).
import { store, fac } from "./store.js";
import { buildBoard, buildBackdrop } from "./home-art.js";
import { initPlay } from "./home-play.js";
import { initFun } from "./home-fun.js";
import { sfx, ambient, isMuted, setMuted, onMutedChange } from "./sound.js";
const $ = (id) => document.getElementById(id);
let index = 0;
let zoomTimer = 0;
let syncSound = () => { };
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
// opts.zoom: when going home -> game, dive into the board first, then show the game
export function setView(view, opts = {}) {
    const home = $("home-view");
    if (view === "game")
        ambient.stop(); // the home screen's quiet bed ends as soon as a game starts
    if (view === "game" && opts.zoom && document.body.dataset.view === "home" && !reducedMotion()) {
        clearTimeout(zoomTimer);
        home.classList.add("zooming");
        zoomTimer = setTimeout(() => {
            document.body.dataset.view = "game";
            home.classList.remove("zooming");
            document.body.classList.add("game-enter");
            setTimeout(() => document.body.classList.remove("game-enter"), 1400);
        }, 650);
        return;
    }
    // new game from inside a game: the board and panels pop back in
    if (view === "game" && opts.zoom && document.body.dataset.view === "game" && !reducedMotion()) {
        const b = document.body;
        b.classList.remove("game-restart");
        void b.offsetWidth; // restart the animation
        b.classList.add("game-restart");
        setTimeout(() => b.classList.remove("game-restart"), 900);
        return;
    }
    clearTimeout(zoomTimer);
    home.classList.remove("zooming");
    document.body.dataset.view = view; // "home" or "game"; CSS shows one of them
    syncSound();
    if (view === "home") {
        index = Math.min(index, items().length - 1);
        layout();
        items()[index]?.focus({ preventScroll: true });
    }
}
export const currentView = () => ($("home-view").classList.contains("zooming") ? "game" : document.body.dataset.view);
// ---- the one-at-a-time menu ----
const items = () => [...document.querySelectorAll("#menu-track .menu-item")].filter((b) => !b.hidden);
function layout() {
    const list = items();
    if (!list.length)
        return;
    index = (index + list.length) % list.length;
    $("menu-track").style.transform = `translateY(${-index * 3}rem)`;
    document.querySelectorAll("#menu-track .menu-item").forEach((b) => {
        const on = b === list[index];
        b.classList.toggle("is-current", on);
        b.inert = !on; // only the visible option can be tabbed to or clicked
    });
    $("menu-count").textContent = `${String(index + 1).padStart(2, "0")} / ${String(list.length).padStart(2, "0")}`;
}
function step(delta) {
    sfx.click();
    index += delta;
    layout();
}
function initMenu() {
    $("menu-prev").addEventListener("click", () => step(-1));
    $("menu-next").addEventListener("click", () => step(1));
    const homeActive = () => document.body.dataset.view === "home" && !document.querySelector("dialog[open]");
    // mouse wheel: one step per gesture, so a trackpad flick doesn't spin through the list
    let locked = false;
    addEventListener("wheel", (e) => {
        if (!homeActive())
            return;
        const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (Math.abs(d) < 8 || locked)
            return;
        locked = true;
        setTimeout(() => (locked = false), 380);
        step(d > 0 ? 1 : -1);
    }, { passive: true });
    addEventListener("keydown", (e) => {
        if (!homeActive())
            return;
        const k = e.key;
        if (k === "ArrowRight" || k === "ArrowDown")
            (e.preventDefault(), step(1));
        else if (k === "ArrowLeft" || k === "ArrowUp")
            (e.preventDefault(), step(-1));
    });
    // swipe on touch screens
    let y0 = null, x0 = null;
    addEventListener("touchstart", (e) => { y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; }, { passive: true });
    addEventListener("touchend", (e) => {
        if (y0 === null || !homeActive())
            return;
        const dy = e.changedTouches[0].clientY - y0, dx = e.changedTouches[0].clientX - x0;
        y0 = x0 = null;
        const d = Math.abs(dy) > Math.abs(dx) ? dy : dx;
        if (Math.abs(d) > 36)
            step(d < 0 ? 1 : -1);
    }, { passive: true });
}
function updateContinue(s) {
    const g = s.game;
    const button = $("menu-continue");
    const was = button.hidden;
    button.hidden = !g;
    if (g) {
        const leader = [...g.state.builders].sort((a, b) => b.points - a.points)[0];
        $("menu-continue-hint").textContent =
            g.state.phase === "GAME_OVER"
                ? `${fac(g.state.winner)} graduated first`
                : `${fac(leader.colour)} leads with ${leader.points} ${leader.points === 1 ? "point" : "points"}`;
    }
    if (was !== button.hidden) {
        index = g ? 0 : Math.max(0, index - 1); // Continue becomes the first option when it appears
        layout();
    }
}
// ---- background ----
const fine = () => matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches;
// pointer parallax: the pale disc drifts on --mx/--my, eased so it never snaps
function parallax(root) {
    if (!fine())
        return;
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    const loop = () => {
        x += (tx - x) * 0.08;
        y += (ty - y) * 0.08;
        root.style.setProperty("--mx", x.toFixed(4));
        root.style.setProperty("--my", y.toFixed(4));
        raf = Math.abs(tx - x) > 0.0005 || Math.abs(ty - y) > 0.0005 ? requestAnimationFrame(loop) : 0;
    };
    addEventListener("pointermove", (e) => {
        tx = e.clientX / innerWidth - 0.5;
        ty = e.clientY / innerHeight - 0.5;
        if (!raf)
            raf = requestAnimationFrame(loop);
    }, { passive: true });
}
// the sound button on the menu, and the quiet background bed (it can only start after the first click or key press)
function initHomeSound() {
    const btn = $("home-sound");
    let touched = false;
    const paint = () => {
        btn.querySelector("use").setAttribute("href", isMuted() ? "#icon-MUTED" : "#icon-SOUND");
        btn.setAttribute("aria-label", isMuted() ? "Sound is off. Turn it on" : "Sound is on. Turn it off");
        btn.setAttribute("aria-pressed", String(!isMuted()));
    };
    syncSound = () => { if (touched && !isMuted() && document.body.dataset.view === "home")
        ambient.start();
    else
        ambient.stop(); };
    btn.addEventListener("click", () => { setMuted(!isMuted()); touched = true; syncSound(); if (!isMuted())
        sfx.pluck(); });
    const first = () => { touched = true; syncSound(); document.removeEventListener("pointerdown", first); document.removeEventListener("keydown", first); };
    document.addEventListener("pointerdown", first);
    document.addEventListener("keydown", first);
    onMutedChange(() => { paint(); syncSound(); });
    paint();
}
export function initHome(h) {
    buildBackdrop($("home-backdrop"));
    buildBoard($("home-board"));
    initPlay($("home-view"));
    initFun($("home-view"));
    parallax($("home-view"));
    initMenu();
    initHomeSound();
    $("menu-continue").addEventListener("click", h.onContinue);
    $("menu-solo").addEventListener("click", () => h.onNew("solo"));
    $("menu-hotseat").addEventListener("click", () => h.onNew("hotseat2"));
    $("menu-watch").addEventListener("click", () => h.onNew("watch"));
    $("menu-load").addEventListener("click", h.onLoad);
    $("menu-help").addEventListener("click", h.onHelp);
    store.subscribe(updateContinue);
    updateContinue(store.get());
    layout();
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
