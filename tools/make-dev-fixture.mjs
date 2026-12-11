// Captures real server states for the scenario gallery (web/dev.html): the topology, a fresh setup
// phase, a busy mid-game and a finished game. Run after the server changes shape:
//   bash server/build.sh && node tools/make-dev-fixture.mjs
import { spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const exe = ["uw-constructor-server.exe", "uw-constructor-server"].map((f) => path.join(root, "build/server", f)).find(existsSync);
if (!exe) { console.error("server not built: run `bash server/build.sh` first"); process.exit(1); }
const PORT = 20000 + Math.floor(Math.random() * 500);
const call = async (method, url, body) => {
  const res = await fetch(`http://127.0.0.1:${PORT}${url}`, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
  return res.json();
};

const server = spawn(exe, ["--port", String(PORT)], { cwd: root, stdio: "ignore" });
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  const topology = (await call("GET", "/api/topology")).topology;
  const setup = await call("POST", "/api/new-game", { humans: ["Blue"], seed: 11, board: "random" });
  const game = await call("POST", "/api/new-game", { humans: [], seed: 11, board: "random" });
  let mid = null, end = null, turns = 0;
  for (let i = 0; i < 4000; i++) {
    const r = await call("POST", "/api/bot-step");
    if (!r.ok) break;
    for (const e of r.events) if (e.kind === "TURN_ENDED") turns++;
    if (!mid && turns >= 120) mid = r.state;
    if (r.state.phase === "GAME_OVER") { end = r.state; break; }
  }
  if (!mid || !end) throw new Error("game ended before a mid-game state was captured");
  writeFileSync(path.join(root, "web/dev/fixture.json"), JSON.stringify({ seed: game.seed, topology, setup: setup.state, mid, end }));
  console.log(`fixture written: mid-game at ${turns >= 120 ? 70 : turns}+ turns, ${mid.vertices.filter((v) => v.owner).length} buildings`);
} finally {
  server.kill();
}
