// The modal dialogs: new game, trade, bank, answering an offer, and game over.
// They only collect choices; main.js sends the resulting commands.

import { RESOURCES, RESOURCE_NAMES, COLOURS } from "./store.js";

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

export function initDialogs(h) {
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
  $("start-dialog").addEventListener("cancel", (e) => {
    if (!h.hasGame()) e.preventDefault(); // can't dismiss the start screen without a game
  });

  // ----- trade with a builder -----
  $("trade-form").addEventListener("submit", (e) => {
    e.preventDefault();
    $("trade-dialog").close();
    h.onTrade({ colour: $("trade-partner").value, give: $("trade-give").value, take: $("trade-take").value });
  });

  // ----- bank -----
  $("bank-form").addEventListener("submit", (e) => {
    e.preventDefault();
    $("bank-dialog").close();
    h.onBank({ give: $("bank-give").value, take: $("bank-take").value });
  });

  // ----- answering an offer -----
  $("respond-accept").addEventListener("click", () => { $("respond-dialog").close(); h.onRespond(true); });
  $("respond-decline").addEventListener("click", () => { $("respond-dialog").close(); h.onRespond(false); });
  $("respond-dialog").addEventListener("cancel", (e) => e.preventDefault());

  // ----- game over -----
  $("win-again").addEventListener("click", () => { $("win-dialog").close(); h.onNewGame(); });
}

export function openStart() {
  const d = $("start-dialog");
  $("start-error").hidden = true;
  if (!d.open) d.showModal();
}

export function openTrade(state, me) {
  const hand = state.builders.find((b) => b.colour === me).resources;
  fillSelect($("trade-partner"), state.legal.tradePartners.map((c) => [c, c]));
  const give = RESOURCES.find((r) => hand[r] > 0);
  fillSelect($("trade-give"), resourceOptions(hand, 1), give);
  fillSelect($("trade-take"), resourceOptions(null, 0), RESOURCES.find((r) => r !== give));
  $("trade-dialog").showModal();
}

export function openBank(state, me) {
  const hand = state.builders.find((b) => b.colour === me).resources;
  const rate = state.costs.bankRate;
  $("bank-rate-text").textContent = `The bank takes ${rate} of one kind and gives you 1 card of your choice.`;
  fillSelect($("bank-give"), resourceOptions(hand, rate), state.legal.bank[0]);
  const missing = RESOURCES.find((r) => hand[r] === 0) ?? RESOURCES[0];
  fillSelect($("bank-take"), resourceOptions(null, 0), missing);
  $("bank-dialog").showModal();
}

export function showRespond(state) {
  const t = state.pendingTrade;
  $("respond-text").textContent = `${t.from} offers you 1 ${RESOURCE_NAMES[t.give]} for your 1 ${RESOURCE_NAMES[t.take]}.`;
  const d = $("respond-dialog");
  if (!d.open) d.showModal();
}

export function showWin(game) {
  const { state } = game;
  $("win-title").textContent = `${state.winner} wins!`;
  const box = $("win-scores");
  box.replaceChildren();
  for (const b of [...state.builders].sort((a, c) => c.points - a.points)) {
    const row = document.createElement("div");
    row.className = `win-row${b.colour === state.winner ? " winner" : ""}`;
    const name = document.createElement("span");
    name.textContent = b.colour + (game.humans.includes(b.colour) ? "" : " (bot)");
    const pts = document.createElement("span");
    pts.textContent = `${b.points} points`;
    row.append(name, pts);
    box.append(row);
  }
  const d = $("win-dialog");
  if (!d.open) d.showModal();
}

export function isOpen(id) {
  return $(id).open;
}
