const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const vm = require("node:vm");

const helperPath = path.join(__dirname, "..", "src", "lib", "rovanInvestigation.ts");
const helperSource = fs.readFileSync(helperPath, "utf8");
const compiled = ts.transpileModule(helperSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const loaded = { exports: {} };
vm.runInNewContext(compiled, { exports: loaded.exports, require, module: loaded });
const { resolveRovanInvestigationAction, ROVAN_CASE_FLAG_KEYS } = loaded.exports;

const empty = {};
const opened = resolveRovanInvestigationAction(empty, "open");
assert.equal(opened.success, true);
assert.equal(opened.flags[ROVAN_CASE_FLAG_KEYS.status], "open");
assert.equal(resolveRovanInvestigationAction(opened.flags, "open").code, "already_open");

const beforeOpen = resolveRovanInvestigationAction(empty, "approach:formal_documents");
assert.equal(beforeOpen.success, false);
assert.equal(beforeOpen.code, "case_not_open");

const selected = resolveRovanInvestigationAction(opened.flags, "approach:formal_documents");
assert.equal(selected.success, true);
assert.equal(selected.flags[ROVAN_CASE_FLAG_KEYS.approach], "formal_documents");
assert.equal(resolveRovanInvestigationAction(selected.flags, "approach:formal_documents").code, "duplicate_approach");

const switched = resolveRovanInvestigationAction(selected.flags, "approach:independent_statements");
assert.equal(switched.success, true);
assert.equal(switched.flags[ROVAN_CASE_FLAG_KEYS.approach], "independent_statements");

assert.equal(resolveRovanInvestigationAction(opened.flags, "approach:unknown").code, "invalid_approach");
assert.equal(resolveRovanInvestigationAction(opened.flags, "unknown").code, "invalid_action");
assert.equal(resolveRovanInvestigationAction(opened.flags, "report").code, "evidence_contract_unavailable");
assert.equal(resolveRovanInvestigationAction({ [ROVAN_CASE_FLAG_KEYS.status]: "closed" }, "open").code, "already_closed");



const { getRovanInvestigationView } = loaded.exports;
const unopenedView = getRovanInvestigationView({});
assert.equal(unopenedView.caseState, "not_open");
assert.equal(unopenedView.canSubmitReport, false);
const routeRequiredView = getRovanInvestigationView(opened.flags);
assert.equal(routeRequiredView.caseState, "route_required");
const formalView = getRovanInvestigationView(selected.flags);
assert.equal(formalView.caseState, "awaiting_sources");
assert.equal(formalView.requirements.length, 1);
assert.equal(formalView.requirements[0].id, "authenticated_document");

const witnessView = getRovanInvestigationView(switched.flags);
assert.equal(witnessView.requirements.length, 2);
assert.notEqual(witnessView.requirements[0].id, witnessView.requirements[1].id);
const shipmentFlags = { ...opened.flags, [ROVAN_CASE_FLAG_KEYS.approach]: "shipment_records" };
const shipmentView = getRovanInvestigationView(shipmentFlags);
assert.equal(shipmentView.requirements.length, 3);
assert.equal(shipmentView.requirements[0].source, "Kanonikus Shipment aggregate");
assert.equal(shipmentView.canSubmitReport, false);
assert.equal(formalView.evidenceReferenceState, "missing");
assert.equal(formalView.requirements[0].state, "missing");
assert.equal(formalView.requirements[0].referenceId, null);
assert.equal(witnessView.requirements.every((requirement) => requirement.state === "missing"), true);
assert.equal(witnessView.requirements.every((requirement) => requirement.referenceId === null), true);
assert.equal(shipmentView.requirements.every((requirement) => requirement.state === "missing"), true);
assert.equal(shipmentView.requirements.every((requirement) => requirement.referenceId === null), true);


const closedView = getRovanInvestigationView({ [ROVAN_CASE_FLAG_KEYS.status]: "closed", [ROVAN_CASE_FLAG_KEYS.approach]: "formal_documents" });
assert.equal(closedView.caseState, "closed");
assert.equal(closedView.canSubmitReport, false);
const invalidStoredRoute = getRovanInvestigationView({ [ROVAN_CASE_FLAG_KEYS.status]: "open", [ROVAN_CASE_FLAG_KEYS.approach]: "unapproved_route" });
assert.equal(invalidStoredRoute.caseState, "route_required");
assert.equal(invalidStoredRoute.requirements.length, 0);

const storeSource = fs.readFileSync(path.join(__dirname, "..", "src", "lib", "store.ts"), "utf8");
const uiSource = fs.readFileSync(path.join(__dirname, "..", "src", "components", "GameClient.tsx"), "utf8");
assert.match(storeSource, /npcId==="rovan" && fn\.id==="fn-rovan"/);
assert.match(storeSource, /activateSideQuest\(narrativeState,ROVAN_CASE_RUNTIME_ID/);
assert.match(storeSource, /recordDynamicEvent\(narrativeState/);
assert.match(uiSource, /rovan:approach:/);
assert.match(uiSource, /A bizonyítéki vizsgálat még nincs bekötve/);
assert.match(uiSource, /rovan-investigation-result/);
assert.match(uiSource, /Hiányzó forrás/);
assert.match(uiSource, /Forrás elérhető, de nem ellenőrzött/);
assert.match(uiSource, /A szükséges forrásrekordok hiányoznak/);
assert.match(uiSource, /Van forrásrekord, de a hitelesség vagy eredet nincs ellenőrizve/);
assert.match(uiSource, /Hitelesített bizonyítékot a felület csak ellenőrzött forráshivatkozás alapján jelez/);

// Missing or absent references must never be represented as verified.
for (const approach of ["formal_documents", "independent_statements", "shipment_records"]) {
  const route = resolveRovanInvestigationAction(opened.flags, `approach:${approach}`);
  assert.equal(route.success, true, `Route selection should remain available: ${approach}`);
  const view = getRovanInvestigationView(route.flags);
  assert.equal(view.caseState, "awaiting_sources");
  assert.equal(view.canSubmitReport, false);
  assert.ok(view.requirements.length > 0);
  for (const requirement of view.requirements) {
    if (requirement.referenceId == null) {
      assert.notEqual(requirement.state, "verified", `Absent reference cannot be verified: ${approach}/${requirement.id}`);
      assert.equal(requirement.state, "missing");
    }
  }

  // No route may resolve while its required source references are missing.
  const report = resolveRovanInvestigationAction(route.flags, "report");
  assert.equal(report.success, false);
  assert.equal(report.code, "evidence_contract_unavailable");
  assert.deepEqual(report.flags, route.flags);
  assert.equal(report.flags[ROVAN_CASE_FLAG_KEYS.status], "open");
  assert.equal(report.flags[ROVAN_CASE_FLAG_KEYS.approach], approach);
}

// The Rovan case handler records progress only; it must not settle XP, currency,
// inventory or reward-roll state. This is intentionally a scoped source guard.
const rovanHandlerStart = storeSource.indexOf('if(npcId==="rovan" && fn.id==="fn-rovan"){');
const rovanHandlerEnd = storeSource.indexOf("      switch(fn.kind)", rovanHandlerStart);
assert.ok(rovanHandlerStart >= 0 && rovanHandlerEnd > rovanHandlerStart, "Rovan store handler must remain identifiable.");
const rovanHandler = storeSource.slice(rovanHandlerStart, rovanHandlerEnd);
assert.doesNotMatch(rovanHandler, /\\b(applyXpGain|rollReward|gold\\s*:|xp\\s*:|diamonds\\s*:|inventory\\s*:|rewardPity|rewardRolls)\\b/,
  "Rovan investigation handler must not grant or settle rewards.");

console.log("Rovan smoke tests passed.");
