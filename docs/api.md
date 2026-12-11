# HTTP API

The server (`server/`) is a thin adapter over `GameEngine`: it parses JSON into engine
commands and returns the engine's JSON. It holds **one local game** in memory and binds to
`127.0.0.1` only. The web UI in `web/` is served from `/`. All API bodies are JSON.

**Sync rule:** any change to a route or payload here must be made in `server/main.cc`,
`src/GameEngine-impl.cc` (`toJson`, `eventsToJson`, `legalJson`) *and* the frontend `fetch`
code in the same change; run `node tests/api_test.mjs` to verify.

## Conventions
- Resource names are always UPPERCASE: `BRICK`, `ENERGY`, `GLASS`, `HEAT`, `WIFI` (`PARK` appears only on a tile).
- Builders are identified by colour: `Blue`, `Red`, `Orange`, `Yellow`. Setup order is B R O Y Y O R B.
- Vertices are numbered 0-53, edges 0-71, tiles 0-18 (the numbers printed on the original ASCII board).
- Success: `{"ok":true, ...}`. Failure: `{"ok":false,"error":{"code":"...","message":"..."}}`;
  errors about the current game also carry `"state"` so the UI can resync.

## Endpoints

### `GET /api/health`
`{"ok":true}`

### `POST /api/new-game`
Body (all optional): `{"humans":["Blue"], "board":"random"|"classic", "seed":123, "difficulty":"easy"|"normal"|"hard"}`
(`difficulty` sets every bot; default `normal`. `easy` skips blueprints and the bank, takes any trade and plays carelessly; `hard` also hits the leader.)
- `humans`: colours controlled by people (default `["Blue"]`); the rest are bots. `[]` = bots only, two or more = hot-seat.
- `board`: `random` (default) or the course project's campus layout `classic`.
- `seed`: reproducible game (board + dice + steals). Random if omitted.

Response: `{"ok":true,"events":[],"state":{...},"humans":[...],"seed":N,"board":"...","difficulty":"normal"}`.
Errors: `400 BAD_REQUEST`.

### `GET /api/topology`
The fixed board shape, the same for every game (fetch once):
`{"ok":true,"topology":{"tiles":[[6 vertex ids]...x19],"edges":[[2 vertex ids]...x72]}}`.
Tile corners are listed `topL, topR, midL, midR, botL, botR`: the tile is a flat-topped hexagon whose
top/bottom edges are horizontal and whose left/right corners (`midL`, `midR`) are the points.
The UI derives screen positions from this (see `web/src/geometry.ts`).

### `GET /api/state`
`{"ok":true,"state":{...},"humans":[...],"seed":N,"board":"...","difficulty":"normal"}`. `404 NO_GAME` before a game exists.

### `GET /api/save`
The running game as a save: `{"ok":true,"save":"<engine text>","humans":[...],"seed":N,"board":"...","difficulty":"normal"}`.
The save holds resources, roads, residences, the board and the geese; it resumes at the start of a turn
(an unfinished turn goes to the next builder). `404 NO_GAME`, `409 SETUP_NOT_FINISHED` (not saveable while
starting basements are still being placed).

### `POST /api/load`
Body: `{"save":"<engine text>","humans":["Blue"],"seed":N,"board":"random"|"classic"}` (`humans`, `seed`, `board`
optional, as in `/api/new-game`; pass back what `/api/save` returned). Replaces the running game.
Response: same as `/api/new-game`. Errors: `400 BAD_REQUEST`, `400 BAD_SAVE` (unreadable or invalid save).

### `POST /api/command`
Applies one command for the builder the game is **awaiting** (must be a human).
Body: `{"type":"...", ...fields}`

| type | fields | allowed in phase |
|---|---|---|
| `PLACE_BASEMENT` | `number` (vertex) | SETUP |
| `ROLL` | none (fair dice, server-side RNG) | ROLL |
| `DISCARD` | one integer field per material, e.g. `{"type":"DISCARD","BRICK":2,"GLASS":3}`; the total must equal `legal.discard` | DISCARD |
| `MOVE_GEESE` | `number` (tile) | MOVE_GEESE |
| `STEAL` | `colour` (a victim) | STEAL |
| `BUILD_ROAD` | `number` (edge) | ACTION |
| `BUILD_RESIDENCE` | `number` (vertex) | ACTION |
| `IMPROVE` | `number` (vertex) | ACTION |
| `PROPOSE_TRADE` | `colour`, `give`, `take` (1-for-1 with another builder) | ACTION |
| `RESPOND_TRADE` | `accept` (bool); sent by the trade target | TRADE_RESPONSE |
| `BANK_TRADE` | `give`, `take` (the bank rate of `give`, 4 / 3 / 2 with a harbour, for 1 of `take`) | ACTION |
| `BUY_DEV_CARD` | none (costs ENERGY+GLASS+HEAT) | ACTION |
| `PLAY_KNIGHT` | none; then move the geese | ROLL or ACTION |
| `PLAY_ROAD_BUILDING` | none; the next two roads are free | ACTION |
| `PLAY_YEAR_OF_PLENTY` | `give`, `take` (the two cards to receive) | ACTION |
| `PLAY_MONOPOLY` | `give` (the resource to collect from everyone) | ACTION |
| `END_TURN` | none | ACTION |

