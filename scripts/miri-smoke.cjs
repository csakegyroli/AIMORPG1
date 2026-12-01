const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const store = fs.readFileSync(path.join(root, "src/lib/store.ts"), "utf8");
const ui = fs.readFileSync(path.join(root, "src/components/GameClient.tsx"), "utf8");
const content = fs.readFileSync(path.join(root, "src/lib/content.ts"), "utf8");

const rumorStart = store.indexOf('        case "rumor": {');
const rumorEnd = store.indexOf('        case "gamble": case "odds":', rumorStart);
assert.notEqual(rumorStart, -1, "Miri rumor handler must exist");
assert.notEqual(rumorEnd, -1, "Miri rumor handler must end before unrelated gamble handlers");
const handler = store.slice(rumorStart, rumorEnd);

assert.match(content, /id:\s*"fn-miri",\s*npcId:\s*"miri".*kind:\s*"rumor"/s, "Miri's existing NPC function must remain wired");
assert.match(handler, /miri-lead:network-introduction/, "Miri introduction must have a stable lead key");
assert.match(handler, /alreadyKnown/, "Repeated requests must be detected");
assert.match(handler, /worldMemories\.some/, "Existing world memories must provide persistence");
assert.match(handler, /Miri bemutatta/, "First-time interaction must return player-facing feedback");
assert.match(handler, /új jutalom nem jár érte/, "Repeated interaction must not award again");
assert.doesNotMatch(handler, /Math\.random|next\.gold|next\.inventory|questStatus/, "The provisional introduction must not invent RNG, economy, inventory or quest effects");

assert.match(ui, /miriIntroductionKnown/, "Miri panel must reflect persisted introduction state");
assert.match(ui, /Miri hálózatának bemutatása/, "Miri must have a dedicated interaction panel");
assert.match(ui, /Ismert bejegyzés felidézése/, "Repeat action must be visibly labelled");

console.log("Miri smoke checks passed: NPC wiring, persistent first-use record, repeat guard, UI state, and no unapproved economy/quest effects.");
