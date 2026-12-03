#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require("playwright");

const root = process.cwd();
const port = Number(process.env.CLOCK_E2E_PORT || 3231);
const baseUrl = \`http://127.0.0.1:\${port}\`;
const anchorUtcMs = Date.UTC(2026, 7, 13, 0, 0, 0);
let server;
let browser;

async function waitForServer(url, timeoutMs = 30000) {
  const end = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < end) {
    try {
      const response = await fetch(url);
      if (response.status < 500) return;
    } catch (error) { lastError = error; }
    await delay(250);
  }
  throw new Error("Next.js production server did not become ready: " + String(lastError || "timeout"));
}

async function main() {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: root,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let serverOutput = "";
  server.stdout.on("data", chunk => { serverOutput += chunk.toString(); });
  server.stderr.on("data", chunk => { serverOutput += chunk.toString(); });
  await waitForServer(baseUrl);

  // The actual production SSR response must contain the deterministic placeholder.
  const response = await fetch(baseUrl);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /aria-label="Szerveridő betöltése"/);
  assert.match(html, /--:--/);
  assert.match(html, /A toronyóra szinkronizálása/);
  console.log("PASS SSR: server HTML contains the deterministic clock placeholder");

  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addInitScript(({ anchor }) => {
    // Deliberately make browser Date.now differ from the server's real clock.
    // The first browser render must still match the server placeholder.
    window.__clockFakeNow = anchor + 6 * 60 * 60 * 1000;
    Date.now = () => window.__clockFakeNow;

    const nativeSetInterval = window.setInterval.bind(window);
    const nativeClearInterval = window.clearInterval.bind(window);
    window.__clockIntervals = [];
    window.__clockClearedIntervals = [];
    window.setInterval = (callback, milliseconds, ...args) => {
      const wrapped = milliseconds === 15000
        ? (...callbackArgs) => {
            window.__clockFakeNow += 30000; // one visible in-world minute per test tick
            return callback(...callbackArgs);
          }
        : callback;
      const handle = nativeSetInterval(wrapped, milliseconds, ...args);
      if (milliseconds === 15000) window.__clockIntervals.push({ handle, milliseconds });
      return handle;
    };
    window.clearInterval = handle => {
      if (window.__clockIntervals.some(entry => entry.handle === handle)) {
        window.__clockClearedIntervals.push(handle);
      }
      return nativeClearInterval(handle);
    };
  }, { anchor: anchorUtcMs });

  const page = await context.newPage();
  const hydrationMessages = [];
  const pageErrors = [];
  page.on("console", message => {
    if ((message.type() === "error" || message.type() === "warning")
      && /hydration|didn't match|server rendered html|text content does not match/i.test(message.text())) {
      hydrationMessages.push(message.text());
    }
  });
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  const clock = page.locator(".server-tower-clock");
  await clock.waitFor({ state: "visible", timeout: 15000 });
  await page.waitForFunction(() => {
    const value = document.querySelector(".server-tower-copy strong")?.textContent;
    return Boolean(value && value !== "--:--");
  }, null, { timeout: 15000 });
  const initialTime = await page.locator(".server-tower-copy strong").innerText();
  assert.equal(initialTime, "12:00", "Mount effect must display the real browser clock value");
  assert.deepEqual(hydrationMessages, [], "Different server/browser Date.now values must not produce hydration warnings");
  assert.deepEqual(pageErrors, [], "Clock hydration must not throw browser runtime errors");
  console.log("PASS hydration: server and first-client placeholder match despite different Date.now values");
  console.log("PASS mount: useEffect replaces placeholder with actual getWorldTime() output");

  await page.waitForFunction(() => window.__clockIntervals.some(entry => entry.milliseconds === 15000), null, { timeout: 5000 });
  const intervalCount = await page.evaluate(() => window.__clockIntervals.length);
  assert.equal(intervalCount, 1, "Clock must create exactly one 15-second interval");
  await page.waitForFunction(() => document.querySelector(".server-tower-copy strong")?.textContent === "12:01", null, { timeout: 18000 });
  console.log("PASS refresh: the 15-second interval advances the displayed world clock");

  await page.goto(baseUrl + "/__clock_unmount_probe__", { waitUntil: "domcontentloaded" });
  await clock.waitFor({ state: "detached", timeout: 10000 });
  await page.waitForFunction(() => window.__clockClearedIntervals.length === 1, null, { timeout: 5000 });
  console.log("PASS cleanup: unmount clears the 15-second interval");

  await context.close();
  await browser.close();
  const closed = new Promise(resolve => server.once("close", resolve));
  server.kill("SIGTERM");
  await closed;
  console.log("ServerTowerClock SSR/hydration Chromium test: PASS");
}

main().catch(async error => {
  console.error("ServerTowerClock SSR/hydration Chromium test: FAIL");
  console.error(error && error.stack ? error.stack : error);
  if (browser) await browser.close().catch(() => {});
  if (server) {
    server.kill("SIGTERM");
    server.stdout?.destroy();
    server.stderr?.destroy();
  }
  process.exitCode = 1;
});
