// The action bar under the board: shows only what the current phase allows.
// Which buttons are enabled comes from the server's `legal` object; nothing is
// decided here.

import { COLOUR_VAR } from "./board.js";
import { fac, RESOURCE_NAMES, RESOURCES, DEV, DEV_ORDER } from "./store.js";
import { resIcon } from "./panels.js";
import type { DevKind, Game, Legal, Mode, Resources } from "./types.js";

interface ButtonOpts { cls?: string; onClick?: () => void; disabled?: boolean; title?: string; sub?: string | Node }
function button(label: string, { cls = "btn", onClick, disabled = false, title = "", sub = "" }: ButtonOpts = {}): HTMLButtonElement {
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
function costNode(cost: Partial<Resources>, prefix = ""): HTMLSpanElement {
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
function bestRate(legal: Legal): number {
  return Math.min(4, ...(legal.bank ?? []).map((r) => legal.bankRates![r]));
}
function harbourBadge(legal: Legal): HTMLSpanElement {
  const s = document.createElement("span");
  s.className = `rate-badge r${bestRate(legal)}`;
  s.textContent = `${bestRate(legal)}:1`;
  return s;
}

// a bright call to action for steps where the player must do something (not just wait)
function prompt(text: string): HTMLSpanElement {
  const p = document.createElement("span");
  p.className = "hint hint-prompt";
  p.textContent = text;
  return p;
}

function hint(text: string): HTMLSpanElement {
  const p = document.createElement("span");
  p.className = "hint";
  p.textContent = text;
  return p;
}

export interface ActionCtx {
  game: Game;
  canAct: boolean;
  busy: boolean;
  mode: Mode;
  setMode: (mode: Mode) => void;
  command: (command: { type: string; [field: string]: unknown }) => void;
  openTrade: () => void;
  openBank: () => void;
  playCard: (kind: DevKind) => void;
  newGame: () => void;
}

export function renderActionBar(bar: HTMLElement, ctx: ActionCtx): void {
  bar.replaceChildren();
  const { game, canAct, busy, mode } = ctx;
  const { state, humans } = game;

  if (state.phase === "GAME_OVER") {
    bar.append(hint(`${fac(state.winner!)} topped out first.`), button("Play again", { cls: "btn btn-primary", onClick: ctx.newGame }));
    return;
  }
  if (!canAct) {
    const bot = !humans.includes(state.awaiting);
    bar.append(hint(humans.length === 0 ? "Watching the bots play…" : bot ? `${fac(state.awaiting)} is thinking…` : "Working…"));
    return;
  }

  const legal = state.legal as Required<Legal>;
  // prompts and blueprint buttons float above the bar so the bar itself stays on one line
  const tray = document.createElement("div");
  tray.className = "bar-float";
  switch (state.phase) {
    case "SETUP":
      bar.append(prompt("Click a glowing dot to place your cabin. The second one earns starting cards."));
      break;
    case "ROLL":
      tray.append(prompt("Your turn starts here: roll the dice."));
      if (legal.play?.includes("KNIGHT")) bar.append(button(DEV.KNIGHT.name, { title: DEV.KNIGHT.text, onClick: () => ctx.playCard("KNIGHT"), sub: "play first" }));
      bar.append(button("Roll dice", { cls: "btn btn-primary btn-roll", onClick: () => ctx.command({ type: "ROLL" }) }));
      break;
    case "DISCARD":
      bar.append(prompt("A 7! Choose which cards to drop in the pop-up."));
      break;
    case "MOVE_GEESE":
      bar.append(prompt("A 7! Click any glowing tile to send the Inspector there and shut it down."));
      break;
    case "STEAL":
      tray.append(prompt("Pick a firm to steal one random card from:"));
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
      bar.append(prompt("Answer the trade offer in the pop-up."));
      break;
    case "ACTION": {
      const c = state.costs;
      const modeBtn = (key: Exclude<Mode, null>, label: string, spots: number[], cost: Partial<Resources>, prefix = "", extra = "", tip = label) =>
        button(label, {
          cls: `btn${mode === key ? " btn-active" : ""}${extra ? " " + extra : ""}`,
          disabled: busy || spots.length === 0,
          title: spots.length === 0 ? "Not enough resources or no valid spot" : tip,
          sub: costNode(cost, prefix),
          onClick: () => ctx.setMode(mode === key ? null : key),
        });
      bar.append(
        modeBtn("road", "Road", legal.roads, legal.freeRoads > 0 ? {} : c.road, "", legal.freeRoads > 0 ? "btn-fast" : ""),
        modeBtn("basement", "Cabin", legal.residences, c.basement),
        modeBtn("upgrade", "Upgrade", legal.improve, c.house, "block ", "", "Upgrade a cabin to a block, or a block to a tower (see Costs)"),
        button("Trade", { disabled: busy || legal.tradePartners.length === 0, onClick: ctx.openTrade, title: "Trade one card with another builder" }),
        button("Bank", { cls: `btn${bestRate(legal) < 4 ? " btn-harbour" : ""}`, disabled: busy || legal.bank.length === 0, onClick: ctx.openBank, title: "Trade materials with the bank (harbours lower the rate)", sub: bestRate(legal) < 4 ? harbourBadge(legal) : "" }),
        button("Blueprint", { disabled: busy || !legal.devBuy, title: "Buy a development card", sub: costNode(c.devCard), onClick: () => ctx.command({ type: "BUY_DEV_CARD" }) }),
      );
      for (const kind of DEV_ORDER) {
        if (!legal.play?.includes(kind)) continue;
        tray.append(button(DEV[kind].name, { cls: "btn btn-card", disabled: busy, title: DEV[kind].text, onClick: () => ctx.playCard(kind) }));
      }
      if (legal.freeRoads > 0 && mode === "road") {
        // Fast-track: one prompt, not two (the bar jumps straight into road placing)
        const h = prompt(`FAST-TRACK: ${legal.freeRoads} free road${legal.freeRoads === 1 ? "" : "s"}. Click a glowing road line.`);
        h.classList.add("hint-fast");
        tray.append(h);
      } else if (mode) tray.append(prompt(mode === "road" ? "Click a glowing road line on the board (Esc to cancel)." : mode === "upgrade" ? "Click a glowing cabin to make it a block, or a glowing block to make it a tower (Esc to cancel)." : "Click a glowing dot to build your cabin (Esc to cancel)."));
      const spacer = document.createElement("span");
      spacer.className = "spacer";
      bar.append(spacer);
      bar.append(button("End turn", { cls: "btn btn-primary", disabled: busy, onClick: () => ctx.command({ type: "END_TURN" }) }));
      break;
    }
    default:
      break;
  }
  if (tray.childElementCount) bar.append(tray);
}
