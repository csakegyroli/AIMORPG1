# Rovan — Evidence/source owner decision record

**Status:** DECISION REQUEST — NOT APPROVED; no implementation authority  
**Scope:** Shared Evidence/source vocabulary and read-access contract required before Rovan can consume records  
**Affected branch:** `watch-district/phase-2-rovan`  
**Related proposal:** `docs/ROVAN_EVIDENCE_SOURCE_ADAPTER_CONTRACT_PROPOSAL.md`

## 1. Decision boundary

This document converts the existing adapter proposal into explicit owner decisions. It does not create a runtime, schema, adapter, database migration, verifier, or permission system. Until the owner approves the contract and the source domains exist, Rovan remains unable to resolve the case or settle rewards.

## 2. Required reference envelope

Owner decision requested on the minimum reference envelope below:

| Field | Required meaning | Owner decision |
|---|---|---|
| `referenceId` | Stable, non-display identifier issued by the source domain | Approve / revise |
| `sourceType` | Controlled kind such as document, statement, shipment, manifest-line, inspection | Approve / revise |
| `sourceDomain` | Authoritative owning subsystem and district | Approve / revise |
| `sourceRecordVersion` | Optional immutable revision/version when the source can change | Approve / revise |
| `origin` / provenance | Issuer/author/source family and original record lineage | Approve / revise |
| `originalRecordRef` | Reference that can be resolved by its owning domain | Approve / revise |
| `availability` | Whether the original record can currently be resolved | Approve / revise |
| `authenticityState` | Source-domain authenticity result, separate from custody | Approve / revise |
| `independenceRef` | Authored source-family/group identity for statements | Approve / revise |
| `custodyEventRefs` | References to source-owned custody events, never copied events | Approve / revise |
| `revocationState` | Active, revoked, superseded, invalidated, or approved equivalent | Approve / revise |
| `caseRef` | Optional reference to a real authored/runtime Case owner | Approve / revise |
| `recordedAt` | Source-defined record/acquisition timestamp with explicit semantics | Approve / revise |

A display label, inventory item ID, quest ID, SideQuestRuntime ID, NPC ID, or arbitrary UI string must not be accepted as a stable source reference.

## 3. Provenance is not authenticity

**Provenance** answers where a record came from, who authored/issued it, and how it reached the current consumer. It establishes traceable origin, not truth.

Owner decision: require provenance to be supplied by the owning source domain and retain the original record reference. Watch must not infer origin from NPC biography, item ownership, a display name, or a narrative event.

## 4. Authenticity is not custody

**Authenticity** answers whether the source domain has validated the document/record as genuine under its issuer, seal, registry, or inspection rules.

**Custody** answers whether the relevant object or shipment passed through an adequately continuous, source-owned chain of custody.

Neither status implies the other. A continuous custody chain does not authenticate a document; an authentic document does not prove uninterrupted custody. Neither alone establishes guilt or the correctness of a case conclusion.

## 5. Admissibility and case conclusion

Owner decision requested: define admissibility separately from the three source properties above. Rovan may consume domain-verified facts, but only an authored case rule may decide whether the evidence combination supports success, partial outcome, or failure.

The source adapter must not decide guilt, reward eligibility, relationship changes, or case outcome. Rovan must not infer an outcome from the count of references alone.

## 6. Access permissions and cross-district reads

Owner decision requested for a least-privilege, read-only contract:

- Each source domain remains authoritative for its records and validation.
- Watch receives only the fields/references explicitly permitted for the Rovan case.
- A source reference does not grant permission to read the full underlying record.
- Cross-district access must specify the consuming case, permitted source types/fields, permitted operation (resolve/reference only), and audit expectation.
- Denied, unavailable, or out-of-scope access must remain distinguishable from a missing record; it must not be silently converted into verified or false evidence.
- No district may write to another district's source records through the Watch adapter.

No permission is granted by this proposal.

## 7. Revocation, supersession, and invalidation

Owner decision requested: source domains must be able to report revocation, supersession, withdrawal, deletion, or invalidation with a stable reference and reason/status metadata.

A previously verified reference must not remain silently usable after revocation. Consumers must re-check current source status at the point where a case outcome is committed. Historical audit must preserve that a record was once referenced without presenting it as currently valid.

## 8. Stable source-reference rules

Owner decision requested:

1. References are source-domain-issued and stable across reloads.
2. IDs are namespaced by owning domain/type where collisions are possible.
3. Revisions are explicit; a mutable record must not silently change the meaning of an old reference.
4. Null, empty, malformed, unresolved, or access-denied references are never verified.
5. The same source identity cannot be counted twice by changing its display label or wrapper reference.
6. Reference identity is distinct from the content payload and from a Case/Quest/SideQuest ID.

## 9. Shipment and manifest-line references

The approved Phase 2 architecture direction is one Damar-owned Shipment aggregate with a Shipment-scoped custody event log and line-level receipt. That approval does not mean the runtime is present.

Owner decision requested for Rovan's minimum shipment reference:

- canonical `shipmentId` owned by Damar;
- canonical `manifestLineId` scoped to that Shipment;
- source-defined line identity and receipt outcome/quantity where relevant;
- references to relevant Shipment-scoped custody event IDs;
- Damar-owned custody continuity/status result and any break/hold/rejection marker;
- no copied Shipment, manifest, or custody records in Watch.

A custody event reference must identify the Shipment to which it belongs. A line-level receipt must not be interpreted as acceptance of every line or the entire Shipment.

## 10. Vera inspection reference

Vera must provide a real inspection record with a stable source reference, source identity, original-record availability, inspection scope/result, and the source-domain status needed to establish whether the inspection is current and valid.

A dialogue line, NPC secret, journal entry, or item description is not an inspection record.

## 11. Statement independence

Owner decision requested: authored statements must expose stable statement IDs and an authored source-family/independence-group reference. Two statements from the same source family cannot satisfy a two-independent-source requirement. Different NPC names or two references to one record do not prove independence.

## 12. Failure semantics and auditability

Owner decision requested for explicit, non-interchangeable results at the boundary: missing, unresolved, access denied, unverified, verified, rejected, revoked, superseded, and source error (or an owner-approved equivalent vocabulary).

The boundary should preserve which source reference was checked, which source domain answered, and when it was checked. Errors must fail closed for case resolution and reward settlement. No status should be promoted by UI code or a client-authored flag.

## 13. Approval and implementation sequence

Owner decisions required before implementation:

1. Approve the reference envelope and ownership of the Case reference.
2. Approve provenance, authenticity, custody, admissibility, and revocation semantics.
3. Approve cross-district read permissions and audit behavior.
4. Confirm Damar's Shipment/manifest-line/custody runtime and stable IDs.
5. Confirm Vera's inspection record.
6. Confirm Lena's authenticated document record and the authored independent statement source.
7. Only then authorize a shared adapter implementation and Rovan integration on its existing branch.

**No approval is implied by review of this document.** No Evidence adapter, Evidence model, Shipment/Custody duplicate, authenticity verifier, permission engine, case resolver, or reward settlement is implemented here.