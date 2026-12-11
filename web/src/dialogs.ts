// The modal dialogs: new game, trade, bank, answering an offer, and game over.
// They only collect choices; main.js sends the resulting commands.

import { RESOURCES, RESOURCE_NAMES, COLOURS, DEV, fac } from "./store.js";
import { initTutorial } from "./tutorial.js";
import { resIcon } from "./panels.js";
import { $ } from "./dom.js";
import type { Builder, Colour, DevKind, Difficulty, Game, GameState, Resource, Resources, SaveEntry } from "./types.js";
import { listSaves, deleteSave, downloadSave, parseSaveFile, formatSavedAt } from "./saves.js";

const dlg = (id: string) => $<HTMLDialogElement>(id);
const sel = (id: string) => $<HTMLSelectElement>(id);
const btn = (id: string) => $<HTMLButtonElement>(id);
const inp = (id: string) => $<HTMLInputElement>(id);

type Option = [value: string, label: string, disabled?: boolean | null | undefined];
function fillSelect(select: HTMLSelectElement, options: Option[], selected?: string): void {
  select.replaceChildren();
  for (const [value, label, disabled] of options) {
    const o = document.createElement("option");
    o.value = value;
    o.textContent = label;
    o.disabled = Boolean(disabled);
    select.append(o);
  }
  if (selected !== undefined) select.value = selected;
}

const resourceOptions = (hand: Resources | null, needCount: number): Option[] =>
  RESOURCES.map((r): Option => [r, hand ? `${RESOURCE_NAMES[r]} (you have ${hand[r]})` : RESOURCE_NAMES[r], hand ? hand[r] < needCount : false]);

interface PickItem { res: Resource; big: string; small: string; badge?: string; disabled: boolean }

/** radio-style cards that write their choice into a (hidden) select, so the submit code stays the same */
function buildPick(container: HTMLElement, select: HTMLSelectElement, items: PickItem[]): void {
  const paint = (): void => container.querySelectorAll<HTMLElement>(".pick-card").forEach((c) => c.setAttribute("aria-checked", String(c.dataset.res === select.value)));
  container.replaceChildren(...items.map((it) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pick-card";
    b.dataset.res = it.res;
    b.setAttribute("role", "radio");
    b.setAttribute("aria-label", `${RESOURCE_NAMES[it.res]}, ${it.small}`);
    b.disabled = it.disabled;
    b.append(resIcon(it.res), el("b", "", it.big), el("small", "", it.small));
    if (it.badge) b.append(el("em", "", it.badge));
    b.addEventListener("click", () => { select.value = it.res; select.dispatchEvent(new Event("change")); paint(); });
    return b;
  }));
  paint();
}

let openTutorial: () => void = () => {};

export interface DialogHandlers {
  hasGame: () => boolean;
  onStart: (options: object) => Promise<string | null>;
  onLoad: (entry: SaveEntry) => Promise<string | null>;
  onNewGame: () => void;
  onTrade: (t: { colour: string; give: string; take: string }) => void;
  onBank: (t: { give: string; take: string }) => void;
  onCard: (kind: DevKind, first: string, second: string) => void;
  onRespond: (accept: boolean) => void;
  onDiscard: (cards: Partial<Resources>) => void;
}

