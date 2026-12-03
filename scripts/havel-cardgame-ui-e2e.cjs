#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require("playwright");

const root = process.cwd();
const port = Number(process.env.HAVEL_E2E_PORT || 3234);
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
async function waitForGame(page, predicate, label, timeout = 15000) {
  await page.waitForFunction(({ key, source }) => {
    try { const state = JSON.parse(localStorage.getItem(key) || "null"); return state && (0, eval)("(" + source + ")")(state); }
    catch { return false; }
  }, { key: SAVE_KEY, source: predicate }, { timeout }).catch(error => { throw new Error("Havel E2E timed out: " + label + " · " + error.message); });
}
async function setWorldHour(page, hour) {
  await page.evaluate(targetHour => {
    const base = Date.UTC(2026, 7, 13, Math.floor(targetHour / 2), (targetHour % 2) * 30, 0);
    const performanceBase = performance.now();
    window.__havelTestBase = base;
    window.__havelPerformanceBase = performanceBase;
    Date.now = () => window.__havelTestBase + (performance.now() - window.__havelPerformanceBase);
  }, hour);
}
async function seedSave(page) {
  await page.waitForFunction(key => Boolean(localStorage.getItem(key)), SAVE_KEY);
  await page.evaluate(key => {
    const state = JSON.parse(localStorage.getItem(key));
    state.currentRegion = "outskirts";
    state.regionAccess = { ...state.regionAccess, outskirts: true };
    state.npcStates.havel = { status: "normal", updatedAt: new Date().toISOString(), note: "Havel card game E2E fixture" };
    localStorage.setItem(key, JSON.stringify(state));
    localStorage.setItem("aimorpg-prologue-seen-v1", "1");
  }, SAVE_KEY);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("nav.nav-list").waitFor({ state: "visible", timeout: 30000 });
  await setWorldHour(page, 21);
}
async function openHavelPanel(page) {
  await page.locator(".capital-world-hero-actions").getByRole("button", { name: "Jelenlegi hely részletei" }).click();
  await page.locator(".outskirts-world").waitFor({ state: "visible", timeout: 10000 });
  const district = page.locator(".outskirts-world .district-card").filter({ hasText: "Vörös Utcák" }).first();
  await district.waitFor({ state: "visible", timeout: 10000 });
  await district.click();
  const person = page.locator(".outskirts-detail .district-people-card").getByRole("button", { name: /Havel/ });
  await person.waitFor({ state: "visible", timeout: 10000 });
  await person.click();
  await page.getByRole("dialog", { name: "Havel adatlapja" }).waitFor({ state: "visible" });
  await page.locator(".npc-local-modal .npc-function-open").click();
  await page.locator("[data-testid=havel-cardgame]").waitFor({ state: "visible" });
}
async function playMatch(page, reloadAfterFirstTrick = false) {
  let reloaded = false;
  let guard = 0;
  while (guard++ < 80) {
    let state = await readState(page);
    if (state.havelCardGame.phase === "playing") {
      const playable = page.locator(".havel-card.playable").first();
      await playable.waitFor({ state: "visible", timeout: 10000 });
      await playable.click();
      await waitForGame(page, "s => s.havelCardGame.phase === 'trickComplete' || s.havelCardGame.phase === 'matchComplete' || s.havelCardGame.phase === 'challengeComplete'", "player card resolution");
      state = await readState(page);
    }
    if (state.havelCardGame.phase === "trickComplete") {
      if (reloadAfterFirstTrick && !reloaded && state.havelCardGame.history.length === 1) {
        const savedIds = state.havelCardGame.history.map(trick => trick.playerCard.id + ":" + trick.havelCard.id);
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.locator("nav.nav-list").waitFor({ state: "visible", timeout: 30000 });
        await setWorldHour(page, 21);
        const afterReload = await readState(page);
        assert.deepEqual(afterReload.havelCardGame.history.map(trick => trick.playerCard.id + ":" + trick.havelCard.id), savedIds, "reload preserves completed trick");
        await openHavelPanel(page);
        reloaded = true;
        continue;
      }
      await page.getByRole("button", { name: "Következő ütés" }).click();
      await waitForGame(page, "s => s.havelCardGame.phase === 'playing' || s.havelCardGame.phase === 'matchComplete' || s.havelCardGame.phase === 'challengeComplete'", "next trick");
      continue;
    }
    if (state.havelCardGame.phase === "matchComplete" || state.havelCardGame.phase === "challengeComplete") return state;
  }
  throw new Error("Havel match exceeded the expected number of turns.");
}
async function main() {
  const pageErrors = [];
  server = spawn(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "dev", "--", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: root, env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" }, stdio: "ignore", shell: process.platform === "win32",
  });
  await waitForServer(baseUrl);
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  page.on("pageerror", error => {
    if (!error.message.includes("Hydration failed because the server rendered text didn't match the client")) pageErrors.push(error.message);
  });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.locator("nav.nav-list").waitFor({ state: "visible", timeout: 30000 });
  await seedSave(page);
  await openHavelPanel(page);
  const before = await readState(page);
  const economyBefore = { gold: before.gold, diamonds: before.diamonds, xp: before.xp, level: before.level, relationshipFacets: before.relationshipFacets, reputationParts: before.reputationParts };
  await page.getByRole("button", { name: "Gyakorló mód indítása" }).click();
  await waitForGame(page, "s => s.havelCardGame.mode === 'practice' && s.havelCardGame.phase === 'playing'", "practice start");
  const practiceEnd = await playMatch(page, true);
  assert.equal(practiceEnd.havelCardGame.history.length, 5);
  assert.ok(["matchComplete"].includes(practiceEnd.havelCardGame.phase));
  const practiceTag = "havel-cardgame:match:" + practiceEnd.havelCardGame.matchId;
  assert.ok(practiceEnd.worldMemories.some(memory => memory.tags.includes(practiceTag)), "practice result persisted to world memory");
  assert.ok(practiceEnd.journal.some(item => item.id === practiceTag), "practice result persisted to journal");
  let after = await readState(page);
  assert.deepEqual({ gold: after.gold, diamonds: after.diamonds, xp: after.xp, level: after.level, relationshipFacets: after.relationshipFacets, reputationParts: after.reputationParts }, economyBefore, "practice does not touch economy, XP, reputation or relationships");

  await page.getByRole("button", { name: "Versenykihívás indítása" }).click();
  await waitForGame(page, "s => s.havelCardGame.mode === 'competition' && s.havelCardGame.phase === 'playing'", "competition start");
  let competitionEnd;
  let matchCount = 0;
  while (matchCount++ < 3) {
    competitionEnd = await playMatch(page, false);
    if (competitionEnd.havelCardGame.phase === "challengeComplete") break;
    await page.getByRole("button", { name: "Következő mérkőzés" }).click();
    await waitForGame(page, "s => s.havelCardGame.phase === 'playing' && s.havelCardGame.mode === 'competition'", "next competition match");
  }
  assert.ok(competitionEnd && competitionEnd.havelCardGame.phase === "challengeComplete", "best-of-three challenge finishes");
  assert.ok(competitionEnd.havelCardGame.challenge.completedMatches >= 2 && competitionEnd.havelCardGame.challenge.completedMatches <= 3);
  after = await readState(page);
  assert.deepEqual({ gold: after.gold, diamonds: after.diamonds, xp: after.xp, level: after.level, relationshipFacets: after.relationshipFacets, reputationParts: after.reputationParts }, economyBefore, "competition does not touch economy, XP, reputation or relationships");
  for (const match of [practiceEnd.havelCardGame.matchId, ...Array.from({ length: competitionEnd.havelCardGame.challenge.completedMatches }, (_, index) => `havel-${practiceEnd.havelCardGame.sequence + index + 1}`)]) {
    const tag = "havel-cardgame:match:" + match;
    assert.ok(after.worldMemories.some(memory => memory.tags.includes(tag)), "each finished match is recorded once");
    assert.ok(after.journal.some(item => item.id === tag), "each match journal record is persisted");
    assert.ok(after.narrativeState.dynamic.events.some(event => event.tags.includes(tag)), "each match result is represented in the existing Dynamic Layer");
  }
  assert.deepEqual(pageErrors, [], "no uncaught browser runtime errors");
  console.log("PASS Chromium Havel E2E: real tavern UI, practice full match, competition progression, save/reload, match journal/world memory and zero gold/diamond/XP/relationship/reputation changes.");
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close().catch(() => {});
  if (server) { server.kill("SIGTERM"); await delay(500); }
});
