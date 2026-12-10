# Constructor

A construction-themed, Catan-style board game you play in the browser against three computer opponents: harbours, development cards, longest road and largest crew.
It started as a C++20 terminal course project by Jameson Seo and [@muaazshafiq](https://github.com/muaazshafiq)
([original repo](https://github.com/jameson-seo/constructor)) and grew into a full game with a visual UI.

<!-- TODO: demo GIF -->

Build cabins, roads and towers across the plot, trade at harbours, buy blueprints, and watch out for the Inspector. First to 10 points wins.

## Play

Windows: double-click `play.bat`. macOS/Linux: run `./play.sh`.
The first run builds the server (needs g++ 14+ with C++20 modules), then opens the game in your browser.
Everything runs locally; no internet needed.

The main menu lets you continue, start a new game, load a saved game, or read the rules. Save from inside a game.

Modes: you vs 3 bots, two or four humans on one screen (hot-seat), or watch 4 bots. Pick a random or classic board,
and optionally a seed to replay the same game.

## How it works

- **Engine (C++20 modules, `src/`)**: an I/O-free state machine holds all rules. A deterministic heuristic bot plays the other builders.
- **Server (`server/`)**: small JSON-over-HTTP layer using vendored [cpp-httplib](third_party/httplib). API in [docs/api.md](docs/api.md).
- **Frontend (`web/`)**: dependency-free HTML/CSS/vanilla ES modules. SVG board laid out from engine topology; the browser only renders state and sends intents.

## Tests

```bash
bash tests/run.sh           # engine + bot unit tests
bash tests/golden/run.sh    # legacy CLI golden transcript
bash server/build.sh && node tests/api_test.mjs
node tests/geometry_test.mjs
```

## License

Not yet chosen (pending agreement with the original co-author).

## Credits

Home screen: a Memphis-style poster scene (isometric building-site board on a slab, hard-shadow cards and buttons, scattered geometric shapes; click tiles to gather, roll dice, shoo the goose, drag cards) drawn in SVG/CSS; style ideas from the claude-design-styles (memphis, neobrutalist) and MotionSites web-builder skills.

UI font: Switzer (Indian Type Foundry, via Fontshare) and Geist Mono (SIL OFL). Visual direction from the Hallmark design skill ("Rim" theme).
