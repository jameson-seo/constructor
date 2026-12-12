// Entry point: loads the board shape, resumes or starts a game, sends the human's
// commands to the server, and replays bot moves one step at a time so they animate.
import { api } from "./api.js";
import { computeLayout } from "./geometry.js";
import { store, RESOURCES, DEV, fac } from "./store.js";
import { renderBoard } from "./board.js";
import { $ } from "./dom.js";
import { flashTiles, flyCard, shakeInspector } from "./fx.js";
import { sfx, isMuted, setMuted, onMutedChange } from "./sound.js";
import { initKeys } from "./keys.js";
import { renderBanner, renderPlayers, renderHand, renderCosts, renderLog, renderBuilds, describeEvent } from "./panels.js";
import { renderActionBar } from "./actions.js";
import { showDice, floatText, sleep } from "./animate.js";
import { initDialogs, showDiscard, openCard, openStart, openTrade, openBank, openLoad, openHelp, showRespond, showWin, isOpen } from "./dialogs.js";
import { initHome, setView, currentView, showHomeStatus } from "./home.js";
import { addSave, writeAuto, readAuto } from "./saves.js";
import { initGameBackground } from "./game-bg.js";
const BOT_DELAY = { normal: 900, fast: 220 };
// ?dev=<scenario> shows a prepared screen without a server (see dev.ts and web/dev.html)
const DEV_ID = new URLSearchParams(location.search).get("dev");
let botLoopRunning = false;
let shownWinFor = null;
let toastTimer;
// ------------------------------------------------------------------ helpers
function toast(message, kind = "error") {
    const t = $("toast");
    t.textContent = message;
    t.className = `toast ${kind === "info" ? "info" : ""}`;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 4500);
}
const humansOf = () => store.get().game?.humans ?? [];
/** whose hand the sidebar shows: the human currently acting, else the first human */
function pickMe(game) {
    if (!game)
        return null;
    return game.humans.includes(game.state.awaiting) ? game.state.awaiting : game.humans[0] ?? null;
}
function canAct(s) {
    const g = s.game;
    return Boolean(g) && !s.busy && g.state.phase !== "GAME_OVER" && g.humans.includes(g.state.awaiting);
}
// ------------------------------------------------------------------- render
function hotspotsFor(s) {
    const none = { vertices: [], edges: [], tiles: [] };
    if (!canAct(s))
        return none;
    const { phase, legal } = s.game.state;
    if (phase === "SETUP")
        return { ...none, vertices: legal.vertices ?? [] };
    if (phase === "MOVE_GEESE")
        return { ...none, tiles: legal.tiles ?? [] };
    if (phase === "ACTION") {
        if (s.mode === "basement")
            return { ...none, vertices: legal.residences ?? [] };
        if (s.mode === "upgrade")
            return { ...none, vertices: legal.improve ?? [] };
        if (s.mode === "road")
            return { ...none, edges: legal.roads ?? [] };
    }
    return none;
}
function render(s) {
    const game = s.game;
    if (!game || !s.layout)
        return;
    const me = pickMe(game);
    const TEAMS = { Blue: ["#ff6b9d", "#17120b"], Red: ["#3b9be6", "#17120b"], Orange: ["#7a4fe0", "#fffaf0"], Yellow: ["#ff9d4d", "#17120b"] };
    const TEAM = (me ? TEAMS[me] : undefined) ?? ["#18c9a8", "#17120b"];
    document.documentElement.style.setProperty("--team", TEAM[0]); // Roll / End turn take the colour of the firm you play
    document.documentElement.style.setProperty("--team-ink", TEAM[1]);
    renderBanner($("turn-banner"), game, me);
    renderPlayers($("players"), game, me);
    const playable = canAct(s) && me && game.humans.includes(game.state.awaiting) ? (game.state.legal.play ?? []) : [];
    renderHand($("hand"), $("hand-title"), game, me, { playable, onPlay: playCard });
    renderCosts($("costs"), game.state.costs);
    renderLog($("log"), s.log);
    renderBuilds($("builds"), game, me);
    renderStats();
    renderBoard($("board"), s.layout, game.state, {
        hotspots: hotspotsFor(s),
        fresh: s.fresh,
        onVertex: onVertex,
        onEdge: (id) => send({ type: "BUILD_ROAD", number: id }),
        onTile: (id) => send({ type: "MOVE_GEESE", number: id }),
    });
    renderActionBar($("actionbar"), {
        game,
        canAct: canAct(s),
        busy: s.busy,
        mode: s.mode,
        setMode: (mode) => store.set({ mode }),
        command: send,
        openTrade: () => openTrade(game.state, me),
        openBank: () => openBank(game.state, me),
        playCard,
        newGame: () => openStart("solo", true),
    });
    // a hot-seat trade offer waiting for a human answer
    const { state } = game;
    // (only on the game screen: reloading the page lands on the menu, and the pop-up must wait for Continue)
    const onGame = currentView() === "game";
    if (onGame && state.phase === "TRADE_RESPONSE" && canAct(s) && !isOpen("respond-dialog"))
        showRespond(state);
    if (onGame && state.phase === "DISCARD" && canAct(s) && !isOpen("discard-dialog"))
        showDiscard(state);
    if (state.phase === "GAME_OVER" && shownWinFor !== `${game.seed}:${state.winner}`) {
        shownWinFor = `${game.seed}:${state.winner}`;
        showWin(game);
    }
}
/** tallies for the stats pop-up (this browser session; they restart with each new or loaded game) */
const stats = { bought: 0, played: 0, trades: 0, bank: 0 };
function renderStats() {
    const rows = [["Your blueprints bought", stats.bought], ["Your blueprints played", stats.played], ["Your trades with builders", stats.trades], ["Your exchanges with the bank", stats.bank]];
    $("stats-lines").replaceChildren(...rows.map(([label, n]) => {
        const li = document.createElement("li");
        const b = document.createElement("b");
        b.textContent = String(n);
        li.append(label, b);
        return li;
    }));
}
function playCard(kind) {
    const s = store.get();
    const game = s.game;
    if (!game || !canAct(s))
        return;
    const me = pickMe(game);
    if (kind === "YEAR_OF_PLENTY" || kind === "MONOPOLY")
        openCard(kind, game.state.builders.find((b) => b.colour === me).resources);
    else
        void send({ type: kind === "KNIGHT" ? "PLAY_KNIGHT" : "PLAY_ROAD_BUILDING" });
}
function onVertex(id) {
    const s = store.get();
    const { phase } = s.game.state;
    if (phase === "SETUP")
        return void send({ type: "PLACE_BASEMENT", number: id });
    if (s.mode === "upgrade")
        return void send({ type: "IMPROVE", number: id });
    return void send({ type: "BUILD_RESIDENCE", number: id });
}
// ------------------------------------------------------ applying server data
/** Show the effects of a successful response, then adopt its state. */
async function apply(data) {
    const prev = store.get();
    const events = data.events ?? [];
    const me = pickMe({ ...data, humans: data.humans });
    const rolled = events.find((e) => e.kind === "ROLLED");
    if (rolled) {
        $("dice").dataset.team = rolled.colour;
        sfx.roll();
        setTimeout(sfx.land, 880);
        await showDice($("dice"), rolled.number, fac(rolled.colour));
    }
    const fresh = { vertices: new Set(), edges: new Set() };
    const log = [...prev.log];
    for (const ev of events) {
        if (ev.kind === "BUILT_RESIDENCE" || ev.kind === "IMPROVED")
            fresh.vertices.add(ev.number);
        if (ev.kind === "BUILT_ROAD")
            fresh.edges.add(ev.number);
        const text = describeEvent(ev, data.state, me);
        if (text)
            log.push({ text, colour: ev.kind === "GAME_WON" ? null : ev.colour });
    }
    const game = { state: data.state, humans: data.humans, seed: data.seed, board: data.board };
    const freeRoad = (data.state.legal?.freeRoads ?? 0) > 0 && data.humans.includes(data.state.awaiting);
    store.set({ game, log, fresh, mode: freeRoad ? "road" : null });
    // the tiles that paid out flash, and cards fly from them to whoever got paid
    if (rolled && rolled.number !== 7) {
        const hit = data.state.tiles.filter((t) => t.value === rolled.number && t.id !== data.state.geese);
        flashTiles(hit.map((t) => t.id));
        let n = 0;
        for (const ev of events) {
            if (ev.kind !== "GAINED")
                continue;
            for (const r of RESOURCES) {
                const sources = hit.filter((t) => t.resource === r);
                if (!sources.length)
                    continue;
                for (let i = 0; i < Math.min(ev.resources[r] ?? 0, 6); i++) {
                    const from = document.querySelector(`.tile[data-tile="${sources[i % sources.length].id}"]`);
                    const to = ev.colour === me ? document.querySelector(`.res-card[data-res="${r}"]`) : document.querySelector(`.player[data-colour="${ev.colour}"]`);
                    if (from && to)
                        flyCard(from, to, r, 250 + n++ * 110);
                }
            }
        }
    }
    if (events.some((e) => e.kind === "GEESE_MOVED")) {
        shakeInspector();
        sfx.inspector();
    }
    if (events.some((e) => e.kind === "BUILT_RESIDENCE" || e.kind === "IMPROVED"))
        sfx.build();
    else if (events.some((e) => e.kind === "BUILT_ROAD"))
        sfx.road();
    if (events.some((e) => e.kind === "BANK_TRADED" || e.kind === "TRADE_ACCEPTED"))
        sfx.trade();
    for (const e of events) {
        if (e.kind === "DEV_BOUGHT" && e.colour === me)
            stats.bought++;
        if (e.kind === "DEV_PLAYED" && e.colour === me)
            stats.played++;
        if (e.kind === "BANK_TRADED" && e.colour === me)
            stats.bank++;
        if (e.kind === "TRADE_ACCEPTED" && (e.colour === me || e.other === me))
            stats.trades++;
    }
    if (events.some((e) => e.kind === "GAINED" && e.colour === me))
        setTimeout(sfx.card, 700);
    if (events.some((e) => e.kind === "GAME_WON"))
        setTimeout(sfx.win, 300);
    else if (events.some((e) => e.kind === "TURN_ENDED") && me && data.state.awaiting === me && data.humans.includes(me))
        setTimeout(sfx.turn, 250);
    for (const ev of events) {
        if (ev.kind !== "GAINED")
            continue;
        const target = ev.colour === me
            ? null // per-card floats below
            : document.querySelector(`.player[data-colour="${ev.colour}"]`);
        if (ev.colour === me) {
            for (const r of RESOURCES)
                if (ev.resources[r])
                    floatText(document.querySelector(`.res-card[data-res="${r}"]`), `+${ev.resources[r]}`);
        }
        else {
            floatText(target, "+" + Object.values(ev.resources).reduce((a, b) => a + b, 0));
        }
    }
    if (events.some((e) => e.kind === "DEV_BOUGHT" && e.colour === me)) {
        const before = prev.game?.state.builders.find((b) => b.colour === me)?.devCards ?? {};
        const now = data.state.builders.find((b) => b.colour === me)?.devCards ?? {};
        const kind = Object.keys(now).find((k) => (now[k] ?? 0) > (before[k] ?? 0));
        if (kind)
            toast(kind === "VICTORY_POINT" ? `You drew ${DEV[kind].name}: a hidden point. Nobody sees it until you win.` : `You drew ${DEV[kind].name}. It sits in your hand on the left. Click it to play it from your next turn.`, "info");
    }
    if (events.some((e) => e.kind === "TRADE_ACCEPTED" || e.kind === "TRADE_DECLINED")) {
        const t = events.find((e) => e.kind === "TRADE_ACCEPTED" || e.kind === "TRADE_DECLINED");
        // only when the trade involved you: bot-to-bot trades just go in the log
        if (me && (t.colour === me || t.other === me))
            toast(`${fac(t.other)} ${t.kind === "TRADE_ACCEPTED" ? "accepted" : "declined"} the trade.`, "info");
    }
}
/** adopt the state from an error response so the UI never drifts from the server */
function resync(data) {
    if (data?.state) {
        const g = store.get().game;
        store.set({ game: { ...g, state: data.state }, mode: null });
    }
}
// ------------------------------------------------------------------ commands
async function send(command) {
    if (DEV_ID)
        return;
    if (store.get().busy)
        return;
    store.set({ busy: true });
    try {
        const r = await api.command(command);
        if (r.ok)
            await apply(r.data);
        else {
            sfx.error();
            toast(r.error.message);
            resync(r.data);
        }
    }
    catch (err) {
        console.error(err); // never leave the board stuck on "Working…"
    }
    finally {
        store.set({ busy: false });
    }
    runBots();
}
/** play the bots one move at a time until a human has to decide */
async function runBots() {
    if (DEV_ID || botLoopRunning)
        return;
    botLoopRunning = true;
    try {
        for (;;) {
            const s = store.get();
            const g = s.game;
            if (currentView() !== "game")
                break; // paused: the menu is open
            if (!g || g.state.phase === "GAME_OVER" || g.humans.includes(g.state.awaiting))
                break;
            store.set({ busy: true });
            await sleep(BOT_DELAY[s.speed]);
            const r = await api.botStep();
            if (!r.ok) {
                toast(r.error.message);
                resync(r.data);
                break;
            }
            await apply(r.data);
        }
    }
    catch (err) {
        console.error(err);
    }
    finally {
        botLoopRunning = false;
        store.set({ busy: false });
    }
}
async function startGame(options) {
    store.set({ busy: true });
    const r = await api.newGame(options);
    store.set({ busy: false });
    if (!r.ok)
        return r.error.message;
    shownWinFor = null;
    Object.assign(stats, { bought: 0, played: 0, trades: 0, bank: 0 });
    const d = r.data;
    store.set({
        game: { state: d.state, humans: d.humans, seed: d.seed, board: d.board },
        log: [{ text: `New game on the ${d.board} board (seed ${d.seed}).`, colour: null }],
        fresh: { vertices: new Set(), edges: new Set() },
        mode: null,
    });
    $("dice").hidden = true;
    setView("game", { zoom: true });
    runBots();
    return null;
}
/** adopt a save (from this browser or a file); returns an error message or null */
async function loadGame(entry) {
    store.set({ busy: true });
    const r = await api.load({ save: entry.save, humans: entry.humans, seed: entry.seed, board: entry.board, difficulty: entry.difficulty });
    store.set({ busy: false });
    if (!r.ok)
        return r.error.message;
    shownWinFor = null;
    Object.assign(stats, { bought: 0, played: 0, trades: 0, bank: 0 });
    const d = r.data;
    store.set({
        game: { state: d.state, humans: d.humans, seed: d.seed, board: d.board },
        log: [{ text: `Loaded a saved game (seed ${d.seed}).`, colour: null }],
        fresh: { vertices: new Set(), edges: new Set() },
        mode: null,
    });
    $("dice").hidden = true;
    setView("game", { zoom: true });
    runBots();
    return null;
}
/** keep the game in this browser after every move, so closing the tab (or restarting the server) loses nothing */
let autoTimer = 0;
let autoFor = null;
function autoSave() {
    const g = store.get().game;
    if (!g || g.state === autoFor)
        return;
    autoFor = g.state;
    clearTimeout(autoTimer);
    if (g.state.phase === "GAME_OVER")
        return writeAuto(null);
    autoTimer = window.setTimeout(async () => {
        const r = await api.save();
        const cur = store.get().game;
        if (!r.ok || !cur || cur.state.phase === "GAME_OVER")
            return;
        const leader = [...cur.state.builders].sort((a, b) => b.points - a.points)[0];
        writeAuto({ ...r.data, summary: `${fac(leader.colour)} leads with ${leader.points} ${leader.points === 1 ? "point" : "points"}` });
    }, 500);
}
async function saveGame() {
    const r = await api.save();
    if (!r.ok)
        return toast(r.error.message);
    const g = store.get().game;
    const leader = [...g.state.builders].sort((a, b) => b.points - a.points)[0];
    const entry = addSave({
        ...r.data,
        summary: `${fac(leader.colour)} leads with ${leader.points} ${leader.points === 1 ? "point" : "points"}`,
    });
    if (entry)
        toast("Game saved. Find it under Load game.", "info");
    else
        toast("Your browser would not store the save. Allow site storage and try again.");
}
// ---------------------------------------------------------------------- init
function closeHudMenu() {
    $("hud-menu").hidden = true;
    $("hud-menu-btn").setAttribute("aria-expanded", "false");
}
async function init() {
    setView("home");
    const dev = DEV_ID ? await import("./dev.js") : null;
    const fixture = dev ? await dev.loadFixture() : null;
    const t = fixture ? { ok: true, status: 200, data: { topology: fixture.topology } } : await api.topology();
    if (!t.ok) {
        showHomeStatus(t.error.message, () => location.reload());
        return;
    }
    const layout = computeLayout(t.data.topology, 60);
    store.set({ topology: t.data.topology, layout });
    initGameBackground($("bg-shapes"));
    initDialogs({
        hasGame: () => Boolean(store.get().game),
        onStart: startGame,
        onLoad: loadGame,
        onNewGame: () => openStart("solo", true),
        onTrade: ({ colour, give, take }) => send({ type: "PROPOSE_TRADE", colour, give, take }),
        onBank: ({ give, take }) => send({ type: "BANK_TRADE", give, take }),
        onCard: (kind, first, second) => send(kind === "MONOPOLY" ? { type: "PLAY_MONOPOLY", give: first } : { type: "PLAY_YEAR_OF_PLENTY", give: first, take: second }),
        onRespond: (accept) => send({ type: "RESPOND_TRADE", accept }),
        onDiscard: (cards) => send({ type: "DISCARD", ...cards }),
    });
    initHome({
        onContinue: () => {
            setView("game", { zoom: true });
            store.set({ busy: store.get().busy }); // draw again now the game screen is showing, so a waiting pop-up appears
            runBots();
        },
        onNew: (mode) => openStart(mode, Boolean(store.get().game)),
        onLoad: openLoad,
        onHelp: openHelp,
    });
    // keep the side columns above the action bar however tall it gets (it wraps on narrow windows)
    // It only ever grows (until the window is resized), so the board never zooms in and out as the bar changes between turns.
    let barMax = 64;
    const fitBar = () => {
        barMax = Math.max(barMax, Math.ceil($("actionbar").getBoundingClientRect().height));
        document.documentElement.style.setProperty("--bar-h", `${barMax}px`);
    };
    new ResizeObserver(fitBar).observe($("actionbar"));
    window.addEventListener("resize", () => { barMax = 64; fitBar(); });
    // stats pop-up: hover peeks; a click pins it open, a second click (or Esc, or a click elsewhere) closes it
    const stats$ = $("stats");
    const statsBtn = stats$.querySelector(".stats-btn");
    statsBtn.addEventListener("click", () => {
        const pin = !stats$.classList.contains("open");
        stats$.classList.toggle("open", pin);
        stats$.classList.toggle("dismissed", !pin); // keep it shut while the pointer is still over it
        statsBtn.setAttribute("aria-expanded", String(pin));
    });
    stats$.addEventListener("mouseleave", () => stats$.classList.remove("dismissed"));
    document.addEventListener("click", (e) => { if (!stats$.contains(e.target))
        stats$.classList.remove("open"); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") {
        stats$.classList.remove("open");
        statsBtn.blur();
    } });
    $("home-brand").addEventListener("click", () => $("about-dialog").showModal());
    $("new-game-btn").addEventListener("click", () => openStart("solo", true));
    $("menu-btn").addEventListener("click", () => setView("home"));
    $("rules-btn").addEventListener("click", () => $("rules-dialog").showModal());
    $("save-btn").addEventListener("click", () => { closeHudMenu(); saveGame(); });
    $("help-btn").addEventListener("click", () => { closeHudMenu(); openHelp(); });
    $("new-game-btn").addEventListener("click", closeHudMenu);
    $("menu-btn").addEventListener("click", closeHudMenu);
    const menuBtn = $("hud-menu-btn");
    menuBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const open = $("hud-menu").hidden;
        $("hud-menu").hidden = !open;
        menuBtn.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("click", (e) => { if (!e.target.closest(".hud-top"))
        closeHudMenu(); });
    $("hud-menu").addEventListener("keydown", (e) => { if (e.key === "Escape") {
        closeHudMenu();
        menuBtn.focus();
    } });
    const soundBtns = document.querySelectorAll("[data-sound]");
    const paintSound = () => soundBtns.forEach((b) => b.setAttribute("aria-checked", String((b.dataset.sound === "off") === isMuted())));
    paintSound();
    onMutedChange(paintSound);
    soundBtns.forEach((b) => b.addEventListener("click", () => {
        setMuted(b.dataset.sound === "off");
        paintSound();
        sfx.click();
    }));
    const speedBtns = document.querySelectorAll("[data-speed]");
    speedBtns.forEach((b) => b.addEventListener("click", () => {
        store.set({ speed: b.dataset.speed });
        speedBtns.forEach((o) => o.setAttribute("aria-checked", String(o === b)));
        sfx.click();
    }));
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && store.get().mode)
            store.set({ mode: null });
    });
    initKeys();
    store.subscribe(render);
    store.subscribe(autoSave);
    if (dev && fixture) {
        await dev.runScenario(DEV_ID, fixture);
        const problems = dev.runChecks();
        parent.postMessage({ type: "dev-result", id: DEV_ID, width: innerWidth, height: innerHeight, problems }, "*");
        return;
    }
    // a game may already be running on the server (page reload): offer to continue it
    const s = await api.state();
    if (s.ok) {
        const d = s.data;
        store.set({
            game: { state: d.state, humans: d.humans, seed: d.seed, board: d.board },
            log: [{ text: `Resumed game (seed ${d.seed}).`, colour: null }],
        });
    }
    else if (s.error.code === "NO_GAME") {
        // the server has no game (it was restarted): bring back the automatic save, if there is one
        const auto = readAuto();
        if (auto) {
            const r = await api.load({ save: auto.save, humans: auto.humans, seed: auto.seed, board: auto.board, difficulty: auto.difficulty });
            if (r.ok) {
                const d = r.data;
                autoFor = d.state;
                store.set({
                    game: { state: d.state, humans: d.humans, seed: d.seed, board: d.board },
                    log: [{ text: `Picked up where you left off (seed ${d.seed}).`, colour: null }],
                });
            }
            else
                writeAuto(null);
        }
    }
    else {
        toast(s.error.message);
    }
}
init();
