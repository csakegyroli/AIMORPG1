#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require("playwright");

const root = process.cwd();
const port = Number(process.env.BORIN_E2E_PORT || 3211);
const baseUrl = `http://127.0.0.1:${port}`;
const SAVE_KEY = "aimorpg-final-demo-v1-29";
let server;
let browser;

async function waitForServer(url, timeoutMs = 90000) {
  const end = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < end) {
    try {
      const response = await fetch(url);
      if (response.status < 500) return;
    } catch (error) { lastError = error; }
    await delay(500);
  }
  throw new Error("Next.js server did not become ready: " + String(lastError || "timeout"));
}

async function readState(page) {
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), SAVE_KEY);
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
}

async function waitForState(page, predicate, description, expected = null) {
  await page.waitForFunction(({ key, fnSource, expectedValue }) => {
    const raw = localStorage.getItem(key);
    if (!raw) return false;
    try { return (0, eval)("(" + fnSource + ")")(JSON.parse(raw), expectedValue); }
    catch { return false; }
  }, { key: SAVE_KEY, fnSource: predicate.toString(), expectedValue: expected }, { timeout: 12000 })
    .catch(error => { throw new Error("Timed out waiting for " + description + "\n" + error.message); });
}

async function openBorin(page) {
  await page.getByRole("button", { name: "Jelenlegi hely részletei" }).click();
  const workshop = page.locator(".outskirts-world .district-card").filter({ hasText: "Műhelynegyed" }).first();
  await workshop.waitFor({ state: "visible", timeout: 12000 });
  await workshop.click();
  const borin = page.locator(".outskirts-detail .district-people-card").getByRole("button", { name: /Borin/ });
  await borin.waitFor({ state: "visible", timeout: 12000 });
  await borin.click();
  await page.locator(".npc-local-modal").waitFor({ state: "visible", timeout: 12000 });
  await page.locator(".npc-local-modal .npc-function-open").click();
  await page.locator(".npc-local-modal .npc-function-workbench").waitFor({ state: "visible" });
}

