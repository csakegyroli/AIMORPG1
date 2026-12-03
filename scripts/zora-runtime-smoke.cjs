"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

// Minimal deterministic React-hook host: the production Store hook and its real
// callback execute unchanged; only React's hook scheduler is supplied here.
let slots = [];
let hookIndex = 0;
let effectsRun = new Set();
const ReactRuntime = {
  useState(initial) {
    const index = hookIndex++;
    if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial;
    return [slots[index], value => { slots[index] = typeof value === "function" ? value(slots[index]) : value; }];
  },
  useRef(initial) {
    const index = hookIndex++;
    if (!(index in slots)) slots[index] = { current: initial };
    return slots[index];
  },
  useCallback(callback) { hookIndex++; return callback; },
  useEffect(effect) {
    const index = hookIndex++;
    if (!effectsRun.has(index)) { effectsRun.add(index); effect(); }
  },
};
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === "react") return ReactRuntime;
  return originalLoad.call(this, request, parent, isMain);
};
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};

const fixedNow = Date.UTC(2026, 7, 13, 3, 30, 0); // In-world 07:00; Zora is on duty.
let now = fixedNow;
const realNow = Date.now;
Date.now = () => now;
const localStorageData = new Map();
global.window = {
  localStorage: {
    getItem: key => localStorageData.has(key) ? localStorageData.get(key) : null,
    setItem: (key, value) => localStorageData.set(key, String(value)),
    removeItem: key => localStorageData.delete(key),
    clear: () => localStorageData.clear(),
  },
  crypto: { randomUUID: () => "test-uuid-" + Math.random().toString(36).slice(2) },
  setInterval: () => 1,
  clearInterval: () => {},
};

const { useGameStore } = require("../src/lib/store.ts");
const { createNpcTransactionGuard } = require("../src/lib/npcTransaction.ts");
const { ITEMS, NPC_FUNCTIONS, NPCS } = require("../src/lib/content.ts");
const { marketPrice } = require("../src/lib/rules.ts");
const { isMarketEligible, itemAvailableInRegion } = require("../src/lib/itemSystem.ts");
const fn = NPC_FUNCTIONS.find(value => value.id === "fn-zora" && value.npcId === "zora");
const npc = NPCS.find(value => value.id === "zora");
assert.ok(fn && npc, "Zora and her real Store function must exist");

function render() {
  hookIndex = 0;
  return useGameStore();
}
function createStore(patch = {}) {
  slots = [];
  hookIndex = 0;
  effectsRun = new Set();
  const game = render();
  slots[0] = { ...slots[0], ...patch };
  return render();
}
function stateOf(game) {
  const { consumeItem, rest, takeDamage, useNpcFunction, setName, setAvatar, improveStat, travel,
    startQuest, setMainQuestFollowing, followQuestChapter, trackQuest, resolveQuest, equip, unequip,
    buy, buyListing, sell, interactNpc, acceptSideQuest, declineSideQuest, resolveSideQuest, speakNpc,
    markMessagesSeen, reset, trackSideQuest, ...state } = game;
  return JSON.parse(JSON.stringify(state));
}
let actionSequence = 0;
function currentPayloadPrice(game, target) {
  const itemId = target.startsWith("buy:") ? target.slice(4) : "";
  const item = ITEMS.find(candidate => candidate.id === itemId);
  return item ? marketPrice(item.basePrice, game.marketDemand[item.id] ?? 0, game.relationships.zora ?? 0, game.equipment, npc.region, item.id) : -1;
}
function call(game, target, actionId = `zora-test-action-${++actionSequence}`, expectedPrice = currentPayloadPrice(game, target)) {
  const result = game.useNpcFunction("zora", "fn-zora", target, actionId, expectedPrice);
  return { result, game: render(), actionId, expectedPrice };
}
function unchanged(before, after, label) {
  assert.deepEqual(stateOf(after), before, label);
}
function injectItem(itemId) {
  if (!fn.itemIds.includes(itemId)) fn.itemIds.push(itemId);
}
function resetClock() { now = fixedNow; }

const validItem = ITEMS.find(item => fn.itemIds.includes(item.id) && isMarketEligible(item) && itemAvailableInRegion(item, npc.region));
assert.ok(validItem, "Zora must have at least one marketable item available in her region");
const invalidMarketItem = ITEMS.find(item => !isMarketEligible(item));
const wrongRegionItem = ITEMS.find(item => isMarketEligible(item) && !itemAvailableInRegion(item, npc.region));
assert.ok(invalidMarketItem, "A non-marketable fixture item is required");
assert.ok(wrongRegionItem, "A marketable item from another region is required");