export function initDialogs(h: DialogHandlers): void {
  openTutorial = initTutorial();
  // close buttons
  document.querySelectorAll("dialog [data-close]").forEach((b) => b.addEventListener("click", () => b.closest("dialog")!.close()));

  // ----- start: how many real players, the rest are computers -----
  const startForm = $("start-form");
  const seg = (id: string, onPick: (n: number) => void) => {
    const box = $(id);
    box.replaceChildren(...[0, 1, 2, 3, 4].map((n) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = String(n);
      b.dataset.n = String(n);
      b.addEventListener("click", () => onPick(n));
      return b;
    }));
  };
  seg("seg-humans", (n) => setHumans(n));
  $("seg-level").replaceChildren(...LEVELS.map(([key, label, tip]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.dataset.level = key;
    b.title = tip;
    b.addEventListener("click", () => setLevel(key));
    return b;
  }));
  setLevel(level);
  $("discard-form").addEventListener("submit", (e) => { e.preventDefault(); discardSubmit(h.onDiscard); });
  dlg("discard-dialog").addEventListener("cancel", (e) => e.preventDefault()); // a 7 cannot be ignored
  $("discard-auto").addEventListener("click", discardSuggest);
  seg("seg-bots", (n) => setHumans(4 - n)); // the two rows always add up to four
  startForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const options = { humans: chosen().sort().map((i) => COLOURS[i]!), board: "random", difficulty: level };
    try { localStorage.setItem("constructor.level", level); } catch { /* private window */ }
    const err = $("start-error");
    err.hidden = true;
    btn("start-submit").disabled = true;
    const message = await h.onStart(options);
    btn("start-submit").disabled = false;
    if (message) {
      err.textContent = message;
      err.hidden = false;
    } else {
      dlg("start-dialog").close();
    }
  });

  // ----- load a saved game -----
  const loadError = (message: string | null) => {
    $("load-error").textContent = message ?? "";
    $("load-error").hidden = !message;
  };
  const chooseSave = async (entry: SaveEntry) => {
    loadError(null);
    const message = await h.onLoad(entry);
    if (message) loadError(message);
    else dlg("load-dialog").close();
  };
  $("load-list").addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button[data-action]");
    if (!button) return;
    const entry = listSaves().find((s) => s.id === button.dataset.id);
    if (!entry) return;
    if (button.dataset.action === "load") chooseSave(entry);
    if (button.dataset.action === "download") downloadSave(entry);
    if (button.dataset.action === "delete") {
      deleteSave(entry.id!);
      renderSaves();
    }
  });
  inp("load-file").addEventListener("change", async (e) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const entry = parseSaveFile(await file.text());
    if (entry) chooseSave(entry);
    else loadError("That file is not a UW Constructor save.");
  });
  dlg("load-dialog").addEventListener("close", () => loadError(null));

  // ----- trade with a builder -----
  $("trade-form").addEventListener("submit", (e) => {
    e.preventDefault();
    dlg("trade-dialog").close();
    h.onTrade({ colour: sel("trade-partner").value, give: sel("trade-give").value, take: sel("trade-take").value });
  });

  sel("trade-partner").addEventListener("change", () => refreshTradePartner());

  // ----- bank -----
  $("bank-form").addEventListener("submit", (e) => {
    e.preventDefault();
    dlg("bank-dialog").close();
    h.onBank({ give: sel("bank-give").value, take: sel("bank-take").value });
  });

  // ----- Stockpile / Corner: pick the materials -----
  $("card-form").addEventListener("submit", (e) => {
    e.preventDefault();
    dlg("card-dialog").close();
    h.onCard(cardKind, sel("card-first").value, sel("card-second").value);
  });

  // ----- answering an offer -----
  $("respond-accept").addEventListener("click", () => { dlg("respond-dialog").close(); h.onRespond(true); });
  $("respond-decline").addEventListener("click", () => { dlg("respond-dialog").close(); h.onRespond(false); });
  dlg("respond-dialog").addEventListener("cancel", (e) => e.preventDefault());

  // ----- game over -----
  $("win-again").addEventListener("click", () => { dlg("win-dialog").close(); h.onNewGame(); });
}

