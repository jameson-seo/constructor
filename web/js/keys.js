// Keyboard play. Everything here works on the page's real buttons, so it can never disagree with the mouse:
//   R roll   1-6 Road, Cabin, Upgrade, Trade, Bank, Blueprint   E end turn   H rules   M sound   Esc cancel
//   arrow keys move between the glowing spots on the board (and between cards in a pop-up); Enter or Space picks
import { isMuted, setMuted, sfx } from "./sound.js";
const ACTIONS = [["1", /^Road/], ["2", /^Cabin/], ["3", /^Upgrade/], ["4", /^Trade/], ["5", /^Bank/], ["6", /^Blueprint/]];
const SPOTS = ".hotspot-v, .hotspot-e, .tile.selectable";
const onGameScreen = () => document.body.dataset.view === "game";
const dialogOpen = () => !!document.querySelector("dialog[open]");
const barButtons = () => [...document.querySelectorAll("#actionbar button")];
const find = (re) => barButtons().find((b) => re.test((b.textContent ?? "").trim()));
const centre = (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
/** the spot nearest to a point (used to start from the middle of the board) */
function nearest(from, list) {
    let best, bd = Infinity;
    for (const e of list) {
        const c = centre(e), d = Math.hypot(c.x - from.x, c.y - from.y);
        if (d < bd) {
            bd = d;
            best = e;
        }
    }
    return best;
}
/** move focus from `cur` to the closest candidate lying in the arrow's direction */
function moveInDirection(cur, list, key) {
    const a = centre(cur);
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
    let best, bs = Infinity;
    for (const e of list) {
        if (e === cur)
            continue;
        const c = centre(e), dx = c.x - a.x, dy = c.y - a.y, dist = Math.hypot(dx, dy);
        const along = (dx * dir[0] + dy * dir[1]) / dist;
        if (along < 0.5)
            continue; // within about 60 degrees of the arrow
        const score = dist / along; // prefer near and straight ahead
        if (score < bs) {
            bs = score;
            best = e;
        }
    }
    return best;
}
export function initKeys() {
    let lastWasKey = false;
    document.addEventListener("pointerdown", () => { lastWasKey = false; }, true);
    document.addEventListener("keydown", () => { lastWasKey = true; }, true);
    // when spots appear and the player is on the keyboard, put focus on the one nearest the middle of the board
    const layer = document.getElementById("layer-hot");
    if (layer) {
        let had = false;
        new MutationObserver(() => {
            const has = layer.childElementCount > 0 || document.querySelector(".tile.selectable") !== null;
            if (has && !had && lastWasKey && !dialogOpen()) {
                const board = document.getElementById("board").getBoundingClientRect();
                const list = [...document.querySelectorAll(SPOTS)];
                nearest({ x: board.x + board.width / 2, y: board.y + board.height / 2 }, list)?.focus();
            }
            had = has;
        }).observe(layer, { childList: true });
    }
    // key hints for screen readers and tooltips, kept up to date as the action bar is redrawn
    const bar = document.getElementById("actionbar");
    if (bar) {
        const decorate = () => {
            for (const [key, re] of ACTIONS) {
                const b = find(re);
                if (b && !b.dataset.keyed) {
                    b.dataset.keyed = "1";
                    b.setAttribute("aria-keyshortcuts", key);
                    b.title = `${b.title ? b.title + " " : ""}(key ${key})`.trim();
                }
            }
            const roll = bar.querySelector(".btn-roll");
            if (roll && !roll.dataset.keyed) {
                roll.dataset.keyed = "1";
                roll.setAttribute("aria-keyshortcuts", "R");
                roll.title = "Roll the dice (key R)";
            }
            const end = find(/^End turn/);
            if (end && !end.dataset.keyed) {
                end.dataset.keyed = "1";
                end.setAttribute("aria-keyshortcuts", "E");
                end.title = "End your turn (key E)";
            }
        };
        new MutationObserver(decorate).observe(bar, { childList: true, subtree: true });
        decorate();
    }
    document.addEventListener("keydown", (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey)
            return;
        const t = e.target;
        const typing = t.matches?.("input, textarea, select, [contenteditable]");
        // arrows inside a card picker (trade, bank, Corner, Stockpile): move to the next card and pick it
        const pick = t.closest?.(".pick");
        if (pick && e.key.startsWith("Arrow")) {
            const cards = [...pick.querySelectorAll(".pick-card:not(:disabled)")];
            const i = cards.indexOf(t);
            if (i >= 0 && cards.length > 1) {
                const step = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1;
                const next = cards[(i + step + cards.length) % cards.length];
                e.preventDefault();
                next.focus();
                next.click();
            }
            return;
        }
        if (!onGameScreen() || typing || dialogOpen())
            return;
        // arrows on the board
        if (e.key.startsWith("Arrow")) {
            const list = [...document.querySelectorAll(SPOTS)];
            if (!list.length)
                return;
            e.preventDefault();
            const active = document.activeElement;
            if (active && active.matches(SPOTS)) {
                const same = list.filter((x) => x.getAttribute("class")?.split(" ")[0] === active.getAttribute("class")?.split(" ")[0]);
                moveInDirection(active, same.length ? same : list, e.key)?.focus();
            }
            else {
                const board = document.getElementById("board").getBoundingClientRect();
                nearest({ x: board.x + board.width / 2, y: board.y + board.height / 2 }, list)?.focus();
            }
            return;
        }
        const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        if (key === "m") {
            setMuted(!isMuted());
            sfx.click();
            return;
        }
        if (key === "h" || key === "?") {
            document.getElementById("rules-btn")?.click();
            return;
        }
        let target;
        if (key === "r")
            target = document.querySelector("#actionbar .btn-roll") ?? undefined;
        else if (key === "e")
            target = find(/^End turn/);
        else {
            const hit = ACTIONS.find(([k]) => k === key);
            if (hit)
                target = find(hit[1]);
        }
        if (target && !target.disabled) {
            e.preventDefault();
            target.click();
        }
    });
}
