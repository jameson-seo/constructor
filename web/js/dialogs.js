// The modal dialogs: new game, trade, bank, answering an offer, and game over.
// They only collect choices; main.js sends the resulting commands.

import { RESOURCES, RESOURCE_NAMES, COLOURS, DEV, fac } from "./store.js";
import { initTutorial } from "./tutorial.js";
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
  $("bank-dialog").showModal();
}

export function showRespond(state) {
  const t = state.pendingTrade;
  $("respond-text").textContent = `${fac(t.from)} offers you 1 ${RESOURCE_NAMES[t.give]} for your 1 ${RESOURCE_NAMES[t.take]}.`;
  const d = $("respond-dialog");
  if (!d.open) d.showModal();
}

export function showWin(game) {
  const { state } = game;
  $("win-title").textContent = `${fac(state.winner)} tops out first!`;
  const box = $("win-scores");
  box.replaceChildren();
  for (const b of [...state.builders].sort((a, c) => c.points + c.hiddenPoints - (a.points + a.hiddenPoints))) {
    const row = document.createElement("div");
    row.className = `win-row${b.colour === state.winner ? " winner" : ""}`;
    const name = document.createElement("span");
    name.textContent = fac(b.colour) + (game.humans.includes(b.colour) ? "" : " (bot)");
    const pts = document.createElement("span");
    pts.textContent = `${b.points + b.hiddenPoints} points`;
    row.append(name, pts);
    box.append(row);
  }
  const d = $("win-dialog");
  if (!d.open) d.showModal();
}

export function isOpen(id) {
  return $(id).open;
}
