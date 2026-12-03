"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      moduleResolution: ts.ModuleResolutionKind.Node10,
    },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};

const root = path.resolve(__dirname, "..");
const { NPCS, NPC_STORIES } = require(path.join(root, "src/lib/content.ts"));
const { createInitialNarrativeState, buildNarrativeContext, getAvailableDialogueTopics, sanitizeNarrativeState } = require(path.join(root, "src/lib/narrative.ts"));
const { createInitialPlayerIdentity, createInitialRelationshipFacets, createInitialNpcRuntime } = require(path.join(root, "src/lib/simulation.ts"));
const { speakNpcState, hasRevealedNpcSecret } = require(path.join(root, "src/lib/store.ts"));

const storeSource = fs.readFileSync(path.join(root, "src/lib/store.ts"), "utf8");
const start = storeSource.indexOf('        case "rumor": {');
const end = storeSource.indexOf('        case "gamble": case "odds":', start);
assert.notEqual(start, -1, "The actual Miri rumor handler must exist");
assert.notEqual(end, -1, "The Miri rumor handler boundary must exist");
const body = storeSource.slice(start, end)
  .replace(/^\s*case "rumor":\s*\{/, "")
  .replace(/\s*\}\s*$/, "")
  .replaceAll("return s;", "return { state: s, result };");

const runner = [
  "let s = initialState;",
  "let next = { ...s };",
  'let result = { success: false, message: "not executed" };',
  "const { stamp, addMemory, itemById, entry, gm, applyFacetDelta, relationshipAggregate, stateForRelationship, hasRevealedNpcSecret } = helpers;",
  'switch (fn.kind) { case "rumor": {',
  body,
  "} }",
  "return { state: next, result };",
].join("\n");
const executeRumor = new Function("initialState", "npcId", "npc", "fn", "targetId", "helpers", runner);

let sequence = 0;
const storeHelpers = {
  stamp: () => "narrative-runtime-test",
  addMemory: (value) => Object.assign({ id: "test-memory-" + (++sequence) }, value),
  itemById: (id) => ({ id, name: ({ blackCoin: "Fekete Érme", blackCoinLedgerFragment: "Fekete Érme könyvtöredék", blackArchiveIndex: "Fekete Archívumjegyzék" })[id] ?? id }),
  entry: (kind, title, text) => ({ kind, title, text }),
  gm: (title, body, tone) => ({ title, body, tone }),
  applyFacetDelta: (facets, delta) => ({ ...facets, ...Object.fromEntries(Object.entries(delta).map(([key, value]) => [key, facets[key] + value])) }),
  relationshipAggregate: (facets) => facets.trust,
  stateForRelationship: (facets) => facets.trust > 0 ? "friendly" : facets.trust < 0 ? "suspicious" : "normal",
  hasRevealedNpcSecret,
};

const npcById = (id) => NPCS.find((npc) => npc.id === id);
const makeState = (inventory = []) => ({
  initialized: true,
  currentRegion: "outskirts",
  identity: createInitialPlayerIdentity(),
  relationshipFacets: createInitialRelationshipFacets(NPCS.map((npc) => npc.id)),
  relationships: Object.fromEntries(NPCS.map((npc) => [npc.id, 0])),
  npcStates: createInitialNpcRuntime(NPCS.map((npc) => npc.id), "test"),
  narrativeState: createInitialNarrativeState(),
  worldMemories: [],
  journal: [],
  gmMessages: [],
  questStatus: {},
  trackedQuestId: null,
  inventory,
  gold: 123,
});
const contextFor = (state, worldHour = 12) => buildNarrativeContext({
  region: state.currentRegion,
  playerIdentity: state.identity,
  relationshipFacets: state.relationshipFacets,
  memories: state.worldMemories,
  npcStates: state.npcStates,
  questStatus: state.questStatus,
  activeQuestId: state.trackedQuestId,
  worldHour,
  eyeSignals: state.gmMessages.slice(0, 6).map((message) => ({ title: message.title, body: message.body, tone: message.tone })),
});
const quality = (state) => Number(hasRevealedNpcSecret(state, "vera")) + Number(hasRevealedNpcSecret(state, "cador"));

