#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const store = fs.readFileSync(path.join(root, "src/lib/store.ts"), "utf8");
const itemSystem = fs.readFileSync(path.join(root, "src/lib/itemSystem.ts"), "utf8");
const gameClient = fs.readFileSync(path.join(root, "src/components/GameClient.tsx"), "utf8");
const narrative = fs.readFileSync(path.join(root, "src/lib/narrative.ts"), "utf8");

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "aimorpg-borin-"));
try {
  const source = fs.readFileSync(path.join(root, "src/lib/npcTransaction.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, strict: true },
  });
  const errors = (compiled.diagnostics ?? []).filter(d => d.category === ts.DiagnosticCategory.Error);
  assert.equal(errors.length, 0, "NPC transaction helper must transpile without errors");
  const helperPath = path.join(temp, "npcTransaction.js");
  fs.writeFileSync(helperPath, compiled.outputText);
  const { createNpcTransactionGuard } = require(helperPath);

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

  assert.match(store, /borinTransactionGuard\.execute/);
  assert.match(store, /isForgeProtectedItem/);
  assert.match(store, /remaining\.length\+outputCount>80/);
  assert.match(store, /inv\.length\+1>80/);
  assert.match(store, /craftRecipeForItem\(crafted, npc\.region\)/);
  assert.match(itemSystem, /export function isForgeProtectedItem/);
  assert.match(gameClient, /forgeTransactionId/);
  assert.match(gameClient, /onClick=\{runForgeTarget\}/);
  assert.match(narrative, /garran:responsibility/);
  assert.match(narrative, /garran:master-mark/);

  process.stdout.write("Borin transaction replay guard: PASS\n");
  process.stdout.write("Borin transaction collision and retry behavior: PASS\n");
  process.stdout.write("Borin craft/dismantle integration and inventory guards: PASS (source assertions)\n");
  process.stdout.write("Borin authored dialogue choices: PASS (source assertions)\n");
  process.stdout.write("Borin focused smoke tests: PASS\n");
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
