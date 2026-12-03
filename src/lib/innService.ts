import type { ItemDefinition } from "./types";

export type InnRestBlockReason = "full-health" | "insufficient-gold" | "invalid-preview";
export type InnFoodBlockReason = "insufficient-gold" | "inventory-full" | "invalid-item";
export type InnRestPreview = {
  maxHealth: number; currentHealth: number; restoredHealth: number; resultingHealth: number;
  price: number; canRest: boolean; reason: InnRestBlockReason | null;
};
export type InnFoodPreview = {
  price: number; healingAmount: number; restoredHealth: number;
  canPurchase: boolean; reason: InnFoodBlockReason | null;
};
export type InnTransactionState = { gold: number; health: number; inventoryCount: number };
export type InnTransactionPlan = {
  success: boolean; reason: string | null; nextState: InnTransactionState;
  preview: InnRestPreview | InnFoodPreview | null;
};

/** Alma's fixed one-hour rest: 10% max HP, rounded up and capped at max HP. */
export function getInnRestPreview(currentHealth: number, maxHealth: number, gold: number, price = 60): InnRestPreview {
  const safeMax = Number.isFinite(maxHealth) ? Math.max(0, Math.floor(maxHealth)) : 0;
  const safeCurrent = Number.isFinite(currentHealth) ? Math.max(0, currentHealth) : 0;
  const safeGold = Number.isFinite(gold) ? Math.max(0, Math.floor(gold)) : 0;
  const safePrice = Number.isFinite(price) && price >= 0 ? Math.floor(price) : -1;
  const restoredHealth = Math.min(Math.max(0, safeMax - safeCurrent), Math.ceil(safeMax * 0.1));
  let reason: InnRestBlockReason | null = null;
  if (safeMax <= 0 || safePrice < 0) reason = "invalid-preview";
  else if (safeCurrent >= safeMax) reason = "full-health";
  else if (safeGold < safePrice) reason = "insufficient-gold";
  return {
    maxHealth: safeMax, currentHealth: safeCurrent, restoredHealth,
    resultingHealth: safeCurrent + restoredHealth, price: safePrice,
    canRest: reason === null, reason,
  };
}

/** Pure rest transaction planner shared by the store and executable tests. */
export function planInnRest(state: InnTransactionState, maxHealth: number, price = 60): InnTransactionPlan {
  const preview = getInnRestPreview(state.health, maxHealth, state.gold, price);
  if (!preview.canRest) return { success: false, reason: preview.reason, nextState: state, preview };
  return {
    success: true, reason: null,
    nextState: {
      ...state,
      gold: Math.max(0, Math.floor(state.gold)) - preview.price,
      health: preview.resultingHealth,
    },
    preview,
  };
}

/** Preview an existing allow-listed food without changing its authored item effect. */
export function getInnFoodPreview(
  item: ItemDefinition, maxHealth: number, currentHealth: number, gold: number,
  inventoryCount: number, inventoryLimit = 80, allowed = true,
): InnFoodPreview {
  const safeMax = Number.isFinite(maxHealth) ? Math.max(0, Math.floor(maxHealth)) : 0;
  const safeCurrent = Number.isFinite(currentHealth) ? Math.max(0, currentHealth) : 0;
  const price = Number.isFinite(item.basePrice) && item.basePrice >= 0 ? Math.floor(item.basePrice) : -1;
  const effects = item.effects;
  const healingAmount = Math.max(0, Math.ceil(safeMax * (effects?.healPercent ?? 0) / 100) + (effects?.heal ?? 0));
  const restoredHealth = Math.min(Math.max(0, safeMax - safeCurrent), healingAmount);
  const safeGold = Number.isFinite(gold) ? Math.max(0, Math.floor(gold)) : 0;
  let reason: InnFoodBlockReason | null = null;
  if (!allowed || item.type !== "consumable" || price < 0) reason = "invalid-item";
  else if (!Number.isInteger(inventoryCount) || inventoryCount < 0 || inventoryCount >= inventoryLimit) reason = "inventory-full";
  else if (safeGold < price) reason = "insufficient-gold";
  return { price, healingAmount, restoredHealth, canPurchase: reason === null, reason };
}

