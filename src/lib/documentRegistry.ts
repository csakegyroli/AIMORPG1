import { ITEMS, LENA_DOCUMENT_SOURCES } from "./content";
import type { DocumentCustodyReference, DocumentRegistryState, DocumentVerificationRecord, InventoryItem, VerifiedDocumentReference } from "./types";
import type { ShipmentState } from "./shipmentService";

export type LenaDocumentView = {
  documentId: string; title: string; issuer: string | null; origin: string | null;
  itemId: string; sourceReference: string | null; issueData: string | null; sealIdentifier: string | null;
  authenticityStatus: "unverified" | "verified" | "rejected" | "inconclusive";
  custody: DocumentCustodyReference | null; custodyChain: DocumentCustodyReference[]; verification: DocumentVerificationRecord | null;
};

export function createInitialDocumentRegistryState(): DocumentRegistryState { return { verifications: {} }; }

export function normalizeDocumentRegistryState(raw: unknown): DocumentRegistryState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return createInitialDocumentRegistryState();
  const source = (raw as Record<string, unknown>).verifications;
  if (!source || typeof source !== "object" || Array.isArray(source)) return createInitialDocumentRegistryState();
  const known = new Set(LENA_DOCUMENT_SOURCES.map(record => record.documentId));
  const verifications: Record<string, DocumentVerificationRecord> = {};
  for (const [id, value] of Object.entries(source as Record<string, unknown>)) {
    if (!known.has(id) || !value || typeof value !== "object" || Array.isArray(value)) continue;
    const record = value as Record<string, unknown>;
    if (record.documentId !== id || !["unverified", "verified", "rejected", "inconclusive"].includes(String(record.status))) continue;
    if ([record.observedIssuer, record.observedOrigin, record.observedSeal, record.checkedAt, record.reason].some(v => typeof v !== "string")) continue;
    verifications[id] = record as unknown as DocumentVerificationRecord;
  }
  return { verifications };
}

function custodyFor(itemId: string, inventory: InventoryItem[], shipments: ShipmentState): DocumentCustodyReference | null {
  const instance = inventory.find(entry => entry.itemId === itemId);
  if (instance) return { kind: "player_inventory", referenceId: instance.instanceId, holder: "player_inventory" };
  for (const shipment of Object.values(shipments.shipments)) {
    const line = shipment.manifestLines.find(entry => entry.itemId === itemId);
    if (!line) continue;
    const event = shipment.custodyEvents.find(entry => entry.lineId === line.id) ?? null;
    return { kind: "shipment", referenceId: shipment.id, shipmentId: shipment.id, manifestLineId: line.id, custodyEventId: event?.id, holder: event?.toHolder ?? "unknown" };
  }
  return null;
}

function custodyChainFor(itemId: string, inventory: InventoryItem[], shipments: ShipmentState): DocumentCustodyReference[] {
  const instance = inventory.find(entry => entry.itemId === itemId);
  if (instance) return [{ kind: "player_inventory", referenceId: instance.instanceId, holder: "player_inventory" }];
  for (const shipment of Object.values(shipments.shipments)) {
    const line = shipment.manifestLines.find(entry => entry.itemId === itemId);
    if (!line) continue;
    const events = shipment.custodyEvents.filter(entry => entry.lineId === line.id);
    if (!events.length) return [{ kind: "shipment", referenceId: shipment.id, shipmentId: shipment.id, manifestLineId: line.id, holder: "unknown" }];
    return events.map(event => ({ kind: "shipment" as const, referenceId: shipment.id, shipmentId: shipment.id, manifestLineId: line.id, custodyEventId: event.id, holder: event.toHolder }));
  }
  return [];
}

export function getDocumentRegistryView(state: DocumentRegistryState, inventory: InventoryItem[], shipments: ShipmentState): LenaDocumentView[] {
  return LENA_DOCUMENT_SOURCES.map(source => {
    const item = ITEMS.find(candidate => candidate.id === source.itemId);
    const verification = state.verifications[source.documentId] ?? null;
    return {
      documentId: source.documentId, title: item?.name ?? source.itemId, issuer: source.issuer,
      origin: item?.origin ?? null, itemId: source.itemId, sourceReference: source.sourceReference,
      issueData: source.issueData, sealIdentifier: source.sealIdentifier,
      authenticityStatus: verification?.status ?? "unverified",
      custody: custodyFor(source.itemId, inventory, shipments), custodyChain: custodyChainFor(source.itemId, inventory, shipments), verification,
    };
  });
}

export function evaluateDocumentAuthenticity(input: {
  documentId: string; observedIssuer: string; observedOrigin: string; observedSeal?: string;
  sources?: typeof LENA_DOCUMENT_SOURCES;
}): DocumentVerificationRecord {
  const source = (input.sources ?? LENA_DOCUMENT_SOURCES).find(record => record.documentId === input.documentId);
  const item = source ? ITEMS.find(candidate => candidate.id === source.itemId) : undefined;
  let status: DocumentVerificationRecord["status"] = "inconclusive";
  let reason = "A forrásrekord hiányos: a kibocsátó vagy az eredet nincs authored módon rögzítve.";
  if (!source || !source.sourceReference || !item?.origin) {
    reason = "Hiányzó eredeti forráshivatkozás vagy eredetadat; hitelesítés nem állapítható meg.";
  } else if (!source.issuer) {
    reason = "A forrás nem nevezi meg a kibocsátót. A játékos megfigyelése önmagában nem pótolja az issuer-rekordot.";
  } else if (input.observedIssuer.trim() !== source.issuer || input.observedOrigin.trim() !== item.origin) {
    status = "rejected";
    reason = "A megfigyelt kibocsátó vagy eredet eltér a hiteles forrásrekordtól.";
  } else if (source.sealIdentifier && (input.observedSeal ?? "").trim() !== source.sealIdentifier) {
    status = "rejected";
    reason = "A megfigyelt pecsétazonosító eltér a forrásrekordtól.";
  } else {
    status = "verified";
    reason = source.sealIdentifier
      ? "A kibocsátó, az eredet és a pecsétazonosító egyezik az authored forrásrekorddal."
      : "A kibocsátó és az eredet egyezik az authored forrásrekorddal; a forrás nem tartalmaz pecsétazonosítót.";
  }
  return {
    documentId: input.documentId, status, observedIssuer: input.observedIssuer.trim(),
    observedOrigin: input.observedOrigin.trim(), observedSeal: (input.observedSeal ?? "").trim(),
    checkedAt: new Date().toISOString(), reason,
  };
}

export function getVerifiedRovanDocumentReferences(state: DocumentRegistryState, inventory: InventoryItem[], shipments: ShipmentState): VerifiedDocumentReference[] {
  return LENA_DOCUMENT_SOURCES.flatMap(source => {
    if (!source.rovanCaseEligible || !source.issuer || !source.sourceReference) return [];
    const verification = state.verifications[source.documentId];
    if (verification?.status !== "verified") return [];
    const custody = custodyFor(source.itemId, inventory, shipments);
    if (!custody) return [];
    return [{
      type: "authenticated_document" as const, documentId: source.documentId, issuer: source.issuer,
      sourceReference: source.sourceReference, authenticityStatus: "verified" as const,
      custodyReference: custody, sourceItemId: source.itemId,
    }];
  });
}
