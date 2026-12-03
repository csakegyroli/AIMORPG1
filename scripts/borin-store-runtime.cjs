#!/usr/bin/env node
"use strict";

// Exercises the real useGameStore hook and its useNpcFunction submission path.
// React's hook primitives are synchronous test doubles so state updater callbacks
// can be observed deterministically without introducing a second Store implementation.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const hookContext = { states: [], effects: [], stateCursor: 0, effectCursor: 0 };
const fakeReact = {
  useState(initial) {
    const index = hookContext.stateCursor++;
    if (!(index in hookContext.states)) {
      hookContext.states[index] = typeof initial === "function" ? initial() : initial;
    }
    const setState = value => {
      hookContext.states[index] = typeof value === "function" ? value(hookContext.states[index]) : value;
    };
    return [hookContext.states[index], setState];
  },
  useCallback(callback) { return callback; },
  useEffect(effect) {
    const index = hookContext.effectCursor++;
    if (!hookContext.effects[index]) {
      hookContext.effects[index] = true;
      if (index === 0) effect(); // run only Store hydration; persistence/timers are not under test
    }
  },
};

const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === "react") return fakeReact;
  if (request === "./worldTime" && parent && parent.filename === path.join(root, "src/lib/store.ts")) {
    const actual = originalLoad.call(this, request, parent, isMain);
    return { ...actual, getWorldTime: () => ({ hour: 12, minute: 0, dayOfYear: 1, year: 327, season: "tavasz", month: 1, day: 1, phase: "dél", label: "327. év · tavasz · 1. nap · 12:00", shortLabel: "1. nap · 12:00" }) };
  }
  return originalLoad.call(this, request, parent, isMain);
};

require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    fileName: filename,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      moduleResolution: ts.ModuleResolutionKind.Node10,
      esModuleInterop: true,
      strict: true,
    },
  });
  const errors = (compiled.diagnostics || []).filter(d => d.category === ts.DiagnosticCategory.Error);
  assert.equal(errors.length, 0, "TypeScript runtime fixture must transpile: " + filename);
  module._compile(compiled.outputText, filename);
};

const { ITEMS, NPC_FUNCTIONS } = require(path.join(root, "src/lib/content.ts"));
const { craftRecipeForItem, dismantleYieldsForItem, isForgeProtectedItem } = require(path.join(root, "src/lib/itemSystem.ts"));
const { useGameStore } = require(path.join(root, "src/lib/store.ts"));

const borin = ITEMS.filter(item =>
  item.slot &&
  (item.regions?.includes("outskirts") || item.setId?.startsWith("outskirts_")) &&
  !isForgeProtectedItem(item) &&
  craftRecipeForItem(item, "outskirts").length > 0
);
assert.equal(borin.length, 12, "fixture must preserve the 12 authored Borin recipes");
for (const slot of ["weapon", "shield", "armor", "boots", "accessory"]) {
  assert.ok(borin.some(item => item.slot === slot), "authored catalogue must include " + slot);
}
const craftTarget = borin.find(item => item.id === "militiaBlade") || borin[0];
const craftRecipe = craftRecipeForItem(craftTarget, "outskirts");
const dismantleTarget = borin.find(item => item.id !== craftTarget.id) || craftTarget;
const dismantleYields = dismantleYieldsForItem(dismantleTarget);
const forgeFunction = NPC_FUNCTIONS.find(fn => fn.npcId === "garran" && fn.kind === "forge");
assert.ok(forgeFunction, "Borin forge function must exist");