// Success: exact price, gold, instance, demand cap, economic reputation,
// journal, world memory and Dynamic Layer world_flag all come from real Store logic.
resetClock();
let game = createStore({ marketDemand: { [validItem.id]: 38 } });
const before = stateOf(game);
const expectedPrice = marketPrice(validItem.basePrice, 38, game.relationships.zora, game.equipment, npc.region, validItem.id);
let outcome = call(game, "buy:" + validItem.id);
assert.equal(outcome.result.success, true, outcome.result.message);
game = outcome.game;
assert.equal(game.gold, before.gold - expectedPrice, "Gold deduction must equal marketPrice exactly");
const added = game.inventory.filter(item => !before.inventory.some(old => old.instanceId === item.instanceId));
assert.equal(added.length, 1, "Exactly one new inventory instance must be created");
assert.equal(added[0].itemId, validItem.id);
assert.ok(added[0].instanceId);
assert.equal(game.marketDemand[validItem.id], 40, "Demand must rise by four and cap at 40");
assert.equal(game.reputationParts.economic, before.reputationParts.economic + 1);
assert.ok(game.journal.some(entry => entry.title === "Vásárlás Zorától" && entry.text.includes(String(expectedPrice))));
assert.ok(game.worldMemories.some(memory => memory.title === "Vásárlás Zorától" && memory.tags.includes(validItem.id)));
assert.ok(game.narrativeState.dynamic.events.some(event => event.type === "world_flag" && event.tags.includes(validItem.id)));

// Insufficient gold is state-neutral.
resetClock();
game = createStore({ gold: 0 });
let snapshot = stateOf(game);
outcome = call(game, "buy:" + validItem.id);
assert.equal(outcome.result.success, false);
unchanged(snapshot, outcome.game, "Insufficient gold must leave every game-state field unchanged");

// Full inventory is state-neutral.
resetClock();
game = createStore({ inventory: Array.from({ length: 80 }, (_, i) => ({ itemId: validItem.id, instanceId: "fixture-" + i })) });
snapshot = stateOf(game);
outcome = call(game, "buy:" + validItem.id);
assert.equal(outcome.result.success, false);
unchanged(snapshot, outcome.game, "Full inventory must leave every game-state field unchanged");

// Invalid, non-marketable and wrong-region selections must all be rejected neutrally.
for (const [label, selectedId] of [
  ["invalid item", "not-a-real-item"],
  ["non-marketable item", invalidMarketItem.id],
  ["wrong-region item", wrongRegionItem.id],
]) {
  resetClock();
  injectItem(selectedId);
  game = createStore();
  snapshot = stateOf(game);
  outcome = call(game, "buy:" + selectedId);
  assert.equal(outcome.result.success, false, label + " must be rejected");
  unchanged(snapshot, outcome.game, label + " must not mutate state");
}

// NPC unavailable and player in a different region must be rejected neutrally.
resetClock();
game = createStore();
game.npcStates.zora = { status: "traveling", updatedAt: new Date().toISOString() };
slots[0] = { ...slots[0], npcStates: game.npcStates };
game = render();
snapshot = stateOf(game);
outcome = call(game, "buy:" + validItem.id);
assert.equal(outcome.result.success, false, "Zora absent must be rejected");
unchanged(snapshot, outcome.game, "Zora absent must be state-neutral");

resetClock();
game = createStore();
slots[0] = { ...slots[0], currentRegion: "market" };
game = render();
snapshot = stateOf(game);
outcome = call(game, "buy:" + validItem.id);
assert.equal(outcome.result.success, false, "Player outside Zora's region must be rejected");
unchanged(snapshot, outcome.game, "Wrong player region must be state-neutral");

// Receipt journal is versioned and bounded; the Store config uses a 128-receipt cap.
const receiptEnvelope = JSON.parse(localStorageData.get("aimorpg-npc-transaction-receipts-v1"));
assert.equal(receiptEnvelope.version, 1);
assert.ok(Array.isArray(receiptEnvelope.receipts));
assert.ok(receiptEnvelope.receipts.length <= 128);

