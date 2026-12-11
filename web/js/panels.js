// Sidebar: builders, your hand, costs and the game log. Plain DOM building with
// textContent only (nothing from the server is ever inserted as HTML).

import { RESOURCES, RESOURCE_NAMES, fac, RESIDENCE, DEV, DEV_ORDER } from "./store.js";

const DEV_BY_INDEX = ["KNIGHT", "VICTORY_POINT", "ROAD_BUILDING", "YEAR_OF_PLENTY", "MONOPOLY"];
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
    container.append(`${fac(state.winner)} tops out first!`);
    return;
  }
  const who = state.awaiting;
  const dot = h("span", { class: "dot", style: `background:${COLOUR_VAR[who]}` });
  const mine = humans.includes(who);
  const action = {
    SETUP: "place a cabin",
    ROLL: "roll the dice",
    DISCARD: "drop half your cards",
    MOVE_GEESE: "move the Inspector",
    STEAL: "choose who to steal from",
    ACTION: "build, trade or end the turn",
    TRADE_RESPONSE: "answer the trade offer",
  }[state.phase];
  const label = mine ? (humans.length > 1 ? `${fac(who)}: ${action}` : `Your turn: ${action}`) : `${fac(who)} is playing…`;
  container.className = `turn-pill${mine && state.phase !== "ACTION" ? " must-act" : ""}${mine && state.phase === "ACTION" ? " your-move" : ""}`;
  container.append(dot, label);
  if (!me && humans.length === 0) container.append(" (spectating)");
}

// Longest Road / Largest Crew markers: hidden until a firm is getting close, grey until it holds the bonus.
// Hovering shows progress, e.g. "Longest Road: 4 of 5 roads".
function badgesFor(b, state) {
  const out = [];
  const lenOf = (colour) => state.builders.find((x) => x.colour === colour);
  const road = { name: "Longest Road", label: "Road", have: b.roadLength, holder: state.longestRoad, base: 5, unit: "roads", mine: (x) => x.roadLength };
  const crew = { name: "Largest Crew", label: "Crew", have: b.knights, holder: state.largestArmy, base: 3, unit: "Inspectors played", mine: (x) => x.knights };
  for (const k of [road, crew]) {
    const held = k.holder === b.colour;
    const rival = k.holder && !held ? k.mine(lenOf(k.holder)) : 0;
    const need = Math.max(k.base, rival + 1);
    if (!held && k.have < Math.max(1, need - 2)) continue; // not close yet
    const text = held ? `${k.name}: held with ${k.have} ${k.unit}` : `${k.name}: ${k.have} of ${need} ${k.unit}${k.holder ? ` (to beat ${fac(k.holder)})` : ""}`;
    out.push(h("span", { class: `badge${held ? " held" : ""}`, title: text, "aria-label": text, text: held ? `${k.label} +2` : `${k.label} ${k.have}/${need}` }));
  }
  if (b.devCount > 0) out.push(h("span", { class: "badge plain", title: "Blueprints in hand", text: `Plans ${b.devCount}` }));
  return out;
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
      h("span", { class: "pts", title: "Points everyone can see", text: `${b.points + (b.colour === me ? b.hiddenPoints : 0)} pt${b.points === 1 ? "" : "s"}` }),
      h("span", { class: "badges" }, badgesFor(b, state)),
    ]);
    container.append(row);
  }
}

export function renderHand(container, titleEl, game, me) {
  // (blueprints are added after the materials)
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
  renderPlans(container, builder);
  if (builder.hiddenPoints > 0) container.append(h("p", { class: "muted", text: `+${builder.hiddenPoints} hidden Landmark point${builder.hiddenPoints === 1 ? "" : "s"}` }));
}

function renderPlans(container, builder) {
  const owned = DEV_ORDER.filter((k) => builder.devCards[k] > 0);
  if (!owned.length) return;
  const row = h("div", { class: "plans" });
  for (const k of owned) {
    row.append(h("span", { class: "plan", title: DEV[k].text }, [DEV[k].name, h("b", { text: ` ${builder.devCards[k]}` })]));
  }
  container.append(row);
}