let fixtureNumber = 0;
function instance(itemId, label, index) {
  return { itemId, instanceId: itemId + "-borin-runtime-" + label + "-" + index };
}
function materialFixture(recipe, label, countAdjust = 0) {
  const rows = [];
  let i = 0;
  for (const req of recipe) {
    const count = Math.max(0, req.count + (countAdjust && i === 0 ? countAdjust : 0));
    for (let n = 0; n < count; n++) rows.push(instance(req.id, label, rows.length));
    i++;
  }
  return rows;
}
function makeFixture(items, label) {
  const save = {
    inventory: items,
    gold: 9876,
    currentRegion: "outskirts",
    regionAccess: { outskirts: true },
  };
  global.window = {
    localStorage: {
      getItem(key) { return key === "aimorpg-final-demo-v1-29" ? JSON.stringify(save) : null; },
      setItem() {},
    },
    setInterval() { return 1; },
    clearInterval() {},
  };
  hookContext.states = [];
  hookContext.effects = [];
  hookContext.stateCursor = 0;
  hookContext.effectCursor = 0;
  const render = () => {
    hookContext.stateCursor = 0;
    hookContext.effectCursor = 0;
    return useGameStore();
  };
  render(); // Store mount + actual loadInitial hydration from fixture save
  const game = render();
  assert.equal(game.currentRegion, "outskirts", "fixture must hydrate into Borin's region");
  return { render, game };
}
function snapshot(game) {
  return { inventory: structuredClone(game.inventory), gold: game.gold };
}
function counts(items) {
  const result = new Map();
  for (const item of items) result.set(item.itemId, (result.get(item.itemId) || 0) + 1);
  return result;
}
function assertCountDelta(before, after, deltas, message) {
  const b = counts(before), a = counts(after);
  const keys = new Set([...b.keys(), ...a.keys(), ...deltas.keys()]);
  for (const key of keys) {
    assert.equal((a.get(key) || 0) - (b.get(key) || 0), deltas.get(key) || 0, message + " · " + key);
  }
}
function submit(game, target, transactionId) {
  return game.useNpcFunction("garran", forgeFunction.id, target, transactionId);
}
function unchanged(before, after, label) {
  assert.deepEqual(after.inventory, before.inventory, label + ": inventory must be unchanged");
  assert.equal(after.gold, before.gold, label + ": gold must be unchanged");
}

