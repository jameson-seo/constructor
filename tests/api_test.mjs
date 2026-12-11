// End-to-end test of the HTTP API (docs/api.md): starts the real server binary and plays
// whole games through it, the way the browser UI will.
// usage: bash server/build.sh && node tests/api_test.mjs
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const exe = ["uw-constructor-server.exe", "uw-constructor-server"]
  .map((f) => path.join(root, "build/server", f))
  .find(existsSync);
if (!exe) {
  console.error("server not built: run `bash server/build.sh` first");
  process.exit(1);
}
const PORT = 18080 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORT}`;

let checks = 0;
let failures = 0;
function check(cond, label) {
  checks++;
  if (!cond) {
    failures++;
    console.error(`FAIL: ${label}`);
  }
}

async function call(method, url, body, raw = false) {
  const res = await fetch(BASE + url, {
    method,
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* non-JSON body */
  }
  return { status: res.status, json, text };
}
const post = (url, body) => call("POST", url, body);
const get = (url) => call("GET", url);
const command = (c) => post("/api/command", c);

// ---- a scripted human: uses only what the API tells it is legal ----
function humanMove(state) {
  const { phase, legal, builders, awaiting } = state;
  const me = builders.find((b) => b.colour === awaiting);
  switch (phase) {
    case "SETUP":
      return { type: "PLACE_BASEMENT", number: legal.vertices[0] };
    case "ROLL":
      return { type: "ROLL" };
    case "DISCARD": {
      const cards = {}, left = { ...me.resources };
      for (let k = 0; k < legal.discard; k++) { const r = Object.keys(left).sort((a, b) => left[b] - left[a])[0]; left[r]--; cards[r] = (cards[r] ?? 0) + 1; }
      return { type: "DISCARD", ...cards };
    }
    case "MOVE_GEESE":
      return { type: "MOVE_GEESE", number: legal.tiles[0] };
    case "STEAL":
      return { type: "STEAL", colour: legal.victims[0] };
    case "TRADE_RESPONSE":
      return { type: "RESPOND_TRADE", accept: false };
    case "ACTION": {
      if (legal.residences.length) return { type: "BUILD_RESIDENCE", number: legal.residences[0] };
      if (legal.improve.length) return { type: "IMPROVE", number: legal.improve[0] };
      if (legal.roads.length) return { type: "BUILD_ROAD", number: legal.roads[0] };
      const missing = Object.keys(me.resources).find((r) => me.resources[r] === 0);
      if (legal.bank.length && missing) return { type: "BANK_TRADE", give: legal.bank[0], take: missing };
      return { type: "END_TURN" };
    }
  }
  throw new Error("no move for phase " + phase);
}

async function playToEnd(humans, seed) {
  let r = await post("/api/new-game", { humans, board: "random", seed });
  check(r.status === 200 && r.json.ok, "new-game ok");
  let state = r.json.state;
  let steps = 0;
  let turns = 0;
  const kinds = new Set();
  while (state.phase !== "GAME_OVER" && steps++ < 6000) {
    const isHuman = r.json.humans.includes(state.awaiting);
    r = isHuman ? await command(humanMove(state)) : await post("/api/bot-step");
    if (r.status !== 200) {
      console.error("unexpected response", r.status, r.text.slice(0, 300));
      check(false, `step ${steps} failed with ${r.status}`);
      return null;
    }
    for (const ev of r.json.events) {
      kinds.add(ev.kind);
      if (ev.kind === "TURN_ENDED") turns++;
    }
    state = r.json.state;
  }
  return { state, turns, steps, kinds, humans: r.json.humans };
}

async function main() {
  const server = spawn(exe, ["--port", String(PORT)], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  server.stderr.on("data", () => {});
  try {
    for (let i = 0; i < 100; i++) {
      try {
        if ((await get("/api/health")).status === 200) break;
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }

    // ---- before any game ----
    let r = await get("/api/state");
    check(r.status === 404 && r.json.error.code === "NO_GAME", "state before a game is NO_GAME");
    r = await command({ type: "END_TURN" });
    check(r.status === 404 && r.json.error.code === "NO_GAME", "command before a game is NO_GAME");
    r = await post("/api/bot-step");
    check(r.status === 404, "bot-step before a game is 404");
    r = await get("/api/nope");
    check(r.status === 404 && r.json.error.code === "NOT_FOUND", "unknown endpoint is NOT_FOUND");

    // ---- topology (available before any game) ----
    r = await get("/api/topology");
    check(r.status === 200 && r.json.topology.tiles.length === 19 && r.json.topology.edges.length === 72, "topology has 19 tiles and 72 edges");
    check(r.json.topology.tiles.every((t) => t.length === 6) && r.json.topology.edges.every((e) => e.length === 2), "tile/edge shapes");
    check(r.json.topology.tiles[0].join() === "0,1,3,4,8,9", "tile 0 corners");

    // ---- new-game validation ----
    r = await post("/api/new-game", { humans: ["Purple"] });
    check(r.status === 400 && r.json.error.code === "BAD_REQUEST", "unknown colour rejected");
    r = await post("/api/new-game", { board: "hex" });
    check(r.status === 400, "unknown board rejected");
    r = await post("/api/new-game", { seed: -3 });
    check(r.status === 400, "negative seed rejected");
    r = await post("/api/new-game", { difficulty: "brutal" });
    check(r.status === 400, "unknown difficulty rejected");
    for (const d of ["easy", "normal", "hard"]) {
      r = await post("/api/new-game", { humans: ["Blue"], difficulty: d, seed: 3 });
      check(r.status === 200 && r.json.difficulty === d, "new game at difficulty " + d);
    }
    r = await post("/api/new-game", { humans: ["Blue"], seed: 3 });
    check(r.json.difficulty === "normal", "difficulty defaults to normal");
    r = await call("POST", "/api/new-game", "{nope", true);
    check(r.status === 400, "malformed JSON rejected");

    // ---- a fresh game ----
    r = await post("/api/new-game", { humans: ["Blue"], board: "classic", seed: 42 });
    check(r.status === 200 && r.json.ok === true, "new-game 200");
    let s = r.json.state;
    check(r.json.seed === 42 && r.json.board === "classic", "seed and board echoed");
    check(JSON.stringify(r.json.humans) === '["Blue"]', "humans echoed");
    check(s.phase === "SETUP" && s.awaiting === "Blue" && s.currentBuilder === "Blue", "starts in SETUP with Blue");
    check(s.tiles.length === 19 && s.builders.length === 4, "19 tiles, 4 builders");
    check(s.legal.vertices.length === 54, "all 54 vertices legal at the start");
    check(s.costs.bankRate === 4 && s.costs.road.HEAT === 1, "costs are included");
    check(s.costs.devCard.GLASS === 1 && s.devDeck === 25, "development card cost and deck size");
    check(s.ports.length === 9 && s.ports.filter((p) => p.rate === 2).length === 5, "nine harbours, five of them 2:1");
    check(s.longestRoad === null && s.largestArmy === null, "no bonuses at the start");
    check(s.builders[0].devCards.KNIGHT === 0 && s.builders[0].hiddenPoints === 0, "builders carry card counts");
    check(Array.isArray(r.json.events) && r.json.events.length === 0, "no events yet");

    r = await get("/api/state");
    check(r.status === 200 && r.json.state.phase === "SETUP", "GET /api/state mirrors the game");

    // ---- errors during play ----
    r = await post("/api/bot-step");
    check(r.status === 409 && r.json.error.code === "NOT_BOT_TURN" && r.json.state, "bot-step on a human turn is NOT_BOT_TURN");
    r = await command({ type: "FLY" });
    check(r.status === 400 && r.json.error.code === "BAD_REQUEST", "unknown command type");
    r = await command({});
    check(r.status === 400, "missing type");
    r = await command({ type: "PLACE_BASEMENT" });
    check(r.status === 400, "missing number");
    r = await command({ type: "PLACE_BASEMENT", number: 1.5 });
    check(r.status === 400, "non-integer number");
    r = await command({ type: "PLACE_BASEMENT", number: 999 });
    check(r.status === 400 && r.json.error.code === "INVALID_LOCATION" && r.json.state, "illegal vertex is INVALID_LOCATION");
    r = await command({ type: "ROLL" });
    check(r.status === 400 && r.json.error.code === "WRONG_PHASE", "rolling during setup is WRONG_PHASE");
    r = await command({ type: "BUY_DEV_CARD" });
    check(r.status === 400 && r.json.error.code === "WRONG_PHASE", "buying a card during setup is WRONG_PHASE");
    r = await command({ type: "PLAY_YEAR_OF_PLENTY", give: "GLASS" });
    check(r.status === 400 && r.json.error.code === "BAD_REQUEST", "year of plenty needs two resources");

    r = await command({ type: "PLACE_BASEMENT", number: 7 });
    check(r.status === 200 && r.json.events[0].kind === "BUILT_RESIDENCE" && r.json.events[0].number === 7, "placing a basement emits BUILT_RESIDENCE");
    check(r.json.state.awaiting === "Red", "then it is Red's (a bot's) turn");
    r = await command({ type: "END_TURN" });
    check(r.status === 409 && r.json.error.code === "NOT_HUMAN_TURN", "human command on a bot turn is NOT_HUMAN_TURN");

    // ---- a complete game: one human against three bots ----
    const g1 = await playToEnd(["Blue"], 11);
    check(g1 && g1.state.phase === "GAME_OVER" && g1.state.winner, "human-vs-bots game reaches GAME_OVER with a winner");
    if (g1) {
      console.log(`  human game: winner ${g1.state.winner}, ${g1.turns} turns, ${g1.steps} requests; events seen: ${[...g1.kinds].sort().join(",")}`);
      for (const k of ["BUILT_RESIDENCE", "BUILT_ROAD", "GAINED", "ROLLED", "TURN_ENDED", "GAME_WON"])
        check(g1.kinds.has(k), `saw ${k} event`);
      r = await command({ type: "END_TURN" });
      check(r.status === 409 && r.json.error.code === "GAME_OVER", "commands after the game are GAME_OVER");
      r = await post("/api/bot-step");
      check(r.status === 409 && r.json.error.code === "GAME_OVER", "bot-step after the game is GAME_OVER");
    }

    // ---- bots only: same seed, same game ----
    const a = await playToEnd([], 5);
    const b = await playToEnd([], 5);
    check(a && b && a.state.winner === b.state.winner && a.turns === b.turns, "same seed replays identically");
    const c = await playToEnd([], 6);
    check(c && c.state.phase === "GAME_OVER", "a different seed also finishes");

    // ---- hot-seat: two humans ----
    const h = await playToEnd(["Blue", "Orange"], 21);
    check(h && h.state.phase === "GAME_OVER", "two-human game finishes");

    // ---- save and load ----
    r = await post("/api/new-game", { humans: ["Blue"], board: "classic", seed: 5 });
    r = await get("/api/save");
    check(r.status === 409 && r.json.error.code === "SETUP_NOT_FINISHED", "cannot save during setup");

    await post("/api/new-game", { humans: [], board: "classic", seed: 9 });
    for (let i = 0; i < 150; i++) {
      r = await post("/api/bot-step");
      if (r.status !== 200) break;
    }
    const before = (await get("/api/state")).json;
    r = await get("/api/save");
    check(r.status === 200 && typeof r.json.save === "string" && r.json.save.includes("\n"), "save returns multi-line text");
    check(r.json.seed === 9 && r.json.board === "classic" && JSON.stringify(r.json.humans) === "[]", "save echoes seed, board, humans");
    const saved = r.json;
    await post("/api/new-game", { humans: ["Blue"], seed: 1 });
    r = await post("/api/load", { save: saved.save, humans: saved.humans, seed: saved.seed, board: saved.board });
    check(r.status === 200 && r.json.ok === true, "load accepts a save");
    const pts = (st) => st.builders.map((b) => `${b.colour}:${b.points}:${JSON.stringify(b.resources)}`).join("|");
    const roads = (st) => st.roads.map((x) => `${x.id}${x.owner}`).sort().join();
    check(roads(r.json.state) === roads(before.state), "loaded game has the same roads");
    check(JSON.stringify(r.json.state.vertices) === JSON.stringify(before.state.vertices), "loaded game has the same residences");
    check(r.json.state.geese === before.state.geese, "loaded game has the same geese tile");
    check(r.json.state.builders.map((b) => b.points).join() === before.state.builders.map((b) => b.points).join(), "loaded game has the same points");
    r = await get("/api/state");
    check(r.json.seed === 9 && r.json.humans.length === 0, "load replaced the running game");
    r = await post("/api/load", { save: "garbage" });
    check(r.status === 400 && r.json.error.code === "BAD_SAVE", "garbage save is BAD_SAVE");
    r = await post("/api/load", {});
    check(r.status === 400 && r.json.error.code === "BAD_REQUEST", "load without a save is BAD_REQUEST");
  } finally {
    server.kill();
  }
  console.log(`${checks} checks, ${failures} failures`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
