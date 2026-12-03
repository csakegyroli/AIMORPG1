#!/usr/bin/env node
"use strict";

// Calls the real useGameStore callbacks. The small hook host supplies React's
// hook storage semantics for this Store-only test; business logic remains real.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");

let hookIndex = 0;
const hookSlots = [];
const hookHost = {
  useRef(initial) {
    const index = hookIndex++;
    if (!(index in hookSlots)) hookSlots[index] = { current: initial };
    return hookSlots[index];
  },
  useState(initial) {
    const index = hookIndex++;
    if (!(index in hookSlots)) hookSlots[index] = typeof initial === "function" ? initial() : initial;
    return [hookSlots[index], next => {
      hookSlots[index] = typeof next === "function" ? next(hookSlots[index]) : next;
    }];
  },
  useEffect() { hookIndex++; },
  useCallback(callback) { hookIndex++; return callback; }
};

const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === "react") return hookHost;
  if (request === "react-dom") return { flushSync: callback => callback() };
  return originalLoad.call(this, request, parent, isMain);
};
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX
    },
    fileName: filename
  }).outputText;
  module._compile(output, filename);
};

const { WORLD_CLOCK } = require("../src/lib/worldTime.ts");
let fakeNow = WORLD_CLOCK.anchorUtcMs + 6 * 60 * 60 * 1000; // 12:00 in-world; Eldra is present.
const realNow = Date.now;
Date.now = () => fakeNow;

const { useGameStore } = require("../src/lib/store.ts");
const { getItem, getEffectiveStats } = require("../src/lib/rules.ts");

function renderStore() {
  hookIndex = 0;
  return useGameStore();
}
function countItem(state, itemId) {
  return state.inventory.filter(item => item.itemId === itemId).length;
}
function strength(state) {
  return getEffectiveStats(state.baseStats, state.equipment, state.temporaryStatBuffs, state.temporaryItemBuffs).strength;
}
function pass(message) {
  console.log("PASS " + message);
}