function revealThroughActualDialogue(initial, npcId) {
  const npc = npcById(npcId);
  assert.ok(npc, npcId + " NPC definition must exist");
  assert.ok(NPC_STORIES[npcId] && NPC_STORIES[npcId].secret, npcId + " authored secret story must exist");
  assert.equal(npc.region, "outskirts");
  let state = initial;
  const secretId = npcId + ":secret";
  const introId = npcId + ":intro";
  // Seed the already-earned relationship immediately below the authored
  // secret gate; the real intro interaction supplies the final +1/+1/+1.
  state = {
    ...state,
    relationshipFacets: { ...state.relationshipFacets, [npcId]: { ...state.relationshipFacets[npcId], trust: 69, affection: 54 } },
  };
  const initialTopics = getAvailableDialogueTopics(contextFor(state, 12), npcId, 1000);
  assert.ok(initialTopics.some((topic) => topic.id === introId), npcId + " intro should be available at the real NPC location/time");
  assert.ok(!initialTopics.some((topic) => topic.id === secretId), npcId + " secret must be locked initially");

  const firstIntro = speakNpcState(state, npcId, introId, 2000, 12);
  assert.equal(firstIntro.result.success, true);
  state = firstIntro.state;
  assert.equal(state.relationshipFacets[npcId].trust, 70);
  assert.equal(state.relationshipFacets[npcId].affection, 55);
  assert.ok(getAvailableDialogueTopics(contextFor(state, 12), npcId, 3000).some((topic) => topic.id === secretId), npcId + " secret should become available at the authored threshold");

  const repeatIntro = speakNpcState(state, npcId, introId, 4000, 12);
  assert.equal(repeatIntro.result.success, true);
  assert.equal(repeatIntro.state.relationshipFacets[npcId].trust, 70, "repeated intro must not award trust");
  assert.equal(repeatIntro.state.relationshipFacets[npcId].respect, state.relationshipFacets[npcId].respect, "repeated intro must not award respect");
  assert.equal(repeatIntro.state.relationshipFacets[npcId].affection, 55, "repeated intro must not award affection");
  state = repeatIntro.state;

  const reloaded = { ...JSON.parse(JSON.stringify(state)), narrativeState: sanitizeNarrativeState(JSON.parse(JSON.stringify(state.narrativeState))) };
  const afterReload = speakNpcState(reloaded, npcId, introId, 5000, 12);
  assert.equal(afterReload.state.relationshipFacets[npcId].trust, 70, "reload must preserve intro idempotency");
  assert.equal(afterReload.state.relationshipFacets[npcId].respect, state.relationshipFacets[npcId].respect);
  assert.equal(afterReload.state.relationshipFacets[npcId].affection, 55);
  state = afterReload.state;

  const secret = speakNpcState(state, npcId, secretId, 83000, 12);
  assert.equal(secret.result.success, true);
  state = secret.state;
  assert.ok(state.narrativeState.runtime.dialogue.sessions[npcId].topicsSeen.includes(secretId));
  assert.ok(state.worldMemories.some((memory) => memory.npcId === npcId && memory.kind === "npc" && memory.tags.includes("dialogue") && memory.tags.includes("secret")));
  assert.equal(hasRevealedNpcSecret(state, npcId), true);
  assert.ok(state.journal.length > 0);
  assert.ok(state.gmMessages.length > 0);
  return state;
}

