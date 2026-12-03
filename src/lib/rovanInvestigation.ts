import type { ShipmentState } from "./shipmentService";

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


export type RovanEvidenceRequirement = {
  id: string;
  label: string;
  source: string;
  detail: string;
  state: "missing" | "unverified" | "verified";
  referenceId: string | null;
  relatedReferenceIds?: string[];
};

const ROVAN_APPROACH_REQUIREMENTS: Record<RovanApproach, RovanEvidenceRequirement[]> = {
  formal_documents: [
    { id: "authenticated_document", label: "Hitelesített hivatalos irat", source: "Lena Varr / dokumentumforrás", detail: "Eredeti irathivatkozás és ellenőrzött kiállító, pecsét, valamint városi bejegyzés szükséges.", state: "missing", referenceId: null },
  ],
  independent_statements: [
    { id: "independent_statement_a", label: "Első független forrás", source: "Jóváhagyott vallomásforrás", detail: "Önálló forrásazonosítóval rendelkező vallomás szükséges.", state: "missing", referenceId: null },
    { id: "independent_statement_b", label: "Második, független forrás", source: "Másik jóváhagyott vallomásforrás", detail: "A második forrásnak az elsőtől függetlennek kell lennie; ugyanaz a forrás nem számítható kétszer.", state: "missing", referenceId: null },
  ],
  shipment_records: [
    { id: "shipment_manifest_line", label: "Damar-szállítmány és rakjegysor", source: "Kanonikus Shipment aggregate", detail: "A Damar által kezelt Shipment és a megfelelő manifest-line stabil hivatkozása szükséges.", state: "missing", referenceId: null },
    { id: "shipment_custody_refs", label: "Szállítmányhoz tartozó custody-események", source: "Shipment-scoped custody log", detail: "Csak a Shipment saját custody-eseményeire mutató hivatkozás használható; az esemény önmagában nem bizonyít bűnösséget.", state: "missing", referenceId: null },
    { id: "vera_inspection", label: "Vera vizsgálati hivatkozása", source: "Vera ellenőrzési rekordja", detail: "A specifikáció szerinti tárgyi út második, külön forrásból származó vizsgálati hivatkozása.", state: "missing", referenceId: null },
  ],
};

export type RovanInvestigationView = {
  caseState: "not_open" | "route_required" | "awaiting_sources" | "closed";
  title: string;
  detail: string;
  approach: RovanApproach | null;
  approachLabel: string | null;
  requirements: RovanEvidenceRequirement[];
  evidenceReferenceState: "not_applicable" | "missing" | "unverified" | "verified";
  canSubmitReport: false;
};

const ROVAN_APPROACH_LABELS: Record<RovanApproach, string> = {
  formal_documents: "Hivatalos iratok",
  independent_statements: "Független vallomások",
  shipment_records: "Szállítmány-nyilvántartás",
};

/** Derives player-facing progress from existing flags without inventing evidence records. */
export function getRovanInvestigationView(
  flags: Record<string, string | number | boolean>,
  shipmentState?: ShipmentState,
): RovanInvestigationView {
  const status = flags[ROVAN_CASE_FLAG_KEYS.status];
  const rawApproach = flags[ROVAN_CASE_FLAG_KEYS.approach];
  const approach = ROVAN_APPROACHES.includes(rawApproach as RovanApproach)
    ? (rawApproach as RovanApproach)
    : null;

  if (status === "closed") {
    return {
      caseState: "closed", title: "Az ügy lezárt állapotú",
      detail: "A jelenlegi ügyflag lezárt állapotot jelez. Újabb jelentés nem adható le.",
      approach, approachLabel: approach ? ROVAN_APPROACH_LABELS[approach] : null,
      requirements: approach ? ROVAN_APPROACH_REQUIREMENTS[approach] : [],
      evidenceReferenceState: "not_applicable", canSubmitReport: false,
    };
  }
  if (status !== "open") {
    return {
      caseState: "not_open", title: "Az ügyirat még nincs megnyitva",
      detail: "A nyomozás nem indult el; bizonyítékot vagy eredményt a játék nem állít.",
      approach: null, approachLabel: null, requirements: [],
      evidenceReferenceState: "not_applicable", canSubmitReport: false,
    };
  }
  if (!approach) {
    return {
      caseState: "route_required", title: "Válassz nyomozási irányt",
      detail: "Az ügy nyitott, de még nincs rögzített vizsgálati útvonal.",
      approach: null, approachLabel: null, requirements: [],
      evidenceReferenceState: "not_applicable", canSubmitReport: false,
    };
  }
  let requirements = ROVAN_APPROACH_REQUIREMENTS[approach];
  if (approach === "shipment_records") {
    const shipment = shipmentState
      ? Object.values(shipmentState.shipments).sort((a, b) => b.createdAt - a.createdAt)[0] ?? null
      : null;
    const line = shipment?.manifestLines[0] ?? null;
    const custodyEvent = line
      ? shipment?.custodyEvents.find(event => event.lineId === line.id) ?? null
      : null;
    requirements = [
      {
        id: "shipment_manifest_line",
        label: "Damar-szállítmány és rakjegysor",
        source: "Kanonikus Shipment aggregate",
        detail: line
          ? `Shipment: ${shipment!.id} · manifest line: ${line.id}. A rekord létezik, de nincs Rovan-ügyhöz rendelve vagy bizonyítékként hitelesítve.`
          : "A Damar Shipment runtime-ban nem található felhasználható szállítmány és manifest sor.",
        state: line ? "unverified" : "missing",
        referenceId: shipment?.id ?? null,
        relatedReferenceIds: line ? [line.id] : [],
      },
      {
        id: "shipment_custody_refs",
        label: "Szállítmányhoz tartozó custody-események",
        source: "Shipment-scoped custody log",
        detail: custodyEvent
          ? `Custody event: ${custodyEvent.id} · Shipment: ${shipment!.id} · line: ${line!.id}. A hivatkozás a Damar aggregate-ből származik, de az esemény nem igazolja önmagában az ügy tényállását.`
          : "A kiválasztott manifest sorhoz nem található custody-esemény.",
        state: custodyEvent ? "unverified" : "missing",
        referenceId: custodyEvent?.id ?? null,
        relatedReferenceIds: custodyEvent && shipment && line ? [shipment.id, line.id] : [],
      },
      {
        id: "vera_inspection",
        label: "Vera vizsgálati hivatkozása",
        source: "Vera ellenőrzési rekordja",
        detail: "A Vera által kezelt hiteles vizsgálati rekord még nem érhető el a jelenlegi runtime-ban.",
        state: "missing",
        referenceId: null,
      },
    ];
  }
  const evidenceReferenceState = requirements.some(item => item.state === "verified")
    ? "verified"
    : requirements.some(item => item.state === "unverified")
      ? "unverified"
      : "missing";
  return {
    caseState: "awaiting_sources", title: "További bizonyítékokra vár",
    detail: approach === "shipment_records" && evidenceReferenceState === "unverified"
      ? "A Damar Shipment aggregate, manifest-line és custody hivatkozásai elérhetők. Ezek forrásrekordok, nem hitelesített bizonyítékok; Vera vizsgálati rekordja és a közös adjudication továbbra is hiányzik. Az ügy ezért nem zárható le."
      : "A választott útvonal rögzítve van, de nem áll rendelkezésre minden szükséges, ellenőrizhető forráshivatkozás. Ezért sem sikeres, sem részleges, sem sikertelen következtetés nem állapítható meg.",
    approach, approachLabel: ROVAN_APPROACH_LABELS[approach],
    requirements,
    evidenceReferenceState, canSubmitReport: false,
  };
}
