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
global.window = {
  localStorage: { getItem: () => null, setItem: () => {} },
  setInterval: () => 1,
  clearInterval: () => {},
};

const { useGameStore } = require("../src/lib/store.ts");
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
function call(game, target) {
  const result = game.useNpcFunction("zora", "fn-zora", target);
  return { result, game: render() };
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

// Existing 500ms guard blocks a rapid double submit and preserves state on retry.
resetClock();
game = createStore();
outcome = call(game, "buy:" + validItem.id);
assert.equal(outcome.result.success, true);
const afterFirst = stateOf(outcome.game);
const duplicate = call(outcome.game, "buy:" + validItem.id);
assert.equal(duplicate.result.success, false, "A rapid duplicate must hit the existing cooldown");
unchanged(afterFirst, duplicate.game, "Rapid duplicate must not mutate state");

// Explicitly document current semantics: after 500ms this client-side guard expires.
// This is NOT idempotency; the same target is processed as a second purchase.
resetClock();
game = createStore();
outcome = call(game, "buy:" + validItem.id);
assert.equal(outcome.result.success, true);
now += 501;
const replay = call(outcome.game, "buy:" + validItem.id);
assert.equal(replay.result.success, true, "The existing 500ms cooldown is not persistent replay protection");

// UI and Store both call the shared marketPrice function with the same six inputs.
const storeSource = fs.readFileSync(path.join(__dirname, "../src/lib/store.ts"), "utf8");
const uiSource = fs.readFileSync(path.join(__dirname, "../src/components/GameClient.tsx"), "utf8");
assert.match(storeSource, /marketPrice\(item\.basePrice,\s*s\.marketDemand\[item\.id\]\s*\?\?\s*0,\s*s\.relationships\[npc\.id\]\s*\?\?\s*0,\s*s\.equipment,\s*npc\.region,\s*item\.id\)/);
assert.match(uiSource, /marketPrice\(item\.basePrice,\s*game\.marketDemand\[item\.id\]\s*\?\?\s*0,\s*game\.relationships\[npc\.id\]\s*\?\?\s*0,\s*game\.equipment,\s*npc\.region,\s*item\.id\)/);

Date.now = realNow;
console.log("Zora runtime smoke: PASS — real useNpcFunction callback, purchase state, rejection neutrality, cooldown and replay semantics.");
console.log("NOTE: >500ms replay succeeds by design of the existing client-side cooldown; this is not server-side idempotency.");