Success: `{"ok":true,"events":[...],"state":{...},"humans":[...],...}`.
Errors (the `error.code` values):
- `400 BAD_REQUEST` malformed body / missing or invalid fields / unknown type
- `400 WRONG_PHASE`, `INVALID_LOCATION`, `INSUFFICIENT_RESOURCES`, `INVALID_ARGUMENT` engine refusals (state included)
- `404 NO_GAME`, `409 NOT_HUMAN_TURN`, `409 GAME_OVER`

### `POST /api/bot-step`
Runs **one** bot command (when the game is awaiting a bot) and returns the same shape as `/api/command`.
The UI calls this repeatedly, with a delay between calls, so bot moves can be animated one by one.
Errors: `409 NOT_BOT_TURN`, `409 GAME_OVER`, `404 NO_GAME`, `500 BOT_ERROR` (a bug).

## `state`
```
phase          SETUP | ROLL | DISCARD | MOVE_GEESE | STEAL | ACTION | TRADE_RESPONSE | GAME_OVER
currentBuilder colour whose turn it is (the placing builder during SETUP)
awaiting       colour that must act next (the trade target during TRADE_RESPONSE)
turn           0-3, index of the turn owner
winner         colour or null
geese          tile id the geese are on
victims        colours the active builder may steal from (STEAL phase)
pendingTrade   null | {from,to,give,take}
tiles          [{id, resource, value}]            value is null for the PARK tile
vertices       [{id, owner, type}]                only built vertices; type B(asement) H(ouse) T(ower)
roads          [{id, owner}]                      only built roads
builders       [{colour, points, hiddenPoints, roadLength, knights, devCount, devCards:{KNIGHT,VICTORY_POINT,ROAD_BUILDING,YEAR_OF_PLENTY,MONOPOLY}, resources:{BRICK,ENERGY,GLASS,HEAT,WIFI}}]
               `points` is public (buildings + bonuses); `hiddenPoints` are victory-point cards (the UI shows them only for the viewer)
ports          [{edge, a, b, rate, resource}]    9 harbours; rate 3 (resource null) or 2 (that resource); a and b are the vertices
longestRoad    colour or null (5+ connected roads, +2 points)
largestArmy    colour or null (3+ knights played, +2 points)
devDeck        cards left in the development deck
freeRoads      free roads still to place (Road Building)
legal          what `awaiting` may do now (see below)
costs          {road, basement, house, tower, devCard, bankRate}  (bankRate is the default 4)
```
Only the human's own hand should be shown in full; the UI should show opponents' card *counts*.

`legal` by phase:
- SETUP `{vertices:[..]}`  ROLL `{roll:true, play:[KNIGHT?]}`  DISCARD `{discard:N}` (cards the deciding builder must drop after a 7; builders with 10+ cards drop half, rounded down, one builder at a time)  MOVE_GEESE `{tiles:[..]}`  STEAL `{victims:[..]}`
- ACTION `{residences:[..], roads:[..], improve:[..], bank:[RESOURCE..], tradePartners:[colour..], bankRates:{RESOURCE:n}, devBuy:bool, play:[card..], freeRoads:n, endTurn:true}`
  (`residences`/`roads`/`improve` are empty when the builder cannot afford them)
- TRADE_RESPONSE `{respond:true}`   GAME_OVER `{}`

## `events`
`[{kind, colour, other, number, resources, requested, list}]`, in the order they happened.

| kind | meaning |
|---|---|
| `ROLLED` | `colour` rolled `number` (2-12; the UI may show any dice pair summing to it) |
| `GAINED` / `NO_GAIN` | `colour` received `resources` / nobody did |
| `LOST_TO_GEESE` | `colour` lost `number` cards (`resources`) after a 7 |
| `GEESE_MOVED` | geese now on tile `number` |
| `VICTIMS` / `NO_VICTIM` | `list` = builders `colour` may steal from / nobody |
| `STOLE` | `colour` stole `resources` from `other` |
| `BUILT_ROAD` | edge `number` |
| `BUILT_RESIDENCE` | vertex `number` |
| `IMPROVED` | vertex `number` |
| `TRADE_OFFERED` | `colour` offers `other` `resources` for `requested` |
| `TRADE_ACCEPTED` / `TRADE_DECLINED` | same fields as the offer |
| `BANK_TRADED` | `colour` gave `resources` (the bank rate of one kind) for `requested` (1) |
| `DEV_BOUGHT` | `colour` drew a card; `number` = cards left in the deck |
| `DEV_PLAYED` | `colour` played card `number` (0 knight, 1 point, 2 road building, 3 year of plenty, 4 monopoly); `resources` = what it gave or took |
| `LONGEST_ROAD` / `LARGEST_ARMY` | `colour` now holds it (`number` = length / knights); `other` held it before |
| `TURN_ENDED` | `colour` finished; `other` is next |
| `GAME_WON` | `colour` won |
