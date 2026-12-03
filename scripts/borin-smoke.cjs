#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const store = fs.readFileSync(path.join(root, "src/lib/store.ts"), "utf8");
const itemSystem = fs.readFileSync(path.join(root, "src/lib/itemSystem.ts"), "utf8");
const gameClient = fs.readFileSync(path.join(root, "src/components/GameClient.tsx"), "utf8");
const narrative = fs.readFileSync(path.join(root, "src/lib/narrative.ts"), "utf8");

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "aimorpg-borin-"));
try {
  const transactionSource = fs.readFileSync(path.join(root, "src/lib/npcTransaction.ts"), "utf8");
  const transactionCompiled = ts.transpileModule(transactionSource, {
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, strict: true },
  });
  const transactionErrors = (transactionCompiled.diagnostics ?? []).filter(d => d.category === ts.DiagnosticCategory.Error);
  assert.equal(transactionErrors.length, 0, "NPC transaction helper must transpile without errors");
  const transactionPath = path.join(temp, "npcTransaction.js");
  fs.writeFileSync(transactionPath, transactionCompiled.outputText);
  const { createNpcTransactionGuard } = require(transactionPath);

  const guard = createNpcTransactionGuard(2);
  let executions = 0;
  const first = guard.execute("borin-craft-0001", "garran|fn-garran|craft:militiaBlade", () => {
    executions += 1;
    return { success: true, message: "Elkészült: Milíciai penge." };
  });
  assert.equal(first.success, true);
  const replay = guard.execute("borin-craft-0001", "garran|fn-garran|craft:militiaBlade", () => {
    executions += 1;
    return { success: true, message: "Duplikált művelet." };
  });
  assert.equal(replay.success, true);
  assert.match(replay.message, /már végrehajtottuk/);
  assert.equal(executions, 1, "same transaction ID must not execute twice");

  const collision = guard.execute("borin-craft-0001", "garran|fn-garran|craft:oakShield", () => {
    executions += 1;
    return { success: true, message: "Nem futhat le." };
  });
  assert.equal(collision.success, false, "same ID with a different payload must be rejected");
  assert.equal(executions, 1);

  const failed = guard.execute("borin-craft-0002", "garran|fn-garran|craft:oakShield", () => {
    executions += 1;
    return { success: false, message: "Nincs elég alapanyag." };
  });
  assert.equal(failed.success, false);
  const retry = guard.execute("borin-craft-0002", "garran|fn-garran|craft:oakShield", () => {
    executions += 1;
    return { success: true, message: "Elkészült: Tölgyfa pajzs." };
  });
  assert.equal(retry.success, true, "failed preflight must not reserve the transaction ID");

  const invalid = guard.execute("x", "garran|fn-garran|craft:militiaBlade", () => {
    executions += 1;
    return { success: true, message: "Nem futhat le." };
  });
  assert.equal(invalid.success, false, "short transaction IDs must be rejected");

  // Load the real authored content and execute the shared recipe/dismantle helpers against it.
  for (const name of ["mainQuestAudit", "questDesign", "mainStory", "expansionItems", "content"]) {
    const source = fs.readFileSync(path.join(root, "src/lib", name + ".ts"), "utf8");
    const compiled = ts.transpileModule(source, {
      reportDiagnostics: true,
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, strict: true },
      fileName: name + ".ts",
    });
    const errors = (compiled.diagnostics ?? []).filter(d => d.category === ts.DiagnosticCategory.Error);
    assert.equal(errors.length, 0, name + " must transpile without errors");
    fs.writeFileSync(path.join(temp, name + ".js"), compiled.outputText);
  }
  const actualContent = require(path.join(temp, "content.js"));
  const itemSystemCompiled = ts.transpileModule(itemSystem, {
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, strict: true },
    fileName: "itemSystem.ts",
  });
  const itemSystemErrors = (itemSystemCompiled.diagnostics ?? []).filter(d => d.category === ts.DiagnosticCategory.Error);
  assert.equal(itemSystemErrors.length, 0, "itemSystem must transpile without errors");
  const itemSystemPath = path.join(temp, "itemSystem.js");
  const itemSystemModule = new Module(itemSystemPath, module);
  itemSystemModule.filename = itemSystemPath;
  itemSystemModule.paths = Module._nodeModulePaths(temp);
  const originalRequire = itemSystemModule.require.bind(itemSystemModule);
  itemSystemModule.require = id => id === "./content" ? actualContent : originalRequire(id);
  itemSystemModule._compile(itemSystemCompiled.outputText, itemSystemPath);
  const { craftRecipeForItem, dismantleYieldsForItem, isForgeProtectedItem } = itemSystemModule.exports;

  const itemForSlot = slot => ({
    id: "borin-test-" + slot,
    name: "Teszt " + slot,
    type: slot,
    slot,
    icon: "◇",
    basePrice: 1,
    description: "Test fixture",
    rarity: "Közönséges",
    regions: ["outskirts"],
  });
  const expectedRecipes = {
    weapon: [{ id: "workshopIron", count: 4 }, { id: "tannersWax", count: 1 }],
    shield: [{ id: "workshopIron", count: 3 }, { id: "tannersWax", count: 1 }],
    armor: [{ id: "workshopIron", count: 5 }, { id: "tannersWax", count: 2 }],
    boots: [{ id: "workshopIron", count: 2 }, { id: "tannersWax", count: 1 }],
    accessory: [{ id: "tannersWax", count: 1 }, { id: "workshopIron", count: 1 }],
  };
  const expectedYields = {
    weapon: [{ id: "workshopIron", count: 2 }, { id: "tannersWax", count: 1 }],
    shield: [{ id: "workshopIron", count: 1 }, { id: "tannersWax", count: 1 }],
    armor: [{ id: "workshopIron", count: 2 }, { id: "tannersWax", count: 1 }],
    boots: [{ id: "workshopIron", count: 1 }, { id: "tannersWax", count: 1 }],
    accessory: [{ id: "tannersWax", count: 1 }, { id: "workshopIron", count: 1 }],
  };
  for (const slot of Object.keys(expectedRecipes)) {
    const item = itemForSlot(slot);
    assert.deepEqual(craftRecipeForItem(item, "outskirts"), expectedRecipes[slot], slot + " recipe");
    assert.deepEqual(dismantleYieldsForItem(item), expectedYields[slot], slot + " dismantle yield");
  }
  assert.equal(isForgeProtectedItem({ ...itemForSlot("weapon"), questItem: true }), true, "quest-bound gear must be protected");
  assert.deepEqual(craftRecipeForItem({ ...itemForSlot("weapon"), marketEligible: false }, "outskirts"), [], "market-disabled item must not receive a craft recipe");

  const borinCatalog = actualContent.ITEMS.filter(item =>
    item.slot &&
    (item.regions?.includes("outskirts") || item.setId?.startsWith("outskirts_")) &&
    !isForgeProtectedItem(item) &&
    craftRecipeForItem(item, "outskirts").length > 0
  );
  const actualSlots = new Set(borinCatalog.map(item => item.slot));
  for (const slot of ["weapon", "shield", "armor", "boots", "accessory"]) {
    assert.ok(actualSlots.has(slot), "actual Borin catalogue must cover " + slot);
  }
  assert.ok(borinCatalog.length > 0, "actual authored Borin catalogue must not be empty");
  for (const item of borinCatalog) {
    const recipe = craftRecipeForItem(item, "outskirts");
    assert.ok(recipe.length > 0, "catalogue item must have a recipe: " + item.id);
    for (const requirement of recipe) {
      assert.ok(Number.isInteger(requirement.count) && requirement.count > 0, "recipe count must be a positive integer: " + item.id);
      assert.ok(actualContent.ITEMS.some(candidate => candidate.id === requirement.id), "recipe material must exist: " + requirement.id);
    }
    const yields = dismantleYieldsForItem(item);
    assert.ok(yields.length > 0, "catalogue equipment must have dismantle yields: " + item.id);
    assert.ok(yields.every(yieldItem => Number.isInteger(yieldItem.count) && yieldItem.count > 0), "dismantle yields must be positive: " + item.id);
  }
  const protectedItems = actualContent.ITEMS.filter(isForgeProtectedItem);
  assert.ok(protectedItems.length > 0, "authored content must include protected forge items");
  assert.ok(protectedItems.every(item => !borinCatalog.some(candidate => candidate.id === item.id)), "protected items must not appear in Borin catalogue");
  const outOfRegionEquipment = actualContent.ITEMS.find(item =>
    item.slot &&
    !item.regions?.includes("outskirts") &&
    !item.setId?.startsWith("outskirts_") &&
    !isForgeProtectedItem(item) &&
    craftRecipeForItem(item, "outskirts").length > 0
  );
  if (outOfRegionEquipment) assert.ok(!borinCatalog.some(item => item.id === outOfRegionEquipment.id), "out-of-region equipment must not appear in Borin catalogue");

  assert.match(store, /borinTransactionGuard\.execute/);
  assert.match(store, /isForgeProtectedItem\(crafted\)/);
  assert.match(store, /availableInRegion/);
  assert.match(store, /remaining\.length\+outputCount>80/);
  assert.match(store, /inv\.length\+1>80/);
  assert.match(store, /craftRecipeForItem\(crafted, npc\.region\)/);
  assert.match(store, /Felhasznált alapanyagok/);

  assert.match(gameClient, /const forgeCraftables = npc\.id === "garran"/, "expanded catalogue must be scoped to Borin");
  assert.match(gameClient, /forge-recipe-materials/);
  assert.match(gameClient, /Hiányzik:/);
  assert.match(gameClient, /forge-operation-result/);
  assert.match(gameClient, /operationConfirmed/);
  assert.match(gameClient, /craftOutputFits/, "craft capacity must account for consumed recipe materials");
  assert.match(gameClient, /expectedSize<=80/, "dismantle preview must check the actual resulting bag size");
  assert.match(gameClient, /npc\.id==="garran" \? \(availableTargets\.length>0/, "full dismantle list must be scoped to Borin");
  assert.match(gameClient, /availableTargets\.slice\(0,10\)/, "other forge NPCs retain the existing dismantle list behavior");
  assert.match(itemSystem, /export function isForgeProtectedItem/);
  assert.match(narrative, /garran:responsibility/);
  assert.match(narrative, /garran:master-mark/);

  process.stdout.write("Borin transaction replay/collision/retry checks: PASS\n");
  process.stdout.write("Actual authored Borin catalogue: " + borinCatalog.length + " recipes across five slots; actual recipe inputs and dismantle yields: PASS\n");
  process.stdout.write("Shared craft recipe quantities for all five equipment slots: PASS\n");
  process.stdout.write("Shared dismantle yields for all five equipment slots: PASS\n");
  process.stdout.write("Quest-bound protection and store validation guards: PASS (source assertions)\n");
  process.stdout.write("Full recipe catalogue, material shortage and state-confirmed result UI: PASS (source assertions)\n");
  process.stdout.write("Borin focused smoke tests: PASS\n");
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}

const storeRuntime = spawnSync(process.execPath, [path.join(__dirname, "borin-store-runtime.cjs")], { encoding: "utf8" });
if (storeRuntime.stdout) process.stdout.write(storeRuntime.stdout);
if (storeRuntime.stderr) process.stderr.write(storeRuntime.stderr);
assert.equal(storeRuntime.status, 0, "Borin Store hook runtime tests must pass");
