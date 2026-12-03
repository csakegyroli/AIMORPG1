export type NpcTransactionResult = { success: boolean; message: string };

type Receipt = {
  fingerprint: string;
  result: NpcTransactionResult;
};

/**
 * Session-only replay protection for low-risk single-player NPC actions.
 * This is not a security boundary or durable/server-authoritative settlement.
 */
export function createNpcTransactionGuard(maxReceipts = 256) {
  const receipts = new Map<string, Receipt>();
  const limit = Math.max(1, Math.floor(maxReceipts));

  return {
    execute(
      transactionId: string,
      fingerprint: string,
      operation: () => NpcTransactionResult,
    ): NpcTransactionResult {
      const id = typeof transactionId === "string" ? transactionId.trim() : "";
      if (id.length < 8 || id.length > 160) {
        return { success: false, message: "Hiányzó vagy érvénytelen műveletazonosító. Válaszd ki újra a műveletet." };
      }

      const previous = receipts.get(id);
      if (previous) {
        if (previous.fingerprint !== fingerprint) {
          return { success: false, message: "Ez a műveletazonosító már egy másik művelethez tartozik. Válaszd ki újra a célpontot." };
        }
        return {
          ...previous.result,
          message: previous.result.success
            ? `${previous.result.message} (Ezt a műveletet már végrehajtottuk; nem ismételtük meg.)`
            : previous.result.message,
        };
      }

      const result = operation();
      if (result.success) {
        receipts.set(id, { fingerprint, result });
        while (receipts.size > limit) {
          const oldest = receipts.keys().next().value;
          if (oldest === undefined) break;
          receipts.delete(oldest);
        }
      }
      return result;
    },
  };
}
