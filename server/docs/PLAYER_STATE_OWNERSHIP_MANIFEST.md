# B.0.1 Player State Ownership Manifest

This file is the field-level ownership contract implemented by the shared backend.
The JSON snapshot remains a compatibility artifact and is never an alternate runtime writer.

| Field group | Canonical owner in B.0.1 | Runtime writer | Import/export mapping | Excluded from PlayerAuxState |
|---|---|---|---|---|
| Account identity and session | Existing `User` / `Session` | Existing AuthService | Existing account/session flow | All account credentials and session tokens |
| Character identity and progression | `PlayerCharacter` | Player commands; legacy import only initializes a new legacy slot | name, avatar, level, XP, health, development points, region, baseStats, version | All fields are normalized columns |
| Inventory and equipment | `ItemInstance` | InventoryService / EquipmentService through CommandExecutor | One record per instance; `location` and `equippedSlot` distinguish inventory/equipped | Item IDs, instance IDs, slot mapping |
| Gold and diamonds | `CurrencyAccount` + append-only `CurrencyLedgerEntry` | EconomyService inside CommandExecutor transactions | Initial legacy balance creates account plus opening ledger entry | gold, diamonds, currency balances |
| Quest runtime | `PlayerAuxState` (temporary B.0.1 owner) | Legacy import initially; future Quest domain transfer requires expand/import/verify/cutover | `questStatus`, `regionAccess`, main/side quest tracking fields | No currency or item data |
| Relationship runtime | `PlayerAuxState` (temporary B.0.1 owner) | Legacy import initially; future Relationship domain transfer requires approval | `relationships`, `relationshipFacets` | No currency or item data |
| Narrative and world memory | `PlayerAuxState` (temporary B.0.1 owner) | Legacy import initially; future Narrative domain transfer requires approval | `narrativeState`, `worldMemories`, `journal`, `gmMessages`, `npcStates` | Shipment and Market state |
| Shipment / manifest / custody | Damar Shipment domain, not implemented in B.0.1 | Existing Damar rules remain authoritative until separately approved backend migration | Preserved verbatim in GameSave snapshot; normalization/validation uses the canonical alpha.26 shipment migration code | Never merged into PlayerAuxState |
| Market demand / listing / stock / transactions | Future Market domain | Not written by B.0.1 | Preserved only in GameSave snapshot pending Market domain | Never merged into PlayerAuxState |
| Temporary buffs and expiry | Future buff-owning domain | Not written by B.0.1 | Preserved only in GameSave snapshot pending owner-domain migration | Never merged into PlayerAuxState |
| Legacy snapshot | `GameSave` | Legacy import and existing snapshot-only API | Original JSON payload plus stable snapshot fingerprint; multiple snapshots may link to one character | Never used to overwrite authoritative runtime state |

## PlayerAuxState explicit allowlist (schema version 1)

- `questStatus`
- `regionAccess`
- `relationships`
- `relationshipFacets`
- `narrativeState`
- `worldMemories`
- `npcStates`
- `journal`
- `gmMessages`
- `mainQuestFollowing`
- `followedChapter`
- `trackedQuestId`
- `trackedSideQuestId`

The import adapter constructs this object field-by-field. Unknown snapshot keys are not copied.
The following fields are explicitly forbidden: `gold`, `diamonds`, `inventory`, `equipment`,
`shipments`, `marketDemand`, `temporaryStatBuffs`, and `temporaryItemBuffs`.

Any ownership transfer requires a reviewed manifest change and an expand → import → verify → cutover
sequence. No durable dual-write is permitted.