// ----- decorative building site: a tower rises one floor per point of whoever leads; the crane keeps working -----
const SITE_TEAM = { Blue: "#ff6b9d", Red: "#3b9be6", Orange: "#7a4fe0", Yellow: "#ff9d4d" };
const NS = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs = {}, kids = []) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}
export function renderSite(container, state) {
  const leader = [...state.builders].sort((a, b) => b.points - a.points)[0];
  const floors = Math.min(10, leader?.points ?? 0);
  const colour = SITE_TEAM[leader?.colour] ?? "#ffd23f";
  if (!container.firstChild) {
    const ink = { stroke: "#17120b", "stroke-width": 3, "stroke-linejoin": "round", "stroke-linecap": "round" };
    const svg = svgEl("svg", { viewBox: "0 0 250 205", class: "site-svg" });
    // ground and a stack of planks
    svg.append(
      svgEl("rect", { x: 4, y: 188, width: 242, height: 12, fill: "#8a6a3b", ...ink }),
      svgEl("path", { d: "M10 194 h40 M70 194 h30 M130 194 h20 M190 194 h40", stroke: "#17120b", "stroke-width": 2, opacity: 0.35 }),
      svgEl("rect", { x: 196, y: 176, width: 40, height: 12, fill: "#ffd23f", ...ink }),
      svgEl("rect", { x: 200, y: 164, width: 32, height: 12, fill: "#ff9d4d", ...ink }),
    );
    // scaffold beside the tower
    const scaf = svgEl("g", { stroke: "#17120b", "stroke-width": 2, fill: "none", opacity: 0.55 });
    for (let y = 188; y > 38; y -= 30) scaf.append(svgEl("path", { d: `M104 ${y} h8 M104 ${y} l8 -30 M112 ${y} l-8 -30` }));
    scaf.append(svgEl("path", { d: "M104 188 V38 M112 188 V38" }));
    svg.append(scaf);
    // tower floors go here
    svg.append(svgEl("g", { class: "site-floors" }));
    svg.append(svgEl("g", { class: "site-flag" }));
    // crane: mast, then the swaying jib with a bobbing hook and load
    const mast = svgEl("g", {});
    mast.append(svgEl("rect", { x: 44, y: 28, width: 14, height: 160, fill: "#ffd23f", ...ink }));
    for (let y = 40; y < 180; y += 20) mast.append(svgEl("path", { d: `M44 ${y} L58 ${y + 20} M58 ${y} L44 ${y + 20}`, stroke: "#17120b", "stroke-width": 2 }));
    svg.append(mast, svgEl("rect", { x: 36, y: 178, width: 30, height: 10, fill: "#17120b" }));
    const jib = svgEl("g", { class: "site-jib" });
    jib.append(
      svgEl("rect", { x: 14, y: 20, width: 190, height: 9, fill: "#ffd23f", ...ink }),
      svgEl("path", { d: "M51 20 L51 6 L130 20 M51 6 L22 20", fill: "none", ...ink, "stroke-width": 2 }),
      svgEl("rect", { x: 8, y: 14, width: 18, height: 20, fill: "#17120b" }),
      svgEl("rect", { x: 56, y: 8, width: 16, height: 12, fill: "#fffaf0", ...ink }),
    );
    const hook = svgEl("g", { class: "site-hook" });
    hook.append(
      svgEl("path", { d: "M170 29 V70", stroke: "#17120b", "stroke-width": 2 }),
      svgEl("rect", { x: 158, y: 70, width: 24, height: 16, fill: "#18c9a8", ...ink }),
    );
    jib.append(hook);
    svg.append(jib);
    container.append(svg);
    container.floorCount = 0;
  }
  const g = container.querySelector(".site-floors");
  const before = container.floorCount;
  g.replaceChildren();
  for (let i = 0; i < floors; i++) {
    const y = 188 - 15 * (i + 1);
    const f = svgEl("g", { class: i >= before ? "site-floor pop" : "site-floor" });
    f.append(
      svgEl("rect", { x: 118, y, width: 58, height: 15, fill: colour, stroke: "#17120b", "stroke-width": 3, "stroke-linejoin": "round" }),
      svgEl("rect", { x: 126, y: y + 4, width: 9, height: 7, fill: "#fffaf0", stroke: "#17120b", "stroke-width": 1.5 }),
      svgEl("rect", { x: 144, y: y + 4, width: 9, height: 7, fill: "#fffaf0", stroke: "#17120b", "stroke-width": 1.5 }),
      svgEl("rect", { x: 160, y: y + 4, width: 9, height: 7, fill: "#fffaf0", stroke: "#17120b", "stroke-width": 1.5 }),
    );
    g.append(f);
  }
  container.floorCount = floors;
  // a flag flies from the top once a firm has reached 10
  const flag = container.querySelector(".site-flag");
  flag.replaceChildren();
  if (floors >= 10) {
    const top = 188 - 15 * floors;
    flag.append(svgEl("path", { d: `M147 ${top} V${top - 26}`, stroke: "#17120b", "stroke-width": 3 }), svgEl("path", { class: "site-flag-cloth", d: `M147 ${top - 26} h18 l-4 6 l4 6 h-18 z`, fill: colour, stroke: "#17120b", "stroke-width": 2.5, "stroke-linejoin": "round" }));
  }
}

