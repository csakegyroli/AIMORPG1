#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require("playwright");

const root = process.cwd();
const port = Number(process.env.MIRI_E2E_PORT || 3220);
const baseUrl = `http://127.0.0.1:${port}`;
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
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
}

async function waitForState(page, predicate, description) {
  await page.waitForFunction(({ key, fnSource }) => {
    const raw = localStorage.getItem(key);
    if (!raw) return false;
    try { return (0, eval)("(" + fnSource + ")")(JSON.parse(raw)); }
    catch { return false; }
  }, { key: SAVE_KEY, fnSource: typeof predicate === "string" ? predicate : predicate.toString() }, { timeout: 15000 })
    .catch(error => { throw new Error("Timed out waiting for " + description + ": " + error.message); });
}

async function seedSave(page) {
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), SAVE_KEY);
  await page.evaluate(key => {
    const state = JSON.parse(localStorage.getItem(key));
    for (const id of ["vera", "cador"]) {
      state.relationshipFacets[id] = { ...state.relationshipFacets[id], trust: 69, affection: 54 };
    }
    state.inventory = [
      ...state.inventory.filter(item => item.itemId !== "blackCoin"),
      { ...state.inventory[0], itemId: "blackCoin", instanceId: "miri-e2e-black-coin" },
    ];
    localStorage.setItem(key, JSON.stringify(state));
  }, SAVE_KEY);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("nav.nav-list").waitFor({ state: "visible", timeout: 30000 });
  await delay(800);
}

async function setWorldHour(page, hour) {
  await page.evaluate(targetHour => {
    const base = Date.UTC(2026, 7, 13, targetHour - 6, 0, 0);
    const performanceBase = performance.now();
    window.__miriTestBase = base;
    window.__miriPerformanceBase = performanceBase;
    Date.now = () => window.__miriTestBase + (performance.now() - window.__miriPerformanceBase);
  }, hour);
  await delay(250);
}

async function openNpc(page, districtName, npcName) {
  if (!page.__miriMapOpened) {
    await page.locator(".capital-world-hero-actions").getByRole("button", { name: "Jelenlegi hely részletei" }).click();
    page.__miriMapOpened = true;
    await page.locator(".outskirts-world").waitFor({ state: "visible", timeout: 10000 });
    console.log("Miri E2E map opened; district cards:", await page.locator(".outskirts-world .district-card").count());
  } else if (await page.locator(".outskirts-world.outskirts-detail").isVisible().catch(() => false)) {
    await page.locator(".outskirts-world.outskirts-detail .back-map").click();
  }
  const district = page.locator(".outskirts-world .district-card").filter({ hasText: districtName }).first();
  await district.waitFor({ state: "visible", timeout: 10000 });
  await district.click();
  const person = page.locator(".outskirts-detail .district-people-card").getByRole("button", { name: new RegExp(npcName) });
  await person.waitFor({ state: "visible", timeout: 10000 });
  await person.click();
  await page.getByRole("dialog", { name: `${npcName} adatlapja` }).waitFor({ state: "visible" });
}

