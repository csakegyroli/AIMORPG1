#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require("playwright");

const root = process.cwd();
const port = Number(process.env.VELKA_E2E_PORT || 3241);
const baseUrl = \`http://127.0.0.1:\${port}\`;
const SAVE_KEY = "aimorpg-final-demo-v1-29";
let server;
let browser;

async function waitForServer(url, timeoutMs = 90000) {
  const end = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < end) {
    try { const response = await fetch(url); if (response.status < 500) return; }
    catch (error) { lastError = error; }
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
  }, { key: SAVE_KEY, fnSource: predicate.toString(), expectedValue: expected }, { timeout: 15000 })
    .catch(error => { throw new Error("Timed out waiting for " + description + "\n" + error.message); });
}
async function openVelka(page) {
  await page.getByRole("button", { name: "Jelenlegi hely részletei" }).click();
  const workshop = page.locator(".outskirts-world .district-card").filter({ hasText: "Műhelynegyed" }).first();
  await workshop.waitFor({ state: "visible", timeout: 12000 });
  await workshop.click();
  const velka = page.locator(".outskirts-detail .district-people-card").getByRole("button", { name: /Velka/ });
  await velka.waitFor({ state: "visible", timeout: 12000 });
  await velka.click();
  await page.locator(".npc-local-modal").waitFor({ state: "visible", timeout: 12000 });
  await page.locator(".npc-local-modal .npc-function-open").click();
  await page.locator(".npc-local-modal .npc-function-workbench").waitFor({ state: "visible" });
}

async function liveVelkaCallback(page, target, transactionId) {
  return page.evaluate(({ targetId, txId }) => {
    const button = document.querySelector(".npc-local-modal .npc-function-open");
    const fiberKey = button && Object.keys(button).find(key => key.startsWith("__reactFiber$"));
    if (!fiberKey) throw new Error("React DOM fiber not found for live Velka panel");
    let fiber = button[fiberKey];
    let game;
    while (fiber) {
      const props = fiber.memoizedProps;
      if (props?.npc?.id === "velka" && typeof props?.game?.useNpcFunction === "function") {
        game = props.game;
        break;
      }
      fiber = fiber.return;
    }
    if (!game) throw new Error("Mounted Velka component did not expose its live GameState callback");
    return game.useNpcFunction("velka", "fn-velka", targetId, txId);
  }, { targetId: target, txId: transactionId });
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
  await delay(700);
  if (await page.locator(".prologue-backdrop .prologue-footer button").count()) {
    await page.locator(".prologue-backdrop .prologue-footer button").click();
  }
  await page.locator(".prologue-backdrop").waitFor({ state: "hidden" }).catch(() => {});

  let seed = await readState(page);
  const inventory = [];
  let nextId = 0;
  const add = (itemId, count) => {
    for (let i = 0; i < count; i++) inventory.push({ itemId, instanceId: \`velka-browser-\${itemId}-\${nextId++}\` });
  };
  // Exact authored materials for the existing paddedArmor/shield/boots recipes.
  add("workshopIron", 6);
  add("tannersWax", 3);
  add("paddedArmor", 1);
  add("militiaBlade", 1); // role-boundary rejection fixture; not a Velka craft target.
  seed.inventory = inventory;
  seed.currentRegion = "outskirts";
  seed.regionAccess = { ...(seed.regionAccess || {}), outskirts: true };
  await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: SAVE_KEY, value: seed });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("nav.nav-list").waitFor({ state: "visible", timeout: 30000 });
  await delay(800);
  if (await page.locator(".prologue-backdrop .prologue-footer button").count()) {
    await page.locator(".prologue-backdrop .prologue-footer button").click();
  }
  await page.evaluate(() => {
    const fixedBase = Date.UTC(2026, 7, 13, 6, 0, 0); // 12:00 world time; Velka is on shift.
    const performanceBase = performance.now();
    window.__velkaTestNow = fixedBase;
    Date.now = () => window.__velkaTestNow + (performance.now() - performanceBase);
  });
  await delay(500);

  await openVelka(page);
  const modal = page.locator(".npc-local-modal");
  const recipes = modal.locator(".function-item-grid .function-item-card:not(.compact)");
  assert.equal(await recipes.count(), 3, "Velka must show exactly the three existing defensive recipes");
  for (const name of ["Bélelt bőrvért", "Tölgyfa pajzs", "Futár csizmája"]) {
    await recipes.filter({ hasText: name }).waitFor({ state: "visible" });
  }
  assert.equal(await recipes.filter({ hasText: "Városi őrkard" }).count(), 0, "Velka must not expose weapons");
  assert.equal(await recipes.filter({ hasText: "Kufárok pecsétgyűrűje" }).count(), 0, "Velka must not expose accessories");
  console.log("PASS browser: Velka opens the shared workshop and exposes only the three existing armor/shield/boots recipes");

  const armorRecipe = recipes.filter({ hasText: "Bélelt bőrvért" }).first();
  await armorRecipe.click();
  const detail = modal.locator(".forge-detail");
  await detail.waitFor({ state: "visible" });
  const materialRows = detail.locator(".forge-material-row");
  assert.equal(await materialRows.count(), 2);
  assert.equal(await materialRows.locator(".is-missing").count(), 0);
  const fitting = detail.getByRole("group", { name: "Páncél illesztésének előkészítése" });
  await fitting.waitFor({ state: "visible" });
  const craftButton = detail.getByRole("button", { name: "Elkészítem" });
  assert.equal(await craftButton.isDisabled(), true, "Craft must remain disabled before fitting preparation");
  await fitting.getByRole("button", { name: "Illesztés előkészítése" }).click();
  await page.getByText("Az illesztés előkészítve.", { exact: false }).waitFor({ state: "visible" });
  assert.equal(await craftButton.isDisabled(), false, "Craft becomes enabled only after fitting preparation");

  await craftButton.evaluate(button => {
    window.__velkaPendingDisabledObserved = false;
    const observer = new MutationObserver(() => {
      if (button.disabled) window.__velkaPendingDisabledObserved = true;
    });
    observer.observe(button, { attributes: true, attributeFilter: ["disabled"] });
    window.__velkaPendingObserver = observer;
  });
  const beforeCraft = await readState(page);
  await craftButton.click();
  await waitForState(page, (state, beforeInventory) => state.inventory.length !== beforeInventory.length
    && state.inventory.some(item => !beforeInventory.some(old => old.instanceId === item.instanceId)),
    "new paddedArmor instance and consumed materials", beforeCraft.inventory);
  const afterCraft = await readState(page);
  const newInstances = afterCraft.inventory.filter(item => !beforeCraft.inventory.some(old => old.instanceId === item.instanceId));
  assert.equal(newInstances.length, 1);
  assert.equal(newInstances[0].itemId, "paddedArmor");
  assert.equal(afterCraft.inventory.filter(item => item.itemId === "workshopIron").length
    - beforeCraft.inventory.filter(item => item.itemId === "workshopIron").length, -5);
  assert.equal(afterCraft.inventory.filter(item => item.itemId === "tannersWax").length
    - beforeCraft.inventory.filter(item => item.itemId === "tannersWax").length, -2);
  await modal.locator(".forge-operation-result.is-success[role='status']").waitFor({ state: "visible", timeout: 10000 });
  assert.equal(await page.evaluate(() => window.__velkaPendingDisabledObserved), true,
    "Pending UI must disable the action button");
  console.log("PASS browser: material preview, fitting preparation, pending/disabled transition, live Store craft, exact inventory delta and success feedback");

  // Remaining wax/iron are intentionally insufficient for another recipe.
  await recipes.filter({ hasText: "Tölgyfa pajzs" }).click();
  const shieldDetail = modal.locator(".forge-detail");
  await shieldDetail.waitFor({ state: "visible" });
  assert.ok(await shieldDetail.locator(".forge-material-row.is-missing").count() > 0,
    "Insufficient material must be visible in the selected recipe detail");
  assert.equal(await shieldDetail.getByRole("button", { name: "Elkészítem" }).isDisabled(), true);
  console.log("PASS browser: insufficient materials are explained and prevent a second craft");

  // Dismantle the exact owned paddedArmor instance via the actual player-facing UI.
  const dismantleCard = modal.locator(".function-item-grid .function-item-card.compact").filter({ hasText: "Bélelt bőrvért" }).first();
  await dismantleCard.waitFor({ state: "visible", timeout: 10000 });
  const beforeDismantle = await readState(page);
  const selectedArmor = beforeDismantle.inventory.find(item => item.itemId === "paddedArmor");
  assert.ok(selectedArmor);
  await dismantleCard.click();
  const dismantleDetail = modal.locator(".dismantle-detail");
  await dismantleDetail.waitFor({ state: "visible" });
  const dismantleButton = dismantleDetail.getByRole("button", { name: "Szétszerelem" });
  assert.equal(await dismantleButton.isDisabled(), false);
  await dismantleButton.click();
  await waitForState(page, (state, instanceId) => !state.inventory.some(item => item.instanceId === instanceId),
    "selected armor instance removal", selectedArmor.instanceId);
  const afterDismantle = await readState(page);
  assert.ok(!afterDismantle.inventory.some(item => item.instanceId === selectedArmor.instanceId));
  assert.equal(afterDismantle.inventory.filter(item => item.itemId === "workshopIron").length
    - beforeDismantle.inventory.filter(item => item.itemId === "workshopIron").length, 2);
  assert.equal(afterDismantle.inventory.filter(item => item.itemId === "tannersWax").length
    - beforeDismantle.inventory.filter(item => item.itemId === "tannersWax").length, 1);
  await modal.locator(".forge-operation-result.is-success[role='status']").waitFor({ state: "visible", timeout: 10000 });
  console.log("PASS browser: dismantle removes the exact armor instance, returns shared-helper materials and shows success feedback");

  // Verify the live Store rejects a weapon target outside Velka's defensive role.
  const beforeRoleReject = await readState(page);
  const roleReject = await liveVelkaCallback(page, "craft:militiaBlade", "velka-browser-role-reject-0001");
  assert.equal(roleReject.success, false);
  assert.match(roleReject.message, /csak páncélt, pajzsot és lábbelit készít/);
  const afterRoleReject = await readState(page);
  assert.deepEqual(afterRoleReject.inventory, beforeRoleReject.inventory);
  assert.equal(afterRoleReject.gold, beforeRoleReject.gold);
  assert.deepEqual(pageErrors, [], "Velka browser workflow must not throw runtime errors");
  console.log("PASS browser: live Store rejects out-of-role weapon craft without mutation; no uncaught browser errors");
  console.log("Velka player-facing Chromium E2E: PASS");

  await context.close();
  await browser.close();
  const closed = new Promise(resolve => server.once("close", resolve));
  server.kill("SIGTERM");
  await closed;
}

main().catch(async error => {
  console.error("Velka player-facing Chromium E2E: FAIL");
  console.error(error && error.stack ? error.stack : error);
  if (browser) await browser.close().catch(() => {});
  if (server) {
    server.kill("SIGTERM");
    server.stdout?.destroy();
    server.stderr?.destroy();
  }
  process.exitCode = 1;
});
