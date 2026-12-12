import { test, expect } from "@playwright/test";
import { startGame, play } from "./helpers.mjs";

test("a person can start a game, place their cabins and play several turns", async ({ page }) => {
  const errors = await startGame(page);
  const did = await play(page, { done: (_s, d) => d.ended >= 3 });
  expect(did.placed).toBeGreaterThanOrEqual(3); // the starting cabins and roads
  expect(did.rolls).toBeGreaterThanOrEqual(3);
  expect(did.ended).toBeGreaterThanOrEqual(3);
  await expect(page.locator("#turn-banner")).not.toBeEmpty();
  expect(errors).toEqual([]);
});

test("keyboard: R rolls, 5 opens the bank when it can, H shows the rules, M mutes", async ({ page }) => {
  await startGame(page);
  await play(page, { done: (s) => s.enabled.some((b) => /Roll dice/.test(b)) });
  await page.keyboard.press("r");
  // a 7 makes you move the Inspector (and maybe drop cards) first; play handles that
  await play(page, { done: (s) => s.enabled.some((b) => /End turn/.test(b)) });
  // the Bank button only works when you hold 4 of one card, so only try it then
  if (await page.locator("#actionbar button", { hasText: /^Bank/ }).isEnabled()) {
    await page.keyboard.press("5");
    await expect(page.locator("#bank-dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#bank-dialog")).toBeHidden();
  }
  await page.keyboard.press("h");
  await expect(page.locator("#rules-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  const before = await page.evaluate(() => localStorage.getItem("constructor.muted"));
  await page.keyboard.press("m");
  expect(await page.evaluate(() => localStorage.getItem("constructor.muted"))).not.toBe(before);
});

test("the game is saved after every move and comes back when the server forgot it", async ({ page }) => {
  await startGame(page);
  await play(page, { done: (_s, d) => d.ended >= 1 });
  await expect.poll(() => page.evaluate(() => localStorage.getItem("uwc.auto.v1")), { timeout: 5000 }).not.toBeNull();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("uwc.auto.v1")));
  expect(saved.seed).toBeTruthy();
  // pretend the server restarted: the first state request says there is no game, but loading still works
  await page.route("**/api/state", (route) => route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "NO_GAME", message: "No game" } }) }), { times: 1 });
  await page.reload();
  await expect(page.locator("#menu-continue, [data-menu=continue], nav button", { hasText: /Continue/ }).first()).toBeVisible({ timeout: 10000 });
  await page.locator("nav button", { hasText: /Continue/ }).first().click();
  await expect(page.locator("#board")).toBeVisible();
  await expect(page.locator("#turn-banner")).not.toBeEmpty();
});

test("How to play shows every step with its picture", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "How to play" }).first().click();
  const next = page.locator("#tut-next");
  const total = Number((await page.locator("#tut-count").textContent()).split(" of ")[1]);
  expect(total).toBeGreaterThanOrEqual(9);
  for (let i = 1; i <= total; i++) {
    await expect(page.locator("#tut-count")).toHaveText(`${i} of ${total}`);
    await expect.poll(() => page.locator("#tut-art img").evaluate((im) => im.complete && im.naturalWidth > 0)).toBe(true);
    if (i < total) await next.click();
  }
  await expect(next).toHaveText("Got it");
  await next.click();
  await expect(page.locator("#help-dialog")).toBeHidden();
});
