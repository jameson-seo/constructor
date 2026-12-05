# UW Constructor

A University of Waterloo-themed Settlers of Catan clone. Originally a C++20 terminal game (course project, co-authored with @muaazshafiq). Being extended into a browser-based game vs computer opponents, with the engine staying in C++.

## Goal
Local-first, single player vs 3 bots (hot-seat as a bonus), polished visuals with animations, original Waterloo-themed art. Not a hosted multiplayer service. Portfolio/resume project: demo GIF + clear README.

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

## Planned architecture
1. Decouple the engine from `cin`/`cout` (commands in, state out), add JSON serialization. Keep the CLI working as a thin wrapper.
2. `Player` interface: `HumanPlayer`, `BotPlayer` (Strategy). Bots start simple, get heuristics later.
3. Server layer exposing roll / build-road / build-res / improve / trade / next / state.
4. SVG hex-board frontend with click-to-build, dice and piece animations, hand panel, log, trade dialog.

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
