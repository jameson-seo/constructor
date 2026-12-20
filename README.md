<div align="center">

# 🏗️ Constructor

**A building-site board game for your browser. Play against three computer firms and be the first to 10 points.**

[![Play now](https://img.shields.io/badge/▶_play_now-constructorr.vercel.app-ffd23f?style=for-the-badge&labelColor=17120b)](https://constructorr.vercel.app)

[![CI](https://github.com/jameson-seo/constructor/actions/workflows/ci.yml/badge.svg)](https://github.com/jameson-seo/constructor/actions/workflows/ci.yml) ![C++20](https://img.shields.io/badge/C%2B%2B-20-00599C?logo=cplusplus&logoColor=white) ![WebAssembly](https://img.shields.io/badge/WebAssembly-Emscripten-654FF0?logo=webassembly&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white) ![Playwright](https://img.shields.io/badge/tested_with-Playwright-2EAD33?logo=playwright&logoColor=white) ![No frameworks](https://img.shields.io/badge/frameworks-none-2ea44f) [![License: MIT](https://img.shields.io/badge/license-MIT-ffd23f)](LICENSE)

[Play](#-play-it) · [Features](#-features) · [How to play](#-how-to-play) · [How it works](#%EF%B8%8F-how-it-works) · [Tests](#-tests)

<br>

<img src="docs/screenshots/home.jpg" alt="Constructor main menu: an isometric building plot surrounded by bold geometric shapes" width="880">

</div>

<br>

You run a construction firm on a shared plot of land. Roll the dice to collect materials, build roads and cabins, upgrade them into blocks and towers, trade with the other firms, and watch out for the Inspector, who can shut down your best tile.

<div align="center">
<img src="docs/screenshots/game.png" alt="A game in progress: the board in the middle, firms and your hand on the left, costs and the log on the right" width="880">
</div>

## 🎮 Play it

**[Play it in your browser: constructorr.vercel.app](https://constructorr.vercel.app)**, with nothing to install.

The game runs entirely on your own computer, with no account and no internet connection. The game engine is also compiled to WebAssembly, so the same game can run from a plain website with no server at all.

| Windows | Mac / Linux |
| --- | --- |
| Double-click **`play.bat`** | Run **`./play.sh`** in a terminal |

The first launch builds the game, which needs a C++ compiler (`g++` 14 or newer; on Windows that means [MSYS2](https://www.msys2.org/)) and takes a minute or so. After that it opens the game in your browser straight away.

## ✨ Features

- **Three ways to play.** You against three computer firms (Easy, Normal or Hard), friends sharing one screen, or sit back and watch four computers play.
- **Computer opponents that trade.** They build, buy blueprints, use the bank and harbours, play the Inspector, and make you offers. The Hard setting goes after whoever is in the lead.
- **Tap-to-trade.** Pick a firm, tap the card you want and the card you'll give. No drop-down menus anywhere.
- **Fresh board every game.** The land, the numbers and the harbours are shuffled each time.
- **Save and load.** Keep games in the browser or download them as a file.
- **Polished feel.** Animated dice and payouts, sound effects with a mute button, and a layout that adapts from phones to wide monitors.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/trade.png" alt="Trading with another firm by tapping cards"></td>
    <td width="50%"><img src="docs/screenshots/bank.png" alt="Trading with the bank, with the harbour rates shown on the cards"></td>
  </tr>
  <tr>
    <td align="center"><sub>Trade with another firm</sub></td>
    <td align="center"><sub>Trade with the bank</sub></td>
  </tr>
</table>

## 📖 How to play

1. **Place your first two cabins.** Click the glowing dots on the board. The second one earns starting materials.
2. **Roll the dice.** Every tile showing that number pays out to the firms with a building next to it.
3. **Build, trade or save up.** Spend materials on roads, cabins, upgrades and blueprints, or swap with the other firms and the bank.
4. **End your turn.** The other firms take theirs. The first firm to **10 points** wins.

On a roll of **7** nobody is paid. Firms holding too many cards drop half, and the roller moves the Inspector onto a tile (shutting it down) and steals a card.

There are five materials: **Concrete, Steel, Glass, Timber and Power**.

| What | Points |
| --- | :---: |
| Cabin | 1 |
| Block (an upgraded cabin) | 2 |
| Tower (an upgraded block) | 3 |
| Longest road (5 or more in a row) | +2 |
| Largest crew (3 or more Inspectors played) | +2 |
| Hidden Landmark blueprint | +1 each |

<details>
<summary><b>Blueprints, harbours and the finer rules</b></summary>

<br>

**Blueprints** are special cards you can buy. You can play one per turn, but not on the turn you bought it.

| Blueprint | What it does |
| --- | --- |
| **Inspector** | Move the Inspector and steal a card. Playing three earns Largest Crew. |
| **Fast-track** | Build two roads for free. |
| **Stockpile** | Take any two materials from the bank. |
| **Corner** | Name a material and every other firm hands you all of theirs. |
| **Landmark** | Worth 1 point, kept hidden until it wins the game. |

<img src="docs/screenshots/corner.png" alt="The Corner blueprint: tap the material you want from your hand" width="640">

**Harbours** around the edge improve your bank rate from 4 cards for 1 to 3 for 1, or 2 for 1 for a single material.

**Roads:** an opponent's building in the middle of your road cuts it, which can end your Longest Road.

The in-game **Rules** and **How to play** buttons cover all of this with pictures.

</details>

## ⚙️ How it works

**One C++ engine runs every game, whether you play online or on your own computer.** The page never decides a
rule itself: it draws what the engine says and sends your clicks back as moves, so nothing can get out of step.

```mermaid
flowchart LR
    UI["🖥️ Your browser<br>board, panels, pop-ups<br>TypeScript"] --> API{"🔀 api.ts<br>is a server running?"}
    API -->|"yes: JSON over HTTP"| S["🔌 Local server<br>C++ · cpp-httplib"]
    API -->|"no: same requests, in the page"| W["🕸️ WebAssembly<br>Emscripten"]
    S --> E[("🧠 Game engine + bots<br>C++20 modules")]
    W --> E
```

On the live site there is no server at all. The page notices that and loads the **same engine compiled to
WebAssembly** (about 430 KB), which answers exactly the same requests. Run it locally and it talks to a real
C++ web server instead. Either way, the rules come from one place.

| Step | What happens | Where |
|---|---|---|
| 🧠 **Rules** | An I/O-free state machine (setup, roll, discard, Inspector, build, trade, game over). Every move returns either an error or a list of events. | [`src/GameEngine.cc`](src/GameEngine.cc) |
| 🤖 **Bots** | Deterministic heuristic players on three difficulties. They build, use the bank and harbours, play blueprints and offer trades only when a trade gets them closer to a build. | [`src/BotPlayer.cc`](src/BotPlayer.cc) |
| 🔀 **API** | One router answers a handful of routes (`POST /api/command` for every move, `/api/bot-step` to let the bots play) and returns the new game state as JSON. | [`server/main.cc`](server/main.cc), [`docs/api.md`](docs/api.md) |
| 🕸️ **WebAssembly** | The engine's modules and the router are folded into one file and compiled with Emscripten, so a static host can run the game. | [`tools/build-wasm.sh`](tools/build-wasm.sh) |
| 🖥️ **Page** | Plain TypeScript, HTML and CSS with an SVG board, no frameworks. Compiled output is committed, so it runs without a build step. | [`web/src`](web/src) |
| ✅ **Tests** | Engine and bot tests, whole games played through the API, board geometry, and browser tests run **twice**: once against the server and once against WebAssembly. | [`tests/`](tests) |
| 🚀 **Deploy** | Every push to `main` runs CI on GitHub Actions, and Vercel serves `web/` as static files with no build. | [`ci.yml`](.github/workflows/ci.yml), [`vercel.json`](vercel.json) |

Some choices worth knowing about:

- **Reproducible games.** Everything random comes from one seed, so any game, and any bug, can be replayed exactly.
- **The computer players are deterministic.** They use no randomness of their own, so the same game always plays out the same way. Forty seeded bot-only games all finish.
- **A screen gallery for layout checks.** `web/dev.html` shows about thirty hard-to-reach screens (Fast-track, a 7 with a full hand, every pop-up) at five window sizes, and flags anything that overlaps, wraps or gets cut off.

## 🧪 Tests

```bash
bash tests/run.sh                                  # engine and bot tests
bash server/build.sh && node tests/api_test.mjs    # whole games played through the server
node tests/geometry_test.mjs                       # board layout checks
npm run check                                      # TypeScript type check
npx playwright install chromium && npx playwright test   # real browser: plays a game, keys, auto-save, the guide
STATIC=1 npx playwright test                       # the same browser tests with no server: the WebAssembly build
```

Your game is also saved in the browser after every move, so closing the tab or restarting the server loses nothing: press Continue on the menu.

To edit the page, run `npm install` once, then `npm run build` after changes. To see the screen gallery, start the game and open `/dev.html` on the address it prints.

## 🎨 Credits

- **Art:** everything on screen is drawn in SVG and CSS for this project. No artwork comes from any commercial board game.
- **Fonts:** Switzer (Indian Type Foundry, via Fontshare) and Geist Mono (SIL Open Font License).
- **Web server library:** [cpp-httplib](third_party/httplib).

## 📄 License

[MIT](LICENSE). Free to use, copy and change, with the copyright notice kept.