// The reusable helper enforces its configured receipt cap and persists a versioned envelope.
const boundedReceiptData = new Map();
const boundedStorage = {
  getItem: key => boundedReceiptData.has(key) ? boundedReceiptData.get(key) : null,
  setItem: (key, value) => boundedReceiptData.set(key, String(value)),
};
const boundedGuard = createNpcTransactionGuard(2, boundedStorage);
for (let index = 1; index <= 3; index++) {
  const result = boundedGuard.execute("bounded-action-" + index, "fingerprint-" + index, () => ({success:true,message:"done-" + index}));
  assert.equal(result.status, "executed");
}
const boundedEnvelope = JSON.parse(boundedReceiptData.get("aimorpg-npc-transaction-receipts-v1"));
assert.equal(boundedEnvelope.version, 1);
assert.deepEqual(boundedEnvelope.receipts.map(receipt => receipt.actionId), ["bounded-action-2", "bounded-action-3"]);

// Stable action ID: immediate retry returns the prior success and is state-neutral.
resetClock();
game = createStore();
const replayActionId = "zora-action-replay-0001";
outcome = call(game, "buy:" + validItem.id, replayActionId);
assert.equal(outcome.result.success, true);
const afterFirstPurchase = stateOf(outcome.game);
const replayPrice = outcome.expectedPrice;
const originalReplayMessage = outcome.result.message;
const firstPurchaseGold = outcome.game.gold;
const firstPurchaseCount = outcome.game.inventory.filter(item => item.itemId === validItem.id).length;
const immediateDuplicate = call(outcome.game, "buy:" + validItem.id, replayActionId, replayPrice);
assert.equal(immediateDuplicate.result.success, true, "Duplicate returns the original successful result");
assert.equal(immediateDuplicate.result.message, originalReplayMessage, "Duplicate must return the original transaction result");
unchanged(afterFirstPurchase, immediateDuplicate.game, "Immediate duplicate must not mutate any state");

// The exact same ID and payload remain duplicate after the former 500ms cooldown window.
now += 501;
const delayedDuplicate = call(immediateDuplicate.game, "buy:" + validItem.id, replayActionId, replayPrice);
assert.equal(delayedDuplicate.result.success, true);
unchanged(afterFirstPurchase, delayedDuplicate.game, "Replay after 500ms must not mutate state");
assert.equal(delayedDuplicate.game.gold, firstPurchaseGold);
assert.equal(delayedDuplicate.game.inventory.filter(item => item.itemId === validItem.id).length, firstPurchaseCount);

// Receipt survives a Store remount/reload via versioned localStorage persistence.
localStorageData.set("aimorpg-final-demo-v1-29", JSON.stringify(stateOf(delayedDuplicate.game)));
game = createStore();
snapshot = stateOf(game);
const reloadReplay = call(game, "buy:" + validItem.id, replayActionId, replayPrice);
assert.equal(reloadReplay.result.success, true, "Reload replay must return the saved receipt");
unchanged(snapshot, reloadReplay.game, "Reload replay must not execute a second purchase");
assert.equal(reloadReplay.game.gold, firstPurchaseGold);
localStorageData.delete("aimorpg-final-demo-v1-29");

// Same ID with another item payload is a collision and never executes.
resetClock();
game = createStore();
const collisionActionId = "zora-action-collision-01";
outcome = call(game, "buy:" + validItem.id, collisionActionId);
assert.equal(outcome.result.success, true);
snapshot = stateOf(outcome.game);
const alternateItem = ITEMS.find(item => item.id !== validItem.id && fn.itemIds.includes(item.id) && isMarketEligible(item) && itemAvailableInRegion(item, npc.region));
assert.ok(alternateItem, "A second valid Zora item is required for collision test");
const alternatePrice = marketPrice(alternateItem.basePrice, outcome.game.marketDemand[alternateItem.id] ?? 0, outcome.game.relationships.zora ?? 0, outcome.game.equipment, npc.region, alternateItem.id);
const itemCollision = call(outcome.game, "buy:" + alternateItem.id, collisionActionId, alternatePrice);
assert.equal(itemCollision.result.success, false);
assert.match(itemCollision.result.message, /ütközés/i);
unchanged(snapshot, itemCollision.game, "Different item under the same action ID must be state-neutral");