try {
  // 1. Successful craft through the real Store hook callback.
  {
    const items = materialFixture(craftRecipe, "craft-success");
    const { render, game } = makeFixture(items, "craft-success");
    const before = snapshot(game);
    const result = submit(game, "craft:" + craftTarget.id, "borin-runtime-craft-success-001");
    assert.equal(result.success, true, "valid craft must succeed: " + result.message);
    const after = render();
    const deltas = new Map(craftRecipe.map(req => [req.id, -req.count]));
    deltas.set(craftTarget.id, (deltas.get(craftTarget.id) || 0) + 1);
    assertCountDelta(before.inventory, after.inventory, deltas, "craft exact material/output delta");
    assert.equal(after.inventory.length, before.inventory.length - craftRecipe.reduce((n, r) => n + r.count, 0) + 1);
    assert.equal(after.gold, before.gold, "craft must not charge gold");
    const beforeIds = new Set(before.inventory.map(x => x.instanceId));
    const outputs = after.inventory.filter(x => x.itemId === craftTarget.id && !beforeIds.has(x.instanceId));
    assert.equal(outputs.length, 1, "craft must create exactly one new output instance");
    assert.ok(outputs[0].instanceId, "crafted item must have an instance ID");

    // Same UI submission path, same transaction ID: no second mutation.
    const replay = submit(render(), "craft:" + craftTarget.id, "borin-runtime-craft-success-001");
    assert.equal(replay.success, true);
    assert.match(replay.message, /már végrehajtottuk/);
    const afterReplay = render();
    assert.deepEqual(afterReplay.inventory, after.inventory, "replay must not consume/create again");

    // Same transaction ID, different payload: reject without mutation.
    const otherTarget = borin.find(item => item.id !== craftTarget.id);
    const collisionBefore = snapshot(afterReplay);
    const collision = submit(afterReplay, "craft:" + otherTarget.id, "borin-runtime-craft-success-001");
    assert.equal(collision.success, false);
    unchanged(collisionBefore, snapshot(render()), "payload collision");
  }

  // 2. Insufficient materials and invalid target are atomic failures.
  {
    const shortItems = materialFixture(craftRecipe, "craft-short", -1);
    const { render, game } = makeFixture(shortItems, "craft-short");
    const before = snapshot(game);
    const result = submit(game, "craft:" + craftTarget.id, "borin-runtime-craft-short-001");
    assert.equal(result.success, false);
    unchanged(before, snapshot(render()), "insufficient materials");
  }
  {
    const { render, game } = makeFixture(materialFixture(craftRecipe, "craft-invalid"), "craft-invalid");
    const before = snapshot(game);
    const result = submit(game, "craft:__borin_invalid_target__", "borin-runtime-craft-invalid-001");
    assert.equal(result.success, false);
    unchanged(before, snapshot(render()), "invalid craft target");
  }

  // 3. A full 80/80 bag with real recipe inputs can craft because inputs are
  // consumed before the output capacity check; the resulting bag must stay <=80.
  {
    const items = materialFixture(craftRecipe, "craft-full");
    const filler = ITEMS.find(item => item.id !== craftTarget.id && !isForgeProtectedItem(item) && item.id !== "workshopIron" && item.id !== "tannersWax");
    assert.ok(filler, "an authored filler item must exist");
    while (items.length < 80) items.push(instance(filler.id, "craft-full", items.length));
    const { render, game } = makeFixture(items, "craft-full");
    assert.equal(game.inventory.length, 80);
    const before = snapshot(game);
    const result = submit(game, "craft:" + craftTarget.id, "borin-runtime-craft-full-001");
    assert.equal(result.success, true, "full-bag craft should account for consumed recipe slots");
    const after = render();
    assert.ok(after.inventory.length <= 80);
    assert.equal(after.inventory.length, 80 - craftRecipe.reduce((n, r) => n + r.count, 0) + 1);
    const deltas = new Map(craftRecipe.map(req => [req.id, -req.count]));
    deltas.set(craftTarget.id, (deltas.get(craftTarget.id) || 0) + 1);
    assertCountDelta(before.inventory, after.inventory, deltas, "full-bag craft delta");
  }

  // A full bag without sufficient recipe inputs must reject atomically (the capacity
  // check itself is net-of-consumption, so a full bag WITH inputs is covered above).
  {
    const filler = ITEMS.find(item => !isForgeProtectedItem(item) && !craftRecipe.some(req => req.id === item.id));
    assert.ok(filler);
    const items = [];
    while (items.length < 80) items.push(instance(filler.id, "craft-full-missing", items.length));
    const { render, game } = makeFixture(items, "craft-full-missing");
    const before = snapshot(game);
    const result = submit(game, "craft:" + craftTarget.id, "borin-runtime-craft-full-missing-001");
    assert.equal(result.success, false);
    unchanged(before, snapshot(render()), "full inventory with insufficient craft inputs");
  }

  // 4. Successful dismantle removes the selected instance and adds exactly the helper yields.
  let dismantledInstanceId;
  {
    const selected = instance(dismantleTarget.id, "dismantle-success", 0);
    dismantledInstanceId = selected.instanceId;
    const { render, game } = makeFixture([selected], "dismantle-success");
    const before = snapshot(game);
    const result = submit(game, selected.instanceId, "borin-runtime-dismantle-success-001");
    assert.equal(result.success, true, "valid dismantle must succeed: " + result.message);
    const after = render();
    assert.ok(!after.inventory.some(x => x.instanceId === selected.instanceId), "selected instance must be removed");
    const deltas = new Map(dismantleYields.map(req => [req.id, req.count]));
    deltas.set(dismantleTarget.id, (deltas.get(dismantleTarget.id) || 0) - 1);
    assertCountDelta(before.inventory, after.inventory, deltas, "dismantle exact recovered materials");
    assert.equal(after.gold, before.gold, "dismantle must not mutate gold");
    const retryBefore = snapshot(after);
    const stale = submit(after, selected.instanceId, "borin-runtime-dismantle-stale-001");
    assert.equal(stale.success, false, "stale instance must be rejected");
    unchanged(retryBefore, snapshot(render()), "stale dismantle instance");
  }

  // 5. Non-owned, invalid and protected/quest-bound dismantle targets.
  for (const [label, targetId] of [
    ["non-owned", "not-owned-borin-instance-0001"],
    ["invalid", "invalid-borin-instance-0001"],
  ]) {
    const { render, game } = makeFixture([], label);
    const before = snapshot(game);
    const result = submit(game, targetId, "borin-runtime-" + label + "-001");
    assert.equal(result.success, false, label + " target must be rejected");
    unchanged(before, snapshot(render()), label);
  }
  {
    // No authored protected equipment exists in the current catalogue. Reuse an
    // existing Borin equipment definition as a temporary in-memory quest fixture;
    // no item or recipe is added to repository content or saved state.
    const original = dismantleTarget.questItem;
    dismantleTarget.questItem = true;
    try {
      const selected = instance(dismantleTarget.id, "protected", 0);
      const { render, game } = makeFixture([selected], "protected");
      const before = snapshot(game);
      const result = submit(game, selected.instanceId, "borin-runtime-protected-001");
      assert.equal(result.success, false, "quest-bound equipment must be rejected");
      unchanged(before, snapshot(render()), "quest-bound equipment");
    } finally {
      if (original === undefined) delete dismantleTarget.questItem;
      else dismantleTarget.questItem = original;
    }
  }

  {
    const original = dismantleTarget.legalStatus;
    dismantleTarget.legalStatus = "evidence";
    try {
      const selected = instance(dismantleTarget.id, "historical", 0);
      const { render, game } = makeFixture([selected], "historical");
      const before = snapshot(game);
      const result = submit(game, selected.instanceId, "borin-runtime-historical-001");
      assert.equal(result.success, false, "historical/evidence equipment must be rejected");
      unchanged(before, snapshot(render()), "historical/evidence equipment");
    } finally {
      if (original === undefined) delete dismantleTarget.legalStatus;
      else dismantleTarget.legalStatus = original;
    }
  }

  // Duplicate instance IDs are sanitized by the real Store hydration path.
  {
    const duplicated = instance(dismantleTarget.id, "duplicate-instance", 0);
    const duplicateCopy = { itemId: craftTarget.id, instanceId: duplicated.instanceId };
    const { render, game } = makeFixture([duplicated, duplicateCopy], "duplicate-instance");
    assert.equal(game.inventory.filter(item => item.instanceId === duplicated.instanceId).length, 1);
    const result = submit(game, duplicated.instanceId, "borin-runtime-duplicate-instance-001");
    assert.equal(result.success, true);
    assert.equal(render().inventory.some(item => item.instanceId === duplicated.instanceId), false);
  }

  // 6. Actual 80-item dismantle capacity boundary: outputs do not partially append.
  {
    const selected = instance(dismantleTarget.id, "dismantle-full", 0);
    const filler = ITEMS.find(item => item.id !== dismantleTarget.id && !isForgeProtectedItem(item));
    assert.ok(filler);
    const items = [selected];
    while (items.length < 80) items.push(instance(filler.id, "dismantle-full", items.length));
    const { render, game } = makeFixture(items, "dismantle-full");
    assert.equal(game.inventory.length, 80);
    const before = snapshot(game);
    const result = submit(game, selected.instanceId, "borin-runtime-dismantle-full-001");
    assert.equal(result.success, false, "dismantle whose actual yields exceed capacity must fail");
    unchanged(before, snapshot(render()), "full inventory dismantle");
  }

  process.stdout.write("Borin Store hook runtime: successful craft exact inventory delta + output instance: PASS\n");
  process.stdout.write("Borin Store hook runtime: insufficient/invalid craft atomicity: PASS\n");
  process.stdout.write("Borin Store hook runtime: full-bag insufficient-input craft atomicity: PASS\\n");
  process.stdout.write("Borin Store hook runtime: full 80-item craft net-capacity boundary: PASS\n");
  process.stdout.write("Borin Store hook runtime: successful dismantle exact helper yields + selected-instance removal: PASS\n");
  process.stdout.write("Borin Store hook runtime: protected/quest and historical/evidence, non-owned, stale and invalid dismantle rejection: PASS\n");
  process.stdout.write("Borin Store hook runtime: duplicate instance-ID hydration sanitization: PASS\\n");
  process.stdout.write("Borin Store hook runtime: 80-item dismantle capacity atomicity: PASS\n");
  process.stdout.write("Borin Store hook runtime: UI submission-path replay and payload collision: PASS\n");
} finally {
  delete global.window;
  Module._load = originalLoad;
}