const fn = { id: "fn-miri", kind: "rumor", title: "Információs hálózat", description: "Authored Miri function" };
const miriNpc = { region: "outskirts", district: "redStreets" };
const run = (state, targetId) => executeRumor(state, "miri", miriNpc, fn, targetId, storeHelpers);
const leadMemory = () => ({ id: "existing-lead", npcId: "miri", tags: ["miri-lead:black-coin-pattern", "leadId:miri-black-coin-pattern"] });
const evidenceIds = ["blackCoin", "blackCoinLedgerFragment", "blackArchiveIndex"];

for (const itemId of evidenceIds) {
  const initial = makeState([{ itemId, instanceId: "owned-" + itemId }]);
  const outcome = run(initial, "register:black-coin-pattern");
  assert.equal(outcome.result.success, true, itemId + " must be accepted when owned");
  assert.equal(outcome.state.worldMemories.length, 1);
  assert.ok(outcome.state.worldMemories[0].tags.includes("leadId:miri-black-coin-pattern"));
  assert.ok(outcome.state.worldMemories[0].tags.includes("evidence:player-held"));
  assert.deepEqual(outcome.state.inventory, initial.inventory);
  assert.equal(outcome.state.gold, initial.gold);
}
for (const inventory of [[], [{ itemId: "not-a-real-evidence-id", instanceId: "fake" }]]) {
  const outcome = run(makeState(inventory), "register:black-coin-pattern");
  assert.equal(outcome.result.success, false);
  assert.equal(outcome.state.worldMemories.length, 0);
}
{
  const first = run(makeState([{ itemId: "blackCoin", instanceId: "owned-1" }]), "register:black-coin-pattern");
  const second = run(first.state, "register:black-coin-pattern");
  assert.equal(second.result.success, true);
  assert.deepEqual(second.state, first.state);
}

// Traverse actual authored schedule/presence restrictions.
for (const [npcId, absentHour] of [["vera", 20], ["cador", 17]]) {
  const initial = makeState();
  assert.equal(getAvailableDialogueTopics(contextFor(initial, absentHour), npcId, 1000).length, 0, npcId + " must not offer topics outside authored hours");
  const missing = { ...initial, npcStates: { ...initial.npcStates, [npcId]: { status: "missing", updatedAt: "test" } } };
  assert.equal(getAvailableDialogueTopics(contextFor(missing, 12), npcId, 1000).length, 0, npcId + " missing status must suppress dialogue");
  const traveling = { ...initial, npcStates: { ...initial.npcStates, [npcId]: { status: "traveling", updatedAt: "test" } } };
  assert.equal(getAvailableDialogueTopics(contextFor(traveling, 12), npcId, 1000).length, 0, npcId + " traveling status must suppress dialogue");
}

// A seen flag alone or a dialogue memory alone is insufficient provenance.
{
  const flagOnly = makeState();
  flagOnly.narrativeState.runtime.dialogue.sessions.vera = { npcId: "vera", lastAt: 1, topicsSeen: ["vera:secret"], turns: 1 };
  assert.equal(hasRevealedNpcSecret(flagOnly, "vera"), false);
  const memoryOnly = makeState();
  memoryOnly.worldMemories.push({ id: "fake", npcId: "vera", kind: "npc", tags: ["dialogue", "secret"] });
  assert.equal(hasRevealedNpcSecret(memoryOnly, "vera"), false);
}

