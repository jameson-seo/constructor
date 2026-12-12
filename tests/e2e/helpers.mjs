// Shared helpers: start a game with a fixed seed, play the human's side like a person would.
// The seed fixes the board and the bots, but not always the dice (the WebAssembly build ignores it),
// so `play()` must cope with every prompt a real game can show: discards, steals, trade offers.
import { expect } from "@playwright/test";

export const SEED = 42;

/** open the page, start a new game with a fixed seed, make the bots quick */
export async function startGame(page, { seed = SEED } = {}) {
  await page.route("**/api/new-game", (route) => {
    const body = JSON.parse(route.request().postData() || "{}");
    route.continue({ postData: JSON.stringify({ ...body, seed }) });
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text()));
  await page.goto("/");
  // the menu shows one option at a time (Continue comes first once a game exists), so press the New game entry directly
  await page.waitForTimeout(600);
  await page.evaluate(() => document.querySelector("#menu-solo").click());
  await expect(page.locator("#start-dialog")).toBeVisible();
  await page.waitForTimeout(800); // let the pop-up finish opening
  await page.click("#start-submit");
  await expect(page.locator("#start-dialog")).toBeHidden({ timeout: 15000 });
  await expect(page.locator("#turn-banner")).not.toBeEmpty();
  await page.evaluate(() => document.querySelector("[data-speed=fast]")?.click());
  return errors;
}

const state = (page) => page.evaluate(() => ({
  v: document.querySelectorAll(".hotspot-v").length,
  e: document.querySelectorAll(".hotspot-e").length,
  tiles: document.querySelectorAll(".tile.selectable").length,
  pill: document.querySelector("#turn-banner")?.textContent ?? "",
  enabled: [...document.querySelectorAll("[role=toolbar] button")].filter((b) => !b.disabled).map((b) => b.textContent.trim().replace(/\s+/g, " ")),
  dialog: document.querySelector("dialog[open] h2")?.textContent ?? "",
  over: Boolean(document.querySelector("#win-dialog[open]")),
}));

/** the spot nearest the middle of the board: always legal early on, and never hidden behind a side panel */
const middle = (page, sel) => page.evaluate((sel) => {
  const r0 = document.querySelector("#board").getBoundingClientRect();
  const cx = r0.x + r0.width / 2, cy = r0.y + r0.height / 2;
  let best = 0, bd = 1e9;
  document.querySelectorAll(sel).forEach((e, i) => { const r = e.getBoundingClientRect(); const d = Math.hypot(r.x + r.width / 2 - cx, r.y + r.height / 2 - cy); if (d < bd) { bd = d; best = i; } });
  return best;
}, sel);

/**
 * choose a board spot the way a keyboard player does: focus it, press Enter.
 * (The SVG hotspots count as "not visible" to Playwright, so a mouse click on them does not work.)
 */
async function pick(page, sel, n) {
  await page.evaluate(([sel, n]) => document.querySelectorAll(sel)[n]?.focus(), [sel, n]);
  await page.keyboard.press("Enter");
}

const bar = (page, re) => page.locator("[role=toolbar] button").filter({ hasText: re }).first();

/**
 * Act on whatever the game is asking of the human until `done(state)` is true or `maxSteps` pass.
 * Returns counts of what it did, so tests can assert real play happened.
 */
export async function play(page, { done, maxSteps = 400 }) {
  const did = { placed: 0, rolls: 0, built: 0, ended: 0, dialogs: 0 };
  for (let i = 0; i < maxSteps; i++) {
    const s = await state(page);
    if (done?.(s, did)) return did;
    if (s.over) return did;
    if (s.dialog) {
      did.dialogs++;
      if (/offers a trade/i.test(s.dialog)) await page.locator("dialog[open] .btn-primary").first().click();
      else if (/drop/i.test(s.dialog)) {
        await page.locator("dialog[open] button", { hasText: /Suggest|Auto/ }).first().click();
        await page.locator("dialog[open] button", { hasText: /Drop cards/ }).first().click();
      } else await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
      continue;
    }
    if (s.tiles) { await pick(page, ".tile.selectable", 3); await page.waitForTimeout(600); continue; }
    if (s.v || s.e) {
      const sel = s.v ? ".hotspot-v" : ".hotspot-e";
      await pick(page, sel, await middle(page, sel));
      did.placed++; await page.waitForTimeout(500); continue;
    }
    const en = s.enabled.join("|");
    if (/steal from/i.test(s.pill) && s.enabled.length) { // the Inspector landed beside someone: take from the first
      await page.locator("[role=toolbar] button:not([disabled])").first().click();
      await page.waitForTimeout(500); continue;
    }
    if (/Roll dice/.test(en)) { await bar(page, /Roll dice/).click(); did.rolls++; await page.waitForTimeout(900); continue; }
    if (/End turn/.test(en)) {
      if (did.built < 2 && /(^|\|)Road/.test(en)) { await bar(page, /^Road/).click(); did.built++; await page.waitForTimeout(300); continue; }
      await bar(page, /End turn/).click(); did.ended++; await page.waitForTimeout(400); continue;
    }
    await page.waitForTimeout(250); // bots are thinking
  }
  throw new Error("the game did not reach the expected point: " + JSON.stringify(await state(page)));
}
