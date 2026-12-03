#!/usr/bin/env node
"use strict";

// Hydrates the actual ServerTowerClock component extracted from GameClient.tsx.
// JSDOM supplies a DOM for ReactDOM.hydrateRoot; React, ReactDOM and getWorldTime
// are the repository's real implementations.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const { JSDOM } = require("jsdom");

const root = path.resolve(__dirname, "..");
const gameClient = fs.readFileSync(path.join(root, "src/components/GameClient.tsx"), "utf8");
const componentStart = gameClient.indexOf("function ServerTowerClock() {");
const componentEnd = gameClient.indexOf("\nfunction TopStat(", componentStart);
assert.ok(componentStart >= 0 && componentEnd > componentStart, "ServerTowerClock source must be found in GameClient.tsx");
const componentSource = gameClient.slice(componentStart, componentEnd);

const worldTimeSource = fs.readFileSync(path.join(root, "src/lib/worldTime.ts"), "utf8");
const worldTimeCompiled = ts.transpileModule(worldTimeSource, {
  fileName: "worldTime.ts",
  reportDiagnostics: true,
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, strict: true },
});
const worldTimeErrors = (worldTimeCompiled.diagnostics || []).filter(d => d.category === ts.DiagnosticCategory.Error);
assert.equal(worldTimeErrors.length, 0, "worldTime.ts must transpile");
const worldTimeModule = new Module(path.join(root, "src/lib/worldTime.test.cjs"), module);
worldTimeModule.filename = path.join(root, "src/lib/worldTime.test.cjs");
worldTimeModule.paths = Module._nodeModulePaths(root);
worldTimeModule._compile(worldTimeCompiled.outputText, worldTimeModule.filename);
const getWorldTime = worldTimeModule.exports.getWorldTime;

const componentCompiled = ts.transpileModule(componentSource, {
  fileName: "ServerTowerClock.tsx",
  reportDiagnostics: true,
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, strict: true },
});
const componentErrors = (componentCompiled.diagnostics || []).filter(d => d.category === ts.DiagnosticCategory.Error);
assert.equal(componentErrors.length, 0, "ServerTowerClock component must transpile");
const ServerTowerClock = new Function(
  "useState",
  "useEffect",
  "getWorldTime",
  "React",
  componentCompiled.outputText + "\nreturn ServerTowerClock;"
)(React.useState, React.useEffect, getWorldTime, React);

function displayTime(timestamp) {
  const time = getWorldTime(timestamp);
  return String(time.hour).padStart(2, "0") + ":" + String(time.minute).padStart(2, "0");
}

async function main() {
  const originalDateNow = Date.now;
  const anchor = Date.UTC(2026, 7, 13, 0, 0, 0);
  const serverNow = anchor + 3 * 60 * 60 * 1000;
  let clientNow = anchor + 6 * 60 * 60 * 1000;
  const intervalCalls = [];
  const clearedIntervals = [];
  let nextIntervalHandle = 40;
  let dom;

  try {
    // Server and browser clocks are intentionally different. The component's
    // initial state must not read either value before the first effect.
    Date.now = () => serverNow;
    const serverMarkup = ReactDOMServer.renderToString(React.createElement(ServerTowerClock));
    assert.match(serverMarkup, /aria-label="Szerveridő betöltése"/);
    assert.match(serverMarkup, /--:--/);
    assert.match(serverMarkup, /A toronyóra szinkronizálása/);
    console.log("PASS SSR: deterministic placeholder rendered with server Date.now");

    Date.now = () => clientNow;
    dom = new JSDOM("<!doctype html><html><body><div id=\"root\">" + serverMarkup + "</div></body></html>", {
      url: "http://localhost/",
      pretendToBeVisual: true,
    });
    global.window = dom.window;
    global.document = dom.window.document;
    Object.defineProperty(global, "navigator", { value: dom.window.navigator, configurable: true, writable: true });
    global.HTMLElement = dom.window.HTMLElement;
    global.Node = dom.window.Node;
    global.MutationObserver = dom.window.MutationObserver;
    global.IS_REACT_ACT_ENVIRONMENT = true;

    dom.window.setInterval = (callback, milliseconds) => {
      const handle = nextIntervalHandle++;
      intervalCalls.push({ callback, milliseconds, handle });
      return handle;
    };
    dom.window.clearInterval = handle => clearedIntervals.push(handle);

    const ReactDOMClient = require("react-dom/client");
    const { act } = React;
    const container = dom.window.document.getElementById("root");
    assert.equal(container.innerHTML, serverMarkup, "client container must begin with the exact SSR markup");

    const recoverableErrors = [];
    let hydratedRoot;
    await act(async () => {
      hydratedRoot = ReactDOMClient.hydrateRoot(container, React.createElement(ServerTowerClock), {
        onRecoverableError(error) { recoverableErrors.push(error.message); },
      });
    });
    assert.deepEqual(recoverableErrors, [], "different server/client Date.now values must not produce a hydration error");
    console.log("PASS hydration: React hydrateRoot reports no mismatch with different server and browser clocks");

    const clock = container.querySelector(".server-tower-clock");
    assert.ok(clock);
    assert.equal(clock.getAttribute("aria-label"), "Szerveridő: " + getWorldTime(clientNow).label);
    assert.equal(clock.querySelector(".server-tower-copy strong").textContent, displayTime(clientNow));
    console.log("PASS mount: useEffect displays actual getWorldTime(browser Date.now)");

    assert.equal(intervalCalls.length, 1, "mount must create exactly one interval");
    assert.equal(intervalCalls[0].milliseconds, 15000, "clock refresh interval must be exactly 15 seconds");
    clientNow += 30000; // one in-world minute at the existing 12:1 time scale
    await act(async () => { intervalCalls[0].callback(); });
    assert.equal(clock.querySelector(".server-tower-copy strong").textContent, displayTime(clientNow));
    assert.equal(clock.getAttribute("aria-label"), "Szerveridő: " + getWorldTime(clientNow).label);
    console.log("PASS refresh: the 15-second interval callback updates the displayed world time");

    await act(async () => { hydratedRoot.unmount(); });
    assert.deepEqual(clearedIntervals, [intervalCalls[0].handle], "unmount must clear the exact interval handle");
    console.log("PASS cleanup: unmount clears the 15-second interval");
    console.log("ServerTowerClock SSR/hydration ReactDOM test: PASS");
  } finally {
    Date.now = originalDateNow;
    if (dom) dom.window.close();
    delete global.window;
    delete global.document;
    delete global.navigator;
    delete global.HTMLElement;
    delete global.Node;
    delete global.MutationObserver;
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
}

main().catch(error => {
  console.error("ServerTowerClock SSR/hydration ReactDOM test: FAIL");
  console.error(error && error.stack ? error.stack : error);
  process.exitCode = 1;
});
