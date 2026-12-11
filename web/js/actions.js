// The action bar under the board: shows only what the current phase allows.
// Which buttons are enabled comes from the server's `legal` object; nothing is
// decided here.

import { COLOUR_VAR } from "./board.js";
import { fac, RESOURCE_NAMES, RESOURCES, DEV, DEV_ORDER } from "./store.js";
import { resIcon } from "./panels.js";

function button(label, { cls = "btn", onClick, disabled = false, title = "", sub = "" } = {}) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = cls;
  b.textContent = label;
  if (sub) {
    const s = document.createElement("small");
    if (typeof sub === "string") s.textContent = sub;
    else s.append(sub);
    b.append(s);
  }
  b.disabled = disabled;
  if (title) b.title = title;
  if (onClick) b.addEventListener("click", onClick);
  return b;
}

// "1 [book] 2 [coffee]" as icons, so a cost takes one short line
function costNode(cost, prefix = "") {
  const wrap = document.createElement("span");
  wrap.className = "cost";
  if (prefix) wrap.append(prefix);
  for (const r of RESOURCES) {
    if (!cost[r]) continue;
    const item = document.createElement("span");
    item.className = "cost-item";
    item.title = RESOURCE_NAMES[r];
    item.append(String(cost[r]), resIcon(r));
    wrap.append(item);
  }
  return wrap;
}

// the best bank rate the player can use right now (4 unless a harbour helps), and a little badge saying so
function bestRate(legal) {
  return Math.min(4, ...legal.bank.map((r) => legal.bankRates[r]));
}
function harbourBadge(legal) {
  const s = document.createElement("span");
  s.className = `rate-badge r${bestRate(legal)}`;
  s.textContent = `${bestRate(legal)}:1`;
  return s;
}

function hint(text) {
  const p = document.createElement("span");
  p.className = "hint";
  p.textContent = text;
  return p;
}

/**
 * ctx: { game, canAct, busy, mode, setMode(m), command(c), openTrade(), openBank(), newGame() }
 */
export function renderActionBar(bar, ctx) {
  bar.replaceChildren();
  const { game, canAct, busy, mode } = ctx;
  const { state, humans } = game;

  if (state.phase === "GAME_OVER") {
    bar.append(hint(`${fac(state.winner)} topped out first.`), button("Play again", { cls: "btn btn-primary", onClick: ctx.newGame }));
    return;
  }
  if (!canAct) {
    const bot = !humans.includes(state.awaiting);
    bar.append(hint(humans.length === 0 ? "Watching the bots play…" : bot ? `${fac(state.awaiting)} is thinking…` : "Working…"));
    return;
  }

  const legal = state.legal;
  switch (state.phase) {
    case "SETUP":
      bar.append(hint("Pick a spot for your cabin. Your second one earns starting cards."));
      break;
    case "ROLL":
      bar.append(hint("Roll to see what the site pays out."));
      if (legal.play?.includes("KNIGHT")) bar.append(button(DEV.KNIGHT.name, { title: DEV.KNIGHT.text, onClick: () => ctx.playCard("KNIGHT"), sub: "play first" }));
      bar.append(button("Roll dice", { cls: "btn btn-primary btn-roll", onClick: () => ctx.command({ type: "ROLL" }) }));
      break;
    case "MOVE_GEESE":
      bar.append(hint("Click a tile to move the Inspector onto it and shut it down."));
      break;
    case "STEAL":
      bar.append(hint("Steal a random card from:"));
      for (const colour of legal.victims) {
        const b = button(fac(colour), { onClick: () => ctx.command({ type: "STEAL", colour }) });
        const swatch = document.createElement("span");
        swatch.className = "swatch";
        swatch.style.background = COLOUR_VAR[colour];
        b.prepend(swatch);
        bar.append(b);
      }
      break;
    case "TRADE_RESPONSE":
      bar.append(hint("Answer the trade offer."));
      break;
    case "ACTION": {
      const c = state.costs;
      const modeBtn = (key, label, spots, cost, prefix = "", extra = "") =>
        button(label, {
          cls: `btn${mode === key ? " btn-active" : ""}${extra ? " " + extra : ""}`,
          disabled: busy || spots.length === 0,
          title: spots.length === 0 ? "Not enough resources or no valid spot" : label,
          sub: costNode(cost, prefix),
          onClick: () => ctx.setMode(mode === key ? null : key),
        });
            bar.append(
        modeBtn("road", "Road", legal.roads, legal.freeRoads > 0 ? {} : c.road, "", legal.freeRoads > 0 ? "btn-fast" : ""),
        modeBtn("basement", "Cabin", legal.residences, c.basement),
        modeBtn("upgrade", "Upgrade", legal.improve, c.house, "block "),
        button("Trade", { disabled: busy || legal.tradePartners.length === 0, onClick: ctx.openTrade, title: "Trade one card with another builder" }),
        button("Bank", { cls: `btn${bestRate(legal) < 4 ? " btn-harbour" : ""}`, disabled: busy || legal.bank.length === 0, onClick: ctx.openBank, title: "Trade materials with the bank (harbours lower the rate)", sub: bestRate(legal) < 4 ? harbourBadge(legal) : "" }),
        button("Blueprint", { disabled: busy || !legal.devBuy, title: "Buy a development card", sub: costNode(c.devCard), onClick: () => ctx.command({ type: "BUY_DEV_CARD" }) }),
      );
      for (const kind of DEV_ORDER) {
        if (!legal.play?.includes(kind)) continue;
        bar.append(button(DEV[kind].name, { cls: "btn btn-card", disabled: busy, title: DEV[kind].text, onClick: () => ctx.playCard(kind) }));
      }
      if (legal.freeRoads > 0) {
        const h = hint(`FAST-TRACK: ${legal.freeRoads} free road${legal.freeRoads === 1 ? "" : "s"}. Click a glowing edge.`);
        h.classList.add("hint-fast");
        bar.append(h);
      }
      if (mode) bar.append(hint("Click a dot on the board (Esc to cancel)."));
      else {
        const spacer = document.createElement("span");
        spacer.className = "spacer";
        bar.append(spacer);
      }
      bar.append(button("End turn", { cls: "btn btn-primary", disabled: busy, onClick: () => ctx.command({ type: "END_TURN" }) }));
      break;
    }
    default:
      break;
  }
}
