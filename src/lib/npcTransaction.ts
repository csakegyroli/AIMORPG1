export type NpcTransactionResult = { success: boolean; message: string };
export type NpcTransactionStatus = "executed" | "duplicate" | "collision" | "rejected" | "storage-error";
export type GuardedNpcTransactionResult = NpcTransactionResult & { status: NpcTransactionStatus };

type Receipt = {
  actionId: string;
  fingerprint: string;
  result: NpcTransactionResult;
  committedAt: number;
};
type ReceiptEnvelope = {
  version: 1;
  receipts: Receipt[];
};
type StorageLike = Pick<Storage, "getItem" | "setItem">;

const RECEIPT_KEY = "aimorpg-npc-transaction-receipts-v1";
const RECEIPT_VERSION = 1;

/**
 * Bounded, versioned client-persistent replay protection for NPC actions.
 * This is a local receipt journal, not server-side authority or a security boundary.
 */
export function createNpcTransactionGuard(
  maxReceipts = 128,
  storageOverride?: StorageLike | null,
) {
  const limit = Math.max(1, Math.min(512, Math.floor(maxReceipts)));
  let storage: StorageLike | null | undefined = storageOverride;

  const getStorage = (): StorageLike | null => {
    if (storage !== undefined) return storage;
    try {
      storage = typeof window !== "undefined" ? window.localStorage : null;
    } catch {
      storage = null;
    }
    return storage;
  };

  const receipts = new Map<string, Receipt>();
  const load = () => {
    const target = getStorage();
    if (!target) return;
    try {
      const raw = target.getItem(RECEIPT_KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || (parsed as ReceiptEnvelope).version !== RECEIPT_VERSION || !Array.isArray((parsed as ReceiptEnvelope).receipts)) return;
      for (const value of (parsed as ReceiptEnvelope).receipts) {
        if (!value || typeof value !== "object") continue;
        const receipt = value as Receipt;
        if (
          typeof receipt.actionId !== "string" ||
          receipt.actionId.length < 8 ||
          receipt.actionId.length > 160 ||
          typeof receipt.fingerprint !== "string" ||
          !receipt.result ||
          typeof receipt.result.success !== "boolean" ||
          typeof receipt.result.message !== "string" ||
          receipt.result.success !== true ||
          typeof receipt.committedAt !== "number" ||
          !Number.isFinite(receipt.committedAt)
        ) continue;
        receipts.set(receipt.actionId, receipt);
      }
      while (receipts.size > limit) {
        const oldest = receipts.keys().next().value;
        if (oldest === undefined) break;
        receipts.delete(oldest);
      }
    } catch {
      // A malformed or inaccessible receipt journal is ignored; the next successful
      // transaction will write a clean, versioned journal.
    }
  };

  const persist = (candidate: Map<string, Receipt>): boolean => {
    const target = getStorage();
    if (!target) return false;
    try {
      target.setItem(RECEIPT_KEY, JSON.stringify({
        version: RECEIPT_VERSION,
        receipts: Array.from(candidate.values()).slice(-limit),
      } satisfies ReceiptEnvelope));
      return true;
    } catch {
      return false;
    }
  };

  load();

  return {
    execute(
      actionId: string,
      fingerprint: string,
      operation: () => NpcTransactionResult,
    ): GuardedNpcTransactionResult {
      const id = typeof actionId === "string" ? actionId.trim() : "";
      if (id.length < 8 || id.length > 160 || !fingerprint || fingerprint.length > 1024) {
        return { success: false, message: "Hiányzó vagy érvénytelen tranzakcióazonosító.", status: "rejected" };
      }

      const previous = receipts.get(id);
      if (previous) {
        if (previous.fingerprint !== fingerprint) {
          return { success: false, message: "Tranzakcióazonosító-ütközés: ez az azonosító már más vásárlási adatokhoz tartozik.", status: "collision" };
        }
        return { ...previous.result, status: "duplicate" };
      }

      let result: NpcTransactionResult;
      try {
        result = operation();
      } catch {
        return { success: false, message: "A tranzakció előkészítése nem sikerült; a művelet nem került rögzítésre.", status: "rejected" };
      }
      if (!result.success) return { ...result, status: "rejected" };

      const receipt: Receipt = { actionId: id, fingerprint, result, committedAt: Date.now() };
      const candidate = new Map(receipts);
      candidate.set(id, receipt);
      while (candidate.size > limit) {
        const oldest = candidate.keys().next().value;
        if (oldest === undefined) break;
        candidate.delete(oldest);
      }
      if (!persist(candidate)) {
        return { success: false, message: "A vásárlási bizonylatot nem sikerült tartósan menteni. A vásárlás nem történt meg; próbáld újra.", status: "storage-error" };
      }
      receipts.clear();
      for (const [key, value] of candidate) receipts.set(key, value);
      return { ...result, status: "executed" };
    },
  };
}