const LEVELS = [
  ["easy", "Easy", "Computers skip blueprints and the bank, take any trade and play carelessly"],
  ["normal", "Normal", "A solid all-round computer"],
  ["hard", "Hard", "Computers go after whoever is winning"],
];
let level: string = (() => { try { const v = localStorage.getItem("constructor.level"); return LEVELS.some(([k]) => k === v) ? v! : "normal"; } catch { return "normal"; } })();
function setLevel(key: string): void {
  level = key;
  document.querySelectorAll<HTMLElement>("#seg-level button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.level === key)));
}

// ----- a 7: pick which cards to drop -----
const drop: { owed: number; hand: Resources; take: Resources } = { owed: 0, hand: emptyResources(), take: emptyResources() };
function emptyResources(): Resources { return { BRICK: 0, ENERGY: 0, GLASS: 0, HEAT: 0, WIFI: 0 }; }
function dropCount(): number { return Object.values(drop.take).reduce((a, b) => a + b, 0); }
function renderDrop(): void {
  const picked = dropCount();
  $("discard-text").textContent = picked < drop.owed ? `Choose ${drop.owed - picked} more` : picked === drop.owed ? "Ready. Press Drop cards." : "Too many chosen.";
  btn("discard-go").disabled = picked !== drop.owed;
  $("discard-grid").replaceChildren(...RESOURCES.map((r) => {
    const row = el("div", "discard-row");
    row.dataset.res = r;
    const info = el("div", "discard-info");
    info.append(resIcon(r), el("b", "", RESOURCE_NAMES[r]), el("small", "", `you have ${drop.hand[r]}`));
    const minus = el("button", "btn discard-step", "−"), plus = el("button", "btn discard-step", "+");
    minus.type = plus.type = "button";
    minus.disabled = !drop.take[r];
    plus.disabled = drop.take[r] >= drop.hand[r] || picked >= drop.owed;
    minus.setAttribute("aria-label", `Keep one more ${RESOURCE_NAMES[r]}`);
    plus.setAttribute("aria-label", `Drop one ${RESOURCE_NAMES[r]}`);
    minus.addEventListener("click", () => { drop.take[r]--; renderDrop(); });
    plus.addEventListener("click", () => { drop.take[r]++; renderDrop(); });
    const left = drop.hand[r] - drop.take[r];
    const out = el("div", "discard-amount");
    out.append(el("span", "discard-drop", drop.take[r] ? `−${drop.take[r]}` : ""), el("b", "", `keep ${left}`));
    row.append(info, minus, out, plus);
    return row;
  }));
}
function discardSuggest(): void {
  // drop from the biggest piles first
  drop.take = emptyResources();
  const left = { ...drop.hand };
  for (let k = 0; k < drop.owed; k++) {
    const r = RESOURCES.slice().sort((a, b) => left[b] - left[a])[0]!;
    left[r]--; drop.take[r]++;
  }
  renderDrop();
}
export function showDiscard(state: GameState): void {
  const who = state.builders.find((b) => b.colour === state.awaiting)!;
  drop.owed = state.legal.discard ?? 0;
  drop.hand = { ...who.resources };
  drop.take = emptyResources();
  $("discard-title").textContent = `${fac(who.colour)}: a 7! Drop ${drop.owed} cards`;
  renderDrop();
  if (!dlg("discard-dialog").open) dlg("discard-dialog").showModal();
}
async function discardSubmit(onDiscard: DialogHandlers["onDiscard"]): Promise<void> {
  if (dropCount() !== drop.owed) return;
  const cards: Partial<Resources> = Object.fromEntries(Object.entries(drop.take).filter(([, n]) => n > 0));
  dlg("discard-dialog").close();
  await onDiscard(cards);
}

const seatCount: { humans: number; picks: number[] } = { humans: 1, picks: [3, 2, 1, 0] }; // picks: most recent last; the last N are the real players
const chosen = () => seatCount.picks.slice(seatCount.humans === 0 ? 4 : -seatCount.humans);
const SEAT_NAMES: Record<Colour, string> = { Blue: "Cobalt", Red: "Crimson", Orange: "Amber", Yellow: "Gold" };
const SEAT_COLOURS: Record<Colour, string> = { Blue: "#ff6b9d", Red: "#3b9be6", Orange: "#7a4fe0", Yellow: "#ff9d4d" };

function setHumans(n: number): void {
  seatCount.humans = n;
  document.querySelectorAll<HTMLElement>("#seg-humans button").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.n) === n)));
  document.querySelectorAll<HTMLElement>("#seg-bots button").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.n) === 4 - n)));
  $("seats").replaceChildren(...COLOURS.map((c, i) => {
    const mine = n > 0 && chosen().includes(i);
    const s = document.createElement("button");
    s.type = "button";
    s.className = `seat ${mine ? "human" : "bot"}`;
    s.style.setProperty("--c", SEAT_COLOURS[c]);
    s.disabled = n === 0;
    s.setAttribute("aria-pressed", String(mine));
    s.title = n === 0 ? "" : "Play as " + SEAT_NAMES[c];
    s.innerHTML = `<b>${SEAT_NAMES[c]}</b><small>${mine ? (n === 1 ? "You" : "Player") : "Bot"}</small>`;
    s.addEventListener("click", () => { seatCount.picks = [...seatCount.picks.filter((p) => p !== i), i]; setHumans(seatCount.humans); });
    return s;
  }));
  $("level-row").hidden = n === 4;
  $("seat-note").textContent = n === 0 ? "No real players: sit back and watch four bots play." : n === 1 ? "You play against three bots. Tap a firm to choose your colour." : n === 4 ? "Four people share this screen, one turn at a time." : `${n} people share this screen and play against ${4 - n} bot${4 - n === 1 ? "" : "s"}. Tap firms to change who plays.`;
}