async function revealSecret(page, district, npcName) {
  await openNpc(page, district, npcName);
  await page.locator(".npc-local-modal .npc-local-actions").getByRole("button", { name: "Megszólítom" }).click();
  const dialogue = page.locator(".dialogue-modal");
  await dialogue.waitFor({ state: "visible" });
  const npcId = npcName === "Vera Noll" ? "vera" : "cador";
  const beforeIntro = await readState(page);
  const baseline = beforeIntro.relationshipFacets[npcId];
  const introTopic = dialogue.locator(".dialogue-topics button").filter({ hasText: "Az ember, aki előtted áll" });
  await introTopic.waitFor({ state: "visible" });
  await introTopic.click();
  await dialogue.getByRole("button", { name: "Beszélgetek erről" }).click();
  const expectedTrust = baseline.trust + 1;
  const expectedRespect = baseline.respect + 1;
  const expectedAffection = baseline.affection + 1;
  const rewardPredicate = `state => state.relationshipFacets.${npcId}?.trust === ${expectedTrust} && state.relationshipFacets.${npcId}?.respect === ${expectedRespect} && state.relationshipFacets.${npcId}?.affection === ${expectedAffection}`;
  await waitForState(page, rewardPredicate, npcName + " first intro relationship reward");
  await introTopic.click();
  await dialogue.getByRole("button", { name: "Beszélgetek erről" }).click();
  await waitForState(page, rewardPredicate, npcName + " repeated intro no additional reward");
  const afterRepeat = await readState(page);
  assert.equal(afterRepeat.relationshipFacets[npcId].trust, expectedTrust);
  assert.equal(afterRepeat.relationshipFacets[npcId].respect, expectedRespect);
  assert.equal(afterRepeat.relationshipFacets[npcId].affection, expectedAffection);

  const secretTopic = dialogue.locator(".dialogue-topics button").filter({ hasText: "Amit másoknak nem mond el" });
  await secretTopic.waitFor({ state: "visible" });
  await secretTopic.click();
  await dialogue.getByRole("button", { name: "Beszélgetek erről" }).click();
  await waitForState(page, `state => state.narrativeState.runtime.dialogue.sessions.${npcId}?.topicsSeen.includes("${npcId}:secret")`, npcName + " authored secret reveal");
  await dialogue.locator(".npc-local-close").click();
  await page.locator(".dialogue-modal").waitFor({ state: "hidden" });
  await page.locator(".npc-local-modal .npc-local-close").click();
  await page.getByRole("dialog", { name: `${npcName} adatlapja` }).waitFor({ state: "hidden" });
}
async function openMiriNetwork(page, expectedQuality) {
  await openNpc(page, "Vörös Utcák", "Miri");
  const modal = page.locator(".npc-local-modal");
  await modal.locator(".npc-function-open").click();
  const state = await readState(page);
  const registered = state.worldMemories.some(memory => memory.npcId === "miri" && memory.tags.includes("miri-lead:black-coin-pattern"));
  if (!registered) {
    await modal.getByRole("button", { name: "Felveszem a nyomot" }).click();
    await waitForState(page, current => current.worldMemories.some(memory => memory.npcId === "miri" && memory.tags.includes("miri-lead:black-coin-pattern")), "Miri evidence-backed lead registration");
  }
  await modal.getByText(new RegExp("Forrásminőség: " + expectedQuality + "/2")).waitFor({ state: "visible" });
  await modal.getByText("Vera Noll", { exact: false }).waitFor({ state: "visible" });
  await modal.getByText("Cador", { exact: true }).waitFor({ state: "visible" });
  if (expectedQuality >= 1) assert.match(await modal.innerText(), /Vera: feltárt személyes forrás/);
  if (expectedQuality >= 2) assert.match(await modal.innerText(), /Cador: feltárt könyvelési forrás/);
  return modal;
}

