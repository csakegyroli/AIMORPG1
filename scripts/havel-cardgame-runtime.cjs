"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  module._compile(output, filename);
};

const game = require("../src/lib/havelCardGame.ts");
const { HAVEL_SUITS, HAVEL_TRUMP_ORDER, startHavelCardGame, playHavelCard, advanceHavelTrick, startNextHavelMatch, havelLegalPlayerCards, havelTrickWinner, sanitizeHavelCardGame } = game;
const card = (suit, rank) => ({ id: `${suit}-${rank}`, suit, rank });
const check = (condition, message) => { if (!condition) throw new Error(message); };

const fullDeckIds = HAVEL_SUITS.flatMap(suit => [1,2,3,4,5].map(rank => `${suit}-${rank}`));
assert.equal(fullDeckIds.length, 20);
assert.equal(new Set(fullDeckIds).size, 20, "20 unique cards");

let practice = startHavelCardGame("practice");
assert.equal(practice.playerHand.length, 5);
assert.equal(practice.havelHand.length, 5);
assert.equal(new Set([...practice.playerHand, ...practice.havelHand].map(item => item.id)).size, 10);
assert.deepEqual(practice, startHavelCardGame("practice"), "same seed gives same deal and opening state");
assert.deepEqual(HAVEL_TRUMP_ORDER, ["iron","blood","shadow","seal","iron"]);

const followState = {
  ...practice, phase: "playing", trickNumber: 1, trumpSuit: "iron", leader: "havel",
  playerHand: [card("blood",1),card("iron",2),card("seal",4)],
  havelHand: [card("shadow",1)], currentTrick: { leader: "havel", playerCard: null, havelCard: card("iron",5) },
};
assert.deepEqual(havelLegalPlayerCards(followState).map(item=>item.id), ["iron-2"], "must follow suit when possible");
assert.equal(playHavelCard(followState, "blood-1"), followState, "off-suit card rejected when player can follow");

assert.equal(havelTrickWinner(card("iron",1),card("blood",5),"player","iron"), "player", "trump beats higher non-trump lead suit");
assert.equal(havelTrickWinner(card("blood",5),card("shadow",5),"player","iron"), "player", "lead suit wins without trump");
assert.equal(havelTrickWinner(card("iron",3),card("iron",3),"player","iron"), "player", "equal strength goes to leader");
assert.equal(havelTrickWinner(card("iron",3),card("iron",3),"havel","iron"), "havel", "equal strength goes to Havel when he leads");

const aiResponseState = {
  ...practice, phase: "playing", mode: "competition", trickNumber: 1, trumpSuit: "blood", leader: "player",
  playerHand: [card("iron",1),card("seal",2)], havelHand: [card("blood",1),card("iron",5),card("seal",4)],
  currentTrick: { leader: "player", playerCard: null, havelCard: null },
};
const aiFirst = playHavelCard(aiResponseState, "iron-1");
const aiSecond = playHavelCard(aiResponseState, "iron-1");
assert.equal(aiFirst.history[0].havelCard.id, aiSecond.history[0].havelCard.id, "AI response is deterministic");
assert.equal(aiFirst.history[0].havelCard.suit, "iron", "AI follows lead suit when able");

const aiLeadBase = {
  ...practice, phase: "trickComplete", mode: "practice", trickNumber: 3, trumpSuit: "shadow", leader: "havel",
  playerTricks: 2, havelTricks: 0, playerHand: [card("blood",1)], havelHand: [card("iron",1),card("blood",5),card("shadow",2)],
  currentTrick: null,
};
const practiceLead = advanceHavelTrick(aiLeadBase);
const competitionLead = advanceHavelTrick({ ...aiLeadBase, mode: "competition" });
assert.equal(practiceLead.currentTrick.havelCard.id, "iron-1", "practice AI spends a low card when behind");
assert.equal(competitionLead.currentTrick.havelCard.id, "blood-5", "competition AI uses score context and escalates on the final turn");

