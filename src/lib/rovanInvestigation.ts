export const ROVAN_CASE_ID = "rovan-missing-tax-shipment";
export const ROVAN_CASE_RUNTIME_ID = "sq-rovan-missing-tax-shipment";

export const ROVAN_CASE_FLAG_KEYS = Object.freeze({
  status: "watch.rovan.missing-tax-shipment.status",
  approach: "watch.rovan.missing-tax-shipment.approach",
});

export const ROVAN_APPROACHES = [
  "formal_documents",
  "independent_statements",
  "shipment_records",
] as const;

export type RovanApproach = (typeof ROVAN_APPROACHES)[number];

export type RovanActionResult = {
  success: boolean;
  code: string;
  message: string;
  flags: Record<string, string | number | boolean>;
};

export function resolveRovanInvestigationAction(
  flags: Record<string, string | number | boolean>,
  action: string,
): RovanActionResult {
  const status = flags[ROVAN_CASE_FLAG_KEYS.status];

  if (action === "open") {
    if (status === "open") {
      return { success: false, code: "already_open", message: "Rovan ügye már nyitva van.", flags };
    }
    if (status === "closed") {
      return { success: false, code: "already_closed", message: "Ez az ügy már lezárult.", flags };
    }
    return {
      success: true,
      code: "case_opened",
      message: "Rovan megnyitotta az eltűnt adószállítmány opcionális ügyiratát.",
      flags: { ...flags, [ROVAN_CASE_FLAG_KEYS.status]: "open" },
    };
  }

  if (action.startsWith("approach:")) {
    if (status !== "open") {
      return { success: false, code: "case_not_open", message: "Előbb nyisd meg Rovan ügyiratát.", flags };
    }
    const approach = action.slice("approach:".length);
    if (!ROVAN_APPROACHES.includes(approach as RovanApproach)) {
      return { success: false, code: "invalid_approach", message: "Ismeretlen nyomozási útvonal.", flags };
    }
    if (flags[ROVAN_CASE_FLAG_KEYS.approach] === approach) {
      return { success: false, code: "duplicate_approach", message: "Ezt a nyomozási irányt már kiválasztottad.", flags };
    }
    return {
      success: true,
      code: "approach_selected",
      message: "Rovan rögzítette a választott nyomozási irányt. A bizonyítékok vizsgálata még hátravan.",
      flags: { ...flags, [ROVAN_CASE_FLAG_KEYS.approach]: approach },
    };
  }

  if (action === "report") {
    return {
      success: false,
      code: "evidence_contract_unavailable",
      message: "A jelentés még nem adható le: nincs bekötve ellenőrizhető Evidence/Custody-hivatkozás. Rovan nem zár le ügyet pusztán egy választás alapján.",
      flags,
    };
  }

  return { success: false, code: "invalid_action", message: "Érvénytelen őrségi művelet.", flags };
}