/** @param mode "solo" | "hotseat2" | "hotseat4" | "watch" (preselects how many real players) */
export function openStart(mode: string, replacesGame = false): void {
  const d = dlg("start-dialog");
  const presets: Record<string, number> = { solo: 1, hotseat2: 2, hotseat4: 4, watch: 0 };
  setHumans(presets[mode] ?? seatCount.humans);
  setLevel(level);
  $("start-error").hidden = true;
  $("start-warning").hidden = !replacesGame;
  if (!d.open) d.showModal();
}

function renderSaves(): void {
  const saves = listSaves();
  const list = $("load-list");
  list.replaceChildren();
  $("load-empty").hidden = saves.length > 0;
  for (const s of saves) {
    const li = document.createElement("li");
    li.className = "save-row";
    const text = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = s.summary || `Game ${s.seed}`;
    const meta = document.createElement("span");
    meta.className = "muted";
    meta.textContent = `${formatSavedAt(s)}, ${s.board === "classic" ? "classic" : "random"} board, seed ${s.seed}`;
    text.append(title, meta);
    const actions = document.createElement("div");
    actions.className = "save-actions";
    for (const [action, label] of [["load", "Load"], ["download", "Download"], ["delete", "Delete"]]) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `btn ${action === "load" ? "btn-primary" : "btn-ghost"}`;
      b.dataset.action = action;
      b.dataset.id = s.id ?? "";
      b.textContent = label;
      actions.append(b);
    }
    li.append(text, actions);
    list.append(li);
  }
}

export function openLoad(): void {
  renderSaves();
  $("load-error").hidden = true;
  const d = dlg("load-dialog");
  if (!d.open) d.showModal();
}

export function openHelp(): void {
  openTutorial();
}

let tradeState: GameState | null = null;

// the take list only offers what the chosen firm actually holds, and says how many
function refreshTradePartner(): void {
  if (!tradeState) return;
  const partner = tradeState.builders.find((b) => b.colour === sel("trade-partner").value);
  if (!partner) return;
  const held = partner.resources;
  const total = RESOURCES.reduce((n, r) => n + held[r], 0);
  $("trade-partner-hand").textContent = total === 0 ? `${fac(partner.colour)} has no cards.` : `${fac(partner.colour)} holds: ${RESOURCES.filter((r) => held[r]).map((r) => `${held[r]} ${RESOURCE_NAMES[r]}`).join(", ")}.`;
  const options: Option[] = RESOURCES.map((r): Option => [r, `${RESOURCE_NAMES[r]} (they have ${held[r]})`, held[r] === 0]);
  const first = RESOURCES.find((r) => held[r] > 0 && r !== sel("trade-give").value) ?? RESOURCES.find((r) => held[r] > 0);
  fillSelect(sel("trade-take"), options, first);
  $("trade-partner-hand").hidden = total !== 0;
  buildPick($("trade-take-pick"), sel("trade-take"), RESOURCES.map((r) => ({ res: r, big: String(held[r]), small: RESOURCE_NAMES[r], disabled: held[r] === 0 })));
  document.querySelectorAll<HTMLElement>("#trade-partner-pick .firm-chip").forEach((c) => c.setAttribute("aria-checked", String(c.dataset.colour === partner.colour)));
  dlg("trade-dialog").querySelector<HTMLButtonElement>("button[type=submit]")!.disabled = total === 0;
}

export function openTrade(state: GameState, me: Colour | null): void {
  tradeState = state;
  const hand = state.builders.find((b) => b.colour === me)!.resources;
  fillSelect(sel("trade-partner"), (state.legal.tradePartners ?? []).map((c): Option => [c, fac(c)]));
  const give = RESOURCES.find((r) => hand[r] > 0);
  fillSelect(sel("trade-give"), resourceOptions(hand, 1), give);
  buildPick($("trade-give-pick"), sel("trade-give"), RESOURCES.map((r) => ({ res: r, big: String(hand[r]), small: RESOURCE_NAMES[r], disabled: hand[r] === 0 })));
  $("trade-partner-pick").replaceChildren(...(state.legal.tradePartners ?? []).map((c) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "firm-chip";
    b.dataset.colour = c;
    b.setAttribute("role", "radio");
    b.style.setProperty("--c", SEAT_COLOURS[c as Colour]);
    b.append(document.createElement("i"), fac(c));
    b.addEventListener("click", () => { sel("trade-partner").value = c; sel("trade-partner").dispatchEvent(new Event("change")); });
    return b;
  }));
  refreshTradePartner();
  dlg("trade-dialog").showModal();
}