try {
  let game = renderStore();
  assert.equal(game.currentRegion, "outskirts");
  pass("Store initialized in Eldra's region");

  // Erőfőzet: purchase, consumeItem, instance removal, +1 Strength, one hour.
  const tonicBuy1 = game.buy("strengthTonic");
  assert.equal(tonicBuy1.success, true, tonicBuy1.message);
  game = renderStore();
  const tonic1 = game.inventory.find(item => item.itemId === "strengthTonic");
  assert.ok(tonic1);
  assert.equal(countItem(game, "strengthTonic"), 1);
  pass("Erőfőzet ownership through shared inventory");

  const strengthBefore = strength(game);
  const tonicUse1 = game.consumeItem(tonic1.instanceId);
  assert.equal(tonicUse1.success, true, tonicUse1.message);
  game = renderStore();
  assert.equal(game.inventory.some(item => item.instanceId === tonic1.instanceId), false);
  assert.equal(game.temporaryStatBuffs.length, 1);
  assert.equal(game.temporaryStatBuffs[0].stat, "strength");
  assert.equal(game.temporaryStatBuffs[0].amount, 1);
  assert.equal(game.temporaryStatBuffs[0].expiresAt - fakeNow, 60 * 60 * 1000);
  assert.equal(strength(game), strengthBefore + 1);
  pass("Erőfőzet consumed via consumeItem; instance removed; +1 Strength for 60 minutes");

  // A second dose refreshes the same buff; it must not stack.
  const tonicBuy2 = game.buy("strengthTonic");
  assert.equal(tonicBuy2.success, true, tonicBuy2.message);
  game = renderStore();
  const tonic2 = game.inventory.find(item => item.itemId === "strengthTonic");
  assert.ok(tonic2 && tonic2.instanceId !== tonic1.instanceId);
  fakeNow += 5 * 60 * 1000;
  const previousExpiry = game.temporaryStatBuffs[0].expiresAt;
  const tonicUse2 = game.consumeItem(tonic2.instanceId);
  assert.equal(tonicUse2.success, true, tonicUse2.message);
  game = renderStore();
  assert.equal(game.temporaryStatBuffs.length, 1);
  assert.equal(game.temporaryStatBuffs[0].amount, 1);
  assert.ok(game.temporaryStatBuffs[0].expiresAt > previousExpiry);
  assert.equal(game.temporaryStatBuffs[0].expiresAt - fakeNow, 60 * 60 * 1000);
  assert.equal(strength(game), strengthBefore + 1);
  pass("second tonic refreshes expiry; buff remains +1 and does not stack");

  const repeatedTonic = game.consumeItem(tonic2.instanceId);
  assert.equal(repeatedTonic.success, false);
  const invalidTonic = game.consumeItem("eldra-invalid-instance-id");
  assert.equal(invalidTonic.success, false);
  game = renderStore();
  assert.equal(game.temporaryStatBuffs.length, 1);
  assert.equal(countItem(game, "strengthTonic"), 0);
  pass("missing, invalid and repeated tonic instance use are rejected without state mutation");

  // Rune infusion: no gear, no solution, success, consumption, expiry, duplicate guards.
  game = renderStore();
  const originalWeapon = game.equipment.weapon;
  assert.ok(originalWeapon);
  for (const slot of Object.keys(game.equipment)) {
    game.unequip(slot);
    game = renderStore();
  }
  assert.equal(Object.values(game.equipment).filter(Boolean).length, 0);
  const noGear = game.useNpcFunction("eldra", "fn-eldra", "infuse:not-equipped", "eldra-no-gear");
  assert.equal(noGear.success, false);
  assert.match(noGear.message, /felszerelt tárgy/i);
  game = renderStore();
  assert.equal(countItem(game, "runeInfusion"), 0);
  pass("infusion without equipped gear is rejected");

  game.equip(originalWeapon.instanceId, "weapon");
  game = renderStore();
  const noSolution = game.useNpcFunction("eldra", "fn-eldra", "infuse:" + originalWeapon.instanceId, "eldra-no-solution");
  assert.equal(noSolution.success, false);
  assert.match(noSolution.message, /nincs nálad/i);
  game = renderStore();
  assert.equal(countItem(game, "runeInfusion"), 0);
  pass("infusion without rune solution is rejected");

  const runeBuy = game.buy("runeInfusion");
  assert.equal(runeBuy.success, true, runeBuy.message);
  game = renderStore();
  assert.equal(countItem(game, "runeInfusion"), 1);
  const target = game.equipment.weapon;
  const transactionId = "eldra-infusion-runtime-001";
  const strengthBeforeInfusion = strength(game);
  const infusion = game.useNpcFunction("eldra", "fn-eldra", "infuse:" + target.instanceId, transactionId);
  assert.equal(infusion.success, true, infusion.message);
  game = renderStore();
  const approvedInfusion = getItem("runeInfusion");
  assert.equal(countItem(game, "runeInfusion"), 0);
  assert.equal(game.temporaryItemBuffs.length, 1);
  assert.equal(game.temporaryItemBuffs[0].instanceId, target.instanceId);
  assert.equal(game.temporaryItemBuffs[0].stat, approvedInfusion.effects.tempItemStat);
  assert.equal(game.temporaryItemBuffs[0].amount, approvedInfusion.effects.tempItemAmount);
  assert.equal(game.temporaryItemBuffs[0].expiresAt - fakeNow, approvedInfusion.effects.tempHours * 60 * 60 * 1000);
  assert.equal(strength(game), strengthBeforeInfusion + approvedInfusion.effects.tempItemAmount);
  pass("infusion succeeds through useNpcFunction; +1 Strength; one solution consumed; duration follows approved item data");

  const duplicate = game.useNpcFunction("eldra", "fn-eldra", "infuse:" + target.instanceId, transactionId);
  assert.equal(duplicate.success, false);
  assert.match(duplicate.message, /már feldolgoztuk/i);
  game = renderStore();
  assert.equal(countItem(game, "runeInfusion"), 0);

  const alreadyInfused = game.useNpcFunction("eldra", "fn-eldra", "infuse:" + target.instanceId, "eldra-infusion-runtime-002");
  assert.equal(alreadyInfused.success, false);
  assert.match(alreadyInfused.message, /már aktív/i);
  game = renderStore();
  assert.equal(countItem(game, "runeInfusion"), 0);
  assert.equal(game.temporaryItemBuffs.length, 1);
  pass("duplicate transaction and already-infused target are rejected without consuming another item");

  console.log("Eldra Store runtime smoke: PASS");
} catch (error) {
  console.error("Eldra Store runtime smoke: FAIL");
  console.error(error && error.stack ? error.stack : error);
  process.exitCode = 1;
} finally {
  Date.now = realNow;
  Module._load = originalLoad;
}
