# Lena Varr — document registry implementation notes

- Branch base: `watch-district/phase-2-rovan` at `c0e02cb278053197b440629bb78e016355380bc0`.
- The registry is built only from existing authored item records: streetMap, watchSeal, matchLedger, sealedLedger, guildPermit, blackCoinLedgerFragment, promissoryNote, patronInvitation, debtMarker, courtInvitation, royalArchiveCopy, navigatorChart, royalTransitPass.
- Stable document IDs are registry identifiers derived from the existing item IDs. They do not create new Canon documents.
- The current item sources do not author an issuer for these records; issue metadata is absent. The black ledger fragment only describes a black-edged mark; it is not an authored seal identifier, so no seal value is registered. Therefore live registry entries cannot become verified merely from player-entered observations; incomplete issuer/source data resolves to `inconclusive`.
- Verification status is separate from custody. Custody is read only from player inventory item instances or the existing Shipment aggregate, manifest lines and custody events. No custody engine or Evidence database is added.
- A typed `VerifiedDocumentReference` and `getVerifiedRovanDocumentReferences` boundary is provided. No current authored source is marked Rovan-case eligible, so the returned set is intentionally empty until a canonical link and issuer data are authored/approved.
- Runtime tests use synthetic fixtures only to test valid/rejected/inconclusive evaluator branches; fixtures are not game content. UI contract test is static and is not represented as browser E2E.
- This is not a completion claim: live successful verification, Rovan handoff and real-browser E2E remain blocked by missing authored issuer/issue/seal metadata and explicit case linkage.