async function main() {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: root, env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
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
  await delay(1000);
  const continueButton = page.locator(".prologue-backdrop .prologue-footer button");
  if (await continueButton.count()) await continueButton.click();
  await page.locator(".prologue-backdrop").waitFor({ state: "hidden" }).catch(() => {});

  // Seed the real persisted save with authored item IDs. Store hydration, React,
  // the Borin UI and the production useNpcFunction callback remain real.
  let seed = await readState(page);
  const inventory = [];
  let nextId = 0;
  const add = (itemId, count) => {
    for (let i = 0; i < count; i++) inventory.push({ itemId, instanceId: `borin-browser-${itemId}-${nextId++}` });
  };
  for (const id of [
    "workshopIron", "tannersWax", "memoryMoss", "blackArchiveWax",
    "stormSalt", "moonleaf", "emberRoot", "warehouseSeal",
    "merchantInk", "guildWaxSet", "arenaWhetstone", "royalSealWax",
    "sailcloth", "shipRepairKit",
  ]) add(id, 5);
  add("oakShield", 1);
  // Authored rare Outskirts set equipment is story-bound (sideQuestOnly).
  const protectedInstanceId = "borin-browser-protected-rare-set";
  inventory.push({ itemId: "set_outskirts_rare_weapon", instanceId: protectedInstanceId });
  seed.inventory = inventory;
  seed.currentRegion = "outskirts";
  seed.regionAccess = { ...(seed.regionAccess || {}), outskirts: true };
  await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: SAVE_KEY, value: seed });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("nav.nav-list").waitFor({ state: "visible", timeout: 30000 });
  await delay(1200);
  if (await page.locator(".prologue-backdrop .prologue-footer button").count()) {
    await page.locator(".prologue-backdrop .prologue-footer button").click();
  }
  await page.evaluate(() => {
    const fixedBase = Date.UTC(2026, 7, 13, 6, 0, 0); // 12:00 in-world; Borin is present.
    const performanceBase = performance.now();
    window.__aimorpgTestNow = fixedBase;
    Date.now = () => window.__aimorpgTestNow + (performance.now() - performanceBase);
    window.__aimorpgToastHistory = [];
    const observer = new MutationObserver(() => {
      for (const element of document.querySelectorAll('[role="status"], .toast')) {
        const value = element.textContent?.trim();
        if (value) window.__aimorpgToastHistory.push(value);
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  });
  await delay(700);

  await openBorin(page);
  const recipeCards = page.locator(".npc-local-modal .function-item-grid .function-item-card:not(.compact)");
  const recipeCount = await recipeCards.count();
  assert.equal(recipeCount, 12, "Borin must display the existing 12 authored recipes");
  console.log("PASS browser: Borin workshop opened; all 12 authored recipes are visible");

  // Pick the first authored recipe; all currently-authored Outskirts material
  // alternatives are seeded above, so its real material rows must be ready.
  await recipeCards.first().click();
  const craftDetail = page.locator(".npc-local-modal .forge-detail");
  await craftDetail.waitFor({ state: "visible" });
  const materialRows = craftDetail.locator(".forge-material-row");
  assert.ok(await materialRows.count() >= 2, "Recipe must show its authored material requirements");
  const missingRows = await materialRows.locator(".is-missing").count();
  assert.equal(missingRows, 0, "Seed must satisfy the selected recipe's actual materials");
  const craftButton = craftDetail.getByRole("button", { name: "Elkészítem" });
  await craftButton.waitFor({ state: "visible" });
  assert.equal(await craftButton.isDisabled(), false, "Craft button must enable when materials are present");

  // Observe the actual pending disabled transition, then the state-confirmed
  // success result. This captures the UI's one-in-flight-action guard.
  await craftButton.evaluate(button => {
    window.__borinPendingDisabledObserved = false;
    const observer = new MutationObserver(() => {
      if (button.disabled) window.__borinPendingDisabledObserved = true;
    });
    observer.observe(button, { attributes: true, attributeFilter: ["disabled"] });
    window.__borinPendingObserver = observer;
  });
  const beforeCraft = await readState(page);
  await craftButton.click();
  await page.waitForFunction(() => window.__borinPendingDisabledObserved === true, null, { timeout: 5000 })
    .catch(() => {});
  await waitForState(page, (state, beforeInventory) => state.inventory.length !== beforeInventory.length
    && state.inventory.some(item => !beforeInventory.some(old => old.instanceId === item.instanceId)),
    "crafted output instance and material consumption", beforeCraft.inventory);
  const afterCraft = await readState(page);
  const craftedInstances = afterCraft.inventory.filter(item => !beforeCraft.inventory.some(old => old.instanceId === item.instanceId));
  assert.equal(craftedInstances.length, 1, "Craft must create exactly one new authored output instance");
  for (const row of await materialRows.all()) {
    const text = await row.innerText();
    assert.match(text, /\d+\s*\/\s*\d+/, "Material row must show owned/required counts");
  }
  const craftFeedback = page.locator(".forge-operation-result[role='status']");
  await craftFeedback.waitFor({ state: "visible", timeout: 10000 });
  assert.ok((await craftFeedback.getAttribute("class")).includes("is-success"), "Craft result must be rendered as a confirmed success");
  assert.equal(await page.evaluate(() => window.__borinPendingDisabledObserved), true,
    "Pending UI must disable the action button before completion");
  console.log("PASS browser: recipe selection, material preview, pending/disabled guard, real craft callback, inventory delta and success feedback");

  // Dismantle the exact authored starter shield instance through the UI.
  const shield = page.locator(".npc-local-modal .function-item-card.compact").filter({ hasText: "Tölgyfa pajzs" }).first();
  await shield.waitFor({ state: "visible", timeout: 10000 });
  await shield.click();
  const dismantleDetail = page.locator(".npc-local-modal .dismantle-detail");
  await dismantleDetail.waitFor({ state: "visible" });
  const dismantleButton = dismantleDetail.getByRole("button", { name: "Szétszerelem" });
  assert.equal(await dismantleButton.isDisabled(), false);
  const beforeDismantle = await readState(page);
  const selectedShield = beforeDismantle.inventory.find(item => item.itemId === "oakShield");
  assert.ok(selectedShield, "The selected shield must be an owned inventory instance");
  await dismantleButton.click();
  await waitForState(page, (state, selectedInstanceId) => !state.inventory.some(item => item.instanceId === selectedInstanceId),
    "selected shield removal", selectedShield.instanceId);
  const afterDismantle = await readState(page);
  assert.ok(!afterDismantle.inventory.some(item => item.instanceId === selectedShield.instanceId),
    "Dismantle must remove the exact selected instance");
  const ironDelta = afterDismantle.inventory.filter(item => item.itemId === "workshopIron").length
    - beforeDismantle.inventory.filter(item => item.itemId === "workshopIron").length;
  const waxDelta = afterDismantle.inventory.filter(item => item.itemId === "tannersWax").length
    - beforeDismantle.inventory.filter(item => item.itemId === "tannersWax").length;
  assert.ok(ironDelta > 0 && waxDelta > 0, "Dismantle must return helper-derived iron and wax yields");
  const dismantleFeedback = page.locator(".forge-operation-result[role='status']");
  await dismantleFeedback.waitFor({ state: "visible", timeout: 10000 });
  assert.ok((await dismantleFeedback.innerText()).length > 0);
  console.log("PASS browser: dismantle UI removes exact shield instance, returns materials and shows success feedback");

  // The actual authored rare Outskirts set item is protected by sideQuestOnly.
  // It is not offered as a dismantle candidate. Invoke the live Store callback
  // from the mounted Borin React fiber to verify the rejection in this browser.
  const protectedBefore = await readState(page);
  assert.ok(protectedBefore.inventory.some(item => item.instanceId === protectedInstanceId));
  const protectedResult = await page.evaluate(({ instanceId }) => {
    const button = document.querySelector(".npc-local-modal .npc-function-open");
    const fiberKey = button && Object.keys(button).find(key => key.startsWith("__reactFiber$"));
    if (!fiberKey) throw new Error("React DOM fiber not found for live Borin panel");
    let fiber = button[fiberKey];
    let game;
    while (fiber) {
      const props = fiber.memoizedProps;
      if (props?.npc?.id === "garran" && typeof props?.game?.useNpcFunction === "function") {
        game = props.game;
        break;
      }
      fiber = fiber.return;
    }
    if (!game) throw new Error("Mounted Borin component did not expose its live GameState callback");
    return game.useNpcFunction("garran", "fn-garran", instanceId, "borin-browser-protected-reject-001");
  }, { instanceId: protectedInstanceId });
  assert.equal(protectedResult.success, false, "Live Store must reject dismantling protected authored equipment");
  const protectedAfter = await readState(page);
  assert.deepEqual(protectedAfter.inventory, protectedBefore.inventory,
    "Protected dismantle rejection must leave the entire inventory unchanged");
  assert.equal(protectedAfter.gold, protectedBefore.gold, "Protected rejection must not change gold");
  console.log("PASS browser: protected authored item rejected by live Store callback; inventory and gold unchanged");

  const toastHistory = await page.evaluate(() => window.__aimorpgToastHistory || []);
  assert.ok(toastHistory.length > 0 || (await craftFeedback.count()) > 0,
    "Browser must observe actual operation feedback");
  assert.deepEqual(pageErrors, [], "Borin UI must not throw browser runtime errors");
  console.log("PASS browser: player-facing result feedback observed; no uncaught browser errors");
  console.log("Borin player-facing Chromium E2E: PASS");

  await context.close();
  await browser.close();
  const closed = new Promise(resolve => server.once("close", resolve));
  server.kill("SIGTERM");
  await closed;
}

main().catch(async error => {
  console.error("Borin player-facing Chromium E2E: FAIL");
  console.error(error && error.stack ? error.stack : error);
  if (browser) await browser.close().catch(() => {});
  if (server) {
    server.kill("SIGTERM");
    server.stdout?.destroy();
    server.stderr?.destroy();
  }
  process.exitCode = 1;
});
