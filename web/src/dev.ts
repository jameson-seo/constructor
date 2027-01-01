// Scenario gallery support (open web/dev.html). Every screen state that is hard to reach in a real
// game (a 7 with 12 cards, Fast-track with four blueprints, the tallest left column, the win screen)
// is built here from a captured real game, rendered by the real UI, and checked for layout problems.
// index.html?dev=<id> shows one scenario without touching the server.

import { store } from "./store.js";
import { computeLayout } from "./geometry.js";
import { setView } from "./home.js";
import type { Colour, DevKind, GameState, Legal, LogEntry, Mode, Phase, Resources, Topology } from "./types.js";

export interface Fixture { seed: number; topology: Topology; setup: GameState; mid: GameState; end: GameState }
interface Built { state: GameState; humans?: Colour[]; mode?: Mode; log?: LogEntry[]; after?: () => void }
export interface Scenario { id: string; title: string; build: (f: Fixture) => Built }
export interface Problem { check: string; detail: string }

const ME: Colour = "Blue";
/** a few turns of an ordinary game, for scenarios that show the log */
const TURN_LOG: LogEntry[] = [
  { text: "Cobalt rolled 8.", colour: "Red" }, { text: "Cobalt received 1 Steel.", colour: "Red" },
  { text: "Violet built a road.", colour: "Orange" },
  { text: "Amber traded 4 Concrete to the bank for 1 Glass.", colour: "Yellow" },
  { text: "Rose rolled 6.", colour: "Blue" }, { text: "Rose received 2 Power.", colour: "Blue" },
  { text: "Rose built a cabin.", colour: "Blue" },
];
const RATES = { BRICK: 4, ENERGY: 4, GLASS: 4, HEAT: 4, WIFI: 4 };
const SOME = (n: number, from = 0): number[] => Array.from({ length: n }, (_, i) => from + i);
const EMPTY_LEGAL: Required<Legal> = {
  vertices: [], roll: false, play: [], discard: 0, tiles: [], victims: [], residences: [], roads: [], improve: [],
  bank: [], tradePartners: [], bankRates: RATES, devBuy: false, freeRoads: 0, endTurn: false, respond: false,
};
const ACTION_LEGAL: Legal = {
  roads: SOME(6, 4), residences: SOME(5, 10), improve: SOME(3, 20), bank: ["BRICK"], tradePartners: ["Red", "Orange", "Yellow"],
  bankRates: { BRICK: 4, ENERGY: 3, GLASS: 2, HEAT: 4, WIFI: 4 }, devBuy: true, endTurn: true,
};

interface Opts { phase?: Phase; legal?: Legal; resources?: Partial<Resources>; dev?: Partial<Record<DevKind, number>>; mutate?: (s: GameState) => void; awaiting?: Colour }

/** a copy of the mid-game where it is the human's turn in `phase` with the given legal moves */
function turn(f: Fixture, o: Opts = {}): GameState {
  const s: GameState = structuredClone(f.mid);
  s.phase = o.phase ?? "ACTION";
  s.awaiting = s.currentBuilder = o.awaiting ?? ME;
  s.legal = { ...EMPTY_LEGAL, ...(o.legal ?? {}) };
  const me = s.builders.find((b) => b.colour === ME)!;
  if (o.resources) Object.assign(me.resources, o.resources);
  if (o.dev) { Object.assign(me.devCards, o.dev); me.devCount = Object.values(me.devCards).reduce((a, b) => a + b, 0); }
  o.mutate?.(s);
  return s;
}

const longLog = (): LogEntry[] => Array.from({ length: 28 }, (_, i) => ({
  text: i % 4 === 0 ? "Cobalt traded 4 Concrete to the bank for 1 Timber." : i % 4 === 1 ? "Rose moved the Inspector to the 10 Power tile and stole a card from Violet." : i % 4 === 2 ? "Amber built a road." : "Violet received 2 Steel.",
  colour: (["Blue", "Red", "Orange", "Yellow"] as Colour[])[i % 4]!,
}));

const ALL_PLANS: Partial<Record<DevKind, number>> = { KNIGHT: 1, YEAR_OF_PLENTY: 1, MONOPOLY: 1, ROAD_BUILDING: 1, VICTORY_POINT: 2 };

