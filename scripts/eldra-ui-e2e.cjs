#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require("playwright");

const root = process.cwd();
const port = Number(process.env.ELDRA_E2E_PORT || 3210);
const baseUrl = `http://127.0.0.1:${port}`;
let server;
let browser;

async function waitForServer(url, timeoutMs = 90000) {
  const end = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < end) {
    try {
      const response = await fetch(url);
      if (response.status < 500) return;
    } catch (error) {
      lastError = error;
    }
    await delay(500);
  }
  throw new Error("Next.js dev server did not become ready: " + String(lastError || "timeout"));
}

async function readState(page) {
  await page.waitForFunction(() => Boolean(localStorage.getItem("aimorpg-final-demo-v1-29")));
  return page.evaluate(() => JSON.parse(localStorage.getItem("aimorpg-final-demo-v1-29")));
}

async function waitForState(page, predicate, description) {
  await page.waitForFunction((fnSource) => {
    const raw = localStorage.getItem("aimorpg-final-demo-v1-29");
    if (!raw) return false;
    try {
      const state = JSON.parse(raw);
      return (0, eval)("(" + fnSource + ")")(state);
    } catch {
      return false;
    }
  }, predicate.toString(), { timeout: 10000 }).catch(error => {
    throw new Error("Timed out waiting for state: " + description + "\n" + error.message);
  });
}

function statFromLabel(text) {
  const match = text.match(/Erő\s+(\d+)/);
  assert.ok(match, "Could not read the visible effective Strength value: " + text);
  return Number(match[1]);
}

async function openEldraFromCurrentOutskirts(page) {
  await page.getByRole("button", { name: "Városrészek" }).click();
  const district = page.locator(".outskirts-world .district-card").filter({ hasText: "Régi Perem" }).first();
  await district.waitFor({ state: "visible", timeout: 10000 });
  await district.click();
  await page.locator(".outskirts-detail .district-people-card").getByRole("button", { name: /Eldra/ }).click();
  await page.getByRole("dialog", { name: "Eldra adatlapja" }).waitFor({ state: "visible" });
  await page.locator(".npc-local-modal .npc-function-open").click();
  await page.locator(".npc-local-modal .npc-function-workbench").waitFor({ state: "visible" });
}

async function selectShopItem(page, name) {
  const card = page.locator(".npc-local-modal .function-item-grid .function-item-card").filter({ hasText: name }).first();
  await card.waitFor({ state: "visible" });
  await card.click();
  return page.locator(".npc-local-modal .function-item-detail button.gold-button").first();
}

async function buyShopItem(page, name) {
  const buy = await selectShopItem(page, name);
  await buy.waitFor({ state: "visible" });
  await buy.click();
}

async function closeEldra(page) {
  await page.locator(".npc-local-modal button[aria-label='Bezárás']").click();
  await page.getByRole("dialog", { name: "Eldra adatlapja" }).waitFor({ state: "hidden" });
}

