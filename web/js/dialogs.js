// The modal dialogs: new game, trade, bank, answering an offer, and game over.
// They only collect choices; main.js sends the resulting commands.

import { RESOURCES, RESOURCE_NAMES, COLOURS, DEV, fac } from "./store.js";
import { initTutorial } from "./tutorial.js";
import { resIcon } from "./panels.js";
import { listSaves, deleteSave, downloadSave, parseSaveFile, formatSavedAt } from "./saves.js";

const $ = (id) => document.getElementById(id);

function fillSelect(select, options, selected) {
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

const resourceOptions = (hand, needCount) =>
  RESOURCES.map((r) => [r, hand ? `${RESOURCE_NAMES[r]} (you have ${hand[r]})` : RESOURCE_NAMES[r], hand && hand[r] < needCount]);

let openTutorial = () => {};

export function initDialogs(h) {
  openTutorial = initTutorial();
  // close buttons
  document.querySelectorAll("dialog [data-close]").forEach((b) => b.addEventListener("click", () => b.closest("dialog").close()));

  // ----- start: how many real players, the rest are computers -----
  const startForm = $("start-form");
  const seg = (id, onPick) => {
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
  seg("seg-bots", (n) => setHumans(4 - n)); // the two rows always add up to four
  startForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const options = { humans: chosen().sort().map((i) => COLOURS[i]), board: "random" };
    const err = $("start-error");
    err.hidden = true;
    $("start-submit").disabled = true;
    const message = await h.onStart(options);
    $("start-submit").disabled = false;
    if (message) {
      err.textContent = message;
      err.hidden = false;
    } else {
      $("start-dialog").close();
    }
  });

  // ----- load a saved game -----
  const loadError = (message) => {
    $("load-error").textContent = message ?? "";
    $("load-error").hidden = !message;
  };
  const chooseSave = async (entry) => {
    loadError(null);
    const message = await h.onLoad(entry);
    if (message) loadError(message);
    else $("load-dialog").close();
  };
  $("load-list").addEventListener("click", (e) => {
    const button = e.target.closest("button[data-action]");
    if (!button) return;
    const entry = listSaves().find((s) => s.id === button.dataset.id);
    if (!entry) return;
    if (button.dataset.action === "load") chooseSave(entry);
    if (button.dataset.action === "download") downloadSave(entry);
    if (button.dataset.action === "delete") {
      deleteSave(entry.id);
      renderSaves();
    }
  });
  $("load-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const entry = parseSaveFile(await file.text());
    if (entry) chooseSave(entry);
    else loadError("That file is not a UW Constructor save.");
  });
  $("load-dialog").addEventListener("close", () => loadError(null));

  // ----- trade with a builder -----
  $("trade-form").addEventListener("submit", (e) => {
    e.preventDefault();
    $("trade-dialog").close();
    h.onTrade({ colour: $("trade-partner").value, give: $("trade-give").value, take: $("trade-take").value });
  });

  $("trade-partner").addEventListener("change", () => refreshTradePartner());

  // ----- bank -----
  $("bank-form").addEventListener("submit", (e) => {
    e.preventDefault();
    $("bank-dialog").close();
    h.onBank({ give: $("bank-give").value, take: $("bank-take").value });
  });

  // ----- Stockpile / Corner: pick the materials -----
  $("card-form").addEventListener("submit", (e) => {
    e.preventDefault();
    $("card-dialog").close();
    h.onCard(cardKind, $("card-first").value, $("card-second").value);
  });

  // ----- answering an offer -----
  $("respond-accept").addEventListener("click", () => { $("respond-dialog").close(); h.onRespond(true); });
  $("respond-decline").addEventListener("click", () => { $("respond-dialog").close(); h.onRespond(false); });
  $("respond-dialog").addEventListener("cancel", (e) => e.preventDefault());

  // ----- game over -----
  $("win-again").addEventListener("click", () => { $("win-dialog").close(); h.onNewGame(); });
}

const seatCount = { humans: 1, picks: [3, 2, 1, 0] }; // picks: most recent last; the last N are the real players
const chosen = () => seatCount.picks.slice(seatCount.humans === 0 ? 4 : -seatCount.humans);
const SEAT_NAMES = { Blue: "Cobalt", Red: "Crimson", Orange: "Amber", Yellow: "Gold" };
const SEAT_COLOURS = { Blue: "#ff6b9d", Red: "#3b9be6", Orange: "#7a4fe0", Yellow: "#ff9d4d" };

function setHumans(n) {
  seatCount.humans = n;
  document.querySelectorAll("#seg-humans button").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.n) === n)));
  document.querySelectorAll("#seg-bots button").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.n) === 4 - n)));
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
  $("seat-note").textContent = n === 0 ? "No real players: sit back and watch four bots play." : n === 1 ? "You play against three bots. Tap a firm to choose your colour." : n === 4 ? "Four people share this screen, one turn at a time." : `${n} people share this screen and play against ${4 - n} bot${4 - n === 1 ? "" : "s"}. Tap firms to change who plays.`;
}

