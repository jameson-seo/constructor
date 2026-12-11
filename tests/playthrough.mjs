// Feature playthrough: a scripted human (Blue) plays whole games against three bots through the real HTTP
// server and deliberately uses every kind of action. After each game the script reports which features it
// actually saw, and fails if any feature is still missing after many seeds.
// usage: bash server/build.sh && node tests/playthrough.mjs
import { spawn } from "node:child_process";
import http from "node:http";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const exe = ["uw-constructor-server.exe", "uw-constructor-server"].map((f) => path.join(root, "build/server", f)).find(existsSync);
if (!exe) { console.error("server not built: run `bash server/build.sh` first"); process.exit(1); }
const PORT = 19000 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORT}`;
const ME = "Blue";

let checks = 0, failures = 0;
const check = (cond, label) => { checks++; if (!cond) { failures++; console.error("FAIL:", label); } };
const agent = new http.Agent({ keepAlive: true, maxSockets: 1 }); // reuse one connection: thousands of requests
const call = (method, url, body) => new Promise((resolve, reject) => {
  const data = body === undefined ? null : JSON.stringify(body);
  const req = http.request({ host: "127.0.0.1", port: PORT, path: url, method, agent, headers: data ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data) } : {} }, (res) => {
    let text = "";
    res.on("data", (c) => (text += c));
    res.on("end", () => { let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ } resolve({ status: res.statusCode, json }); });
  });
  req.on("error", reject);
  if (data) req.write(data);
  req.end();
});
const command = (c) => call("POST", "/api/command", c);

// ---- every feature we want to see happen at least once ----
const FEATURES = [
  "setup: placed starting cabins", "roll", "gain from a roll", "build road", "build cabin", "upgrade cabin to block", "upgrade block to tower (any firm)",
  "buy blueprint", "play Inspector (knight)", "play Fast-track (road building)", "play Stockpile (year of plenty)", "play Corner (monopoly)", "hidden Landmark point counted",
  "bank trade 4:1", "bank trade at a 3:1 harbour", "bank trade at a 2:1 harbour",
  "inspector moved after a 7", "stole a card", "lost cards on a 7", "chose which cards to discard",
  "human offered a trade: accepted", "human offered a trade: declined", "bot offered the human a trade", "human accepted a bot's offer", "human declined a bot's offer", "bot traded with bot",
  "longest road awarded", "largest army awarded", "game won",
];
const seen = new Set();
const see = (f) => seen.add(f);

const sum = (r) => Object.values(r).reduce((a, b) => a + b, 0);
const COST = { road: { HEAT: 1, WIFI: 1 } };

// drop `owed` cards, biggest piles first
function discardCmd(me, owed) {
  const cards = {};
  const left = { ...me.resources };
  for (let k = 0; k < owed; k++) {
    const r = Object.keys(left).sort((a, b) => left[b] - left[a])[0];
    left[r]--;
    cards[r] = (cards[r] ?? 0) + 1;
  }
  return { type: "DISCARD", ...cards };
}

function pickSetup(state) {
  const ends = new Map();
  for (const p of state.ports) for (const v of [p.a, p.b]) ends.set(v, Math.min(ends.get(v) ?? 9, p.rate));
  const options = state.legal.vertices;
  // prefer a harbour corner (2:1 first), otherwise the first legal corner
  return [...options].sort((x, y) => (ends.get(x) ?? 9) - (ends.get(y) ?? 9))[0];
}

let tradeTick = 0, respondTick = 0;
function humanMove(state, ctx) {
  const { phase, legal } = state;
  const me = state.builders.find((b) => b.colour === ME);
  switch (phase) {
    case "SETUP": return { type: "PLACE_BASEMENT", number: pickSetup(state) };
    case "ROLL":
      if (legal.play?.includes("KNIGHT") && ctx.turn % 3 === 0) return { type: "PLAY_KNIGHT" };
      return { type: "ROLL" };
    case "DISCARD": return discardCmd(me, legal.discard);
    case "MOVE_GEESE": return { type: "MOVE_GEESE", number: legal.tiles[ctx.turn % legal.tiles.length] };
    case "STEAL": return { type: "STEAL", colour: legal.victims[0] };
    case "TRADE_RESPONSE": return { type: "RESPOND_TRADE", accept: respondTick++ % 2 === 0 };
    case "ACTION": {
      if (legal.freeRoads > 0 && legal.roads.length) return { type: "BUILD_ROAD", number: legal.roads[0] };
      for (const card of legal.play ?? []) {
        if (card === "KNIGHT") return { type: "PLAY_KNIGHT" };
        if (card === "ROAD_BUILDING" && legal.roads.length) return { type: "PLAY_ROAD_BUILDING" };
        if (card === "ROAD_BUILDING") continue;
        if (card === "YEAR_OF_PLENTY") return { type: "PLAY_YEAR_OF_PLENTY", give: "GLASS", take: "HEAT" };
        if (card === "MONOPOLY") return { type: "PLAY_MONOPOLY", give: "HEAT" };
      }
      // a block we own can become a tower: take that as soon as it is affordable
      const myBlock = state.vertices.find((v) => v.owner === ME && v.type === "H");
      const towerNow = myBlock && legal.improve.includes(myBlock.id);
      if (towerNow) return { type: "IMPROVE", number: myBlock.id };
      if (myBlock && ctx.turn < 60 && ctx.hoard++ < 12 && sum(me.resources) < 10) return { type: "END_TURN" }; // save up for a tower
      if (legal.residences.length) return { type: "BUILD_RESIDENCE", number: legal.residences[0] };
      if (legal.improve.length) return { type: "IMPROVE", number: legal.improve[0] };
      if (legal.roads.length && ctx.turn % 3 !== 1) return { type: "BUILD_ROAD", number: legal.roads[0] };
      // offer a player trade now and then: give what we hold most, ask for what we lack and a partner holds
      if (ctx.turn % 4 === 1 && !ctx.offeredThisTurn) {
        const give = Object.keys(me.resources).sort((a, b) => me.resources[b] - me.resources[a])[0];
        if (me.resources[give] >= 1) {
          for (const colour of legal.tradePartners) {
            const p = state.builders.find((b) => b.colour === colour);
            const take = Object.keys(p.resources).filter((r) => p.resources[r] > 0 && r !== give).sort((a, b) => me.resources[a] - me.resources[b])[0];
            if (take) { ctx.offeredThisTurn = true; return { type: "PROPOSE_TRADE", colour, give, take }; }
          }
        }
      }
      // bank: use whichever resource we can trade, preferring harbour rates
      if (legal.bank.length) {
        const give = [...legal.bank].sort((a, b) => legal.bankRates[a] - legal.bankRates[b])[0];
        const take = Object.keys(me.resources).filter((r) => r !== give).sort((a, b) => me.resources[a] - me.resources[b])[0];
        if (give && take && ctx.turn % 2 === 1 && !ctx.banked) { ctx.banked = true; return { type: "BANK_TRADE", give, take }; }
      }
      if (legal.devBuy && ctx.turn % 2 === 1) return { type: "BUY_DEV_CARD" };
      return { type: "END_TURN" };
    }
  }
  throw new Error("no move for phase " + phase);
}

function observe(before, after, events, cmd, humans) {
  const bMe = before.builders.find((b) => b.colour === ME), aMe = after.builders.find((b) => b.colour === ME);
  for (const ev of events) {
    switch (ev.kind) {
      case "BUILT_RESIDENCE": if (before.phase === "SETUP") see("setup: placed starting cabins"); else if (ev.colour === ME) see("build cabin"); break;
      case "BUILT_ROAD": if (ev.colour === ME && before.phase !== "SETUP") see("build road"); break;
      case "ROLLED": see("roll"); break;
      case "GAINED": see("gain from a roll"); break;
      case "IMPROVED": {
        const v = after.vertices.find((x) => x.id === ev.number);
        if (ev.colour === ME && v?.type === "H") see("upgrade cabin to block");
        if (v?.type === "T") see("upgrade block to tower (any firm)");
        break;
      }
      case "DEV_BOUGHT": if (ev.colour === ME) see("buy blueprint"); break;
      case "DEV_PLAYED": if (ev.colour === ME) see(["play Inspector (knight)", null, "play Fast-track (road building)", "play Stockpile (year of plenty)", "play Corner (monopoly)"][ev.number] ?? "x"); break;
      case "BANK_TRADED": {
        const rate = Object.values(ev.resources)[0];
        if (ev.colour === ME) {
          see(rate === 4 ? "bank trade 4:1" : rate === 3 ? "bank trade at a 3:1 harbour" : "bank trade at a 2:1 harbour");
          const g = Object.keys(ev.resources)[0], t = Object.keys(ev.requested)[0];
          check(aMe.resources[g] === bMe.resources[g] - rate && aMe.resources[t] === bMe.resources[t] + 1, "bank trade moved exactly the right cards");
        }
        break;
      }
      case "GEESE_MOVED": see("inspector moved after a 7"); break;
      case "STOLE": see("stole a card"); break;
      case "LOST_TO_GEESE": see("lost cards on a 7"); if (before.phase === "DISCARD" && ev.colour === ME) see("chose which cards to discard"); break;
      case "TRADE_OFFERED":
        if (ev.colour === ME) break;
        if (ev.other === ME) see("bot offered the human a trade");
        break;
      case "TRADE_ACCEPTED": case "TRADE_DECLINED": {
        const ok = ev.kind === "TRADE_ACCEPTED";
        // `colour` is the proposer in these events' original semantics? the engine stamps the responder: use the pending offer
        const pend = before.pendingTrade;
        if (!pend) break;
        const from = pend.from, to = pend.to;
        if (from === ME) see(ok ? "human offered a trade: accepted" : "human offered a trade: declined");
        else if (to === ME) see(ok ? "human accepted a bot's offer" : "human declined a bot's offer");
        else if (ok) see("bot traded with bot");
        // one-for-one swap, nothing else moves
        for (const b of before.builders) {
          const a = after.builders.find((x) => x.colour === b.colour);
          if (!ok) check(JSON.stringify(a.resources) === JSON.stringify(b.resources), "a declined trade changes no cards");
          else if (b.colour === from) check(a.resources[pend.give] === b.resources[pend.give] - 1 && a.resources[pend.take] === b.resources[pend.take] + 1, "proposer got exactly the swap");
          else if (b.colour === to) check(a.resources[pend.take] === b.resources[pend.take] - 1 && a.resources[pend.give] === b.resources[pend.give] + 1, "partner got exactly the swap");
          else check(sum(a.resources) === sum(b.resources), "a trade does not touch the others");
        }
        break;
      }
      case "LONGEST_ROAD": see("longest road awarded"); break;
      case "LARGEST_ARMY": see("largest army awarded"); break;
      case "GAME_WON": see("game won"); break;
    }
  }
  if (after.builders.some((b) => b.hiddenPoints > 0)) see("hidden Landmark point counted");
}

async function playGame(seed) {
  let r = await call("POST", "/api/new-game", { humans: [ME], board: "random", seed });
  check(r.status === 200 && r.json.ok, "new-game ok");
  let state = r.json.state;
  const humans = r.json.humans;
  const ctx = { turn: 0, offeredThisTurn: false, banked: false, hoard: 0 };
  let steps = 0;
  while (state.phase !== "GAME_OVER" && steps++ < 8000) {
    const isHuman = humans.includes(state.awaiting);
    const cmd = isHuman ? humanMove(state, ctx) : null;
    r = isHuman ? await command(cmd) : await call("POST", "/api/bot-step");
    if (r.status !== 200) {
      // a rejected scripted command is a test bug or an engine bug: report it and end the turn instead
      check(false, `seed ${seed} step ${steps}: ${JSON.stringify(cmd)} -> ${r.status} ${JSON.stringify(r.json?.error)}`);
      if (!isHuman) return null;
      r = await command({ type: state.phase === "ACTION" ? "END_TURN" : "ROLL" });
      if (r.status !== 200) return null;
    }
    observe(state, r.json.state, r.json.events, cmd, humans);
    if (r.json.events.some((e) => e.kind === "TURN_ENDED" && e.colour === ME)) { ctx.turn++; ctx.offeredThisTurn = false; ctx.banked = false; }
    // invariants on every state
    const s = r.json.state;
    for (const b of s.builders) check(Object.values(b.resources).every((n) => n >= 0), "no negative resource counts");
    state = s;
  }
  return state;
}

async function main() {
  const server = spawn(exe, ["--port", String(PORT)], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  server.stderr.on("data", () => {});
  try {
    for (let i = 0; i < 100; i++) { try { if ((await call("GET", "/api/health")).status === 200) break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
    let games = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const end = await playGame(seed);
      games++;
      check(end && end.phase === "GAME_OVER" && end.winner, `seed ${seed} finishes with a winner`);
      if (FEATURES.every((f) => seen.has(f)) && games >= 3) break;
    }
    console.log(`\nplaythrough: ${games} games\n`);
    for (const f of FEATURES) {
      const ok = seen.has(f);
      console.log(`  ${ok ? "ok     " : "MISSING"}  ${f}`);
      check(ok, `feature never seen: ${f}`);
    }
  } finally {
    server.kill();
  }
  console.log(`\n${checks} checks, ${failures} failures`);
  process.exit(failures ? 1 : 0);
}
main();