let cardKind: DevKind = "MONOPOLY";
export function openCard(kind: DevKind, hand?: Resources): void {
  const two = kind === "YEAR_OF_PLENTY";
  $("card-title").textContent = DEV[kind].name;
  $("card-text").textContent = DEV[kind].text;
  $("card-first-label").textContent = two ? "First material" : "Material";
  fillSelect(sel("card-first"), resourceOptions(null, 0), "GLASS");
  fillSelect(sel("card-second"), resourceOptions(null, 0), "ENERGY");
  $("card-second-field").hidden = !two;
  $("card-hand").replaceChildren();
  // your hand as tappable cards: tap the material you want
  const cards = (): PickItem[] => RESOURCES.map((r) => ({ res: r, big: hand ? String(hand[r]) : "", small: RESOURCE_NAMES[r], disabled: false }));
  $("card-first-hint").textContent = two ? "(tap one; you get 1 of it)" : "(tap one; every firm hands you all of theirs)";
  buildPick($("card-first-pick"), sel("card-first"), cards());
  buildPick($("card-second-pick"), sel("card-second"), cards());
  dlg("card-dialog").dataset.kind = kind;
  cardKind = kind;
  dlg("card-dialog").showModal();
}

export function openBank(state: GameState, me: Colour | null): void {
  const hand = state.builders.find((b) => b.colour === me)!.resources;
  const rates = state.legal.bankRates!;
  $("bank-rate-text").textContent = "The bank takes the rate shown for the material you give and hands you 1 card of your choice. Harbours lower the rate.";
  fillSelect(sel("bank-give"), RESOURCES.map((r) => [r, `${RESOURCE_NAMES[r]}: ${rates[r]} for 1 (you have ${hand[r]})`, hand[r] < rates[r]]), state.legal.bank?.[0]);
  const missing = RESOURCES.find((r) => hand[r] === 0) ?? RESOURCES[0];
  fillSelect(sel("bank-take"), resourceOptions(null, 0), missing);
  buildPick($("bank-give-pick"), sel("bank-give"), RESOURCES.map((r) => ({ res: r, big: String(hand[r]), small: RESOURCE_NAMES[r], badge: `${rates[r]}:1`, disabled: hand[r] < rates[r] })));
  buildPick($("bank-take-pick"), sel("bank-take"), RESOURCES.map((r) => ({ res: r, big: "+1", small: RESOURCE_NAMES[r], disabled: false })));
  $("bank-rates").replaceChildren(...RESOURCES.map((r) => {
    const chip = document.createElement("span");
    chip.className = `rate-chip r${rates[r]}`;
    chip.title = `${RESOURCE_NAMES[r]}: give ${rates[r]} for 1`;
    chip.style.setProperty("--res", `var(--r-${r.toLowerCase()})`);
    chip.append(resIcon(r), `${rates[r]}:1`);
    return chip;
  }));
  dlg("bank-dialog").showModal();
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };

/** a resource card with "you have n -> m" under it */
function tradeCard(kind: "give" | "get", res: Resource, from: number, to: number): HTMLElement {
  const c = el("div", `tcard ${kind}`);
  c.dataset.res = res;
  c.append(el("small", "tcard-kind", kind === "give" ? "You give" : "You get"), resIcon(res), el("b", "", RESOURCE_NAMES[res]));
  const n = el("span", "tcard-have");
  n.append(`you have ${from}`, el("i", "", " → "), el("strong", "", String(to)));
  c.append(n);
  return c;
}

export function showRespond(state: GameState): void {
  const t = state.pendingTrade!;
  const me = state.builders.find((b) => b.colour === t.to)!;
  const hand = me.resources;
  const after = { ...hand, [t.give]: hand[t.give] + 1, [t.take]: hand[t.take] - 1 };
  $("respond-title").textContent = `${fac(t.from)} offers a trade`;
  const body = $("respond-body");
  body.replaceChildren();

  const swap = el("div", "trade-swap");
  swap.append(tradeCard("get", t.give, hand[t.give], after[t.give]), el("span", "swap-arrow", "⇄"), tradeCard("give", t.take, hand[t.take], after[t.take]));
  body.append(swap);

  // your whole hand, so the choice is made with everything in view
  body.append(handRow(hand, [t.give, t.take]));

  const d = dlg("respond-dialog");
  if (!d.open) d.showModal();
}

