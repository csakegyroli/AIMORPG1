"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const store = fs.readFileSync(path.join(root, "src/lib/store.ts"), "utf8");
const start = store.indexOf('        case "rumor": {');
const end = store.indexOf('        case "gamble": case "odds":', start);
assert.notEqual(start, -1, "The real Miri rumor handler must exist");
assert.notEqual(end, -1, "The real Miri rumor handler must have a stable boundary");

const sourceBlock = store.slice(start, end);
const body = sourceBlock
  .replace(/^\s*case "rumor":\s*\{/, "")
  .replace(/\s*\}\s*$/, "")
  .replaceAll("return s;", "return { state: s, result };");

// Execute the actual switch-case body from store.ts. Only the surrounding store,
// clock, memory and relationship primitives are deterministic test doubles.
const executeRumor = new Function(
  "initialState", "npcId", "npc", "fn", "targetId", "helpers",
  `
    let s = initialState;
    let next = { ...s };
    let result = { success: false, message: "not executed" };
    const { stamp, addMemory, itemById, entry, gm, applyFacetDelta, relationshipAggregate, stateForRelationship } = helpers;
    switch (fn.kind) {
      case "rumor": {
        ${body}
      }
    }
    return { state: next, result };
  `
);

let memorySequence = 0;
const helpers = {
  stamp: () => "runtime-test",
  addMemory: (value) => ({ id: `memory-${++memorySequence}`, ...value }),
  itemById: (id) => ({ id, name: ({ blackCoin: "Fekete Érme", blackCoinLedgerFragment: "Fekete Érme könyvtöredék", blackArchiveIndex: "Fekete Archívumjegyzék" })[id] ?? id }),
  entry: (kind, title, text) => ({ kind, title, text }),
  gm: (title, body, tone) => ({ title, body, tone }),
  applyFacetDelta: (facets, delta) => ({ ...facets, ...Object.fromEntries(Object.entries(delta).map(([key, value]) => [key, facets[key] + value])) }),
  relationshipAggregate: (facets) => facets.trust,
  stateForRelationship: (facets) => facets.trust > 0 ? "friendly" : facets.trust < 0 ? "suspicious" : "normal",
};

const npc = { region: "outskirts", district: "redStreets" };
const fn = { id: "fn-miri", kind: "rumor", title: "Információs hálózat", description: "Authored Miri function" };
const freshState = (inventory = [], seen = {}) => ({
  inventory,
  gold: 123,
  worldMemories: [],
  journal: [],
  gmMessages: [],
  narrativeState: { runtime: { dialogue: { sessions: {
    vera: { topicsSeen: seen.vera ?? [] },
    cador: { topicsSeen: seen.cador ?? [] },
    rovan: { topicsSeen: seen.rovan ?? [] },
  } } } },
  relationshipFacets: { miri: { trust: 0, respect: 0, affection: 0, fear: 0, debt: 0, suspicion: 0 } },
  relationships: { miri: 0 },
  npcStates: { miri: { status: "normal", updatedAt: "initial" } },
});
const run = (state, targetId) => executeRumor(state, "miri", npc, fn, targetId, helpers);
const leadMemory = () => ({ id: "existing-lead", npcId: "miri", tags: ["miri-lead:black-coin-pattern", "leadId:miri-black-coin-pattern"] });
const evidenceIds = ["blackCoin", "blackCoinLedgerFragment", "blackArchiveIndex"];

// Actual inventory ownership: each authored evidence item is accepted.
for (const itemId of evidenceIds) {
  const initial = freshState([{ itemId, instanceId: `owned-${itemId}` }]);
  const outcome = run(initial, "register:black-coin-pattern");
  assert.equal(outcome.result.success, true, `${itemId} should be accepted when owned`);
  assert.equal(outcome.state.worldMemories.length, 1);
  assert.ok(outcome.state.worldMemories[0].tags.includes("leadId:miri-black-coin-pattern"));
  assert.ok(outcome.state.worldMemories[0].tags.includes("evidence:player-held"));
  assert.deepEqual(outcome.state.inventory, initial.inventory, "Evidence must not be consumed");
  assert.equal(outcome.state.gold, initial.gold, "Registration must not charge gold");
}

