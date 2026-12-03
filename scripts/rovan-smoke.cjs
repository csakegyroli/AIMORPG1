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

console.log("Rovan smoke tests passed.");