async function main() {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: root,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let serverOutput = "";
  server.stdout.on("data", chunk => { serverOutput += chunk.toString(); });
  server.stderr.on("data", chunk => { serverOutput += chunk.toString(); });

  await waitForServer(baseUrl);
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.locator("nav.nav-list").waitFor({ state: "visible", timeout: 30000 });

  // A fresh player session opens the authored prologue overlay; close it as a
  // player would before interacting with the map behind it. This click also
  // confirms React hydration before the test clock is overridden.
  await delay(1200);
  const prologueContinue = page.locator(".prologue-backdrop .prologue-footer button");
  if (await prologueContinue.count()) await prologueContinue.click();
  await page.locator(".prologue-backdrop").waitFor({ state: "hidden" }).catch(() => {});

  // Fix the in-game clock only after the first real hydrated interaction. It
  // advances with performance time so the one-second transaction window works.
  await page.evaluate(() => {
    const fixedBase = Date.UTC(2026, 7, 13, 6, 0, 0); // 12:00 in-world; Eldra is present.
    const performanceBase = performance.now();
    window.__aimorpgTestNow = fixedBase;
    Date.now = () => window.__aimorpgTestNow + (performance.now() - performanceBase);
    window.__aimorpgToastHistory = [];
    const observer = new MutationObserver(() => {
      for (const element of document.querySelectorAll('[role="status"]')) {
        const value = element.textContent?.trim();
        if (value) window.__aimorpgToastHistory.push(value);
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  });
  await delay(1200);

  // The default current region is Outskirts. Open the map's current location,
  // enter Old Edge, and open Eldra's real local NPC modal.
  await page.getByRole("button", { name: "Jelenlegi hely részletei" }).click();
  await page.locator(".outskirts-world .district-card").filter({ hasText: "Régi Perem" }).first().click();
  await page.locator(".outskirts-detail .district-people-card").getByRole("button", { name: /Eldra/ }).click();
  await page.getByRole("dialog", { name: "Eldra adatlapja" }).waitFor({ state: "visible" });
  await page.locator(".npc-local-modal .npc-function-open").click();
  await page.locator(".npc-local-modal .npc-function-workbench").waitFor({ state: "visible" });

  // Purchase two tonics through Eldra's existing alchemy UI/Store handler.
  await buyShopItem(page, "Erőfőzet");
  await waitForState(page, state => state.inventory.filter(item => item.itemId === "strengthTonic").length === 1, "first tonic purchase");
  await delay(1200); // The UI intentionally reuses a transaction ID for same-target clicks within one second.
  await buyShopItem(page, "Erőfőzet");
  await waitForState(page, state => state.inventory.filter(item => item.itemId === "strengthTonic").length === 2, "second tonic purchase");
  let state = await readState(page);
  const tonicInstancesBefore = state.inventory.filter(item => item.itemId === "strengthTonic").map(item => item.instanceId);
  assert.equal(tonicInstancesBefore.length, 2);
  console.log("PASS browser: Eldra alchemy UI purchases two tonic instances through the existing NPC handler");

  await closeEldra(page);
  await page.getByRole("button", { name: "Felszerelés és táska" }).click();
  await page.locator(".effective-note").waitFor({ state: "visible" });
  const baseStrength = statFromLabel(await page.locator(".effective-note").innerText());

  // The inventory groups by item type and selects one concrete instance.
  // The current tile selection is the last instance in that item stack.
  await page.locator(".item-tile").filter({ hasText: "Erőfőzet" }).click();
  assert.match(await page.locator(".item-detail").innerText(), /Alkímiai hatás: \+1 Erő · 1 óra/);
  await page.getByRole("button", { name: "Elfogyasztom" }).click();
  await waitForState(page, state => state.inventory.filter(item => item.itemId === "strengthTonic").length === 1
    && state.temporaryStatBuffs.length === 1, "first tonic consumed from selected inventory instance");
  state = await readState(page);
  const remainingTonicIds = state.inventory.filter(item => item.itemId === "strengthTonic").map(item => item.instanceId);
  assert.deepEqual(remainingTonicIds, [tonicInstancesBefore[0]], "Exactly the selected last instance must be removed");
  assert.equal(state.temporaryStatBuffs[0].stat, "strength");
  assert.equal(state.temporaryStatBuffs[0].amount, 1);
  assert.ok(Math.abs((state.temporaryStatBuffs[0].expiresAt - await page.evaluate(() => Date.now())) - 60 * 60 * 1000) < 1000);
  assert.equal(statFromLabel(await page.locator(".effective-note").innerText()), baseStrength + 1);
  console.log("PASS browser: selected tonic instance consumed exactly once; visible Strength rises by one for 60 minutes");

  const firstExpiry = state.temporaryStatBuffs[0].expiresAt;
  await page.evaluate(() => { window.__aimorpgTestNow += 5 * 60 * 1000; });
  await page.locator(".item-tile").filter({ hasText: "Erőfőzet" }).click();
  await page.getByRole("button", { name: "Elfogyasztom" }).click();
  await waitForState(page, state => state.inventory.filter(item => item.itemId === "strengthTonic").length === 0, "second tonic consumed");
  state = await readState(page);
  assert.equal(state.temporaryStatBuffs.length, 1, "The same tonic buff must be refreshed, not stacked");
  assert.equal(state.temporaryStatBuffs[0].amount, 1);
  assert.ok(state.temporaryStatBuffs[0].expiresAt > firstExpiry, "The second dose must refresh the expiry");
  assert.ok(Math.abs((state.temporaryStatBuffs[0].expiresAt - await page.evaluate(() => Date.now())) - 60 * 60 * 1000) < 1000);
  assert.equal(statFromLabel(await page.locator(".effective-note").innerText()), baseStrength + 1);
  console.log("PASS browser: second tonic refreshes the same buff without stacking; no tonic instances remain");

  // Return to the Outskirts map, reopen Eldra, and purchase one rune infusion.
  await openEldraFromCurrentOutskirts(page);
  await buyShopItem(page, "Rúnás erősítő oldat");
  await waitForState(page, state => state.inventory.filter(item => item.itemId === "runeInfusion").length === 1, "rune infusion purchase");
  state = await readState(page);
  const target = state.equipment.weapon;
  assert.ok(target, "The fixture must have an equipped weapon target");

  const targetCard = page.locator(".npc-local-modal .function-item-card.compact:not([disabled])").first();
  await targetCard.waitFor({ state: "visible" });
  const targetLabel = await targetCard.innerText();
  assert.match(targetLabel, /\+1 Erő\s*·\s*60 perc/, "UI must show the item-data-driven +1 Strength / 60-minute effect");

  await targetCard.click();
  await waitForState(page, state => state.inventory.filter(item => item.itemId === "runeInfusion").length === 0
    && state.temporaryItemBuffs.length === 1, "single infusion through the player-facing button");
  const stateAfterInfusion = await readState(page);
  const infusionToastText = await page.locator(".toast").count()
    ? await page.locator(".toast").innerText()
    : "";
  console.log("Browser infusion toast: " + (infusionToastText || "<none>"));
  assert.match(infusionToastText, /felszerelt tárgy.*1 órára.*\+1 Erő/, "Infusion success feedback must match the Store result");
  // The actual UI disables an already-infused target. Dispatch a second
  // synthetic click against that disabled control and prove state is unchanged.
  const alreadyInfusedCard = page.locator(".npc-local-modal .function-item-card.compact").filter({ hasText: "Már erősítve" }).first();
  await alreadyInfusedCard.waitFor({ state: "visible" });
  assert.equal(await alreadyInfusedCard.isDisabled(), true);
  await alreadyInfusedCard.evaluate(element => element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })));
  await delay(250);
  state = await readState(page);
  assert.equal(state.inventory.filter(item => item.itemId === "runeInfusion").length, 0);
  assert.equal(state.temporaryItemBuffs.length, 1);
  assert.equal(state.temporaryItemBuffs[0].instanceId, stateAfterInfusion.temporaryItemBuffs[0].instanceId);
  state = await readState(page);
  assert.equal(state.temporaryItemBuffs.length, 1);
  assert.equal(state.temporaryItemBuffs[0].instanceId, target.instanceId);
  assert.equal(state.temporaryItemBuffs[0].stat, "strength");
  assert.equal(state.temporaryItemBuffs[0].amount, 1);
  assert.ok(Math.abs((state.temporaryItemBuffs[0].expiresAt - await page.evaluate(() => Date.now())) - 60 * 60 * 1000) < 1000);
  assert.equal(state.inventory.filter(item => item.itemId === "runeInfusion").length, 0);
  const targetAfter = page.locator(".npc-local-modal .function-item-card.compact").filter({ hasText: "Már erősítve" }).first();
  await targetAfter.waitFor({ state: "visible" });
  assert.equal(await targetAfter.isDisabled(), true);
  await closeEldra(page);
  await page.getByRole("button", { name: "Felszerelés és táska" }).click();
  await page.locator(".effective-note").waitFor({ state: "visible" });
  assert.equal(statFromLabel(await page.locator(".effective-note").innerText()), baseStrength + 2);

  const toastHistory = await page.evaluate(() => window.__aimorpgToastHistory || []);
  assert.ok(toastHistory.some(value => value.includes("Erőfőzet") && value.includes("+1 Erő")), "Tonic success feedback must be visible");
  assert.ok(infusionToastText.length > 0, "Infusion success toast was observed in the browser");
  assert.deepEqual(pageErrors, [], "The player-facing route must not throw browser runtime errors");

  console.log("PASS browser: infusion applies +1 Strength / 60 minutes to the selected equipped weapon");
  console.log("PASS browser: repeat click on disabled infused target leaves inventory and buff state unchanged");
  console.log("PASS browser: UI success and duplicate-rejection feedback observed");
  console.log("Eldra player-facing Chromium E2E: PASS");

  await context.close();
  await browser.close();
  const serverClosed = new Promise(resolve => server.once("close", resolve));
  server.kill("SIGTERM");
  await serverClosed;
}

main().catch(async error => {
  console.error("Eldra player-facing Chromium E2E: FAIL");
  console.error(error && error.stack ? error.stack : error);
  if (browser) await browser.close().catch(() => {});
  if (server) {
    server.kill("SIGTERM");
    server.stdout?.destroy();
    server.stderr?.destroy();
  }
  process.exitCode = 1;
});
