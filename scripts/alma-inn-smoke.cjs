const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "aimorpg-alma-"));
try {
  const sourcePath = path.join(root, "src/lib/innService.ts");
  const source = fs.readFileSync(sourcePath, "utf8");
  const compiled = ts.transpileModule(source, {
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, strict: true },
    fileName: sourcePath,
  });
  const errors = (compiled.diagnostics ?? []).filter(d => d.category === ts.DiagnosticCategory.Error);
  assert.equal(errors.length, 0, errors.map(e => ts.flattenDiagnosticMessageText(e.messageText, " ")).join("; "));
  const helperPath = path.join(temp, "innService.cjs");
  fs.writeFileSync(helperPath, compiled.outputText);

  const { executeAlmaInnTransaction, executeAlmaInnSubmission, createInnTransactionGuard, createInnSubmissionController, getInnRestPreview, getInnFoodPreview, planInnFoodPurchase, isInnUiSubmissionCurrent, formatAlmaInnPlayerFeedback } = require(helperPath);
  const heartyStew = { id: "heartyStew", type: "consumable", basePrice: 24, effects: { healPercent: 20 } };
  const gateRations = { id: "gateRations", type: "consumable", basePrice: 12, effects: undefined };
  const makeArgs = (targetId, transactionId) => ({
    targetId, transactionId, npcId: "alma", functionId: "fn-alma",
    allowedItemIds: ["heartyStew", "gateRations"],
    items: [heartyStew, gateRations],
    maxHealth: 125, restPrice: 60, inventoryLimit: 80,
  });
  const assertState = (actual, expected, label) => {
    assert.equal(actual.gold, expected.gold, label + " gold");
    assert.equal(actual.health, expected.health, label + " HP");
    assert.equal(actual.inventoryCount, expected.inventoryCount, label + " inventory");
  };
  const state = { gold: 100, health: 100, inventoryCount: 79 };

  // A — insufficient gold: no mutation and no ID reservation; same ID can later commit.
  {
    const guard = createInnTransactionGuard(256);
    const args = makeArgs("rest", "alma:case-a:tx000001");
    const before = { ...state, gold: 59 };
    const failed = executeAlmaInnTransaction(before, args, guard);
    assert.equal(failed.success, false);
    assert.equal(failed.message, "insufficient-gold");
    assertState(failed.state, before, "A failed preflight");
    const retry = executeAlmaInnTransaction(state, args, guard);
    assert.equal(retry.success, true, "A same-ID retry proves the failed preflight did not reserve.");
    assertState(retry.state, { gold: 40, health: 113, inventoryCount: 79 }, "A successful retry");
  }

  // B — max HP: no charge or mutation; same ID can later commit after HP decreases.
  {
    const guard = createInnTransactionGuard(256);
    const args = makeArgs("rest", "alma:case-b:tx000001");
    const before = { ...state, health: 125 };
    const failed = executeAlmaInnTransaction(before, args, guard);
    assert.equal(failed.success, false);
    assert.equal(failed.message, "full-health");
    assertState(failed.state, before, "B failed preflight");
    const retry = executeAlmaInnTransaction(state, args, guard);
    assert.equal(retry.success, true, "B same-ID retry proves the failed preflight did not reserve.");
    assertState(retry.state, { gold: 40, health: 113, inventoryCount: 79 }, "B successful retry");
  }

  // C — item outside fn.itemIds: no mutation or reservation; allow-listed same-ID retry succeeds.
  {
    const guard = createInnTransactionGuard(256);
    const id = "alma:case-c:tx000001";
    const before = { ...state };
    const disallowedArgs = { ...makeArgs("buy:heartyStew", id), allowedItemIds: ["gateRations"] };
    const failed = executeAlmaInnTransaction(before, disallowedArgs, guard);
    assert.equal(failed.success, false);
    assert.equal(failed.message, "invalid-item");
    assertState(failed.state, before, "C failed preflight");
    const retry = executeAlmaInnTransaction(before, makeArgs("buy:heartyStew", id), guard);
    assert.equal(retry.success, true, "C same-ID allow-list retry proves the failed preflight did not reserve.");
    assert.equal(retry.addedItemId, "heartyStew");
    assertState(retry.state, { gold: 76, health: 100, inventoryCount: 80 }, "C successful retry");
  }

  // D — a successful rest replay is duplicate even though its new preflight would fail on gold.
  {
    const guard = createInnTransactionGuard(256);
    const args = makeArgs("rest", "alma:case-d:tx000001");
    const first = executeAlmaInnTransaction(state, args, guard);
    assert.equal(first.success, true);
    assertState(first.state, { gold: 40, health: 113, inventoryCount: 79 }, "D first commit");
    const replay = executeAlmaInnTransaction(first.state, args, guard);
    assert.equal(replay.success, false);
    assert.equal(replay.message, "duplicate");
    assertState(replay.state, first.state, "D duplicate replay");
  }

  // E — same ID with a different payload collides even when the second plan fails (full inventory).
  {
    const guard = createInnTransactionGuard(256);
    const id = "alma:case-e:tx000001";
    const fullBagState = { ...state, inventoryCount: 80 };
    const first = executeAlmaInnTransaction(fullBagState, makeArgs("rest", id), guard);
    assert.equal(first.success, true);
    const collision = executeAlmaInnTransaction(first.state, makeArgs("buy:heartyStew", id), guard);
    assert.equal(collision.success, false);
    assert.equal(collision.message, "collision");
    assertState(collision.state, first.state, "E collision");
  }

  // Invalid target is also rejected before reservation; the same ID remains usable.
  {
    const guard = createInnTransactionGuard(256);
    const id = "alma:case-f:tx000001";
    const failed = executeAlmaInnTransaction(state, makeArgs("invalid-target", id), guard);
    assert.equal(failed.success, false);
    assert.equal(failed.message, "invalid-payload");
    assertState(failed.state, state, "F invalid target");
    const retry = executeAlmaInnTransaction(state, makeArgs("rest", id), guard);
    assert.equal(retry.success, true);
    assertState(retry.state, { gold: 40, health: 113, inventoryCount: 79 }, "F same-ID retry");
  }

  // The source order is guarded in addition to the dynamic same-ID retry evidence.
  const executor = source.slice(source.indexOf("export function executeAlmaInnTransaction("));
  assert.ok(executor.indexOf("const plan =") < executor.indexOf("const idResult = reserve("));
  assert.ok(executor.indexOf("if (!plan.success)") < executor.indexOf("const idResult = reserve("));


  // G — Store-facing lifecycle: begin -> one successful commit -> terminal duplicate rejection.
  {
    const controller = createInnSubmissionController(), guard = createInnTransactionGuard(256);
    const id = "alma:store-g:tx000001";
    assert.equal(controller.begin(id), true);
    assert.equal(controller.begin("alma:store-g:tx000002"), false, "only one pending submission is accepted");
    const committed = executeAlmaInnSubmission(controller, state, makeArgs("rest", id), guard);
    assert.equal(committed.success, true);
    assert.equal(controller.getStatus(), "committed");
    assertState(committed.state, { gold: 40, health: 113, inventoryCount: 79 }, "G Store submission");
    assert.equal(controller.begin(id), true);
    const duplicate = executeAlmaInnSubmission(controller, committed.state, makeArgs("rest", id), guard);
    assert.equal(duplicate.success, false);
    assert.equal(duplicate.message, "duplicate");
    assertState(duplicate.state, committed.state, "G duplicate event");
  }
  // H — pending cancellation wins before the Store-facing executor can commit.
  {
    const controller = createInnSubmissionController(), guard = createInnTransactionGuard(256);
    const id = "alma:store-h:tx000001";
    assert.equal(controller.begin(id), true);
    assert.equal(controller.cancel(id), true);
    const cancelled = executeAlmaInnSubmission(controller, state, makeArgs("rest", id), guard);
    assert.equal(cancelled.success, false);
    assert.equal(cancelled.message, "cancelled");
    assertState(cancelled.state, state, "H cancelled submission");
    assert.equal(controller.getStatus(), "cancelled");
  }
  // I — invalid transaction IDs cannot enter pending state.
  {
    const controller = createInnSubmissionController();
    assert.equal(controller.begin("bad id"), false);
    assert.equal(controller.getStatus(), "idle");
  }
  // J — failed Store preflight leaves game state and the receipt guard unchanged.
  {
    const controller = createInnSubmissionController(), guard = createInnTransactionGuard(256);
    const id = "alma:store-j:tx000001", before = { ...state, gold: 20 };
    assert.equal(controller.begin(id), true);
    const failed = executeAlmaInnSubmission(controller, before, makeArgs("rest", id), guard);
    assert.equal(failed.success, false);
    assert.equal(failed.message, "insufficient-gold");
    assertState(failed.state, before, "J failed preflight");
    assert.equal(controller.getStatus(), "committed", "failed preflight must leave pending state terminal");
    assert.equal(controller.begin("alma:store-j:tx000002"), true, "a new submission may begin after a terminal failure");
  }
  // K — unknown, non-consumable and full-inventory purchases are rejected unchanged.
  {
    const cases = [
      { target: "buy:notARealItem", items: [heartyStew, gateRations], allowed: ["heartyStew", "gateRations"] },
      { target: "buy:militiaBlade", items: [{ id: "militiaBlade", type: "weapon", basePrice: 10 }], allowed: ["militiaBlade"] },
      { target: "buy:heartyStew", items: [heartyStew], allowed: ["heartyStew"], inventoryCount: 80 },
    ];
    for (let index = 0; index < cases.length; index++) {
      const c = cases[index], controller = createInnSubmissionController(), guard = createInnTransactionGuard(256);
      const id = `alma:store-k:tx00000${index + 1}`, before = { ...state, inventoryCount: c.inventoryCount ?? state.inventoryCount };
      assert.equal(controller.begin(id), true);
      const failed = executeAlmaInnSubmission(controller, before, { ...makeArgs(c.target, id), items: c.items, allowedItemIds: c.allowed }, guard);
      assert.equal(failed.success, false);
      assertState(failed.state, before, `K rejected purchase ${index + 1}`);
    }
  }
  // L — Strict Mode safety: Store must pass a direct value to setData, not a replayable updater.
  {
    const storeSource = fs.readFileSync(path.join(root, "src/lib/store.ts"), "utf8");
    const innStorePath = storeSource.slice(storeSource.indexOf("if (isInn) {"), storeSource.indexOf("    let result={success:false,message:\"Ezt a funkciót"));
    assert.match(innStorePath, /setData\(\{ \.\.\.next, regionAccess: deriveRegionAccess\(next\) \}\)/);
    assert.doesNotMatch(innStorePath, /setData\s*\(\s*\w+\s*=>/);
    assert.doesNotMatch(innStorePath, /update\s*\(/);
    assert.match(innStorePath, /let resultDelivered = false/);
    let gameState = { gold: 100, health: 100, inventoryCount: 79 }, applications = 0;
    const setData = next => { assert.equal(typeof next, "object"); gameState = next; applications++; };
    const controller = createInnSubmissionController();
    assert.equal(controller.begin("alma:store-l:tx000001"), true);
    const accepted = executeAlmaInnSubmission(controller, state, makeArgs("rest", "alma:store-l:tx000001"), createInnTransactionGuard(256));
    assert.equal(accepted.success, true);
    assert.equal(applications, 0);
    setData(accepted.state);
    assert.equal(applications, 1);
    assert.deepEqual(gameState, { gold: 40, health: 113, inventoryCount: 79 });
  }
  // M — authored Alma/item contracts: one-hour 60g rest, 10% HP, stew 20%, rations non-healing.
  {
    const contentSource = fs.readFileSync(path.join(root, "src/lib/content.ts"), "utf8");
    const almaLine = contentSource.split("\n").find(line => line.includes('id:"fn-alma"'));
    const stewLine = contentSource.split("\n").find(line => line.includes('id: "heartyStew"'));
    const rationsLine = contentSource.split("\n").find(line => line.includes('id: "gateRations"'));
    assert.ok(almaLine, "Alma's authored function must exist");
    assert.match(almaLine, /egy óra alvás.*10%.*60 arany/);
    assert.match(almaLine, /cost:60/);
    assert.match(almaLine, /itemIds:\["heartyStew","gateRations"\]/);
    assert.match(stewLine ?? "", /effects: \{ healPercent: 20 \}/);
    assert.doesNotMatch(rationsLine ?? "", /effects:/);

    const restPreview = getInnRestPreview(100, 125, 100);
    assert.equal(restPreview.price, 60);
    assert.equal(restPreview.restoredHealth, 13, "rest restores ceil(10% of max HP)");
    assert.equal(getInnRestPreview(125, 125, 100).canRest, false, "full HP blocks paid rest");

    const stewPreview = getInnFoodPreview(heartyStew, 125, 50, 100, 79);
    assert.equal(stewPreview.healingAmount, 25, "heartyStew retains its 20% max-HP effect");
    assert.equal(stewPreview.restoredHealth, 25);
    const rationsPreview = getInnFoodPreview(gateRations, 125, 50, 100, 79);
    assert.equal(rationsPreview.healingAmount, 0, "gateRations must not gain a healing effect");

    const stewPurchase = planInnFoodPurchase(
      { gold: 100, health: 50, inventoryCount: 79 },
      heartyStew, ["heartyStew", "gateRations"], 125, 80,
    );
    assert.equal(stewPurchase.success, true);
    assertState(stewPurchase.nextState, { gold: 76, health: 50, inventoryCount: 80 }, "M stew purchase does not consume/heal");

    const rationsPurchase = planInnFoodPurchase(
      { gold: 100, health: 50, inventoryCount: 79 },
      gateRations, ["heartyStew", "gateRations"], 125, 80,
    );
    assert.equal(rationsPurchase.success, true);
    assertState(rationsPurchase.nextState, { gold: 88, health: 50, inventoryCount: 80 }, "M rations purchase does not heal");

    const storeSource = fs.readFileSync(path.join(root, "src/lib/store.ts"), "utf8");
    const innStoreSource = storeSource.slice(storeSource.indexOf("if (isInn) {"), storeSource.indexOf("    let result={success:false,message:\\"Ezt a funkciót"));
    assert.match(innStoreSource, /allowedItemIds: activeFunction\.itemIds \?\? \[\]/);
    assert.match(innStoreSource, /restPrice: activeFunction\.cost \?\? 60/);
    assert.match(innStoreSource, /inventoryLimit: 80/);
    assert.match(innStoreSource, /makeInventoryItem\(transaction\.addedItemId\)/);
    const consumeSource = storeSource.slice(storeSource.indexOf("const consumeItem"), storeSource.indexOf("const rest ="));
    assert.match(consumeSource, /item\.effects\?\.healPercent\?\?0/);
    assert.match(consumeSource, /heal<=0/);
    const uiSource = fs.readFileSync(path.join(root, "src/components/GameClient.tsx"), "utf8");
    assert.match(uiSource, /Időtartam: 1 óra/);
  }

  // N — stale UI callbacks cannot settle a newer submission after cancel/restart.
  {
    const oldId = "alma:ui:oldtx000001";
    const newId = "alma:ui:newtx000002";
    assert.equal(isInnUiSubmissionCurrent(newId, oldId), false, "late callback from cancelled transaction must be ignored");
    assert.equal(isInnUiSubmissionCurrent(newId, newId), true, "active transaction callback may settle the panel");
    assert.equal(isInnUiSubmissionCurrent(null, oldId), false, "callback after cancel must be ignored");
    const uiSource = fs.readFileSync(path.join(root, "src/components/GameClient.tsx"), "utf8");
    assert.match(uiSource, /isInnUiSubmissionCurrent\(innTransactionId\.current, transactionId\)/);
    assert.match(uiSource, /if \(!submission\.success && isInnUiSubmissionCurrent/);
    assert.match(uiSource, /catch \{/);
  }

  // O — player-facing feedback reflects the committed state delta and the selected route.
  {
    const rest = formatAlmaInnPlayerFeedback({
      success: true, message: "rest",
      state: { gold: 40, health: 113, inventoryCount: 79 },
      addedItemId: null,
    }, {
      targetId: "rest", previousGold: 100, previousHealth: 100, price: 0, restPrice: 60,
    });
    assert.equal(rest.success, true);
    assert.match(rest.message, /\+13 HP/);
    assert.match(rest.message, /60 arany/);

    const food = formatAlmaInnPlayerFeedback({
      success: true, message: "purchase",
      state: { gold: 76, health: 100, inventoryCount: 80 },
      addedItemId: "heartyStew",
    }, {
      targetId: "buy:heartyStew", itemName: "Tartalmas ragu",
      previousGold: 100, previousHealth: 100, price: 24,
    });
    assert.equal(food.success, true);
    assert.match(food.message, /Tartalmas ragu/);
    assert.match(food.message, /24 arany/);

    const foodFunds = formatAlmaInnPlayerFeedback({
      success: false, message: "insufficient-gold",
      state: { gold: 10, health: 100, inventoryCount: 79 },
      addedItemId: null,
    }, {
      targetId: "buy:heartyStew", itemName: "Tartalmas ragu",
      previousGold: 10, previousHealth: 100, price: 24,
    });
    assert.match(foodFunds.message, /24 arany/);
    assert.doesNotMatch(foodFunds.message, /pihenés ára/);

    const restFunds = formatAlmaInnPlayerFeedback({
      success: false, message: "insufficient-gold",
      state: { gold: 10, health: 100, inventoryCount: 79 },
      addedItemId: null,
    }, {
      targetId: "rest", previousGold: 10, previousHealth: 100, price: 0, restPrice: 60,
    });
    assert.match(restFunds.message, /60 arany/);

    const fullHp = formatAlmaInnPlayerFeedback({
      success: false, message: "full-health",
      state: { gold: 100, health: 125, inventoryCount: 79 },
      addedItemId: null,
    }, {
      targetId: "rest", previousGold: 100, previousHealth: 125, price: 0, restPrice: 60,
    });
    assert.match(fullHp.message, /Nem történt levonás/);
  }

  // P — terminal lifecycle rejects double cancel/commit and allows a clean next submission.
  {
    const controller = createInnSubmissionController();
    const first = "alma:lifecycle:first0001";
    assert.equal(controller.begin(first), true);
    assert.equal(controller.getStatus(), "pending");
    assert.equal(controller.cancel(first), true);
    assert.equal(controller.cancel(first), false, "a cancelled submission cannot be cancelled twice");
    assert.equal(controller.canCommit(first), false, "a cancelled submission cannot commit");
    assert.equal(controller.commit(first), false, "cancel wins before commit");
    assert.equal(controller.getStatus(), "cancelled");
    controller.reset();
    assert.equal(controller.getStatus(), "idle");
    const second = "alma:lifecycle:second001";
    assert.equal(controller.begin(second), true, "a fresh submission may start after reset");
    assert.equal(controller.commit(second), true);
    assert.equal(controller.commit(second), false, "a committed submission cannot commit twice");
    assert.equal(controller.cancel(second), false, "a committed submission cannot be cancelled");
    assert.equal(controller.getStatus(), "committed");
  }

  // The production Store must use the same feedback formatter tested above.
  {
    const storeSource = fs.readFileSync(path.join(root, "src/lib/store.ts"), "utf8");
    assert.match(storeSource, /formatAlmaInnPlayerFeedback\(transaction/);
    assert.doesNotMatch(storeSource, /transaction\.message === "insufficient-gold" \? "A pihenés ára 60 arany\."/);
  }

  console.log("A — insufficient gold / unchanged balances / same-ID retry: PASS");
  console.log("B — maximum HP / unchanged balances / same-ID retry: PASS");
  console.log("C — fn.itemIds rejection / unchanged balances / same-ID allow-list retry: PASS");
  console.log("D — successful transaction replay / deterministic duplicate / no second mutation: PASS");
  console.log("E — same-ID different payload / deterministic collision / no mutation: PASS");
  console.log("F — invalid target / unchanged balances / same-ID retry: PASS");
  console.log("Executor source order: plan and failed-preflight check precede mutating ID reservation: PASS");
  console.log("Alma transaction reservation-order tests: PASS (7/7)");
  console.log("G — Store-facing begin/commit and duplicate-event guard: PASS");
  console.log("H — pending cancellation: PASS");
  console.log("I — invalid transaction ID rejected at begin: PASS");
  console.log("J — failed Store preflight leaves state unchanged: PASS");
  console.log("K — unknown/non-consumable/full inventory rejection: PASS (3/3)");
  console.log("L — Strict Mode direct-state boundary: PASS");
  console.log("M — one-hour/60g rest, 10% HP, heartyStew 20%, gateRations non-healing: PASS");
  console.log("N — stale callback after cancel/restart cannot reset newer UI submission: PASS");
  console.log("O — player-facing rest/food feedback matches actual costs and outcomes: PASS");
  console.log("P — cancel/commit terminal lifecycle and fresh retry: PASS");
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
