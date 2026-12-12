# Constructor

A construction-themed, Catan-style board game. Originally a C++20 terminal game (a course project), now a browser game against computer opponents with the engine in C++.

## Goal
Local-first, single player vs 3 bots (hot-seat as a bonus), polished visuals with animations, original building-site art. Not a hosted multiplayer service. Portfolio/resume project: demo GIF + clear README.

## Stack
- **Backend**: C++20 (modules), engine in `src/`, JSON-over-HTTP/WebSocket server layer (to be added).
- **Frontend**: dependency-free HTML5, modern CSS, vanilla ES modules in `web/` (to be added).
- No frontend frameworks or npm build step unless the user agrees.

## Build and run (current CLI)
```bash
cd src
bash compile.sh order.txt constructor   # module build order is in order.txt
                                        # honours CXX=... ; falls back to g++ on PATH (works with MSYS2 g++ 15)
./constructor -seed 42                  # also: -random-board, -board file, -load file
```
`order.txt` lists modules in dependency order; add new modules there.

## Tests
```bash
bash tests/run.sh           # engine unit tests (engine + bot suites) + validates emitted JSON parses
node tests/playthrough.mjs  # scripted human plays whole games over HTTP and must see every feature (needs a built server)
bash tests/golden/run.sh    # CLI golden transcript; run after building src/constructor
bash tests/golden/run.sh --update   # only when CLI output is changed on purpose
```
Windows (MSYS2 g++ 15) has no ASan; run `EXTRA_CXXFLAGS="-fsanitize=address,undefined" bash tests/run.sh` on Linux/WSL/Docker.
Source files must stay LF (see .gitattributes); CRLF breaks `compile.sh`.

## Architecture (status)
- `Board`: geometry + build rules, no I/O (returns `BuildResult`/`Payout`). `print()` is the ASCII renderer for the CLI only.
- `GameEngine` (done): I/O-free state machine. Phases SETUP, ROLL, DISCARD, MOVE_GEESE, STEAL, ACTION, TRADE_RESPONSE, GAME_OVER. DISCARD (after a 7, builders with 10+ cards pick which half to drop) only happens when `setChooseDiscards(true)`, which the server sets; the CLI keeps the old random discard so the golden transcript is unchanged. Commands return `Outcome` (error or `Event`s). Has `toJson()`, `saveString()`, `fromSave()`.
- `Game` (done): thin terminal driver over `GameEngine`; output unchanged from the course version (golden test).

- `Player` / `Command` / `playBots` (done): commands are plain values applied with `apply(engine, cmd)`; `playBots` lets bots act until a human must decide. A human is just a `nullptr` player.
- `BotPlayer` (done): deterministic heuristic bot (no RNG). 40 seeded bot-only games all finish, avg ~160 builder-turns. Bots use the bank (at harbour rates), play development cards, and propose 1-for-1 trades to other builders (bots or humans): only when one card short of the next build and holding a spare, to a builder who would plausibly accept, never to someone at 8+ points, at most one offer a turn and once every 12 finished turns per bot (about 10 offers in a 125-turn game). Bots accept a trade only if it moves them towards a build.
- Bot difficulty (`Difficulty::EASY/NORMAL/HARD` in `BotPlayer`, chosen in New game, sent as `difficulty`): easy skips blueprints/bank/trade offers and plays carelessly, normal is the original bot, hard also targets the leader with the Inspector and steals and refuses trades with anyone at 6+ points.
- Engine also has `bankTrade` (4 of one for 1 of another).

