// Sidebar: builders, your hand, costs and the game log. Plain DOM building with
// textContent only (nothing from the server is ever inserted as HTML).

import { RESOURCES, RESOURCE_NAMES, fac, RESIDENCE } from "./store.js";
import { COLOUR_VAR } from "./board.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function h(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k === "style") node.setAttribute("style", v);
    else node.setAttribute(k, v);
  }
  for (const c of children) node.append(c);
  return node;
}

export function resIcon(name) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", `#icon-${name}`);
  svg.append(use);
  return svg;
}

const total = (resources) => RESOURCES.reduce((sum, r) => sum + resources[r], 0);

/** "2 Brick, 1 WiFi" */
export function formatResources(map) {
  const parts = RESOURCES.filter((r) => map[r]).map((r) => `${map[r]} ${RESOURCE_NAMES[r]}`);
  return parts.length ? parts.join(", ") : "nothing";
}

export function renderBanner(container, game, me) {
  container.replaceChildren();
  if (!game) return;
  const { state, humans } = game;
  if (state.phase === "GAME_OVER") {
    container.append(`${fac(state.winner)} graduates first!`);
    return;
  }
  const who = state.awaiting;
  const dot = h("span", { class: "dot", style: `background:${COLOUR_VAR[who]}` });
  const mine = humans.includes(who);
  const action = {
    SETUP: "place a dorm",
    ROLL: "roll for the term",
    MOVE_GEESE: "move the geese",
    STEAL: "choose who to steal from",
    ACTION: "build, trade or end the turn",
    TRADE_RESPONSE: "answer the trade offer",
  }[state.phase];
  const label = mine ? (humans.length > 1 ? `${fac(who)}: ${action}` : `Your turn: ${action}`) : `${fac(who)} is playing…`;
  container.append(dot, label);
  if (!me && humans.length === 0) container.append(" (spectating)");
}

export function renderPlayers(container, game, me) {
  container.replaceChildren();
  const { state, humans } = game;
  for (const b of state.builders) {
    const isTurn = b.colour === state.currentBuilder && state.phase !== "GAME_OVER";
    const showCards = total(b.resources); // opponents show a count only, never their cards
    const row = h("div", { class: `player${isTurn ? " turn" : ""}`, "data-colour": b.colour }, [
      h("span", { class: "swatch", style: `background:${COLOUR_VAR[b.colour]}` }),
      h("span", { class: "name" }, [
        fac(b.colour),
        h("span", { class: "tag", text: humans.includes(b.colour) ? (b.colour === me ? "you" : "human") : "bot" }),
      ]),
      h("span", { class: "hand-count", title: "Cards in hand" }, [resIcon("BRICK"), String(showCards)]),
      h("span", { class: "pts", title: "Building points", text: `${b.points} pt${b.points === 1 ? "" : "s"}` }),
    ]);
    container.append(row);
  }
}

export function renderHand(container, titleEl, game, me) {
  container.replaceChildren();
  const builder = me && game.state.builders.find((b) => b.colour === me);
  titleEl.textContent = builder ? (game.humans.length > 1 ? `${fac(me)}'s hand` : "Your hand") : "Hands";
  if (!builder) {
    container.append(h("p", { class: "muted", text: "Hands are hidden while spectating." }));
    return;
  }
  for (const r of RESOURCES) {
    const n = builder.resources[r];
    container.append(
      h("div", { class: `res-card${n === 0 ? " zero" : ""}`, style: `--res:var(--r-${r.toLowerCase()})`, "data-res": r, title: RESOURCE_NAMES[r] }, [
        resIcon(r),
        h("span", { class: "count", text: String(n) }),
        h("span", { class: "label", text: RESOURCE_NAMES[r] }),
      ]),
    );
  }
}

export function renderCosts(container, costs) {
  container.replaceChildren();
  const rows = [
    ["Road", costs.road],
    ["Dorm", costs.basement],
    ["Suite", costs.house],
    ["Tower", costs.tower],
  ];
  for (const [label, cost] of rows) {
    const items = h("span", { class: "items" });
    for (const r of RESOURCES) {
      if (cost[r]) items.append(h("span", { class: "item" }, [`${cost[r]}`, resIcon(r)]));
    }
    container.append(h("div", { class: "cost-row" }, [h("span", { class: "what", text: label }), items]));
  }
  container.append(
    h("div", { class: "cost-row" }, [
      h("span", { class: "what", text: "Bank" }),
      h("span", { class: "items", text: `${costs.bankRate} of one kind for 1 of any` }),
    ]),
  );
}

export function renderLog(list, log) {
  list.replaceChildren();
  for (const entry of log.slice(-80)) {
    const li = h("li", { class: entry.colour ? "" : "system", text: entry.text });
    if (entry.colour) li.style.setProperty("--c", COLOUR_VAR[entry.colour]);
    list.append(li);
  }
  list.scrollTop = list.scrollHeight;
}

/** One-line description of an engine event for the log (null = nothing to say). */
export function describeEvent(ev, state, me) {
  const tileName = (id) => {
    const t = state.tiles[id];
    return t.resource === "PARK" ? "Laurel Creek" : `the ${t.value} ${RESOURCE_NAMES[t.resource]} tile`;
  };
  const vertexType = (id) => state.vertices.find((v) => v.id === id)?.type;
  switch (ev.kind) {
    case "ROLLED":
      return `${fac(ev.colour)} rolled ${ev.number}.`;
    case "GAINED":
      return `${fac(ev.colour)} received ${formatResources(ev.resources)}.`;
    case "NO_GAIN":
      return "Nobody received anything.";
    case "LOST_TO_GEESE":
      return `${fac(ev.colour)} lost ${ev.number} cards to the geese.`;
    case "GEESE_MOVED":
      return `${fac(ev.colour)} moved the geese to ${tileName(ev.number)}.`;
    case "NO_VICTIM":
      return "There was nobody to steal from.";
    case "STOLE": {
      const what = ev.colour === me || ev.other === me ? ` (${formatResources(ev.resources)})` : "";
      return `${fac(ev.colour)} stole a card from ${fac(ev.other)}${what}.`;
    }
    case "BUILT_ROAD":
      return `${fac(ev.colour)} built a road.`;
    case "BUILT_RESIDENCE":
      return `${fac(ev.colour)} moved into a dorm.`;
    case "IMPROVED":
      return `${fac(ev.colour)} upgraded to a ${vertexType(ev.number) === "T" ? "tower" : "suite"}.`;
    case "TRADE_OFFERED":
      return `${fac(ev.colour)} offered ${fac(ev.other)} ${formatResources(ev.resources)} for ${formatResources(ev.requested)}.`;
    case "TRADE_ACCEPTED":
      return `${fac(ev.other)} accepted the trade.`;
    case "TRADE_DECLINED":
      return `${fac(ev.other)} declined the trade.`;
    case "BANK_TRADED":
      return `${fac(ev.colour)} traded ${formatResources(ev.resources)} to the bank for ${formatResources(ev.requested)}.`;
    case "TURN_ENDED":
      return null; // the banner already shows whose turn it is
    case "GAME_WON":
      return `${fac(ev.colour)} graduates first!`;
    default:
      return null;
  }
}