export const scenarios: Scenario[] = [
  { id: "setup", title: "Setup: place your first cabin", build: (f) => ({ state: f.setup, humans: [ME] }) },
  { id: "roll", title: "Your turn: roll", build: (f) => ({ state: turn(f, { phase: "ROLL", legal: { roll: true } }) }) },
  { id: "roll-inspector", title: "Roll, with an Inspector to play first", build: (f) => ({ state: turn(f, { phase: "ROLL", legal: { roll: true, play: ["KNIGHT"] }, dev: { KNIGHT: 1 } }) }) },
  { id: "action", title: "Action: everything affordable", build: (f) => ({ state: turn(f, { legal: ACTION_LEGAL, resources: { BRICK: 4, ENERGY: 4, GLASS: 4, HEAT: 3, WIFI: 3 } }), log: TURN_LOG }) },
  { id: "action-broke", title: "Action: nothing affordable", build: (f) => ({ state: turn(f, { legal: { endTurn: true }, resources: { BRICK: 0, ENERGY: 0, GLASS: 0, HEAT: 0, WIFI: 0 } }) }) },
  { id: "action-road", title: "Placing a road", build: (f) => ({ state: turn(f, { legal: ACTION_LEGAL }), mode: "road" }) },
  { id: "action-cabin", title: "Placing a cabin", build: (f) => ({ state: turn(f, { legal: ACTION_LEGAL }), mode: "basement" }) },
  { id: "action-upgrade", title: "Upgrading (cabin to block to tower)", build: (f) => ({ state: turn(f, { legal: ACTION_LEGAL }), mode: "upgrade" }) },
  { id: "fast-track", title: "Fast-track: 2 free roads", build: (f) => ({ state: turn(f, { legal: { ...ACTION_LEGAL, freeRoads: 2 }, mutate: (s) => { s.freeRoads = 2; } }), mode: "road" }) },
  { id: "blueprints", title: "Holding every blueprint, all playable", build: (f) => ({ state: turn(f, { legal: { ...ACTION_LEGAL, play: ["KNIGHT", "YEAR_OF_PLENTY", "MONOPOLY", "ROAD_BUILDING"] }, dev: ALL_PLANS }) }) },
  { id: "move-inspector", title: "A 7: move the Inspector", build: (f) => ({ state: turn(f, { phase: "MOVE_GEESE", legal: { tiles: SOME(18, 1) } }) }) },
  { id: "steal", title: "A 7: pick a firm to steal from", build: (f) => ({ state: turn(f, { phase: "STEAL", legal: { victims: ["Red", "Orange", "Yellow"] } }) }) },
  { id: "discard", title: "A 7: drop half of 14 cards", build: (f) => ({ state: turn(f, { phase: "DISCARD", legal: { discard: 7 }, resources: { BRICK: 4, ENERGY: 3, GLASS: 2, HEAT: 3, WIFI: 2 } }) }) },
  { id: "trade-dialog", title: "Trade pop-up", build: (f) => { const state = turn(f, { legal: ACTION_LEGAL, resources: { BRICK: 2, ENERGY: 1, GLASS: 0, HEAT: 3, WIFI: 1 } }); return { state, after: async () => { (await import("./dialogs.js")).openTrade(state, ME); } }; } },
  { id: "bank-dialog", title: "Bank pop-up with harbours", build: (f) => { const state = turn(f, { legal: ACTION_LEGAL, resources: { BRICK: 5, ENERGY: 3, GLASS: 2, HEAT: 1, WIFI: 4 } }); return { state, after: async () => { (await import("./dialogs.js")).openBank(state, ME); } }; } },
  { id: "card-dialog", title: "Stockpile pop-up", build: (f) => { const state = turn(f, { legal: ACTION_LEGAL, dev: ALL_PLANS }); return { state, after: async () => { (await import("./dialogs.js")).openCard("YEAR_OF_PLENTY", state.builders.find((b) => b.colour === ME)!.resources); } }; } },
  { id: "corner-dialog", title: "Corner pop-up (pick the material to take)", build: (f) => { const state = turn(f, { legal: ACTION_LEGAL, dev: ALL_PLANS, resources: { BRICK: 2, ENERGY: 0, GLASS: 5, HEAT: 1, WIFI: 3 } }); return { state, after: async () => { (await import("./dialogs.js")).openCard("MONOPOLY", state.builders.find((b) => b.colour === ME)!.resources); } }; } },
  { id: "respond", title: "A firm offers you a trade", build: (f) => ({ state: turn(f, { phase: "TRADE_RESPONSE", legal: { respond: true }, resources: { BRICK: 1, ENERGY: 0, GLASS: 3, HEAT: 2, WIFI: 0 }, mutate: (s) => { s.pendingTrade = { from: "Red", to: ME, give: "GLASS", take: "BRICK" }; } }) }) },
  { id: "bots-thinking", title: "A bot is playing", build: (f) => ({ state: turn(f, { phase: "ROLL", awaiting: "Red" }) }) },
  { id: "spectator", title: "Four bots, you watch", build: (f) => ({ state: turn(f, { phase: "ROLL", awaiting: "Red" }), humans: [] }) },
  { id: "hotseat", title: "Hot-seat: two people share the screen", build: (f) => ({ state: turn(f, { legal: ACTION_LEGAL, awaiting: "Red" }), humans: ["Blue", "Red"] }) },
  { id: "crowded", title: "Tallest left column: every firm tagged, big hand", build: (f) => ({ state: turn(f, { legal: ACTION_LEGAL, resources: { BRICK: 9, ENERGY: 11, GLASS: 10, HEAT: 12, WIFI: 8 }, dev: ALL_PLANS, mutate: (s) => { s.longestRoad = ME; s.largestArmy = "Red"; for (const b of s.builders) { b.devCount = 4; b.knights = 3; b.roadLength = 8; b.hiddenPoints = 2; } } }) }) },
  { id: "big-numbers", title: "Two-digit counts and points", build: (f) => ({ state: turn(f, { legal: ACTION_LEGAL, resources: { BRICK: 19, ENERGY: 19, GLASS: 19, HEAT: 19, WIFI: 19 }, mutate: (s) => { for (const b of s.builders) { b.points = 9; b.hiddenPoints = 1; } } }) }) },
  { id: "towers", title: "A built-up board with towers", build: (f) => ({ state: turn(f, { legal: ACTION_LEGAL, mutate: (s) => { s.vertices.filter((v) => v.owner).forEach((v, i) => { v.type = i % 3 === 0 ? "T" : i % 3 === 1 ? "H" : "B"; }); } }) }) },
  { id: "long-log", title: "Log full of long lines", build: (f) => ({ state: turn(f, { legal: ACTION_LEGAL }), log: longLog() }) },
  { id: "stats-open", title: "Stats pop-up open", build: (f) => ({ state: turn(f, { legal: ACTION_LEGAL }), after: () => document.querySelector<HTMLElement>(".stats-btn")?.click() }) },
  { id: "menu-open", title: "Game menu open", build: (f) => ({ state: turn(f, { legal: ACTION_LEGAL }), after: () => document.getElementById("hud-menu-btn")?.click() }) },
  { id: "win-bot", title: "A bot wins", build: (f) => ({ state: f.end, humans: [ME] }) },
  { id: "win-you", title: "You win", build: (f) => ({ state: { ...structuredClone(f.end), winner: ME }, humans: [ME] }) },
  { id: "game-over-board", title: "Game over, win pop-up closed", build: (f) => ({ state: f.end, humans: [ME], after: () => (document.getElementById("win-dialog") as HTMLDialogElement | null)?.close() }) },
];

