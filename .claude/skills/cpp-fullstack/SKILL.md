---
name: cpp-fullstack
description: Conventions for the Constructor (Catan-style game) full-stack project, a modern C++20 backend exposing a JSON API plus a dependency-free HTML/CSS/vanilla-JS frontend. Use whenever writing or changing C++ engine/server code, API endpoints or JSON payloads, or any frontend HTML/CSS/JS in this repo.
---

# Constructor: C++ backend + vanilla web frontend

## Architecture
- **Engine (C++20 modules, `src/`)**: board, builders, game rules. Must not read `std::cin` or write `std::cout` for game flow; it takes actions and returns results/state. The CLI is only a thin wrapper.
- **Server layer**: translates HTTP/WebSocket JSON requests into engine calls and engine state into JSON.
- **Players**: `Player` interface with human and bot implementations (Strategy pattern).
- **Frontend (`web/`)**: static HTML/CSS/JS served by the C++ server. No frameworks, no build step, no npm dependencies.

## Backend rules (modern C++)
- RAII everywhere. No raw `new`/`delete`; use `std::unique_ptr` for ownership and `std::shared_ptr` only when ownership is genuinely shared. Raw pointers/references are non-owning only.
- Const-correctness: mark methods `const`, pass by `const&`, prefer `constexpr`/`enum class`.
- Prefer value types, `std::optional`, `std::variant`, `std::span`, `std::string_view` over sentinel values and out-parameters.
- Errors: return a result type or throw for truly exceptional cases. Illegal game actions are normal and must come back as structured errors, never crashes.
- Keep rules logic pure and deterministic given the RNG seed so games and tests are reproducible.
- Build with strict warnings: `-std=c++20 -Wall -Wextra -Wpedantic -Wconversion -Wshadow`. Debug/test builds also use `-fsanitize=address,undefined`. Fix warnings; do not silence them.
- API boundary: REST/JSON with stable, documented shapes. One place defines each payload (serialization functions), and `docs/api.md` (or the equivalent section in README) lists every endpoint with request/response examples.
- Validate all input at the boundary (types, ranges, whose turn it is) before it reaches the engine. Return proper HTTP status codes with a JSON body like `{"error": {"code": "...", "message": "..."}}`.

## Frontend rules
- **HTML5**: semantic elements (`header`, `main`, `nav`, `section`, `button`), real `<button>`s for actions, labels for inputs, `aria-*` where needed, keyboard-reachable controls.
- **CSS**: custom properties for the theme (colours, spacing, tile palette), Grid/Flexbox for layout, responsive via fluid units and media queries, honour `prefers-reduced-motion` for animations. Animate with `transform`/`opacity`.
- **JS**: ES modules (`<script type="module">`), small single-purpose files (`api.js`, `state.js`, `render-board.js`, `ui-*.js`). `const`/`let` only, no globals, no inline handlers, never build HTML from untrusted strings with `innerHTML`.
- **Every fetch has three UI states**: *loading* (spinner/disabled controls), *empty* (clear message, e.g. no game started), and *error* (visible message with retry). Check `response.ok`, parse JSON defensively, and surface the server's `error.message`.
- Board rendering uses SVG with a lookup table mapping engine vertex/edge/tile IDs to coordinates. IDs come from the engine; never recompute game rules in JS.
- Art is original or Waterloo-themed; do not copy assets from commercial Catan products. Free CC0 packs (e.g. Kenney) are fine.

## Sync rule (mandatory)
Whenever a C++ API endpoint or JSON payload changes (route, method, field name/type, error shape):
1. Update the serialization code and `docs/api.md` in the same change.
2. **Immediately** update the corresponding frontend JS fetch/parse/render logic.
3. Verify both sides: run the server, exercise the endpoint (curl or a test), then load the UI and confirm the feature works end to end, including the error path.
Never leave the two sides out of step, even temporarily.

## Verification checklist
- C++ compiles with zero warnings; sanitizer build passes tests.
- Engine unit tests cover the changed rules (see test-driven-development).
- Seeded game replays identically.
- Browser console is clean; loading, empty and error states each checked.
