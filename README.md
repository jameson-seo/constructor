# Constructor

**A building-site board game you play in your browser against three computer opponents.**
Lay roads, raise cabins into blocks and towers, trade materials, and be the first firm to reach 10 points.

![A short clip of a game: starting, placing cabins, rolling, trading and building](docs/demo.gif)

![The main menu](docs/screenshots/home.jpg)

It's inspired by classic "settle an island" board games, but with its own theme: you run a construction firm, the island is a building plot, and the thing that blocks your tiles is an Inspector who shuts down a site.

## How a game works

1. **Place your first cabins.** Click the glowing dots on the board. Your second cabin gives you starting materials.
2. **Roll the dice.** Every tile showing that number pays out to the firms with a building next to it.
3. **Build, trade, or save up.** Spend materials on roads, cabins, upgrades and blueprint cards, or swap with the other firms or the bank.
4. **End your turn.** Then the other firms play. First to 10 points wins.

A roll of **7** doesn't pay anyone. Firms with too many cards drop half, and whoever rolled moves the Inspector to a tile to shut it down and steal a card.

### Materials and points

There are five materials: **Concrete, Steel, Glass, Timber and Power**.

| Thing | Points |
| --- | --- |
| Cabin | 1 |
| Block (a cabin, upgraded) | 2 |
| Tower (a block, upgraded) | 3 |
| Longest road (5 or more roads in a row) | +2 |
| Largest crew (3 or more Inspectors played) | +2 |
| Hidden Landmark blueprint | +1 each, secret until someone wins |

Harbours around the edge give better rates with the bank. Blueprints are special cards: the Inspector, Fast-track (two free roads), Stockpile (take two cards from the bank), Corner (take every firm's cards of one material) and the secret Landmark. The in-game **Rules** and **How to play** buttons explain everything with pictures.

![A game in progress](docs/screenshots/game.png)

## What you can do

- **Play alone** against three computer firms (Easy, Normal or Hard), **share one screen** with a friend (or three), or **sit back and watch** four computers play.
- **Trade by tapping cards.** Pick a firm, tap the card you want from them and the card you'll give, and the offer is sent. The computers answer too, and offer trades of their own.
- **Save and load** games, including downloading a save to keep.
- Every game gets a **freshly shuffled board**, so no two games look alike.
- Dice, tiles and cards are animated, and there are sound effects (with a mute button).

![Trading with another firm](docs/screenshots/trade.png)

## Run it on your computer

The game runs entirely on your own machine, with no accounts and no internet needed.

- **Windows:** double-click `play.bat`.
- **Mac or Linux:** run `./play.sh` in a terminal.

The first time, it builds the game (this needs a C++ compiler, `g++` version 14 or newer; on Windows that's MSYS2, and the build takes a minute or so). After that it opens the game in your browser straight away.

## How it's put together

Three small pieces that talk to each other:

| Folder | What it is |
| --- | --- |
| `src/` | **The rules.** A C++ program that knows how the game works: what you can build, who gets paid, how the computer players decide. |
| `server/` | **The messenger.** A tiny local web server that passes moves between the rules and the page. See [docs/api.md](docs/api.md). |
| `web/` | **What you see.** The menu, board, panels and pop-ups, written in TypeScript, HTML and CSS with no frameworks. The page only shows what the rules say and sends your clicks back. |

The page code lives in `web/src` and is turned into plain JavaScript in `web/js` (already included, so there's nothing to build just to play). If you change it, run `npm install` once and then `npm run build`.

## Checking that it works

```bash
bash tests/run.sh                          # the rules and the computer players
bash server/build.sh && node tests/api_test.mjs   # whole games played through the server
node tests/geometry_test.mjs               # the board layout maths
npm run check                              # the TypeScript type check
```

There's also a **scenario gallery**: with the game running, open `http://localhost:8080/dev.html` (use the port the game printed). It shows about thirty hard-to-reach screens (Fast-track, a 7 with a full hand, every pop-up, the win screen) at five window sizes and flags anything that overlaps, wraps or gets cut off.

## About this project

Constructor began as a terminal game for a university course, written in C++ by Jameson Seo and [@muaazshafiq](https://github.com/muaazshafiq) ([original repo](https://github.com/jameson-seo/constructor)). The browser version, with its look, animations and sound, was built afterwards with help from [Claude Code](https://claude.com/claude-code).

- **Fonts:** Switzer (Indian Type Foundry, via Fontshare) and Geist Mono (SIL Open Font License).
- **Art:** the home screen and all pieces are drawn in SVG and CSS for this project; no artwork was taken from any commercial board game.
- **Web server:** [cpp-httplib](third_party/httplib).

## License

Not chosen yet (waiting to agree on one with the original co-author).