export async function loadFixture(): Promise<Fixture> {
  return (await fetch("/dev/fixture.json")).json();
}

/** show a scenario in the real game screen */
export async function runScenario(id: string, f: Fixture): Promise<void> {
  const sc = scenarios.find((s) => s.id === id);
  if (!sc) throw new Error(`unknown scenario ${id}`);
  const built = sc.build(f);
  store.set({
    layout: computeLayout(f.topology, 60),
    game: { state: built.state, humans: built.humans ?? [ME], seed: f.seed, board: "random" },
    log: built.log ?? [{ text: "Scenario preview.", colour: null }],
    fresh: { vertices: new Set(), edges: new Set() },
    mode: built.mode ?? null,
    busy: false,
  });
  setView("game", { zoom: false });
  store.set({ busy: false }); // draw once more now the game screen is showing (waiting pop-ups open on it)
  await new Promise((r) => setTimeout(r, 450));
  await built.after?.();
  await new Promise((r) => setTimeout(r, 350));
}

// ------------------------------------------------------------------ layout checks

const visible = (e: Element): boolean => {
  const r = e.getBoundingClientRect();
  const cs = getComputedStyle(e);
  return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && cs.opacity !== "0";
};
const overlap = (a: DOMRect, b: DOMRect): number => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const name = (e: Element): string => (e.id ? `#${e.id}` : e.className && typeof e.className === "string" ? `.${e.className.split(" ")[0]}` : e.tagName.toLowerCase()) + (e.textContent ? ` "${e.textContent.trim().slice(0, 24)}"` : "");

