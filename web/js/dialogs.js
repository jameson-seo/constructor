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

  // ----- start -----
  const startForm = $("start-form");
  const colourSelect = $("start-colour");
  const syncColour = () => {
    const mode = startForm.elements.mode.value;
    colourSelect.disabled = mode === "hotseat4" || mode === "watch";
  };
  startForm.addEventListener("change", syncColour);
  startForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = new FormData(startForm);
    const mode = data.get("mode");
    const mine = COLOURS.indexOf(data.get("colour"));
    const humans = { solo: [COLOURS[mine]], hotseat2: [COLOURS[mine], COLOURS[(mine + 2) % 4]], hotseat4: [...COLOURS], watch: [] }[mode];
    const options = { humans, board: data.get("board") };
    if (String(data.get("seed")).trim() !== "") options.seed = Number(data.get("seed"));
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

/** @param mode "solo" | "hotseat2" | "hotseat4" | "watch" (preselects who plays) */
export function openStart(mode, replacesGame = false) {
  const d = $("start-dialog");
  const form = $("start-form");
  if (typeof mode === "string") form.elements.mode.value = mode;
  form.dispatchEvent(new Event("change")); // refresh the colour picker for this mode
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
