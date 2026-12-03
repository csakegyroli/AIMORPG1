import type { HavelCard, HavelCardGameState, HavelGameMode, HavelTrickHistory } from "./types";

export const HAVEL_SUITS = ["iron", "blood", "shadow", "seal"] as const;
export const HAVEL_TRUMP_ORDER = ["iron", "blood", "shadow", "seal", "iron"] as const;
export const HAVEL_SUIT_NAMES: Record<HavelCard["suit"], string> = {
  iron: "Vas", blood: "Vér", shadow: "Árny", seal: "Pecsét",
};
export const HAVEL_EMPTY_STATE: HavelCardGameState = {
  mode: null, phase: "idle", sequence: 0, matchId: null, matchNumber: 0,
  playerHand: [], havelHand: [], trickNumber: 0, trumpSuit: "iron",
  leader: "player", currentTrick: null, playerTricks: 0, havelTricks: 0,
  history: [], challenge: { playerWins: 0, havelWins: 0, draws: 0, completedMatches: 0 },
  lastResult: "",
};

const card = (suit: HavelCard["suit"], rank: 1 | 2 | 3 | 4 | 5): HavelCard => ({ id: `${suit}-${rank}`, suit, rank });
const deck = (): HavelCard[] => HAVEL_SUITS.flatMap(suit => ([1,2,3,4,5] as const).map(rank => card(suit, rank)));
const mulberry32 = (seed: number) => () => {
  let t = seed += 0x6D2B79F5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const shuffledDeck = (seed: number) => {
  const cards = deck();
  const random = mulberry32(seed >>> 0);
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
};
const legalCards = (hand: HavelCard[], leadSuit?: HavelCard["suit"]) => {
  if (!leadSuit) return hand;
  const following = hand.filter(item => item.suit === leadSuit);
  return following.length ? following : hand;
};

export function havelLegalPlayerCards(state: HavelCardGameState): HavelCard[] {
  if (state.phase !== "playing" || !state.currentTrick) return [];
  const lead = state.currentTrick.playerCard ?? state.currentTrick.havelCard;
  return legalCards(state.playerHand, lead?.suit);
}

export function havelTrickWinner(playerCard: HavelCard, havelCard: HavelCard, leader: "player" | "havel", trump: HavelCard["suit"]) {
  const playerTrump = playerCard.suit === trump;
  const havelTrump = havelCard.suit === trump;
  if (playerTrump !== havelTrump) return playerTrump ? "player" : "havel";
  if (playerTrump && havelTrump) {
    if (playerCard.rank === havelCard.rank) return leader;
    return playerCard.rank > havelCard.rank ? "player" : "havel";
  }
  const leadSuit = leader === "player" ? playerCard.suit : havelCard.suit;
  const playerFollows = playerCard.suit === leadSuit;
  const havelFollows = havelCard.suit === leadSuit;
  if (playerFollows !== havelFollows) return playerFollows ? "player" : "havel";
  if (playerCard.rank === havelCard.rank) return leader;
  return playerCard.rank > havelCard.rank ? "player" : "havel";
}

function chooseAiCard(state: HavelCardGameState, mode: HavelGameMode, hand = state.havelHand): HavelCard {
  const leadCard = state.currentTrick?.playerCard ?? state.currentTrick?.havelCard;
  const candidates = legalCards(hand, leadCard?.suit);
  const remaining = 5 - state.trickNumber;
  const behind = state.havelTricks < state.playerTricks;
  const ahead = state.havelTricks > state.playerTricks;
  const scored = candidates.map(candidate => {
    let score = 0;
    if (leadCard && state.currentTrick) {
      const playerCard = state.currentTrick.leader === "player" ? leadCard : candidate;
      const havelCard = state.currentTrick.leader === "player" ? candidate : leadCard;
      const winner = havelTrickWinner(playerCard, havelCard, state.currentTrick.leader, state.trumpSuit);
      const wins = winner === "havel";
      const rankCost = candidate.rank * (mode === "competition" ? 1.7 : 1);
      score = wins ? 100 + (behind ? 22 : 0) - rankCost : -rankCost * (mode === "competition" && ahead ? 1.7 : 1);
      if (candidate.suit === state.trumpSuit && !wins) score -= mode === "competition" ? 12 : 4;
      if (wins && candidate.suit === state.trumpSuit) score += mode === "competition" ? 5 : 1;
    } else {
      const trumpCost = candidate.suit === state.trumpSuit ? (mode === "competition" && ahead ? 18 : 7) : 0;
      const pressure = mode === "competition" && behind && remaining > 1 ? candidate.rank * -1.5 : 0;
      score = -candidate.rank - trumpCost + pressure;
      if (mode === "competition" && remaining === 1 && behind) score += candidate.rank * 3;
    }
    return { candidate, score };
  });
  scored.sort((a,b) => b.score - a.score || a.candidate.id.localeCompare(b.candidate.id));
  return scored[0].candidate;
}

function beginMatch(state: HavelCardGameState, mode: HavelGameMode, matchNumber: number, challenge: HavelCardGameState["challenge"]): HavelCardGameState {
  const sequence = state.sequence + 1;
  const cards = shuffledDeck(0x48415645 + sequence * 7919 + (mode === "competition" ? 31337 : 0));
  return {
    ...state, mode, phase: "playing", sequence, matchId: `havel-${sequence}`, matchNumber,
    playerHand: cards.slice(0,5), havelHand: cards.slice(5,10), trickNumber: 1,
    trumpSuit: HAVEL_TRUMP_ORDER[0], leader: "player", currentTrick: { leader: "player", playerCard: null, havelCard: null },
    playerTricks: 0, havelTricks: 0, history: [], challenge, lastResult: "",
  };
}

export function startHavelCardGame(mode: HavelGameMode, previous: HavelCardGameState = HAVEL_EMPTY_STATE): HavelCardGameState {
  return beginMatch(previous, mode, 1, { playerWins: 0, havelWins: 0, draws: 0, completedMatches: 0 });
}

export function startNextHavelMatch(state: HavelCardGameState): HavelCardGameState {
  if (state.mode !== "competition" || state.phase !== "matchComplete" || state.challenge.completedMatches >= 3 || state.challenge.playerWins >= 2 || state.challenge.havelWins >= 2) return state;
  return beginMatch(state, "competition", state.matchNumber + 1, state.challenge);
}

function finishTrick(state: HavelCardGameState, playerCard: HavelCard, havelCard: HavelCard): HavelCardGameState {
  const leader = state.currentTrick?.leader ?? state.leader;
  const winner = havelTrickWinner(playerCard, havelCard, leader, state.trumpSuit);
  const playerTricks = state.playerTricks + (winner === "player" ? 1 : 0);
  const havelTricks = state.havelTricks + (winner === "havel" ? 1 : 0);
  const history: HavelTrickHistory[] = [...state.history, {
    trickNumber: state.trickNumber, trumpSuit: state.trumpSuit, leader,
    playerCard, havelCard, winner,
  }];
  const lastResult = winner === "player" ? "Te nyerted az ütést." : "Havel nyerte az ütést.";
  if (state.trickNumber < 5) return { ...state, playerTricks, havelTricks, history, leader: winner, currentTrick: null, phase: "trickComplete", lastResult };
  const matchWinner = playerTricks === havelTricks ? "draw" : playerTricks > havelTricks ? "player" : "havel";
  const challenge = state.mode === "competition" ? {
    playerWins: state.challenge.playerWins + (matchWinner === "player" ? 1 : 0),
    havelWins: state.challenge.havelWins + (matchWinner === "havel" ? 1 : 0),
    draws: state.challenge.draws + (matchWinner === "draw" ? 1 : 0),
    completedMatches: state.challenge.completedMatches + 1,
  } : state.challenge;
  const challengeComplete = state.mode === "competition" && (
    challenge.playerWins >= 2 || challenge.havelWins >= 2 || challenge.completedMatches >= 3
  );
  const result = matchWinner === "draw" ? "A mérkőzés döntetlen." : matchWinner === "player" ? "Megnyerted a mérkőzést." : "Havel megnyerte a mérkőzést.";
  return {
    ...state, playerTricks, havelTricks, history, currentTrick: null,
    phase: challengeComplete ? "challengeComplete" : "matchComplete", challenge, lastResult: result,
  };
}

export function playHavelCard(state: HavelCardGameState, cardId: string): HavelCardGameState {
  if (state.phase !== "playing" || !state.currentTrick) return state;
  const chosen = state.playerHand.find(item => item.id === cardId);
  if (!chosen || !havelLegalPlayerCards(state).some(item => item.id === cardId)) return state;
  const playerHand = state.playerHand.filter(item => item.id !== cardId);
  const trick = { ...state.currentTrick, playerCard: chosen };
  if (trick.havelCard) {
    return finishTrick({ ...state, playerHand, currentTrick: trick }, chosen, trick.havelCard);
  }
  const interim = { ...state, playerHand, currentTrick: trick };
  const aiCard = chooseAiCard(interim, state.mode ?? "practice");
  const havelHand = state.havelHand.filter(item => item.id !== aiCard.id);
  return finishTrick({ ...interim, havelHand }, chosen, aiCard);
}

export function advanceHavelTrick(state: HavelCardGameState): HavelCardGameState {
  if (state.phase !== "trickComplete" || state.trickNumber >= 5) return state;
  const trickNumber = state.trickNumber + 1;
  const trumpSuit = HAVEL_TRUMP_ORDER[trickNumber - 1];
  const leader = state.leader;
  let next: HavelCardGameState = {
    ...state, phase: "playing", trickNumber, trumpSuit, currentTrick: { leader, playerCard: null, havelCard: null }, lastResult: "",
  };
  if (leader === "havel") {
    const aiCard = chooseAiCard(next, state.mode ?? "practice");
    next = { ...next, havelHand: next.havelHand.filter(item => item.id !== aiCard.id), currentTrick: { ...next.currentTrick!, havelCard: aiCard } };
  }
  return next;
}

export function sanitizeHavelCardGame(value: unknown, fallback: HavelCardGameState): HavelCardGameState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return fallback;
  const raw = value as Record<string, unknown>;
  const suits = new Set(HAVEL_SUITS);
  const validCard = (v: unknown): v is HavelCard => Boolean(v && typeof v === "object" && !Array.isArray(v) && typeof (v as HavelCard).id === "string" && suits.has((v as HavelCard).suit) && Number.isInteger((v as HavelCard).rank) && (v as HavelCard).rank >= 1 && (v as HavelCard).rank <= 5 && (v as HavelCard).id === `${(v as HavelCard).suit}-${(v as HavelCard).rank}`);
  const validCards = (v: unknown): v is HavelCard[] => Array.isArray(v) && v.every(validCard);
  if (!["practice","competition",null].includes(raw.mode as HavelGameMode | null) || !["idle","playing","trickComplete","matchComplete","challengeComplete"].includes(String(raw.phase)) || !validCards(raw.playerHand) || !validCards(raw.havelHand) || !Array.isArray(raw.history)) return fallback;
  const history = raw.history;
  const validHistory = history.every(item => item && typeof item === "object" && Number.isInteger((item as HavelTrickHistory).trickNumber) && validCard((item as HavelTrickHistory).playerCard) && validCard((item as HavelTrickHistory).havelCard) && ["player","havel"].includes((item as HavelTrickHistory).winner));
  if (!validHistory) return fallback;
  const current = raw.currentTrick;
  const currentRecord = current !== null && typeof current === "object" && !Array.isArray(current) ? current as Record<string, unknown> : null;
  if (current !== null && (!currentRecord || !["player","havel"].includes(String(currentRecord.leader)) ||
    !(currentRecord.playerCard == null || validCard(currentRecord.playerCard)) ||
    !(currentRecord.havelCard == null || validCard(currentRecord.havelCard)))) return fallback;
  const currentCards = currentRecord ? [currentRecord.playerCard, currentRecord.havelCard].filter(validCard) : [];
  const allCards = [...raw.playerHand, ...raw.havelHand, ...history.flatMap(item => [(item as HavelTrickHistory).playerCard,(item as HavelTrickHistory).havelCard]), ...currentCards] as HavelCard[];
  if (new Set(allCards.map(item => item.id)).size !== allCards.length) return fallback;
  const challengeRaw = raw.challenge;
  if (!challengeRaw || typeof challengeRaw !== "object") return fallback;
  const challenge = challengeRaw as HavelCardGameState["challenge"];
  if (![challenge.playerWins,challenge.havelWins,challenge.draws,challenge.completedMatches].every(n => Number.isInteger(n) && n >= 0)) return fallback;
  if (raw.phase === "playing" && (!raw.matchId || typeof raw.matchId !== "string" || !Number.isInteger(raw.trickNumber) || (raw.trickNumber as number) < 1 || (raw.trickNumber as number) > 5 ||
    raw.playerHand.length + history.length + (currentRecord?.playerCard ? 1 : 0) !== 5 ||
    raw.havelHand.length + history.length + (currentRecord?.havelCard ? 1 : 0) !== 5)) return fallback;
  return {
    ...fallback, ...raw,
    mode: raw.mode as HavelGameMode | null,
    phase: raw.phase as HavelCardGameState["phase"],
    playerHand: raw.playerHand, havelHand: raw.havelHand, history: history as HavelTrickHistory[],
    currentTrick: current as HavelCardGameState["currentTrick"],
    challenge,
  };
}
