const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const store = fs.readFileSync(path.join(root, "src/lib/store.ts"), "utf8");
const ui = fs.readFileSync(path.join(root, "src/components/GameClient.tsx"), "utf8");
const content = fs.readFileSync(path.join(root, "src/lib/content.ts"), "utf8");
const types = fs.readFileSync(path.join(root, "src/lib/types.ts"), "utf8");

const rumorStart = store.indexOf('        case "rumor": {');
const rumorEnd = store.indexOf('        case "gamble": case "odds":', rumorStart);
assert.notEqual(rumorStart, -1, "Miri rumor handler must exist");
assert.notEqual(rumorEnd, -1, "Miri rumor handler must end before unrelated gamble handlers");
const handler = store.slice(rumorStart, rumorEnd);
const registrationStart = handler.indexOf('if (targetId === "register:black-coin-pattern")');
const registrationEnd = handler.indexOf('if (targetId === "feedback:protect"', registrationStart);
assert.notEqual(registrationStart, -1, "Evidence registration action must exist");
const registration = handler.slice(registrationStart, registrationEnd);
const feedbackStart = handler.indexOf('if (targetId === "feedback:protect"');
const feedbackEnd = handler.indexOf('if (targetId === "network:free-rumor")', feedbackStart);
assert.notEqual(feedbackStart, -1, "Source privacy choice must exist");
const feedback = handler.slice(feedbackStart, feedbackEnd);

assert.match(content, /id:\s*"fn-miri",\s*npcId:\s*"miri".*kind:\s*"rumor"/s, "Miri's existing NPC function must remain wired");
assert.match(handler, /miri-lead:network-introduction/, "First-wave introduction must remain");
assert.match(registration, /blackCoin.*blackCoinLedgerFragment.*blackArchiveIndex/s, "Only existing evidence item IDs may start the lead");
assert.match(registration, /leadId:miri-black-coin-pattern/, "Lead must have a stable ID");
assert.match(registration, /next\.worldMemories\.some/, "Duplicate lead registration must be rejected");
assert.match(registration, /return s;/, "Duplicate registration must be state-neutral");
assert.match(registration, /evidence:player-held/, "Lead must identify player-held evidence");
assert.doesNotMatch(registration, /next\.gold\s*:|next\.inventory\s*:/, "Registering a lead must not invent costs or consume evidence");

assert.match(feedback, /hasRevealedNpcSecret/, "Feedback requires the shared legitimate-source predicate");
assert.match(feedback, /source-feedback/, "Source privacy decision must be idempotent");
assert.match(feedback, /trust: protect \? 1 : -1/, "Miri trust delta must match the authored +1/-1 rule");
assert.match(feedback, /return s;/, "Repeated feedback must not change state again");

assert.match(ui, /miriLeadRegistered/, "UI must reflect registered lead state");
assert.match(ui, /miriLeadQuality = Number\(veraSourceKnown\) \+ Number\(cadorSourceKnown\)/, "Quality must derive from the two matching independent sources");
assert.match(ui, /getAvailableDialogueTopics\(miriNetworkContext, source\.id/, "Source discovery must use existing dialogue availability rules");
assert.match(ui, /hasRevealedNpcSecret\(game, source\.id\)/, "UI quality must require persisted dialogue reveal evidence");
assert.match(ui, /game\.speakNpc\(source\.id/, "Cross-check must use existing NPC dialogue runtime");
assert.match(ui, /NPC_STORIES\[source\.id\]\?\.secret/, "Displayed source facts must come from authored NPC story data");
assert.match(ui, /Rovan: külön őrségi szál, nem megerősítő forrás/, "Rovan must not be misrepresented as confirming the coin lead");
assert.match(ui, /Ellentmondó forrás: a jelenlegi mentésben nincs ilyen rögzítve/, "No unsupported contradictory source may be invented");
assert.match(ui, /feedback:protect/);
assert.match(ui, /feedback:disclose/);
assert.match(ui, /10\/20\/30 aranyas árak csak javaslatként/, "Unapproved proposed prices must not be charged");
assert.match(ui, /nincs külön forrással megjelölt általános pletyka-adatkészlet/, "Missing rumor data must be stated rather than invented");
assert.doesNotMatch(types, /MiriLead|MiriEvidence|SourceReliabilityState/, "No parallel shared data model may be added");


assert.match(store, /export function hasRevealedNpcSecret/, "The shared source-reveal predicate must exist");
assert.match(store, /export function speakNpcState/, "The actual speakNpc transition must be testable");
assert.match(store, /topic\.kind === "introduction" && alreadySeen/, "Repeated authored intro must suppress relationship rewards using persisted dialogue session uniqueness");
assert.match(store, /const alreadySeen = Boolean\(state\.narrativeState\.runtime\.dialogue\.sessions\[npcId\]/, "Intro idempotency must use the existing saved dialogue session");
assert.match(store, /const topic = topicId \? topics\.find\(candidate => candidate\.id === topicId\) : topics\[0\]/, "A locked or invalid requested topic must fail rather than fall back to a rewarded intro");
assert.match(store, /memory\.tags\.includes\("dialogue"\)[\s\S]*memory\.tags\.includes\("secret"\)/, "A real dialogue secret memory must accompany the seen topic");
assert.ok(content.includes("Egy fekete szegélyű érmét már évekkel korábban látott"), "Vera source must remain authored");
assert.ok(content.includes("Egy régi könyvben már megtalálta ugyanazt a mintát"), "Cador source must remain authored");

console.log("Miri second-wave smoke checks passed: evidence registration, idempotency, 0-2 source quality, existing dialogue cross-checks, Rovan separation, source privacy and no shared schema.");