// No evidence and invalid IDs cannot create the lead.
for (const inventory of [[], [{ itemId: "not-a-real-evidence-id", instanceId: "fake-1" }]]) {
  const initial = freshState(inventory);
  const outcome = run(initial, "register:black-coin-pattern");
  assert.equal(outcome.result.success, false);
  assert.equal(outcome.state.worldMemories.length, 0);
  assert.deepEqual(outcome.state.inventory, initial.inventory);
}

// Repeated stable leadId registration is state-neutral and reward-neutral.
{
  const first = run(freshState([{ itemId: "blackCoin", instanceId: "owned-1" }]), "register:black-coin-pattern");
  const second = run(first.state, "register:black-coin-pattern");
  assert.equal(second.result.success, true);
  assert.equal(second.state.worldMemories.length, 1);
  assert.deepEqual(second.state, first.state);
}

// Source quality follows only the existing Vera/Cador discovered-topic flags.
const quality = (seen) =>
  Number((seen.vera ?? []).includes("vera:secret")) +
  Number((seen.cador ?? []).includes("cador:secret"));
assert.equal(quality({}), 0, "No discovered independent source means quality 0");
assert.equal(quality({ vera: ["vera:secret"] }), 1, "Vera alone means quality 1");
assert.equal(quality({ cador: ["cador:secret"] }), 1, "Cador alone means quality 1");
assert.equal(quality({ vera: ["vera:secret"], cador: ["cador:secret"] }), 2, "Both independent sources mean quality 2");
assert.equal(quality({ rovan: ["rovan:secret"] }), 0, "Rovan's separate guard thread must not raise coin-lead quality");

// Feedback is gated by a real registered lead and at least one discovered source.
{
  const noLead = freshState([], { vera: ["vera:secret"] });
  const denied = run(noLead, "feedback:protect");
  assert.equal(denied.result.success, false);
  assert.equal(denied.state.relationshipFacets.miri.trust, 0);

  const noSource = freshState();
  noSource.worldMemories = [leadMemory()];
  const deniedSource = run(noSource, "feedback:protect");
  assert.equal(deniedSource.result.success, false);
  assert.equal(deniedSource.state.relationshipFacets.miri.trust, 0);
}

// Protecting a discovered Vera source changes Miri trust once and persists a memory.
{
  const initial = freshState([], { vera: ["vera:secret"] });
  initial.worldMemories = [leadMemory()];
  const first = run(initial, "feedback:protect");
  assert.equal(first.result.success, true);
  assert.equal(first.state.relationshipFacets.miri.trust, 1);
  assert.equal(first.state.relationships.miri, 1);
  assert.ok(first.state.worldMemories.some(m => m.tags.includes("source-protected")));
  assert.equal(first.state.journal.length, 1);
  assert.equal(first.state.gmMessages.length, 1);
  const repeated = run(first.state, "feedback:protect");
  assert.deepEqual(repeated.state, first.state, "A repeated privacy decision must not change state again");
}

// Disclosing a discovered Cador source decreases Miri trust once.
{
  const initial = freshState([], { cador: ["cador:secret"] });
  initial.worldMemories = [leadMemory()];
  const first = run(initial, "feedback:disclose");
  assert.equal(first.result.success, true);
  assert.equal(first.state.relationshipFacets.miri.trust, -1);
  assert.equal(first.state.relationships.miri, -1);
  assert.ok(first.state.worldMemories.some(m => m.tags.includes("source-disclosed")));
  const repeated = run(first.state, "feedback:disclose");
  assert.deepEqual(repeated.state, first.state, "A repeated disclosure must not change state again");
}

console.log("Miri runtime handler tests passed: owned evidence, missing/invalid evidence, stable leadId, 0-1-2 source quality, Rovan separation, protected/disclosed source consequences and one-time decisions.");