function playWholeMatch(mode, initial) {
  let state = initial ?? startHavelCardGame(mode);
  let guard = 0;
  while (!["matchComplete","challengeComplete"].includes(state.phase) && guard++ < 30) {
    if (state.phase === "playing") {
      const legal = havelLegalPlayerCards(state);
      assert.ok(legal.length > 0, "player always has a legal move");
      const selected = legal[0];
      const next = playHavelCard(state, selected.id);
      assert.notEqual(next, state, "valid card commits");
      assert.equal(playHavelCard(next, selected.id), next, "duplicate card action is state-neutral");
      state = next;
    } else if (state.phase === "trickComplete") {
      const expectedLeader = state.leader;
      state = advanceHavelTrick(state);
      assert.equal(state.currentTrick.leader, expectedLeader, "trick winner leads the next round");
    } else {
      throw new Error("Unexpected phase: " + state.phase);
    }
  }
  assert.ok(guard < 30, "match terminates");
  assert.equal(state.history.length, 5);
  assert.equal(state.playerHand.length, 0);
  assert.equal(state.havelHand.length, 0);
  assert.ok(["matchComplete","challengeComplete"].includes(state.phase));
  return state;
}

const practiceEnd = playWholeMatch("practice");
assert.equal(practiceEnd.playerTricks + practiceEnd.havelTricks, 5);
assert.equal(practiceEnd.challenge.completedMatches, 0, "practice mode does not enter competition");
const reloaded = sanitizeHavelCardGame(practiceEnd, startHavelCardGame("practice"));
assert.equal(reloaded.phase, practiceEnd.phase);
assert.equal(reloaded.history.length, 5);
assert.equal(sanitizeHavelCardGame({ ...practiceEnd, playerHand: [practiceEnd.history[0].playerCard] }, game.HAVEL_EMPTY_STATE).phase, "idle", "duplicate card save rejected");

const firstCompetitionMatch = playWholeMatch("competition");
const nextCompetitionMatch = startNextHavelMatch(firstCompetitionMatch);
assert.equal(startNextHavelMatch(nextCompetitionMatch), nextCompetitionMatch, "duplicate next-match action is state-neutral");

let competition = startHavelCardGame("competition");
let matches = 0;
while (competition.phase !== "challengeComplete" && matches++ < 3) {
  competition = playWholeMatch("competition", competition);
  if (competition.phase === "matchComplete") competition = startNextHavelMatch(competition);
}
assert.equal(competition.phase, "challengeComplete", "three-match competition closes");
assert.ok(competition.challenge.completedMatches >= 2 && competition.challenge.completedMatches <= 3);
assert.equal(competition.history.length, 5, "final match remains inspectable");
assert.equal(startNextHavelMatch(competition), competition, "completed challenge cannot be advanced again");

const storeSource = fs.readFileSync(path.join(__dirname, "../src/lib/store.ts"), "utf8");
check(storeSource.includes("havelCardGame: sanitizeHavelCardGame(parsed.havelCardGame"), "save/load sanitizer is wired");
check(storeSource.includes("const startHavelGame = useCallback"), "store start action exists");
check(storeSource.includes('if (!["idle", "matchComplete", "challengeComplete"].includes(s.havelCardGame.phase)) return s;'), "active match start is transaction-guarded");
check(storeSource.includes("const playHavelCard = useCallback"), "store card transaction exists");
check(storeSource.includes("havel-cardgame:match:"), "match result is idempotently journaled");
check(storeSource.includes("recordDynamicEvent(next.narrativeState"), "match result is recorded in the existing Dynamic Layer");
check(storeSource.includes("npcId === \"havel\" && fn.id === \"fn-havel\""), "legacy Havel gamble route is blocked");

console.log("PASS Havel cardgame runtime: 20-card deck, 5-card hands, follow-suit, trump, tie-break, deterministic AI, full practice match, best-of-three competition, reload integrity, duplicate-action rejection and legacy gamble block.");
