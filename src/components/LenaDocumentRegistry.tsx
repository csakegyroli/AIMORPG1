"use client";

import { useMemo, useState } from "react";
import { getDocumentRegistryView, getVerifiedRovanDocumentReferences } from "@/lib/documentRegistry";
import type { GameState } from "@/lib/store";

export function LenaDocumentRegistry({ game, notify }: { game: GameState; notify: (message: string) => void }) {
  const records = useMemo(() => getDocumentRegistryView(game.documentRegistryState, game.inventory, game.shipments), [game.documentRegistryState, game.inventory, game.shipments]);
  const [observations, setObservations] = useState<Record<string, { issuer: string; origin: string; seal: string }>>({});
  const update = (id: string, key: "issuer" | "origin" | "seal", value: string) => setObservations(current => { const previous = current[id] ?? { issuer: "", origin: "", seal: "" }; return { ...current, [id]: { ...previous, [key]: value } }; });
  const verify = (record: typeof records[number]) => {
    const observed = observations[record.documentId] ?? { issuer: "", origin: "", seal: "" };
    const encode = (value: string) => encodeURIComponent(value);
    const result = game.useNpcFunction("lena", "fn-lena", `lena:verify:${record.documentId}:${encode(observed.issuer)}:${encode(observed.origin)}:${encode(observed.seal)}`);
    notify(result.message);
  };
  const statusLabel = (status: string) => status === "verified" ? "Hitelesített" : status === "rejected" ? "Elutasított" : status === "inconclusive" ? "Nem eldönthető" : "Ellenőrizetlen";
  return <section className="rovan-investigation-panel lena-document-registry" aria-label="Lena Varr dokumentumregisztere">
    <div className="function-section-head"><div><span>VÁROSI IRATREGISZTER</span><strong>Dokumentumok és eredetvizsgálat</strong></div><small>{records.length} bejegyzés</small></div>
    <p>Lena csak a meglévő authored item-forrásokat tartja nyilván. A hiányzó kibocsátó-, eredet- vagy pecsétadatot nem egészíti ki feltételezéssel.</p>
    <div className="eye-record-list">{records.map(record => {
      const observed = observations[record.documentId] ?? { issuer: "", origin: "", seal: "" };
      return <article key={record.documentId} className="lena-document-record">
        <div className="eye-record-meta"><span>{statusLabel(record.authenticityStatus)}</span><code>{record.documentId}</code></div>
        <h4>{record.title}</h4>
        <p><b>Kibocsátó:</b> {record.issuer ?? "Nincs authored issuer-adat"}</p>
        <p><b>Eredet:</b> {record.origin ?? "Nincs authored eredetadat"}</p>
        <p><b>Forrás:</b> {record.sourceReference ?? "Hiányzik"} · <b>Item:</b> {record.itemId}</p>
        <p><b>Kiadás:</b> {record.issueData ?? "Nincs authored kiadási adat"} · <b>Pecsét/azonosító:</b> {record.sealIdentifier ?? "Nincs authored pecsétadat"}</p>
        <p><b>Custody-lánc:</b> {record.custodyChain.length ? record.custodyChain.map((entry, index) => `${index + 1}. ${entry.holder} · ${entry.referenceId}${entry.manifestLineId ? ` · ${entry.manifestLineId}` : ""}${entry.custodyEventId ? ` · ${entry.custodyEventId}` : ""}`).join(" → ") : "Nincs inventory- vagy Shipment-példány"}</p>
        {record.verification && <p><b>Utolsó ellenőrzés:</b> {record.verification.reason}</p>}
        <details><summary>Összehasonlítás és hitelesítés</summary>
          <label>Kibocsátó a vizsgált példányon<input value={observed.issuer} onChange={event => update(record.documentId, "issuer", event.target.value)} placeholder="A példányon olvasható kibocsátó" /></label>
          <label>Eredet / nyilvántartási hely<input value={observed.origin} onChange={event => update(record.documentId, "origin", event.target.value)} placeholder="A példányon feltüntetett eredet" /></label>
          {record.sealIdentifier && <label>Pecsétazonosító<input value={observed.seal} onChange={event => update(record.documentId, "seal", event.target.value)} placeholder="A pecsét leírása" /></label>}
          <button className="gold-button" type="button" onClick={() => verify(record)}>Összehasonlítás Lenával</button>
        </details>
      </article>;
    })}</div>
    <p><b>Rovan átadható hitelesített dokumentumai:</b> {getVerifiedRovanDocumentReferences(game.documentRegistryState, game.inventory, game.shipments).length === 0 ? "Jelenleg nincs ügyhöz rendelt, hitelesített és custody-val rendelkező dokumentum." : `${getVerifiedRovanDocumentReferences(game.documentRegistryState, game.inventory, game.shipments).length} hitelesített hivatkozás átadható.`}</p>
  </section>;
}