- Server (done): `server/main.cc` (routes, JSON in/out, bots) + `server/web.cc` (cpp-httplib in its own plain TU: GCC can't mix `#include` of system headers with module header-unit imports). API in `docs/api.md`.
  Build/run: `bash server/build.sh` then `build/server/constructorr-server --open`. Test: `node tests/api_test.mjs`.
- The game is played ONLY through the web UI (no typing commands). The CLI is a legacy dev tool and may be deleted.

## Frontend (done)
Sources live in `web/src` (most files are TypeScript, the rest plain JS) and are compiled by `tsc` into `web/js`, which is what the browser loads and IS COMMITTED (marked `linguist-generated`), so the game still runs with no build on a fresh clone. After editing anything in `web/src` run `npm install` once, then `npm run build` (or `npm run check` for types only) and commit both. Shared server-JSON types are in `web/src/types.ts`. No bundler or framework.

`web/`: main menu (light Memphis/neobrutalist poster scene built by `web/src/home-art.js`: isometric campus board on a slab, scattered geometric shapes, hard-shadow cards and nav chips, callouts, and a one-option-at-a-time menu rolled by arrows/wheel/keys/swipe), then the game: SVG board, panels, dialogs, bot pacing via `/api/bot-step`, save/load (`/api/save`, `/api/load`; saves live in localStorage and can be downloaded). Theme: Hallmark "Rim" for the game screen (dark, hairlines, square, gold accent). Animation skills are installed (gsap, motion); GSAP is not used and would need a vendored local file. Launch with `play.bat` / `play.sh` (builds on first run). Verified by hand in the browser; no automated browser tests yet.

## Scenario gallery (layout QA)
`web/dev.html` (open `localhost:<port>/dev.html` with the server running) shows ~29 prepared screens (every phase, Fast-track, a 7 with 14 cards, the tallest left column, each pop-up, the win screen) at five window sizes, each in an iframe of `index.html?dev=<id>` that uses the real UI with no server calls. Scenarios live in `web/src/dev.ts`, built from a captured real game (`web/dev/fixture.json`, regenerate with `node tools/make-dev-fixture.mjs` after the server is built). `runChecks()` in the same file flags a wrapped action bar, overlaps between the bar, prompts, side panels and stats button, text spilling out of its box, pop-ups that do not fit, and script errors. Add a scenario whenever a new screen state or layout bug turns up; the gallery summary should read "All N screens pass".

## Browser tests and auto-save
`npx playwright test` (config `playwright.config.mjs`, specs in `tests/e2e`; `PW_CHANNEL=msedge` uses an installed browser) starts the built server on port 9301 and drives the real page: a game played for several turns, keyboard keys, auto-save and Continue, the How to play guide. Board spots are chosen by focusing and pressing Enter. The seed must be small (42); big seeds are rejected. Auto-save: `web/src/main.ts` writes `uwc.auto.v1` (saves.ts) after every move and clears it at game over; if the server has no game at start-up the page reloads it.

## Live site (WebAssembly, no server)
The same C++ engine and API router run in the browser: `bash tools/build-wasm.sh` (Emscripten; set EMSDK to its folder) writes `web/wasm/engine.{js,wasm}`, which ARE COMMITTED so a static host needs no build. `tools/make-unity.mjs` first folds the module sources and `server/main.cc` into one plain C++ file (build/wasm/engine_unity.cc, clang can't do the header-unit imports); `uwc_request(method, path, body)` is the only export. `web/src/api.ts` probes `/api/health`: no server (or `?wasm` in the address) means it loads the WebAssembly engine, so every call behaves like HTTP. Rebuild the wasm whenever `src/` or `server/main.cc` change. `node tools/static-server.mjs` serves `web/` like a static host; `STATIC=1 npx playwright test` runs the browser tests against it. Hosting: Vercel, https://constructorr.vercel.app (project ctor-game, linked to this GitHub repo: every push to main redeploys on its own; `vercel.json` serves `web/` with no build, so rebuild `web/js` and `web/wasm` and commit them first). The address is a domain of the project, so it follows each deploy. Deployment protection must stay off (`vercel project protection disable ctor-game --vercel-authentication`) or visitors get a login redirect. Shorter names (constructor, ctor, constructr) were taken.

## Keyboard, sound and CI
`web/src/keys.ts`: R roll, 1-6 Road/Cabin/Upgrade/Trade/Bank/Blueprint, E end turn, H rules, M mute, arrows move between board spots and pop-up cards. It clicks the real buttons, so it can't disagree with the mouse. Home screen: a sound button in the nav, the Inspector's tile greys out (`.t.shut`, pays nothing), and `ambient` in `sound.ts` is a very quiet generative bed that starts after the first click and stops when a game starts. `.github/workflows/ci.yml` runs the type check, the engine and API tests, the browser tests and the golden transcript (green on GitHub). Sanitizers are not in CI: g++ 14 ICEs on modules with `-fsanitize`; run them locally with g++ 15+.

## Remaining
Live playable web demo (WebAssembly). README demo GIF is parked in docs/archive/.

## Conventions
- Follow the `cpp-fullstack` skill for all backend and frontend work, including the **API/frontend sync rule**.
- Game rules live only in the C++ engine; the frontend renders state and sends intents.
- Keep games reproducible via the RNG seed.
- Warnings-clean builds (`-Wall -Wextra -Wpedantic`), sanitizers in debug.
- Tests first for rules logic (test-driven-development skill). Verify before claiming done (verification-before-completion).
- Do not copy assets from commercial Catan products.
- Commit small, focused changes; don't push or open PRs unless asked.

## Skills installed (`.claude/skills/`)
Project: `cpp-fullstack`. Design/testing: `frontend-design`, `frontend-ui-engineering`, `accessibility-engineering`, `webapp-testing`, `browser-testing-with-devtools`. Process: `brainstorming`, `writing-plans`, `executing-plans`, `incremental-implementation`, `test-driven-development`, `systematic-debugging`, `debugging-and-error-recovery`, `verification-before-completion`, `code-review-and-quality`, `api-and-interface-design`.

## Building-site theme (display layer only)
The engine keeps its ids (BRICK, ENERGY, GLASS, HEAT, WIFI; Blue/Red/Orange/Yellow; basement/house/tower; KNIGHT, VICTORY_POINT, ...). `web/js/store.js` maps them for display: Concrete, Steel, Glass, Timber, Power; firms Cobalt/Crimson/Amber/Gold; Cabin/Block/Tower; the geese are "the Inspector"; development cards are "blueprints" (Inspector, Fast-track, Stockpile, Corner, Landmark); tile landmarks (Cement Works, Foundry...). No Catan names, logos or assets. The game screen has no header: a Menu chip + turn pill, floating Firms/Hand panels left, Costs/Log right, action bar at the bottom (`web/css/game.css`).

## Rules beyond the base game (all in the engine)
9 harbours (3:1 and five 2:1, derived from the tile layout so saves need no extra data), per-resource bank rates, longest road (5+, +2, an opponent's building cuts it), 25 development cards (hidden point cards win the game), largest army (3+ Inspectors, +2), free roads from Fast-track. Saves carry an optional `dev` section after the geese line; old saves still load.