// a row of chips with every material you hold, the highlighted ones picked out
function handRow(hand: Resources, highlight: Resource[] = []): HTMLElement {
  const row = el("div", "hand-row");
  row.append(el("small", "", "Your hand"));
  for (const r of RESOURCES) {
    const chip = el("span", "hand-chip");
    chip.dataset.res = r;
    chip.classList.toggle("hl", highlight.includes(r));
    chip.append(resIcon(r), el("b", "", String(hand[r])));
    chip.title = RESOURCE_NAMES[r];
    row.append(chip);
  }
  return row;
}

// ----- game over: confetti and where every point came from -----
const CONFETTI_COLOURS = ["#ff6b9d", "#ffd23f", "#18c9a8", "#3b9be6", "#7a4fe0", "#ff9d4d", "#fffaf0"];
const TEAM_COLOURS: Record<Colour, string> = { Blue: "#ff6b9d", Red: "#3b9be6", Orange: "#7a4fe0", Yellow: "#ff9d4d" };

export function pointBreakdown(state: GameState, colour: Colour): [string, number][] {
  const rows: [string, number][] = [];
  const mine = state.vertices.filter((v) => v.owner === colour);
  const count = (type: string) => mine.filter((v) => v.type === type).length;
  const b = state.builders.find((x) => x.colour === colour)!;
  if (count("B")) rows.push([count("B") === 1 ? "Cabin" : `Cabins ×${count("B")}`, count("B")]);
  if (count("H")) rows.push([count("H") === 1 ? "Block" : `Blocks ×${count("H")}`, count("H") * 2]);
  if (count("T")) rows.push([count("T") === 1 ? "Tower" : `Towers ×${count("T")}`, count("T") * 3]);
  if (state.longestRoad === colour) rows.push([`Longest road (${b.roadLength})`, 2]);
  if (state.largestArmy === colour) rows.push([`Largest army (${b.knights})`, 2]);
  if (b.hiddenPoints) rows.push([b.hiddenPoints === 1 ? "Hidden Landmark" : `Hidden Landmarks ×${b.hiddenPoints}`, b.hiddenPoints]);
  return rows;
}

function throwConfetti(host: HTMLElement): void {
  host.replaceChildren();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (let i = 0; i < 70; i++) {
    const p = el("i");
    p.style.setProperty("--x", `${Math.round(Math.random() * 100)}%`);
    p.style.setProperty("--d", `${(Math.random() * 1.6).toFixed(2)}s`);
    p.style.setProperty("--t", `${(2.6 + Math.random() * 2.2).toFixed(2)}s`);
    p.style.setProperty("--r", `${Math.round(Math.random() * 720 - 360)}deg`);
    p.style.setProperty("--s", `${(6 + Math.random() * 8).toFixed(1)}px`);
    p.style.setProperty("--dx", `${Math.round(Math.random() * 120 - 60)}px`);
    p.style.background = CONFETTI_COLOURS[i % CONFETTI_COLOURS.length];
    if (i % 3 === 0) p.style.borderRadius = "50%";
    host.append(p);
  }
}

export function showWin(game: Game): void {
  const { state } = game;
  const winner = state.winner!;
  const d = dlg("win-dialog");
  d.style.setProperty("--win", TEAM_COLOURS[winner] ?? "#ffd23f");
  $("win-kicker").textContent = game.humans.includes(winner) ? "You topped out!" : "Game over";
  $("win-title").textContent = `${fac(winner)} wins!`;
  const box = $("win-scores");
  box.replaceChildren();
  const total = (b: Builder) => b.points + b.hiddenPoints;
  const ranked = [...state.builders].sort((a, c) => total(c) - total(a));
  ranked.forEach((b, i) => {
    const card = el("div", `win-card${b.colour === state.winner ? " winner" : ""}`);
    card.style.setProperty("--c", TEAM_COLOURS[b.colour]);
    const head = el("div", "win-head");
    head.append(el("span", "win-place", i === 0 ? "1st" : i === 1 ? "2nd" : i === 2 ? "3rd" : "4th"),
      el("strong", "", fac(b.colour) + (game.humans.includes(b.colour) ? " (you)" : " (bot)")),
      el("span", "win-total", `${total(b)} pts`));
    card.append(head);
    const chips = el("div", "win-chips");
    for (const [label, pts] of pointBreakdown(state, b.colour)) {
      const chip = el("span", "win-chip");
      chip.append(el("b", "", `+${pts}`), ` ${label}`);
      chips.append(chip);
    }
    card.append(chips);
    box.append(card);
  });
  throwConfetti($("confetti"));
  if (!d.open) d.showModal();
}

export function isOpen(id: string): boolean {
  return (document.getElementById(id) as HTMLDialogElement).open;
}