/** @param mode "solo" | "hotseat2" | "hotseat4" | "watch" (preselects how many real players) */
export function openStart(mode, replacesGame = false) {
  const d = $("start-dialog");
  setHumans({ solo: 1, hotseat2: 2, hotseat4: 4, watch: 0 }[mode] ?? seatCount.humans);
  $("start-error").hidden = true;
  $("start-warning").hidden = !replacesGame;
  if (!d.open) d.showModal();
}

function renderSaves() {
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
      b.dataset.id = s.id;
      b.textContent = label;
      actions.append(b);
    }
    li.append(text, actions);
    list.append(li);
  }
}

export function openLoad() {
  renderSaves();
  $("load-error").hidden = true;
  const d = $("load-dialog");
  if (!d.open) d.showModal();
}

export function openHelp() {
  openTutorial();
}

let tradeState = null;

// the take list only offers what the chosen firm actually holds, and says how many
function refreshTradePartner() {
  if (!tradeState) return;
  const partner = tradeState.builders.find((b) => b.colour === $("trade-partner").value);
  if (!partner) return;
  const held = partner.resources;
  const total = RESOURCES.reduce((n, r) => n + held[r], 0);
  $("trade-partner-hand").textContent = total === 0 ? `${fac(partner.colour)} has no cards.` : `${fac(partner.colour)} holds: ${RESOURCES.filter((r) => held[r]).map((r) => `${held[r]} ${RESOURCE_NAMES[r]}`).join(", ")}.`;
  const options = RESOURCES.map((r) => [r, `${RESOURCE_NAMES[r]} (they have ${held[r]})`, held[r] === 0]);
  const first = RESOURCES.find((r) => held[r] > 0 && r !== $("trade-give").value) ?? RESOURCES.find((r) => held[r] > 0);
  fillSelect($("trade-take"), options, first);
  $("trade-dialog").querySelector("button[type=submit]").disabled = total === 0;
}

export function openTrade(state, me) {
  tradeState = state;
  const hand = state.builders.find((b) => b.colour === me).resources;
  fillSelect($("trade-partner"), state.legal.tradePartners.map((c) => [c, fac(c)]));
  const give = RESOURCES.find((r) => hand[r] > 0);
  fillSelect($("trade-give"), resourceOptions(hand, 1), give);
  refreshTradePartner();
  $("trade-dialog").showModal();
}

let cardKind = null;
export function openCard(kind) {
  const two = kind === "YEAR_OF_PLENTY";
  $("card-title").textContent = DEV[kind].name;
  $("card-text").textContent = DEV[kind].text;
  $("card-first-label").textContent = two ? "First material" : "Material";
  fillSelect($("card-first"), resourceOptions(null, 0), "GLASS");
  fillSelect($("card-second"), resourceOptions(null, 0), "ENERGY");
  $("card-second-field").hidden = !two;
  $("card-dialog").dataset.kind = kind;
  cardKind = kind;
  $("card-dialog").showModal();
}

export function openBank(state, me) {
  const hand = state.builders.find((b) => b.colour === me).resources;
  const rates = state.legal.bankRates;
  $("bank-rate-text").textContent = "The bank takes the rate shown for the material you give and hands you 1 card of your choice. Harbours lower the rate.";
  fillSelect($("bank-give"), RESOURCES.map((r) => [r, `${RESOURCE_NAMES[r]}: ${rates[r]} for 1 (you have ${hand[r]})`, hand[r] < rates[r]]), state.legal.bank[0]);
  const missing = RESOURCES.find((r) => hand[r] === 0) ?? RESOURCES[0];
  fillSelect($("bank-take"), resourceOptions(null, 0), missing);
  $("bank-rates").replaceChildren(...RESOURCES.map((r) => {
    const chip = document.createElement("span");
    chip.className = `rate-chip r${rates[r]}`;
    chip.title = `${RESOURCE_NAMES[r]}: give ${rates[r]} for 1`;
    chip.append(resIcon(r), `${rates[r]}:1`);
    return chip;
  }));
  $("bank-dialog").showModal();
}

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const PRICES = [["road", "a Road"], ["basement", "a Cabin"], ["house", "a Block"], ["tower", "a Tower"], ["devCard", "a Blueprint"]];
const canPay = (hand, cost) => Object.entries(cost).every(([r, n]) => (hand[r] ?? 0) >= n);