/** Pure purchase planner: rejects unknown/disallowed/non-consumable items without partial mutation. */
export function planInnFoodPurchase(
  state: InnTransactionState, item: ItemDefinition | undefined,
  allowedItemIds: readonly string[], maxHealth: number, inventoryLimit = 80,
): InnTransactionPlan {
  if (!item) return { success: false, reason: "invalid-item", nextState: state, preview: null };
  const allowed = allowedItemIds.includes(item.id) && item.type === "consumable";
  const preview = getInnFoodPreview(
    item, maxHealth, state.health, state.gold, state.inventoryCount, inventoryLimit, allowed,
  );
  if (!preview.canPurchase) return { success: false, reason: preview.reason, nextState: state, preview };
  return {
    success: true, reason: null,
    nextState: {
      ...state,
      gold: Math.max(0, Math.floor(state.gold)) - preview.price,
      inventoryCount: state.inventoryCount + 1,
    },
    preview,
  };
}

/** Bounded, session-local transaction-ID guard. Its receipts are never persisted. */
export type InnTransactionReservation = "reserved" | "duplicate" | "collision" | "invalid";
export function isValidInnTransactionId(transactionId: unknown): transactionId is string {
  return typeof transactionId === "string" && /^[a-zA-Z0-9:_-]{12,128}$/.test(transactionId);
}
export function createInnTransactionGuard(limit = 256) {
  const receipts = new Map<string, string>();
  const maxEntries = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : 256;
  return (transactionId: unknown, fingerprint: string, probe = false): InnTransactionReservation | "available" => {
    if (!isValidInnTransactionId(transactionId)) return "invalid";
    const prior = receipts.get(transactionId);
    if (prior !== undefined) return prior === fingerprint ? "duplicate" : "collision";
    if (probe) return "available";
    receipts.set(transactionId, fingerprint);
    while (receipts.size > maxEntries) {
      const oldest = receipts.keys().next().value;
      if (oldest === undefined) break;
      receipts.delete(oldest);
    }
    return "reserved";
  };
}


/** State machine for cancellable UI submissions before store commit. */
/** Prevents a stale UI callback from settling a newer player's submission. */
export function isInnUiSubmissionCurrent(activeTransactionId: string | null, callbackTransactionId: string): boolean {
  return activeTransactionId !== null && activeTransactionId === callbackTransactionId;
}

export type InnSubmissionStatus = "idle" | "pending" | "committed" | "cancelled";
export function createInnSubmissionController() {
  let status: InnSubmissionStatus = "idle";
  let activeId: string | null = null;
  return {
    begin(id: string): boolean {
      if (status === "pending" || !isValidInnTransactionId(id)) return false;
      status = "pending";
      activeId = id;
      return true;
    },
    canCommit(id: string): boolean {
      return status === "pending" && activeId === id;
    },
    cancel(id: string): boolean {
      if (status !== "pending" || activeId !== id) return false;
      status = "cancelled";
      activeId = null;
      return true;
    },
    commit(id: string): boolean {
      if (status !== "pending" || activeId !== id) return false;
      status = "committed";
      activeId = null;
      return true;
    },
    getStatus(): InnSubmissionStatus {
      return status;
    },
    reset(): void {
      if (status !== "pending") {
        status = "idle";
        activeId = null;
      }
    },
  };
}


export type AlmaInnCommitResult = {
  success: boolean;
  message: string;
  state: InnTransactionState;
  addedItemId: string | null;
};

export type AlmaInnPlayerFeedback = {
  success: boolean;
  message: string;
};

/** Translate the committed Store result into feedback using the actual state delta. */
export function formatAlmaInnPlayerFeedback(
  result: AlmaInnCommitResult,
  details: {
    targetId: string;
    itemName?: string;
    previousGold: number;
    previousHealth: number;
    price: number;
    restPrice?: number;
  },
): AlmaInnPlayerFeedback {
  if (result.success) {
    const spent = Math.max(0, details.previousGold - result.state.gold);
    if (result.addedItemId) {
      const itemName = details.itemName ?? result.addedItemId;
      return {
        success: true,
        message: `Megvetted: ${itemName}. Ár: ${spent} arany. A tárgy bekerült a táskádba.`,
      };
    }
    const restored = Math.max(0, result.state.health - details.previousHealth);
    return {
      success: true,
      message: `Egyórás pihenés: +${restored} HP. Levont ár: ${spent} arany. Új életerő: ${result.state.health}.`,
    };
  }

  const food = details.targetId.startsWith("buy:");
  switch (result.message) {
    case "full-health":
      return { success: false, message: "Teljes az életerőd, nincs szükséged alvásra. Nem történt levonás." };
    case "insufficient-gold":
      return food
        ? { success: false, message: `Nincs elég aranyad az étel megvásárlásához. Szükséges: ${details.price} arany.` }
        : { success: false, message: `A pihenés ára ${details.restPrice ?? 60} arany. Nincs elég aranyad.` };
    case "inventory-full":
      return { success: false, message: "A táskád megtelt (80/80). Nem történt levonás." };
    case "collision":
      return { success: false, message: "A tranzakcióazonosító egy másik fogadói művelethez tartozik." };
    case "duplicate":
      return { success: false, message: "Ezt a fogadói műveletet már feldolgoztuk. Nem történt újabb levonás." };
    case "invalid":
    case "invalid-payload":
      return { success: false, message: "A fogadói tranzakcióazonosító vagy a művelet érvénytelen." };
    case "invalid-item":
      return { success: false, message: "A kiválasztott étel nem vásárolható meg Almánál." };
    case "cancelled":
      return { success: false, message: "A fogadói műveletet megszakították a végrehajtás előtt. Nem történt levonás." };
    default:
      return { success: false, message: "Almánál kizárólag egyórás pihenés vagy engedélyezett ételvásárlás használható." };
  }
}

