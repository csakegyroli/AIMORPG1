#!/usr/bin/env node
"use strict";

// Real Store callback tests for Velka; React hook primitives are deterministic
// The fixture only seeds existing authored item IDs; it adds no Canon content.
// test doubles, while useGameStore/useNpcFunction and the authored content are real.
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
    if (!(index in hookContext.states)) hookContext.states[index] = typeof initial === "function" ? initial() : initial;
    const setState = value => { hookContext.states[index] = typeof value === "function" ? value(hookContext.states[index]) : value; };
    return [hookContext.states[index], setState];
  },
  useCallback(callback) { return callback; },
  useEffect(effect) {
    const index = hookContext.effectCursor++;
    if (!hookContext.effects[index]) {
      hookContext.effects[index] = true;
      if (index === 0) effect();
    }
  },
};

const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === "react") return fakeReact;
  if (request === "./worldTime" && parent && parent.filename === path.join(root, "src/lib/store.ts")) {
    const actual = originalLoad.call(this, request, parent, isMain);
    return { ...actual, getWorldTime: () => ({
      hour: 12, minute: 0, dayOfYear: 1, year: 327, season: "tavasz", month: 1, day: 1,
      phase: "dél", label: "327. év · tavasz · 1. nap · 12:00", shortLabel: "1. nap · 12:00",
    }) };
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

const { ITEMS, NPCS, NPC_FUNCTIONS } = require(path.join(root, "src/lib/content.ts"));
const { craftRecipeForItem, dismantleYieldsForItem, isForgeProtectedItem } = require(path.join(root, "src/lib/itemSystem.ts"));
const { useGameStore } = require(path.join(root, "src/lib/store.ts"));

const velka = ITEMS.filter(item =>
  item.slot && ["armor", "shield", "boots"].includes(item.slot)
  && (!item.regions?.length || item.regions.includes("outskirts") || item.setId?.startsWith("outskirts_"))
  && !isForgeProtectedItem(item)
  && craftRecipeForItem(item, "outskirts").length > 0
);
assert.deepEqual(velka.map(item => item.id).sort(), [
  "ashweaveCoat", "blackIronBuckler", "courierRunners", "oakShield", "paddedArmor",
  "set_outskirts_common_armor", "set_outskirts_common_boots", "set_outskirts_common_shield",
  "smokeStepBoots", "travelerBoots",
].sort(), "Velka catalogue must use the existing authored defensive items only");
assert.ok(!velka.some(item => ["weapon", "accessory"].includes(item.slot)), "Velka must not expose Borin weapon/accessory roles");
const velkaNpc = NPCS.find(npc => npc.id === "velka");
const velkaFunction = NPC_FUNCTIONS.find(fn => fn.id === "fn-velka" && fn.npcId === "velka" && fn.kind === "forge");
assert.ok(velkaNpc && velkaFunction, "Existing Velka NPC and fn-velka definitions must be reused");

const craftTarget = ITEMS.find(item => item.id === "paddedArmor");
const craftRecipe = craftRecipeForItem(craftTarget, "outskirts");
const dismantleTarget = ITEMS.find(item => item.id === "oakShield");
const dismantleYields = dismantleYieldsForItem(dismantleTarget);
let fixtureNumber = 0;

function instance(itemId, label, index) {
  return { itemId, instanceId: itemId + "-velka-runtime-" + label + "-" + index };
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
  render();
  const game = render();
  assert.equal(game.currentRegion, "outskirts", "fixture must hydrate into Velka's region");
  assert.ok(velkaNpc.startHour <= 12 && velkaNpc.endHour > 12, "fixed world time must keep Velka present");
  return { render, game };
}
function snapshot(game) { return { inventory: structuredClone(game.inventory), gold: game.gold }; }
function counts(items) {
  const result = new Map();
  for (const item of items) result.set(item.itemId, (result.get(item.itemId) || 0) + 1);
  return result;
}
function assertCountDelta(before, after, deltas, label) {
  const b = counts(before), a = counts(after);
  const keys = new Set([...b.keys(), ...a.keys(), ...deltas.keys()]);
  for (const key of keys) assert.equal((a.get(key) || 0) - (b.get(key) || 0), deltas.get(key) || 0, label + " · " + key);
}
function submit(game, target, transactionId) {
  return game.useNpcFunction("velka", "fn-velka", target, transactionId);
}
function unchanged(before, after, label) {
  assert.deepEqual(after.inventory, before.inventory, label + ": inventory must be unchanged");
  assert.equal(after.gold, before.gold, label + ": gold must be unchanged");
}
function deltasFor(recipe, outputId) {
  const deltas = new Map(recipe.map(req => [req.id, -req.count]));
  deltas.set(outputId, (deltas.get(outputId) || 0) + 1);
  return deltas;
}

try {
  // 1. Exact existing defensive catalogue, no invented item/slot/recipe.
  assert.equal(velka.length, 10);
  assert.equal(craftRecipeForItem(craftTarget, "outskirts").length, 2);
  assert.deepEqual(craftRecipe, [{ id: "workshopIron", count: 5 }, { id: "tannersWax", count: 2 }]);
  console.log("PASS runtime: Velka reuses three authored defensive items and the shared recipe helper");

  // 2. Successful armor craft: exact input consumption, one new item instance, no gold cost.
  {
    const { render, game } = makeFixture(materialFixture(craftRecipe, "craft-success"), "craft-success");
    const before = snapshot(game);
    const result = submit(game, "craft:paddedArmor", "velka-runtime-craft-success-0001");
    assert.equal(result.success, true, result.message);
    const after = render();
    assertCountDelta(before.inventory, after.inventory, deltasFor(craftRecipe, "paddedArmor"), "successful armor craft");
    assert.equal(after.inventory.length, before.inventory.length - 7 + 1);
    assert.equal(after.gold, before.gold);
    const beforeIds = new Set(before.inventory.map(item => item.instanceId));
    const outputs = after.inventory.filter(item => item.itemId === "paddedArmor" && !beforeIds.has(item.instanceId));
    assert.equal(outputs.length, 1, "craft must create exactly one new armor instance");
    assert.ok(outputs[0].instanceId);
    console.log("PASS runtime: successful paddedArmor craft exact material delta and unique instance");
  }

  // 3. Insufficient material preflight is state-neutral.
  {
    const { render, game } = makeFixture(materialFixture(craftRecipe, "craft-short", -1), "craft-short");
    const before = snapshot(game);
    const result = submit(game, "craft:paddedArmor", "velka-runtime-craft-short-0001");
    assert.equal(result.success, false);
    assert.match(result.message, /Nincs elég anyagod/);
    unchanged(before, snapshot(render()), "insufficient materials");
  }

  // 4. Invalid, weapon and accessory targets are rejected by the Store role boundary.
  for (const [label, target] of [
    ["invalid", "craft:__velka_invalid_target__"],
    ["weapon", "craft:militiaBlade"],
    ["accessory", "craft:guildRing"],
  ]) {
    const { render, game } = makeFixture(materialFixture(craftRecipe, label), label);
    const before = snapshot(game);
    const result = submit(game, target, "velka-runtime-role-" + label + "-0001");
    assert.equal(result.success, false, label + " must be rejected");
    unchanged(before, snapshot(render()), label + " role/target rejection");
  }

  // 5. Full inventory craft accounts for consumed inputs before adding the output.
  {
    const items = materialFixture(craftRecipe, "craft-full");
    const filler = ITEMS.find(item => item.id !== "paddedArmor" && !isForgeProtectedItem(item)
      && item.id !== "workshopIron" && item.id !== "tannersWax");
    assert.ok(filler);
    while (items.length < 80) items.push(instance(filler.id, "craft-full", items.length));
    const { render, game } = makeFixture(items, "craft-full");
    assert.equal(game.inventory.length, 80);
    const before = snapshot(game);
    const result = submit(game, "craft:paddedArmor", "velka-runtime-craft-full-0001");
    assert.equal(result.success, true, result.message);
    const after = render();
    assert.equal(after.inventory.length, 74);
    assert.ok(after.inventory.length <= 80);
    assertCountDelta(before.inventory, after.inventory, deltasFor(craftRecipe, "paddedArmor"), "full inventory armor craft");
  }

  // 6. Dismantle removes the exact owned shield and returns helper-derived yields.
  {
    const selected = instance("oakShield", "dismantle", 0);
    const { render, game } = makeFixture([selected], "dismantle");
    const before = snapshot(game);
    const result = submit(game, selected.instanceId, "velka-runtime-dismantle-success-0001");
    assert.equal(result.success, true, result.message);
    const after = render();
    assert.ok(!after.inventory.some(item => item.instanceId === selected.instanceId));
    const deltas = new Map(dismantleYields.map(req => [req.id, req.count]));
    deltas.set("oakShield", -1);
    assertCountDelta(before.inventory, after.inventory, deltas, "Velka shield dismantle");
    assert.equal(after.gold, before.gold);
  }

  // 7. A full bag cannot accept dismantle yields; no partial removal or material insertion.
  {
    const selected = instance("paddedArmor", "dismantle-full", 0);
    const filler = ITEMS.find(item => item.id !== "paddedArmor" && !isForgeProtectedItem(item));
    const items = [selected];
    while (items.length < 80) items.push(instance(filler.id, "dismantle-full", items.length));
    const { render, game } = makeFixture(items, "dismantle-full");
    const before = snapshot(game);
    const result = submit(game, selected.instanceId, "velka-runtime-dismantle-full-0001");
    assert.equal(result.success, false);
    unchanged(before, snapshot(render()), "full bag dismantle");
  }

  // 8. Protected equipment is tested by temporarily flagging an existing item definition.
  // This is an in-memory fixture mutation only; no Canon content is added or persisted.
  {
    const selected = instance("paddedArmor", "protected", 0);
    const item = ITEMS.find(candidate => candidate.id === "paddedArmor");
    const original = item.sideQuestOnly;
    item.sideQuestOnly = true;
    try {
      const { render, game } = makeFixture([selected], "protected");
      const before = snapshot(game);
      const result = submit(game, selected.instanceId, "velka-runtime-protected-0001");
      assert.equal(result.success, false);
      assert.match(result.message, /védett felszerelés/);
      unchanged(before, snapshot(render()), "protected armor dismantle");
    } finally {
      if (original === undefined) delete item.sideQuestOnly;
      else item.sideQuestOnly = original;
    }
  }

  // 9. Non-owned, stale and wrong-slot dismantle targets cannot mutate state.
  for (const [label, items, target] of [
    ["non-owned", [instance("oakShield", "nonowned", 0)], "not-owned-velka-instance-0001"],
    ["stale", [], "stale-velka-instance-0001"],
    ["weapon-dismantle", [instance("militiaBlade", "wrong-slot", 0)], "militiaBlade-velka-runtime-wrong-slot-0"],
  ]) {
    const { render, game } = makeFixture(items, label);
    const before = snapshot(game);
    const result = submit(game, target, "velka-runtime-reject-" + label + "-0001");
    assert.equal(result.success, false, label + " must reject");
    unchanged(before, snapshot(render()), label + " rejection");
  }

  // 10. Transaction replay does not run twice; payload collision rejects.
  {
    const { render, game } = makeFixture(materialFixture(craftRecipe, "replay"), "replay");
    const first = submit(game, "craft:paddedArmor", "velka-runtime-replay-0001");
    assert.equal(first.success, true);
    const afterFirst = render();
    const snapshotAfterFirst = snapshot(afterFirst);
    const replay = submit(afterFirst, "craft:paddedArmor", "velka-runtime-replay-0001");
    assert.equal(replay.success, true);
    assert.match(replay.message, /már végrehajtottuk/);
    unchanged(snapshotAfterFirst, snapshot(render()), "same transaction replay");

    const beforeCollision = snapshot(render());
    const collision = submit(render(), "craft:oakShield", "velka-runtime-replay-0001");
    assert.equal(collision.success, false);
    assert.match(collision.message, /másik művelethez/);
    unchanged(beforeCollision, snapshot(render()), "transaction payload collision");
  }

  // 11. Failed preflight does not reserve the transaction ID; same ID may retry successfully.
  {
    const { render, game } = makeFixture(materialFixture(craftRecipe, "retry", -1), "retry");
    const transactionId = "velka-runtime-retry-0001";
    const failed = submit(game, "craft:paddedArmor", transactionId);
    assert.equal(failed.success, false);
    const beforeRetry = snapshot(render());
    const state = hookContext.states[0];
    hookContext.states[0] = {
      ...state,
      inventory: [...state.inventory, ...materialFixture(craftRecipe, "retry-added")],
    };
    const retryGame = render();
    const success = submit(retryGame, "craft:paddedArmor", transactionId);
    assert.equal(success.success, true, "failed preflight must not reserve the transaction ID");
    const afterRetry = render();
    assert.ok(afterRetry.inventory.some(item => item.itemId === "paddedArmor"));
    assert.ok(afterRetry.inventory.length > beforeRetry.inventory.length - 7);
  }

  console.log("Velka Store runtime: PASS");
} catch (error) {
  console.error("Velka Store runtime: FAIL");
  console.error(error && error.stack ? error.stack : error);
  process.exitCode = 1;
}