// Same ID and item but a changed calculated price is also a payload collision.
resetClock();
game = createStore({ marketDemand: { [validItem.id]: 0 } });
const priceCollisionActionId = "zora-action-price-001";
const initialPrice = marketPrice(validItem.basePrice, 0, game.relationships.zora, game.equipment, npc.region, validItem.id);
outcome = call(game, "buy:" + validItem.id, priceCollisionActionId);
assert.equal(outcome.result.success, true);
snapshot = stateOf(outcome.game);
const changedPrice = marketPrice(validItem.basePrice, outcome.game.marketDemand[validItem.id], outcome.game.relationships.zora, outcome.game.equipment, npc.region, validItem.id);
assert.notEqual(changedPrice, initialPrice, "Fixture must produce a changed market price after demand changes");
const priceCollision = call(outcome.game, "buy:" + validItem.id, priceCollisionActionId, changedPrice);
assert.equal(priceCollision.result.success, false);
assert.match(priceCollision.result.message, /ütközés/i);
unchanged(snapshot, priceCollision.game, "Changed price under the same action ID must be state-neutral");

// Failed preflight does not reserve the action ID; the same ID can later buy successfully.
resetClock();
game = createStore({ gold: 0 });
const reusableActionId = "zora-action-preflight-01";
snapshot = stateOf(game);
const preflightFailure = call(game, "buy:" + validItem.id, reusableActionId);
assert.equal(preflightFailure.result.success, false);
unchanged(snapshot, preflightFailure.game, "Failed preflight must not mutate state or reserve the ID");
game = createStore();
const reusedAfterPreflight = call(game, "buy:" + validItem.id, reusableActionId);
assert.equal(reusedAfterPreflight.result.success, true, "Previously rejected preflight ID must be reusable");

// A deliberately new action ID is a new purchase intent and remains possible.
resetClock();
game = createStore();
const firstIntent = call(game, "buy:" + validItem.id, "zora-action-new-intent-01");
assert.equal(firstIntent.result.success, true);
const afterIntentOne = stateOf(firstIntent.game);
const secondIntent = call(firstIntent.game, "buy:" + validItem.id, "zora-action-new-intent-02");
assert.equal(secondIntent.result.success, true, "A new action ID must permit a deliberate second purchase");
assert.equal(secondIntent.game.inventory.filter(item => item.itemId === validItem.id).length,
  firstIntent.game.inventory.filter(item => item.itemId === validItem.id).length + 1);
assert.ok(secondIntent.game.gold < firstIntent.game.gold);
assert.equal(secondIntent.game.marketDemand[validItem.id], Math.min(40, (firstIntent.game.marketDemand[validItem.id] ?? 0) + 4));

// Failed purchase after preflight remains state-neutral and does not create a receipt.
resetClock();
game = createStore({ gold: 0 });
const failedActionId = "zora-action-failed-0001";
snapshot = stateOf(game);
const failedPurchase = call(game, "buy:" + validItem.id, failedActionId);
assert.equal(failedPurchase.result.success, false);
unchanged(snapshot, failedPurchase.game, "Failed purchase must leave state unchanged");
game = createStore();
const retryAfterFailure = call(game, "buy:" + validItem.id, failedActionId);
assert.equal(retryAfterFailure.result.success, true, "Failed operation must not leave a receipt");

// The UI persists one action ID per purchase intent and blocks synchronous duplicate submits.
const uiSourceForReplay = fs.readFileSync(path.join(__dirname, "../src/components/GameClient.tsx"), "utf8");
assert.match(uiSourceForReplay, /ZORA_PENDING_ACTIONS_KEY/);
assert.match(uiSourceForReplay, /getZoraPurchaseAction\(activeShop\.id,Math\.round\(shopPrice\(activeShop\)\)\)/);
assert.match(uiSourceForReplay, /zoraPurchasePendingRef\.current/);
// UI and Store both call the shared marketPrice function with the same six inputs.
const storeSource = fs.readFileSync(path.join(__dirname, "../src/lib/store.ts"), "utf8");
const uiSource = fs.readFileSync(path.join(__dirname, "../src/components/GameClient.tsx"), "utf8");
assert.match(storeSource, /marketPrice\(item\.basePrice,\s*s\.marketDemand\[item\.id\]\s*\?\?\s*0,\s*s\.relationships\[npc\.id\]\s*\?\?\s*0,\s*s\.equipment,\s*npc\.region,\s*item\.id\)/);
assert.match(uiSource, /marketPrice\(item\.basePrice,\s*game\.marketDemand\[item\.id\]\s*\?\?\s*0,\s*game\.relationships\[npc\.id\]\s*\?\?\s*0,\s*game\.equipment,\s*npc\.region,\s*item\.id\)/);

Date.now = realNow;
console.log("Zora runtime smoke: PASS — real useNpcFunction callback, persistent receipts, duplicate/collision, reload replay, preflight neutrality and new intents.");
console.log("NOTE: Receipts are versioned and bounded in client localStorage; this is not server-side authority.");