/** the nearest ancestor that draws a box (border or background) around a piece of text */
function boxOf(e: Element): Element | null {
  for (let p: Element | null = e; p && p !== document.body; p = p.parentElement) {
    const cs = getComputedStyle(p);
    const bg = cs.backgroundColor;
    if (parseFloat(cs.borderTopWidth) > 0 || (bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent")) return p;
  }
  return null;
}

const errors: string[] = [];
window.addEventListener("error", (e) => errors.push(e.message));
window.addEventListener("unhandledrejection", (e) => errors.push(String(e.reason)));

export function runChecks(): Problem[] {
  const out: Problem[] = [];
  const add = (check: string, detail: string): void => { if (out.length < 12) out.push({ check, detail }); };
  const vw = innerWidth, vh = innerHeight;
  const bar = document.getElementById("actionbar")!;

  // 1. the action bar is one line and on screen
  const kids = [...bar.children].filter((c) => !c.classList.contains("bar-float") && visible(c));
  if (kids.length) {
    const tops = kids.map((c) => c.getBoundingClientRect().top);
    if (vw > 760 && Math.max(...tops) - Math.min(...tops) > 14) add("action bar", "wraps onto two lines");
  }
  const br = bar.getBoundingClientRect();
  if (br.left < 0 || br.right > vw + 1 || br.bottom > vh + 1) add("action bar", `off screen (${Math.round(br.left)}..${Math.round(br.right)} of ${vw})`);

  // 2. things that must not sit on top of each other
  const groups: [string, Element[]][] = [
    ["action bar", [bar]],
    ["prompt strip", [...document.querySelectorAll(".bar-float > *")]],
    ["left panels", [...document.querySelectorAll(".hud-left .panel")]],
    ["right panels", [...document.querySelectorAll(".hud-right .panel")]],
    ["stats button", [...document.querySelectorAll(".stats-btn")]],
    ["top chips", [...document.querySelectorAll(".hud-top > *:not(.hud-menu)")]],
    ["dice", [...document.querySelectorAll("#dice")]],
  ];
  const vis = groups.map(([n, els]): [string, DOMRect[], Element[]] => { const v = els.filter(visible); return [n, v.map((e) => e.getBoundingClientRect()), v]; });
  for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
    for (let a = 0; a < vis[i]![1].length; a++) for (let b = 0; b < vis[j]![1].length; b++) {
      const o = overlap(vis[i]![1][a]!, vis[j]![1][b]!);
      if (o > 60) add("overlap", `${vis[i]![0]} (${name(vis[i]![2][a]!)}) covers ${vis[j]![0]} (${name(vis[j]![2][b]!)}) by ${Math.round(o)}px²`);
    }
  }
  // the left column must end above the bar
  const left = document.querySelector(".hud-left");
  if (left && visible(left)) {
    const last = [...left.querySelectorAll(".panel")].filter(visible).pop();
    if (last && last.getBoundingClientRect().bottom > br.top + 2 && getComputedStyle(left).flexDirection === "column") add("left column", `runs ${Math.round(last.getBoundingClientRect().bottom - br.top)}px under the action bar`);
  }

  // 3. text spilling out of its box (cut off, or poking out)
  const roots = [...document.querySelectorAll(".hud-left, .hud-right, #actionbar, .hud-top, .dice, dialog[open]")].filter(visible);
  const seen = new Set<Element>();
  for (const root of roots) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || seen.has(el) || !n.textContent?.trim() || el.closest("svg, #bg-shapes, [hidden]") || !visible(el)) continue;
      seen.add(el);
      const box = boxOf(el);
      if (!box || box.tagName === "DIALOG") continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const t = range.getBoundingClientRect(), b = box.getBoundingClientRect();
      if (t.width && (t.right > b.right + 1.5 || t.left < b.left - 1.5)) add("text overflow", `${name(el)} sticks out of ${name(box)} by ${Math.round(Math.max(t.right - b.right, b.left - t.left))}px`);
    }
  }

  // 4. open pop-ups fit the window
  for (const d of document.querySelectorAll<HTMLDialogElement>("dialog[open]")) {
    const r = d.getBoundingClientRect();
    if (r.top < -1 || r.left < -1 || r.right > vw + 1 || r.bottom > vh + 1) add("pop-up", `${name(d)} does not fit the window (${Math.round(r.width)}x${Math.round(r.height)} in ${vw}x${vh})`);
  }

  // 5. buildings stay put: visible, not faded in again, and nothing on the board bobbing
  const pieces = [...document.querySelectorAll<SVGElement>("#board .piece")];
  const faded = pieces.filter((p) => parseFloat(getComputedStyle(p).opacity) < 0.99).length;
  if (faded) add("board", `${faded} of ${pieces.length} buildings are faded or hidden`);
  const moving = [...document.querySelectorAll<SVGElement>("#board .piece, #board .geese, #board .tile")].filter((p) => { const a = getComputedStyle(p).animationName; return a !== "none" && !/^(tile-flash|tile-ring|geese-shake|pop)/.test(a); });
  if (moving.length) add("board", `${moving.length} board parts have a stray animation (${getComputedStyle(moving[0]!).animationName})`);

  // 6. nothing threw
  for (const e of errors) add("script error", e);
  return out;
}
