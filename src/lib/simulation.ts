import type { InventoryItem, NpcDefinition, NpcId, QuestChoice, RegionId, SivenExpeditionDecision, SivenExpeditionRouteId, SivenExpeditionState, SivenExpeditionRun, SivenExpeditionStatus, StatId } from "./types";

export const IDENTITY_AXES = [
  "orderFreedom",
  "honorOpportunism",
  "mercyCruelty",
  "curiosityPragmatism",
  "ambitionIndependence",
  "riskSafety",
  "loyaltyAutonomy",
] as const;
export type IdentityAxis = (typeof IDENTITY_AXES)[number];
export type IdentityScores = Record<IdentityAxis, number>;
export type IdentityAffinity = "combat" | "shadow" | "social" | "trade" | "lore";
export type IdentityAffinities = Record<IdentityAffinity, number>;
export type PlayerIdentityState = { axes: IdentityScores; affinities: IdentityAffinities };

export type RelationshipFacets = {
  trust: number;
  respect: number;
  affection: number;
  fear: number;
  debt: number;
  suspicion: number;
};
export type RelationshipFacetMap = Record<NpcId, RelationshipFacets>;

export type WorldMemory = {
  id: string;
  kind: "quest" | "npc" | "travel" | "choice" | "world";
  title: string;
  text: string;
  npcId?: NpcId;
  region?: RegionId;
  district?: string;
  tags: string[];
  importance: 1 | 2 | 3 | 4;
  at: string;
};

export type NpcRuntimeStatus = "normal" | "friendly" | "suspicious" | "angry" | "injured" | "traveling" | "missing" | "disgraced" | "promoted";
export type NpcRuntimeState = { status: NpcRuntimeStatus; updatedAt: string; note?: string };
export type NpcRuntimeMap = Record<NpcId, NpcRuntimeState>;

export function createInitialPlayerIdentity(): PlayerIdentityState {
  return {
    axes: {
      orderFreedom: 0,
      honorOpportunism: 0,
      mercyCruelty: 0,
      curiosityPragmatism: 0,
      ambitionIndependence: 0,
      riskSafety: 0,
      loyaltyAutonomy: 0,
    },
    affinities: { combat: 0, shadow: 0, social: 0, trade: 0, lore: 0 },
  };
}

export function createInitialRelationshipFacets(ids: NpcId[]): RelationshipFacetMap {
  return Object.fromEntries(ids.map((id) => [id, { trust: 0, respect: 0, affection: 0, fear: 0, debt: 0, suspicion: 0 }])) as RelationshipFacetMap;
}

export function createInitialNpcRuntime(ids: NpcId[], at = "kezdés"): NpcRuntimeMap {
  return Object.fromEntries(ids.map((id) => [id, { status: "normal", updatedAt: at }])) as NpcRuntimeMap;
}

const STAT_SIGNALS: Record<string, Partial<IdentityScores>> = {
  strength: { riskSafety: 8, honorOpportunism: 3 },
  endurance: { riskSafety: 6, honorOpportunism: 2 },
  weaponMastery: { riskSafety: 10, honorOpportunism: 6, orderFreedom: 2 },
  defense: { riskSafety: -6, honorOpportunism: 10, loyaltyAutonomy: 5 },
  reflex: { riskSafety: 5 },
  willpower: { honorOpportunism: 8, loyaltyAutonomy: 3 },
  agility: { orderFreedom: -2, riskSafety: 4 },
  stealth: { orderFreedom: -10, honorOpportunism: -6, ambitionIndependence: -4 },
  pickpocket: { orderFreedom: -12, honorOpportunism: -10, ambitionIndependence: -4 },
  lockpicking: { orderFreedom: -8, curiosityPragmatism: 5, ambitionIndependence: 4 },
  perception: { curiosityPragmatism: 9, riskSafety: -2 },
  survival: { ambitionIndependence: 9, riskSafety: 8, orderFreedom: -3 },
  speech: { orderFreedom: 3, loyaltyAutonomy: 5 },
  charisma: { ambitionIndependence: 8, loyaltyAutonomy: -3 },
  intimidation: { orderFreedom: -6, mercyCruelty: -9, riskSafety: 6 },
  deception: { orderFreedom: -12, honorOpportunism: -10, riskSafety: 8, ambitionIndependence: 4 },
  empathy: { mercyCruelty: 12, loyaltyAutonomy: 8, honorOpportunism: 5 },
  leadership: { orderFreedom: 7, ambitionIndependence: 10, loyaltyAutonomy: 10 },
  trade: { ambitionIndependence: 9, curiosityPragmatism: -8 },
  bargaining: { honorOpportunism: -3, ambitionIndependence: 6, curiosityPragmatism: -5 },
  appraisal: { curiosityPragmatism: 6, ambitionIndependence: 5 },
  smithing: { honorOpportunism: 7, orderFreedom: 4, loyaltyAutonomy: 2 },
  alchemy: { curiosityPragmatism: 10, riskSafety: 4 },
  logistics: { orderFreedom: 8, curiosityPragmatism: -8, riskSafety: -4 },
  intelligence: { curiosityPragmatism: 10 },
  lore: { curiosityPragmatism: 12, orderFreedom: 4 },
  investigation: { curiosityPragmatism: 12, orderFreedom: 8 },
  politics: { orderFreedom: 9, ambitionIndependence: 12, loyaltyAutonomy: -2 },
  navigation: { ambitionIndependence: 12, orderFreedom: -3, riskSafety: 8 },
  magicSense: { curiosityPragmatism: 14, orderFreedom: -2 },
};