// One-time intro reward, including reload persistence and interrupted attempts.
{
  const initial = makeState();
  const failed = speakNpcState(initial, "vera", "vera:intro", 1000, 20);
  assert.equal(failed.result.success, false);
  assert.deepEqual(failed.state, initial, "unavailable/aborted dialogue must not persist a reward or seen flag");
  const invalidTopic = speakNpcState(initial, "vera", "vera:secret", 1500, 12);
  assert.equal(invalidTopic.result.success, false);
  assert.deepEqual(invalidTopic.state, initial, "a locked/invalid requested topic must not fall back to intro and grant a reward");

  const first = speakNpcState(initial, "vera", "vera:intro", 2000, 12);
  assert.equal(first.result.success, true);
  for (const facet of ["trust", "respect", "affection"]) assert.equal(first.state.relationshipFacets.vera[facet], 1);
  const repeated = speakNpcState(first.state, "vera", "vera:intro", 3000, 12);
  for (const facet of ["trust", "respect", "affection"]) assert.equal(repeated.state.relationshipFacets.vera[facet], 1, "same intro must not repeat " + facet);
  const reloaded = { ...JSON.parse(JSON.stringify(repeated.state)), narrativeState: sanitizeNarrativeState(JSON.parse(JSON.stringify(repeated.state.narrativeState))) };
  const afterReload = speakNpcState(reloaded, "vera", "vera:intro", 4000, 12);
  for (const facet of ["trust", "respect", "affection"]) assert.equal(afterReload.state.relationshipFacets.vera[facet], 1, "reload must preserve one-time " + facet);
}

// Real 0 -> 1 -> 2 quality progression from actual store speakNpc path.
{
  let state = makeState([{ itemId: "blackCoin", instanceId: "owned-1" }]);
  assert.equal(quality(state), 0);
  state = revealThroughActualDialogue(state, "vera");
  assert.equal(quality(state), 1);
  const cadorState = revealThroughActualDialogue(state, "cador");
  state = cadorState;
  assert.equal(quality(state), 2);
}

{
  const sourceState = revealThroughActualDialogue(makeState(), "vera");
  const noLead = run(sourceState, "feedback:protect");
  assert.equal(noLead.result.success, false);
  const noSource = makeState();
  noSource.worldMemories = [leadMemory()];
  const denied = run(noSource, "feedback:protect");
  assert.equal(denied.result.success, false);
}

{
  const sourceState = revealThroughActualDialogue(makeState(), "vera");
  const initial = { ...sourceState, worldMemories: [leadMemory(), ...sourceState.worldMemories] };
  const first = run(initial, "feedback:protect");
  assert.equal(first.result.success, true);
  assert.equal(first.state.relationshipFacets.miri.trust, 1);
  assert.equal(first.state.relationships.miri, 1);
  assert.ok(first.state.worldMemories.some((memory) => memory.tags.includes("source-protected")));
  assert.ok(first.state.journal.some((entry) => entry.title === "Miri forrásvédelmi döntése"));
  assert.ok(first.state.gmMessages.some((message) => message.title === "A Szem feljegyezte"));
  assert.deepEqual(run(first.state, "feedback:protect").state, first.state);
}

{
  const sourceState = revealThroughActualDialogue(makeState(), "cador");
  const initial = { ...sourceState, worldMemories: [leadMemory(), ...sourceState.worldMemories] };
  const first = run(initial, "feedback:disclose");
  assert.equal(first.result.success, true);
  assert.equal(first.state.relationshipFacets.miri.trust, -1);
  assert.equal(first.state.relationships.miri, -1);
  assert.ok(first.state.worldMemories.some((memory) => memory.tags.includes("source-disclosed")));
  assert.ok(first.state.journal.some((entry) => entry.title === "Miri forrásának felfedése"));
  assert.ok(first.state.gmMessages.some((message) => message.title === "A Szem feljegyezte"));
  assert.deepEqual(run(first.state, "feedback:disclose").state, first.state);
}

{
  const rovanState = revealThroughActualDialogue(makeState(), "rovan");
  assert.equal(quality(rovanState), 0);
}
assert.match(NPC_STORIES.vera.secret, /fekete szegélyű érmét/);
assert.match(NPC_STORIES.cador.secret, /régi könyvben/);
assert.match(NPC_STORIES.rovan.secret, /bizonyítékláda/);

console.log("Miri narrative/runtime PASS: real dialogue thresholds, presence/schedule gates, speakNpc persistence, legitimate source provenance, 0/1/2 quality, evidence ownership, feedback consequences and Rovan separation.");