async function closeMiri(page) {
  await page.locator(".npc-local-modal .npc-local-close").click();
  await page.getByRole("dialog", { name: "Miri adatlapja" }).waitFor({ state: "hidden" });
}
async function runScenario(choice) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", error => {
    // ServerTowerClock currently renders Date.now()-dependent text during SSR;
    // keep that pre-existing hydration warning out of the Miri interaction assertion.
    if (!error.message.includes("Hydration failed because the server rendered text didn't match the client")) {
      pageErrors.push(error.message);
    }
  });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.locator("nav.nav-list").waitFor({ state: "visible", timeout: 30000 });
  await delay(900);
  const prologueContinue = page.locator(".prologue-backdrop .prologue-footer button");
  if (await prologueContinue.count()) await prologueContinue.click();
  await page.locator(".prologue-backdrop").waitFor({ state: "hidden" }).catch(() => {});
  await seedSave(page);

  await setWorldHour(page, 17);
  let modal = await openMiriNetwork(page, 0);
  assert.match(await modal.innerText(), /Forrásminőség: 0\/2/);
  await closeMiri(page);

  await setWorldHour(page, 12);
  await revealSecret(page, "Kapuváros", "Vera Noll");
  let state = await readState(page);
  assert.ok(state.narrativeState.runtime.dialogue.sessions.vera.topicsSeen.includes("vera:secret"));

  await setWorldHour(page, 17);
  modal = await openMiriNetwork(page, 1);
  assert.match(await modal.innerText(), /Forrásminőség: 1\/2/);
  await closeMiri(page);

  await setWorldHour(page, 12);
  await revealSecret(page, "Régi Piac", "Cador");
  state = await readState(page);
  assert.ok(state.narrativeState.runtime.dialogue.sessions.cador.topicsSeen.includes("cador:secret"));
  assert.ok(state.worldMemories.some(memory => memory.npcId === "vera" && memory.tags.includes("secret")));
  assert.ok(state.worldMemories.some(memory => memory.npcId === "cador" && memory.tags.includes("secret")));
  assert.ok(state.journal.some(entry => entry.title.includes("Vera")));
  assert.ok(state.journal.some(entry => entry.title.includes("Cador")));

  await setWorldHour(page, 17);
  modal = await openMiriNetwork(page, 2);
  state = await readState(page);
  assert.equal(Number(state.worldMemories.some(memory => memory.npcId === "vera" && memory.tags.includes("secret")))
    + Number(state.worldMemories.some(memory => memory.npcId === "cador" && memory.tags.includes("secret"))), 2);
  assert.match(await modal.innerText(), /Forrásminőség: 2\/2/);
  const buttonName = choice === "protect" ? "Visszajelzek, a forrásokat védve" : "Felfedem a forrásokat";
  await modal.getByRole("button", { name: buttonName }).click();
  await waitForState(page, current => current.worldMemories.some(memory => memory.npcId === "miri"
    && memory.tags.some(tag => tag === "source-protected" || tag === "source-disclosed")), choice + " persisted source decision");

  state = await readState(page);
  assert.equal(state.relationshipFacets.miri.trust, choice === "protect" ? 1 : -1);
  assert.ok(state.journal.some(entry => entry.title === (choice === "protect" ? "Miri forrásvédelmi döntése" : "Miri forrásának felfedése")));
  assert.ok(state.worldMemories.some(memory => memory.npcId === "miri" && memory.tags.includes(choice === "protect" ? "source-protected" : "source-disclosed")));
  assert.ok(state.gmMessages.some(message => message.title === "A Szem feljegyezte"));

  const committedSnapshot = JSON.stringify({
    facets: state.relationshipFacets.miri,
    relationship: state.relationships.miri,
    journal: state.journal.filter(entry => entry.title.includes("Miri forrás")),
    memories: state.worldMemories.filter(memory => memory.tags.includes("source-feedback")),
  });
  assert.equal(await modal.getByRole("button", { name: "Visszajelzek, a forrásokat védve" }).count(), 0);
  assert.equal(await modal.getByRole("button", { name: "Felfedem a forrásokat" }).count(), 0);
  await page.reload({ waitUntil: "domcontentloaded" });
  page.__miriMapOpened = false;
  await page.locator("nav.nav-list").waitFor({ state: "visible", timeout: 30000 });
  state = await readState(page);
  assert.equal(JSON.stringify({
    facets: state.relationshipFacets.miri,
    relationship: state.relationships.miri,
    journal: state.journal.filter(entry => entry.title.includes("Miri forrás")),
    memories: state.worldMemories.filter(memory => memory.tags.includes("source-feedback")),
  }), committedSnapshot, "reload must preserve the once-only decision without changing persisted state");
  await setWorldHour(page, 17);
  const reopened = await openMiriNetwork(page, 2);
  assert.equal(await reopened.getByRole("button", { name: "Visszajelzek, a forrásokat védve" }).count(), 0);
  assert.equal(await reopened.getByRole("button", { name: "Felfedem a forrásokat" }).count(), 0);
  assert.deepEqual(pageErrors, [], "Miri user path must not throw browser runtime errors");
  console.log("PASS Chromium Miri " + choice + ": Vera/Cador secret discovery, quality 0→1→2, source cards, decision, relationship, journal, world memory and reload idempotency");
  await context.close();
}

async function main() {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: root, env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" }, stdio: ["ignore", "pipe", "pipe"],
  });
  let serverOutput = "";
  server.stdout.on("data", chunk => { serverOutput += chunk.toString(); });
  server.stderr.on("data", chunk => { serverOutput += chunk.toString(); });
  await waitForServer(baseUrl);
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  await runScenario("protect");
  await runScenario("expose");
  console.log("Miri player-facing Chromium E2E: PASS");
  await browser.close();
  const serverClosed = new Promise(resolve => server.once("close", resolve));
  server.kill("SIGTERM");
  await serverClosed;
}

main().catch(async error => {
  console.error("Miri player-facing Chromium E2E: FAIL");
  console.error(error && error.stack ? error.stack : error);
  if (browser) await browser.close().catch(() => {});
  if (server) { server.kill("SIGTERM"); server.stdout?.destroy(); server.stderr?.destroy(); }
  process.exitCode = 1;
});