const AFFINITY_BY_STAT: Record<string, IdentityAffinity> = {
  strength: "combat", endurance: "combat", weaponMastery: "combat", defense: "combat", reflex: "combat", willpower: "combat",
  agility: "shadow", stealth: "shadow", pickpocket: "shadow", lockpicking: "shadow", perception: "shadow", survival: "shadow",
  speech: "social", charisma: "social", intimidation: "social", deception: "social", empathy: "social", leadership: "social",
  trade: "trade", bargaining: "trade", appraisal: "trade", smithing: "trade", alchemy: "trade", logistics: "trade",
  intelligence: "lore", lore: "lore", investigation: "lore", politics: "lore", navigation: "lore", magicSense: "lore",
};

function bounded(value: number, min = -100, max = 100) {
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function identityDeltaForChoice(choice: QuestChoice): PlayerIdentityState {
  const axes: Partial<IdentityScores> = {};
  const statSignals = STAT_SIGNALS[choice.stat] ?? {};
  for (const [key, value] of Object.entries(statSignals)) axes[key as IdentityAxis] = (axes[key as IdentityAxis] ?? 0) + value;
  // Choice position matters, but only subtly; the written choice should remain primary.
  if (choice.id.endsWith("_c1")) axes.orderFreedom = (axes.orderFreedom ?? 0) + 2;
  if (choice.id.endsWith("_c2")) axes.ambitionIndependence = (axes.ambitionIndependence ?? 0) + 2;
  if (choice.id.endsWith("_c3")) axes.riskSafety = (axes.riskSafety ?? 0) + 4;
  const affinity = AFFINITY_BY_STAT[choice.stat];
  const affinities: Partial<IdentityAffinities> = affinity ? { [affinity]: 4 } : {};
  return { axes: axes as IdentityScores, affinities: affinities as IdentityAffinities };
}

export function mergeIdentity(base: PlayerIdentityState, delta: PlayerIdentityState): PlayerIdentityState {
  const axes = { ...base.axes };
  for (const axis of IDENTITY_AXES) axes[axis] = bounded((axes[axis] ?? 0) + (delta.axes[axis] ?? 0));
  const affinities = { ...base.affinities };
  for (const key of Object.keys(affinities) as IdentityAffinity[]) affinities[key] = Math.max(0, Math.min(100, Math.round(affinities[key] + (delta.affinities[key] ?? 0))));
  return { axes, affinities };
}

export function relationshipAggregate(facets: RelationshipFacets): number {
  const raw = facets.trust * 0.30 + facets.respect * 0.25 + facets.affection * 0.15 + facets.debt * 0.10 - facets.suspicion * 0.10 + facets.fear * 0.05;
  return bounded(raw);
}

export function createFacetDelta(choice: QuestChoice, success: boolean): Partial<RelationshipFacets> {
  if (!success) return { suspicion: 4, fear: choice.stat === "intimidation" ? 3 : 0 };
  const amount = choice.relation.amount;
  const byStat: Partial<RelationshipFacets> = STAT_SIGNALS[choice.stat] ? {} : {};
  if (["empathy", "speech", "charisma"].includes(choice.stat)) {
    byStat.trust = amount;
    byStat.affection = Math.ceil(amount * 0.6);
  } else if (["intimidation", "strength", "weaponMastery"].includes(choice.stat)) {
    byStat.respect = amount;
    byStat.fear = Math.ceil(amount * 0.6);
  } else if (["trade", "bargaining", "logistics"].includes(choice.stat)) {
    byStat.respect = Math.ceil(amount * 0.8);
    byStat.debt = Math.ceil(amount * 0.5);
  } else if (["stealth", "deception", "pickpocket", "lockpicking"].includes(choice.stat)) {
    byStat.respect = Math.ceil(amount * 0.4);
    byStat.suspicion = Math.ceil(amount * 0.8);
  } else {
    byStat.trust = Math.ceil(amount * 0.6);
    byStat.respect = Math.ceil(amount * 0.8);
  }
  return byStat;
}

export function applyFacetDelta(base: RelationshipFacets, delta: Partial<RelationshipFacets>): RelationshipFacets {
  const result = { ...base };
  for (const key of Object.keys(result) as (keyof RelationshipFacets)[]) result[key] = bounded(result[key] + (delta[key] ?? 0));
  return result;
}

export function stateForRelationship(facets: RelationshipFacets): NpcRuntimeStatus {
  if (facets.suspicion >= 65) return "angry";
  if (facets.suspicion >= 35) return "suspicious";
  if (facets.trust >= 40 && facets.respect >= 25) return "friendly";
  return "normal";
}

export function addMemory(memory: Omit<WorldMemory, "id">): WorldMemory {
  return { ...memory, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };
}

export function sanitizeMemory(value: unknown): value is WorldMemory {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return typeof v.id === "string" && typeof v.title === "string" && typeof v.text === "string" && typeof v.at === "string" && typeof v.kind === "string" && Array.isArray(v.tags);
}

export function npcIsPresent(npc: NpcDefinition, hour: number, runtime?: NpcRuntimeState): boolean {
  if (runtime?.status === "missing" || runtime?.status === "traveling" || runtime?.status === "disgraced") return false;
  if (npc.startHour === undefined || npc.endHour === undefined) return true;
  return npc.startHour <= npc.endHour ? hour >= npc.startHour && hour < npc.endHour : hour >= npc.startHour || hour < npc.endHour;
}


export type SivenExpeditionChoiceDefinition = {
  id: string;
  label: string;
  description: string;
  stat: StatId;
  difficulty: number;
  risk: "low" | "medium" | "high";
};
export type SivenExpeditionObstacleDefinition = {
  id: string;
  title: string;
  description: string;
  choices: SivenExpeditionChoiceDefinition[];
};
export type SivenExpeditionRouteDefinition = {
  id: SivenExpeditionRouteId;
  title: string;
  landmark: string;
  summary: string;
  riskLabel: string;
  riskModifier: number;
  rewardCeiling: number;
  obstacles: SivenExpeditionObstacleDefinition[];
};

export const SIVEN_EXPEDITION_ROUTES: readonly SivenExpeditionRouteDefinition[] = [
  {
    id: "sealed-gate",
    title: "Elfalazott kapu",
    landmark: "Elfalazott kapu",
    summary: "Rövidebb, jobban belátható út. A kőillesztések és a régi felületek olvasása kerül előtérbe.",
    riskLabel: "Alacsony",
    riskModifier: 0,
    rewardCeiling: 34,
    obstacles: [
      { id: "gate-seam", title: "A fal illesztése", description: "A kövek között keskeny rés fut. El kell döntened, erővel bontod meg, vagy előbb megérted a szerkezetet.", choices: [
        { id: "read-seam", label: "Megvizsgálom az illesztést", description: "Észlelés és megfigyelés; kisebb kockázat.", stat: "perception", difficulty: 6, risk: "low" },
        { id: "brace-stone", label: "Megfeszítem a követ", description: "Erőpróba; gyorsabb, de a kő visszaüthet.", stat: "strength", difficulty: 8, risk: "medium" },
        { id: "find-edge", label: "Keresek egy kerülőt", description: "Túlélés és terepolvasás; időt veszít, de óvatosabb.", stat: "survival", difficulty: 6, risk: "low" },
      ]},
      { id: "gate-mark", title: "A kopott jel", description: "A felületen alig kivehető vonások maradtak. A jelentésük nem egyértelmű.", choices: [
        { id: "trace-mark", label: "Követem a vonásokat", description: "Nyomozás és részletek összekapcsolása.", stat: "investigation", difficulty: 7, risk: "low" },
        { id: "compare-mark", label: "Régi mintákhoz mérem", description: "Műveltség és türelem; nem minden részlet olvasható.", stat: "lore", difficulty: 7, risk: "low" },
        { id: "cross-mark", label: "Átkelek a törmeléken", description: "Ügyesség; közvetlenebb, de bizonytalanabb.", stat: "agility", difficulty: 8, risk: "medium" },
      ]},
    ],
  },
  {
    id: "weathered-wall",
    title: "Kopott körfal",
    landmark: "Kopott körfal",
    summary: "Hosszabb út a fal mentén. Több terepakadály vár, de több lehetőség nyílik a nyomok összevetésére.",
    riskLabel: "Közepes",
    riskModifier: 1,
    rewardCeiling: 35,
    obstacles: [
      { id: "wall-fall", title: "Laza kőréteg", description: "A fal tövében a kövek nem állnak biztosan. A mozdulatod dönti el, mennyi törmeléket indítasz meg.", choices: [
        { id: "test-stone", label: "Próbát teszek a kövön", description: "Erő és kontroll; közepes kockázat.", stat: "strength", difficulty: 8, risk: "medium" },
        { id: "steady-step", label: "Biztos lépést keresek", description: "Ügyesség és egyensúly; óvatos megközelítés.", stat: "agility", difficulty: 8, risk: "low" },
        { id: "read-ground", label: "A talaj nyomait olvasom", description: "Túlélés és terepismeret.", stat: "survival", difficulty: 7, risk: "low" },
      ]},
      { id: "wall-echo", title: "Visszhang a körfalnál", description: "A hang nem egyformán tér vissza minden irányból. A döntésed a megfigyelés és a gyors továbbhaladás között áll.", choices: [
        { id: "listen-echo", label: "Figyelek a visszhangra", description: "Észlelés; több idő, kevesebb kockázat.", stat: "perception", difficulty: 8, risk: "low" },
        { id: "map-echo", label: "Összevetem az irányokat", description: "Navigáció és térbeli következtetés.", stat: "navigation", difficulty: 9, risk: "medium" },
        { id: "press-echo", label: "Továbbmegyek a hang irányába", description: "Akarat és kockázatvállalás.", stat: "willpower", difficulty: 10, risk: "high" },
      ]},
      { id: "wall-mark", title: "A falon maradt vonal", description: "Egy régi karcolás folytatása megszakad. A nyomot óvatosan kell értelmezned.", choices: [
        { id: "study-line", label: "Tanulmányozom a karcolást", description: "Műveltség és vizsgálat.", stat: "lore", difficulty: 8, risk: "low" },
        { id: "inspect-line", label: "Keresem a folytatást", description: "Nyomozás; pontos, de nehéz megoldás.", stat: "investigation", difficulty: 9, risk: "medium" },
        { id: "climb-line", label: "Felkapaszkodom a töréshez", description: "Ügyesség; nagyobb fizikai kockázat.", stat: "agility", difficulty: 10, risk: "high" },
      ]},
    ],
  },
  {
    id: "silent-well",
    title: "A néma kút környéke",
    landmark: "A néma kút",
    summary: "A legbizonytalanabb út. A hangok és a felszín jelei vezetnek; a visszafordulás végig nyitva marad.",
    riskLabel: "Magas",
    riskModifier: 2,
    rewardCeiling: 35,
    obstacles: [
      { id: "well-rim", title: "A kút pereme", description: "A perem kövei kopottak. Előbb a biztonságos támaszt kell megtalálnod.", choices: [
        { id: "secure-rim", label: "Biztos támaszt keresek", description: "Túlélés és óvatosság.", stat: "survival", difficulty: 8, risk: "low" },
        { id: "brace-rim", label: "Megtartom a súlyt", description: "Állóképesség; megterhelő megoldás.", stat: "endurance", difficulty: 10, risk: "medium" },
        { id: "read-rim", label: "Megvizsgálom a kopást", description: "Észlelés és részletfigyelem.", stat: "perception", difficulty: 9, risk: "low" },
      ]},
      { id: "well-echo", title: "A visszhang iránya", description: "A hang irányt adhat, de a mélységét nem mutatja meg. Nem kell mindenáron követned.", choices: [
        { id: "listen-well", label: "Hallgatózom", description: "Észlelés; lassú, óvatos döntés.", stat: "perception", difficulty: 10, risk: "low" },
        { id: "navigate-well", label: "Irányt számolok", description: "Navigáció; nehezebb következtetés.", stat: "navigation", difficulty: 11, risk: "medium" },
        { id: "push-well", label: "Kockáztatok és továbbmegyek", description: "Akarat; nagyobb esélyű visszaesés.", stat: "willpower", difficulty: 12, risk: "high" },
      ]},
      { id: "well-surface", title: "A felszín alatti jel", description: "A kő felületén egy ismerősnek tűnő vonás bukkan elő. A jelentése még nem bizonyított.", choices: [
        { id: "document-sign", label: "Rögzítem a mintát", description: "Nyomozás; a megfigyelés fontosabb a gyorsaságnál.", stat: "investigation", difficulty: 10, risk: "low" },
        { id: "recall-sign", label: "Régi tudáshoz mérem", description: "Műveltség és emlékezet.", stat: "lore", difficulty: 11, risk: "medium" },
        { id: "reach-sign", label: "Közelebb nyúlok", description: "Ügyesség; közvetlen, de kockázatos.", stat: "agility", difficulty: 12, risk: "high" },
      ]},
    ],
  },
] as const;

export function createInitialSivenExpeditionState(): SivenExpeditionState {
  return { current: null, history: [], processedRequestIds: [] };
}

export function sanitizeSivenExpeditionState(value: unknown): SivenExpeditionState {
  const base = createInitialSivenExpeditionState();
  if (!value || typeof value !== "object" || Array.isArray(value)) return base;
  const raw = value as Record<string, unknown>;
  const routeIds: SivenExpeditionRouteId[] = ["sealed-gate", "weathered-wall", "silent-well"];
  const statuses: SivenExpeditionStatus[] = ["active", "success", "partial", "retreated", "failed"];
  const cleanRun = (candidate: unknown): SivenExpeditionRun | null => {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return null;
    const run = candidate as Record<string, unknown>;
    if (typeof run.id !== "string" || typeof run.startedAt !== "string" || !routeIds.includes(run.routeId as SivenExpeditionRouteId) || !statuses.includes(run.status as SivenExpeditionStatus)) return null;
    const decisions = Array.isArray(run.decisions) ? run.decisions.filter((v): v is SivenExpeditionDecision => {
      if (!v || typeof v !== "object") return false;
      const d = v as Record<string, unknown>;
      return typeof d.obstacleId === "string" && typeof d.choiceId === "string" && typeof d.stat === "string" && typeof d.score === "number" && typeof d.difficulty === "number" && typeof d.success === "boolean" && typeof d.usedSupply === "boolean";
    }).slice(0, 12) : [];
    const selectedGear: InventoryItem[] = Array.isArray(run.selectedGear) ? run.selectedGear.filter((v): v is InventoryItem => !!v && typeof v === "object" && typeof (v as Record<string,unknown>).instanceId === "string" && typeof (v as Record<string,unknown>).itemId === "string").slice(0, 5) : [];
    return {
      id: run.id,
      startedAt: run.startedAt,
      routeId: run.routeId as SivenExpeditionRouteId,
      selectedGear,
      selectedSupplyInstanceId: typeof run.selectedSupplyInstanceId === "string" ? run.selectedSupplyInstanceId : null,
      obstacleIndex: Math.max(0, Math.min(3, Math.floor(typeof run.obstacleIndex === "number" ? run.obstacleIndex : 0))),
      resolvedObstacleIds: Array.isArray(run.resolvedObstacleIds) ? run.resolvedObstacleIds.filter((x): x is string => typeof x === "string").slice(0, 3) : [],
      decisions,
      status: run.status as SivenExpeditionStatus,
      rewardGold: Math.max(0, Math.min(100, Math.floor(typeof run.rewardGold === "number" ? run.rewardGold : 0))),
      rewardClaimed: Boolean(run.rewardClaimed),
      discoveryText: typeof run.discoveryText === "string" ? run.discoveryText.slice(0, 500) : "",
    };
  };
  return {
    current: cleanRun(raw.current),
    history: Array.isArray(raw.history) ? raw.history.map(cleanRun).filter((v): v is SivenExpeditionRun => v !== null).slice(-40) : [],
    processedRequestIds: Array.isArray(raw.processedRequestIds) ? raw.processedRequestIds.filter((v): v is string => typeof v === "string").slice(-200) : [],
  };
}