export function renderCosts(container, costs) {
  container.replaceChildren();
  const rows = [
    ["Road", costs.road],
    ["Cabin", costs.basement],
    ["Block", costs.house],
    ["Tower", costs.tower],
    ["Blueprint", costs.devCard],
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
      h("span", { class: "items", text: `${costs.bankRate}:1, or 3:1 / 2:1 at a harbour` }),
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
  requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; });
}

/** One-line description of an engine event for the log (null = nothing to say). */
export function describeEvent(ev, state, me) {
  const tileName = (id) => {
    const t = state.tiles[id];
    return t.resource === "PARK" ? "the Plaza" : `the ${t.value} ${RESOURCE_NAMES[t.resource]} tile`;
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
      return `${fac(ev.colour)} lost ${ev.number} cards to the Inspector.`;
    case "GEESE_MOVED":
      return `${fac(ev.colour)} moved the Inspector to ${tileName(ev.number)}.`;
    case "NO_VICTIM":
      return "There was nobody to steal from.";
    case "STOLE": {
      const what = ev.colour === me || ev.other === me ? ` (${formatResources(ev.resources)})` : "";
      return `${fac(ev.colour)} stole a card from ${fac(ev.other)}${what}.`;
    }
    case "BUILT_ROAD":
      return `${fac(ev.colour)} built a road.`;
    case "BUILT_RESIDENCE":
      return `${fac(ev.colour)} built a cabin.`;
    case "IMPROVED":
      return `${fac(ev.colour)} upgraded to a ${vertexType(ev.number) === "T" ? "tower" : "block"}.`;
    case "TRADE_OFFERED":
      return `${fac(ev.colour)} offered ${fac(ev.other)} ${formatResources(ev.resources)} for ${formatResources(ev.requested)}.`;
    case "TRADE_ACCEPTED":
      return `${fac(ev.other)} accepted the trade.`;
    case "TRADE_DECLINED":
      return `${fac(ev.other)} declined the trade.`;
    case "BANK_TRADED":
      return `${fac(ev.colour)} traded ${formatResources(ev.resources)} to the bank for ${formatResources(ev.requested)}.`;
    case "DEV_BOUGHT":
      return `${fac(ev.colour)} bought a blueprint.`;
    case "DEV_PLAYED": {
      const kind = DEV_BY_INDEX[ev.number];
      if (kind === "MONOPOLY") return `${fac(ev.colour)} played Corner and took ${formatResources(ev.resources)}.`;
      if (kind === "YEAR_OF_PLENTY") return `${fac(ev.colour)} played Stockpile and took ${formatResources(ev.resources)}.`;
      return `${fac(ev.colour)} played ${DEV[kind].name}.`;
    }
    case "LONGEST_ROAD":
      return `${fac(ev.colour)} has the Longest Road (${ev.number})${ev.other ? `, taking it from ${fac(ev.other)}` : ""}.`;
    case "LARGEST_ARMY":
      return `${fac(ev.colour)} has Largest Crew (${ev.number} Inspectors)${ev.other ? `, taking it from ${fac(ev.other)}` : ""}.`;
    case "TURN_ENDED":
      return null; // the banner already shows whose turn it is
    case "GAME_WON":
      return `${fac(ev.colour)} tops out first!`;
    default:
      return null;
  }
}
