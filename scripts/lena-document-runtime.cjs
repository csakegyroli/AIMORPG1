const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const contentSource = fs.readFileSync(path.join(root, "src/lib/content.ts"), "utf8");
const itemLines = contentSource.split("\n").filter(line => /id: "(streetMap|watchSeal|matchLedger|sealedLedger|guildPermit|blackCoinLedgerFragment|promissoryNote|patronInvitation|debtMarker|courtInvitation|royalArchiveCopy|navigatorChart|royalTransitPass)"/.test(line));
assert.equal(itemLines.length, 13, "Registry must use the existing authored document/item sources.");
const registrySource = fs.readFileSync(path.join(root, "src/lib/documentRegistry.ts"), "utf8");
const compiled = ts.transpileModule(registrySource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const item = (id, origin) => ({ id, name: id, origin });
const sources = [
 {documentId:"fixture-valid",itemId:"royalArchiveCopy",issuer:"Archive Office",sourceReference:"fixture-source",issueData:null,sealIdentifier:null,rovanCaseEligible:true},
 {documentId:"fixture-no-issuer",itemId:"watchSeal",issuer:null,sourceReference:"fixture-source",issueData:null,sealIdentifier:null,rovanCaseEligible:false},
 {documentId:"fixture-no-source",itemId:"watchSeal",issuer:"Watch Office",sourceReference:null,issueData:null,sealIdentifier:null,rovanCaseEligible:false},
 {documentId:"fixture-sealed",itemId:"blackCoinLedgerFragment",issuer:"Ledger Office",sourceReference:"fixture-source",issueData:null,sealIdentifier:"black border mark",rovanCaseEligible:false},
];
const sandbox = { exports:{}, require:(name)=> name==="./content" ? { ITEMS:[item("royalArchiveCopy","Archive Hall"),item("watchSeal","Watch District"),item("blackCoinLedgerFragment","Hidden Warehouse")], LENA_DOCUMENT_SOURCES:sources } : {} , Date };
vm.runInNewContext(compiled, sandbox);
const registry = sandbox.exports;
const valid = registry.evaluateDocumentAuthenticity({documentId:"fixture-valid",observedIssuer:"Archive Office",observedOrigin:"Archive Hall"}, {sources});
assert.equal(valid.status,"verified");
const wrongIssuer = registry.evaluateDocumentAuthenticity({documentId:"fixture-valid",observedIssuer:"Forged Office",observedOrigin:"Archive Hall"}, {sources});
assert.equal(wrongIssuer.status,"rejected");
const wrongSeal = registry.evaluateDocumentAuthenticity({documentId:"fixture-sealed",observedIssuer:"Ledger Office",observedOrigin:"Hidden Warehouse",observedSeal:"wrong"}, {sources});
assert.equal(wrongSeal.status,"rejected");
const missingIssuer = registry.evaluateDocumentAuthenticity({documentId:"fixture-no-issuer",observedIssuer:"anything",observedOrigin:"Watch District"}, {sources});
assert.equal(missingIssuer.status,"inconclusive");
const missingSource = registry.evaluateDocumentAuthenticity({documentId:"fixture-no-source",observedIssuer:"Watch Office",observedOrigin:"Watch District"}, {sources});
assert.equal(missingSource.status,"inconclusive");
const normalized = registry.normalizeDocumentRegistryState({verifications:{ "fixture-valid":valid, "unknown":valid }});
assert.equal(Object.keys(normalized.verifications).length,1,"Known registry verification state must survive reload normalization.");
const ui = fs.readFileSync(path.join(root,"src/components/LenaDocumentRegistry.tsx"),"utf8");
assert.match(ui,/documentId/); assert.match(ui,/Összehasonlítás Lenával/); assert.match(ui,/Custody/);
const store = fs.readFileSync(path.join(root,"src/lib/store.ts"),"utf8");
assert.match(store,/normalizeDocumentRegistryState\(parsed\.documentRegistryState\)/);
assert.match(store,/evaluateDocumentAuthenticity/);
const inventory = [{instanceId:"inventory-instance-1",itemId:"royalArchiveCopy"}];
const shipments = {shipments:{"shipment-fixture":{id:"shipment-fixture",createdAt:1,manifestLines:[{id:"line-fixture",itemId:"watchSeal"}],custodyEvents:[{id:"event-fixture",lineId:"line-fixture",toHolder:"gate-city-warehouse"}]}}};
const views = registry.getDocumentRegistryView({verifications:{}},inventory,shipments);
assert.equal(views.find(v=>v.documentId==="fixture-valid").custody.referenceId,"inventory-instance-1");
const shipmentView = views.find(v=>v.documentId==="fixture-no-issuer");
assert.equal(shipmentView.custody.referenceId,"shipment-fixture");
assert.equal(shipmentView.custodyChain[0].manifestLineId,"line-fixture");
assert.equal(shipmentView.custodyChain[0].custodyEventId,"event-fixture");
const noCustodyViews = registry.getDocumentRegistryView({verifications:{}},[],{shipments:{}});
assert.equal(noCustodyViews.find(v=>v.documentId==="fixture-valid").custody,null,"Missing custody must remain absent.");
assert.equal(noCustodyViews.find(v=>v.documentId==="fixture-valid").custodyChain.length,0);
const handoffState = {verifications:{"fixture-valid":valid}};
assert.equal(registry.getVerifiedRovanDocumentReferences(handoffState,inventory,shipments).length,1,"Only verified, explicitly case-eligible sources with custody may cross the Rovan boundary.");

console.log("Lena document runtime tests passed (synthetic fixtures exercise verification logic; live Canon sources remain unverified where issuer data is absent).");