/** a resource card with "you have n -> m" under it */
function tradeCard(kind, res, from, to) {
  const c = el("div", `tcard ${kind}`);
  c.dataset.res = res;
  c.append(el("small", "tcard-kind", kind === "give" ? "You give" : "You get"), resIcon(res), el("b", "", RESOURCE_NAMES[res]));
  const n = el("span", "tcard-have");
  n.append(`you have ${from}`, el("i", "", " → "), el("strong", "", String(to)));
  c.append(n);
  return c;
}

export function showRespond(state) {
  const t = state.pendingTrade;
  const me = state.builders.find((b) => b.colour === t.to);
  const hand = me.resources;
  const after = { ...hand, [t.give]: hand[t.give] + 1, [t.take]: hand[t.take] - 1 };
  $("respond-title").textContent = `${fac(t.from)} offers a trade`;
  const body = $("respond-body");
  body.replaceChildren();

  const swap = el("div", "trade-swap");
  swap.append(tradeCard("get", t.give, hand[t.give], after[t.give]), el("span", "swap-arrow", "⇄"), tradeCard("give", t.take, hand[t.take], after[t.take]));
  body.append(swap);

  // what the trade actually does for you
  const notes = [];
  for (const [key, label] of PRICES) {
    if (!canPay(hand, state.costs[key]) && canPay(after, state.costs[key])) notes.push(["good", `Lets you build ${label}`]);
    if (canPay(hand, state.costs[key]) && !canPay(after, state.costs[key])) notes.push(["bad", `You could no longer afford ${label}`]);
  }
  if (hand[t.give] === 0) notes.push(["good", `You have no ${RESOURCE_NAMES[t.give]} yet`]);
  if (hand[t.take] === 1) notes.push(["bad", `It's your last ${RESOURCE_NAMES[t.take]}`]);
  else if (hand[t.take] >= 3) notes.push(["good", `You have plenty of ${RESOURCE_NAMES[t.take]}`]);
  const score = notes.reduce((s, [k]) => s + (k === "good" ? 1 : -1), 0);
  const verdict = el("p", `verdict ${score > 0 ? "good" : score < 0 ? "bad" : "even"}`, score > 0 ? "Looks worth it" : score < 0 ? "Think twice" : "Even swap");
  body.append(verdict);
  if (notes.length) {
    const ul = el("ul", "trade-notes");
    for (const [k, text] of notes) ul.append(el("li", k, text));
    body.append(ul);
  }

  // your whole hand, so the choice is made with everything in view
  const row = el("div", "hand-row");
  row.append(el("small", "", "Your hand"));
  for (const r of RESOURCES) {
    const chip = el("span", "hand-chip");
    chip.dataset.res = r;
    chip.classList.toggle("hl", r === t.give || r === t.take);
    chip.append(resIcon(r), el("b", "", String(hand[r])));
    chip.title = RESOURCE_NAMES[r];
    row.append(chip);
  }
  body.append(row);

  const d = $("respond-dialog");
  if (!d.open) d.showModal();
}

// ----- game over: confetti and where every point came from -----
const CONFETTI_COLOURS = ["#ff6b9d", "#ffd23f", "#18c9a8", "#3b9be6", "#7a4fe0", "#ff9d4d", "#fffaf0"];
const TEAM_COLOURS = { Blue: "#ff6b9d", Red: "#3b9be6", Orange: "#7a4fe0", Yellow: "#ff9d4d" };

export function pointBreakdown(state, colour) {
  const rows = [];
  const mine = state.vertices.filter((v) => v.owner === colour);
  const count = (type) => mine.filter((v) => v.type === type).length;
  const b = state.builders.find((x) => x.colour === colour);
  if (count("B")) rows.push([count("B") === 1 ? "Cabin" : `Cabins ×${count("B")}`, count("B")]);
  if (count("H")) rows.push([count("H") === 1 ? "Block" : `Blocks ×${count("H")}`, count("H") * 2]);
  if (count("T")) rows.push([count("T") === 1 ? "Tower" : `Towers ×${count("T")}`, count("T") * 3]);
  if (state.longestRoad === colour) rows.push([`Longest road (${b.roadLength})`, 2]);
  if (state.largestArmy === colour) rows.push([`Largest army (${b.knights})`, 2]);
  if (b.hiddenPoints) rows.push([b.hiddenPoints === 1 ? "Hidden Landmark" : `Hidden Landmarks ×${b.hiddenPoints}`, b.hiddenPoints]);
  return rows;
}

function throwConfetti(host) {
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

export function showWin(game) {
  const { state } = game;
  const d = $("win-dialog");
  d.style.setProperty("--win", TEAM_COLOURS[state.winner] ?? "#ffd23f");
  $("win-kicker").textContent = game.humans.includes(state.winner) ? "You topped out!" : "Game over";
  $("win-title").textContent = `${fac(state.winner)} wins!`;
  const box = $("win-scores");
  box.replaceChildren();
  const total = (b) => b.points + b.hiddenPoints;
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

export function isOpen(id) {
  return $(id).open;
}