export function executeAlmaInnTransaction(
  state: InnTransactionState,
  args: {
    targetId: string;
    transactionId: unknown;
    npcId: string;
    functionId: string;
    allowedItemIds: readonly string[];
    items: readonly ItemDefinition[];
    maxHealth: number;
    restPrice?: number;
    inventoryLimit?: number;
  },
  reserve: (id: unknown, fingerprint: string, probe?: boolean) => string,
): AlmaInnCommitResult {
  // 1. Validate the operation target and identity payload without reserving an ID.
  if (!args || typeof args !== "object") {
    return { success: false, message: "invalid-payload", state, addedItemId: null };
  }
  const targetId = args.targetId;
  const validTarget = targetId === "rest"
    || (typeof targetId === "string" && targetId.startsWith("buy:") && targetId.length > 4);
  const validPayload = typeof args.npcId === "string" && args.npcId.length > 0
    && typeof args.functionId === "string" && args.functionId.length > 0
    && Array.isArray(args.allowedItemIds) && Array.isArray(args.items)
    && isValidInnTransactionId(args.transactionId);
  if (!validTarget || !validPayload) {
    return { success: false, message: "invalid-payload", state, addedItemId: null };
  }

  // 2. Build the exact business transaction plan first.
  const itemId = targetId.startsWith("buy:") ? targetId.slice(4) : null;
  const plan = targetId === "rest"
    ? planInnRest(state, args.maxHealth, args.restPrice ?? 60)
    : planInnFoodPurchase(
        state,
        args.items.find(candidate => candidate?.id === itemId),
        args.allowedItemIds,
        args.maxHealth,
        args.inventoryLimit ?? 80,
      );

  const fingerprint = `${args.npcId}|${args.functionId}|${targetId}`;

  // 3–4. On failed preflight, perform a read-only receipt lookup so an already
  // committed retry remains a deterministic duplicate/collision. This probe
  // never reserves a new ID; otherwise the original preflight failure is returned.
  if (!plan.success) {
    const priorResult = reserve(args.transactionId, fingerprint, true);
    if (priorResult === "duplicate" || priorResult === "collision") {
      return { success: false, message: priorResult, state, addedItemId: null };
    }
    return { success: false, message: plan.reason ?? "blocked", state, addedItemId: null };
  }

  // 5–6. Only a valid, successful plan reaches mutating ID reservation.
  const idResult = reserve(args.transactionId, fingerprint);
  if (idResult !== "reserved") {
    return { success: false, message: idResult, state, addedItemId: null };
  }

  // 7. The caller may apply this state only after this successful result.
  return {
    success: true,
    message: targetId === "rest" ? "rest" : "purchase",
    state: plan.nextState,
    addedItemId: itemId,
  };
}


/** Store-facing submission boundary: match pending ID, execute once, close lifecycle once. */
export function executeAlmaInnSubmission(
  controller: ReturnType<typeof createInnSubmissionController>,
  state: InnTransactionState,
  args: Parameters<typeof executeAlmaInnTransaction>[1],
  reserve: Parameters<typeof executeAlmaInnTransaction>[2],
): AlmaInnCommitResult {
  if (typeof args.transactionId !== "string" || !controller.canCommit(args.transactionId)) {
    return { success: false, message: "cancelled", state, addedItemId: null };
  }
  const result = executeAlmaInnTransaction(state, args, reserve);
  if (!controller.commit(args.transactionId)) {
    return { success: false, message: "cancelled", state, addedItemId: null };
  }
  return result;
}
