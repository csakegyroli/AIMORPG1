# Őrségi Negyed — fejlesztési munkanapló

## 2026-12-01 — Rovan — első implementációs munkacsomag

- **Aktív NPC:** Rovan
- **Fejlesztői branch:** `watch-district/phase-2-rovan`
- **Specifikációs referencia:** `watch-district/phase-1-specification` (nem módosult)
- **Kiinduló commit:** `9d63f58eeae946409f0dcaf8f1684447821b2c69`
- **Implementációs commit:** `9e0a3e46d3ac96329aa974c25d5c11311a10989e`
- **Teszt-harness javító commit:** `a8b1191bf44acb7a4865c3e485010411e98999ff`

### Elkészült

- Rovan `fn-rovan` funkciója külön, célzott store-ágat kapott; nem fut át a korábbi általános security szolgáltatáskezelőn.
- Az opcionális „Az eltűnt adószállítmány” ügy egy authored, dinamikus `SideQuestRuntime` rekordként nyílik meg.
- Az ügy státusza és a választott nyomozási irány a meglévő `DynamicWorldLayer.flags` mezőiben tárolódik.
- Három nyomozási irány választható: hivatalos iratok, független vallomások, szállítmány-nyilvántartás.
- Az ismételt ügymegnyitás, a lezárt runtime rekord, a még meg nem nyitott ügy, az ismeretlen irány és az ismételt irányválasztás kezelve van.
- A Rovan NPC-funkció UI-ja megjeleníti az ügy státuszát, a választható irányokat és a bizonyítéki integráció állapotát.
- A célzott Rovan smoke teszt bekerült az `npm test` parancsba.

### Módosított fájlok

- `src/lib/store.ts`
- `src/lib/rovanInvestigation.ts` (új)
- `src/components/GameClient.tsx`
- `scripts/rovan-smoke.cjs` (új)
- `package.json`

### Ismert korlátozás / fennmaradó feladat

Az alpha.26 forrásban nincs megvalósított közös Shipment/Custody runtime vagy elfogadott Evidence-hivatkozási szerződés. A Damar-dokumentum jóváhagyott architekturális irányt rögzít, nem kész futásidejű implementációt. Emiatt ebben a munkacsomagban nincs bizonyíték-hitelesítés, custody-validáció, forrásfüggetlenség-ellenőrzés vagy ügyjelentés/lezárás. A jelentés leadása szándékosan visszautasított; a játék nem jelez hamis sikert. A következő Rovan-munkacsomagban ezt a közös függőséget kell integrálni, amint a tényleges szerződés és runtime elérhető.

### Tesztállapot

- A célzott smoke tesztek megírásra és az `npm test` futtatási láncába bekötésre kerültek.
- **A smoke teszt, TypeScript lint és build ebben a munkamenetben nem futott le.** Sikeres tesztfutás nincs állítva.
- A 60 fő küldetés és a védett NPC-hookok forrásfájljai nem módosultak; külön teljes regressziós futtatás nem történt.

### Következő lépés

Rovan bizonyíték- és Shipment/Custody-integrációjának folytatása a meglévő közös szerződés forrásellenőrzése után. Lena implementációja nem kezdődött el.


## 2026-12-03 — Rovan — második implementációs hullám

- **Aktív NPC:** Rovan
- **Aktív branch:** `watch-district/phase-2-rovan`
- **Kiinduló HEAD:** `e0d51b4439746f319573670e744d9eef91ed25c8`
- **Specifikációs referencia:** `watch-district/phase-1-specification` (csak olvasva; nem módosult)

### Forrásellenőrzés és architekturális állapot

- A Phase 1 Watch specifikáció 10. és 12. fejezete alapján a három útvonal követelményei: hitelesített hivatalos irat; két egymástól független vallomásforrás; illetve kanonikus Damar Shipment/manifest-line, Shipment-scoped custody-hivatkozások és Vera vizsgálati rekordja.
- A `docs/PHASE2_OWNER_DECISION_ALIGNMENT.md` megerősíti a Shipment aggregate + Shipment-scoped custody log modellt, de a Watch Evidence Reference mezőit és provenance/admissibility szabályait továbbra is nyitott központi döntésként kezeli.
- A Rovan branch és a Gate City `phase-2-alma` branch forrásfájának ellenőrzése során nem találtam megvalósított Shipment/Custody runtime-ot vagy közös Case/Evidence forrásadaptert. A Shipment architektúra jóváhagyott irány, nem kész integráció.
- A `watchSeal` item definíciója önmagában nem hitelesített bizonyíték, és a főquestekhez is kapcsolódik; nem használtam Rovan bizonyítékaként.

### Tényleges implementáció

- A meglévő `DynamicWorldLayer.flags` alapján új, tisztán származtatott Rovan ügyállapot-nézet készült; nem keletkezik új mentett state vagy Evidence-modell.
- A három útvonal külön megjeleníti a specifikációban megnevezett szükséges forráshivatkozásokat.
- A felület különbséget tesz a még meg nem nyitott ügy, a még ki nem választott útvonal és a forráshivatkozásokra váró nyomozás között.
- A bizonyítékot nem olvasottnak/ellenőrzöttnek jelöli, és nem állít sikeres, részleges vagy sikertelen következtetést hiányzó adatok mellett.
- A jelentés leadása továbbra is blokkolt; a SideQuestRuntime opportunity/runtime ID nem kerül Case ID-ként vagy Evidence ID-ként újraértelmezésre.
- Nem módosult a közös Shipment/Custody szerződés, a Canon, a Dynamic Layer definíciója, a 60 fő küldetés, a mentési séma vagy más városrész kódja.

### Módosított forrásfájlok

- `src/lib/rovanInvestigation.ts`
- `src/components/GameClient.tsx`
- `scripts/rovan-smoke.cjs`
- `docs/development-reports/WATCH_DISTRICT_DEVELOPMENT_LOG.md`

### Működő játékbeli eredmény

A játékos az ügy megnyitása és az útvonal kiválasztása után útvonal-specifikus követelménylistát lát. A UI nem mutatja bizonyítottnak a következtetést, és egyértelműen jelzi, hogy mely közös hivatkozások nem érhetők el a jelenlegi runtime-ban. A nyomozás még nem zárható le.

### Tesztállapot

- A Rovan smoke teszt bővült az összes útvonal követelménylistájának, az állapot-származtatásnak, a jelentés blokkolásának és a UI visszajelzésének ellenőrzésével.
- **A smoke teszt, lint és build ebben a munkamenetben nem futott le.** Sikeres futás nincs állítva.

### Blokkolt integrációk és fennmaradó feladat

- Közös Evidence Reference/source adapter és Case-hivatkozási szerződés: központi döntés és implementáció szükséges.
- Damar Shipment aggregate és Shipment-scoped custody runtime: a jóváhagyott architektúra szerint megvalósítandó/branchbe integrálandó, jelenleg nem elérhető a Rovan branchből.
- Lena hitelesített dokumentum- és városi bejegyzés-ellenőrzési rekordja, független vallomásforrás-regiszter, Vera vizsgálati rekordja: hiányzó forrásrendszerek.
- A források megérkezése után: evidence deduplikáció, forrásfüggetlenség, custody-break, hitelesség, authored case key-hez illeszkedő következtetés, siker/részleges/kudarc állapotok, egyszeri XP/access reward és report idempotencia tesztelése.

### Következő lépés

A közös Evidence/source adapter és a Damar Shipment/Custody runtime elérhetővé válása után Rovan tényleges bizonyítékfeloldásának befejezése. **Lena implementációja nem kezdődött el.**


## 2026-12-03 — Rovan — second wave validation and integration preparation

- **Branch:** `watch-district/phase-2-rovan`
- **Starting HEAD:** `5f69bcf6083bd9f7807e337dc0c9b2ae0a093b62`
- **Main at audit:** `2190291a6a58fe907f5aa737e4c466a6f334a08c`
- **Main divergence:** 11 commits ahead / 2 behind; merge base `894e9606fa84f5d609d810152e326b1cfae09b18`
- **Main-only commits inspected:** `076239c4e6c0aeffd698520125882a61c939f1d9`, `2190291a6a58fe907f5aa737e4c466a6f334a08c`

### Evidence/source audit

- No shared Case/Evidence registry or source adapter exists in the Rovan branch.
- No Shipment aggregate, manifest-line runtime or Shipment-scoped custody event log exists in the inspected Gate City `phase-2-alma` source branch either. ADR-P2-002/003 are approved architecture decisions, not implemented runtime code.
- No document-instance authenticity verifier / issuer-seal-registry result was found. `watchSeal` remains an ordinary item definition and is not accepted as authenticated evidence.
- Existing NPC stories are narrative biography, not authored witness statements; no statement registry or independence-group IDs exist.
- No Vera inspection record with a stable runtime reference was found.
- Therefore all current Rovan source requirements remain **missing**, no source is verified, and no evidence resolution/outcome/reward/closure is performed.

### Implemented changes in this slice

- Rovan route requirements now expose explicit `missing` / `unverified` / `verified` vocabulary and nullable reference slots. Current authored results remain `missing` with null references because no source adapter exists.
- UI differentiates missing source records from present-but-unverified records and verified records; the current branch truthfully displays missing sources.
- Rovan smoke assertions cover missing states, null references and no duplicate witness reference identity being counted as two distinct records. This does not claim that actual witness independence is implemented.
- Added `docs/ROVAN_EVIDENCE_SOURCE_ADAPTER_CONTRACT_PROPOSAL.md` as a proposal only; no common schema/runtime is added.
- Added `.github/workflows/phase2-validation.yml`, matching the shared Phase 2 pipeline: Node 22, npm ci, focused Rovan smoke, npm test, lint, build.

### Main integration plan

The two main-only commits modify only `docs/OUTSKIRTS_PHASE1_SHARED_ARCHITECTURE.md`. Commit 076239c adds approved ADR-P2-001..005, including Shipment aggregate + Shipment-scoped custody log and line-level receipt. Commit 2190291 reconciles the open decision list with those approvals. The same document continues to mark Evidence/provenance and cross-district permissions open and explicitly prohibits automatic merge/cherry-pick. No merge, rebase, cherry-pick or main modification occurred. After owner approval, integrate only the two documentation hunks through a deliberate three-way document reconciliation; do not merge main wholesale.

### Tests

- The focused Rovan smoke test was expanded for missing source states and null references.
- The full CI workflow was added; its presence is not a test result.
- Local execution of npm test, npm run lint and npm run build was unavailable in this GitHub-only editing session. Await the branch push workflow run; report its actual conclusion separately.

### Remaining dependencies

- Owner approval of the shared Evidence/source adapter vocabulary and Case reference owner.
- Damar implementation of the approved Shipment aggregate, manifest-line and Shipment-scoped custody log.
- Lena document authentication source, authored independent statement records/independence IDs, and Vera inspection record.
- After source adapters exist: authenticity/provenance/custody/independence validation, correct-case conclusion resolver, success/partial/failure states, reward idempotency, duplicate report and reload tests.

**Rovan remains IN PROGRESS. Lena has not been started.**


### CI follow-up — run results and validation fixes (2026-12-03)

- **Run 47074023978** on `9ee5ad2a2d4aeb2e942e16983ee9a1ed9b7e03b1`: focused Rovan smoke failed because the new assertions referenced witness/shipment view variables before declaration. Corrected ordering in commit `9f7b7fafc12271bf68cda845112d38b0330974e7`.
- **Run 47074078874** on `9f7b7fafc12271bf68cda845112d38b0330974e7`: focused Rovan smoke passed. Full `npm test` then exposed a stale assertion in `scripts/smoke-test.cjs` that still expected the old test script without `rovan-smoke.cjs`. Updated the expected command in commit `2f2620d2b7e8991fc787696984a422a7b47f7f87`.
- **Run 47074219060** on `2f2620d2b7e8991fc787696984a422a7b47f7f87`: focused Rovan smoke passed and full `npm test` passed. `npm run lint` failed with existing TypeScript errors in `GameClient.tsx` at lines 413, 414, 421, 422, 677 and 678. The corresponding source expressions are also present in the inspected `main` version; they are outside the Rovan patch and were not changed. The build step was skipped because the workflow stopped after lint failure.
- Updated the workflow so production build runs with `if: always()`, allowing its result to be collected even when the baseline type-check errors remain. A new workflow run is required for the final build result.

**Current verified test status:** focused Rovan smoke PASS; full npm test PASS; TypeScript lint FAIL on pre-existing GameClient errors; production build pending a workflow run with the always-run build step.


### Final CI result — run 47074397076 (2026-12-03)

**Validated commit:** `46365bc43b4dbef1ba6a27dca41cb13620365b9f`

| Check | Result | Detail |
|---|---|---|
| Focused Rovan smoke | PASS | Rovan state, route requirements, missing references and UI guards passed |
| Full `npm test` | PASS | Includes project smoke/security/visual suites and `rovan-smoke.cjs` |
| `npm run lint` | FAIL | Existing TypeScript errors in `GameClient.tsx` lines 413–414, 421–422, 677–678 |
| `npm run build` | FAIL | Next optimized compilation succeeded; TypeScript validation then failed on the same errors |

The failing TypeScript expressions at the cited lines were compared with the current `main` version and are already present there; no Rovan code introduced those expressions. They were deliberately not changed in this NPC-scoped work package. The workflow now executes build even after lint failure, so both results are visible. No green build/lint claim is made.

**Current validation conclusion:** Rovan-specific smoke and the full npm test suite pass. Project-wide type-check and production build remain blocked by the pre-existing GameClient typing errors above. Rovan's actual evidence resolution remains blocked by missing shared source runtimes; no outcome/reward/closure is claimed.


## 2026-12-03 — Rovan safe continuation (owner dispatch)

- **Starting HEAD verified:** `24ae6064be94491448bf9e7a84d4211482795a58`
- **Current branch:** `watch-district/phase-2-rovan`
- **Main reference:** `2190291a6a58fe907f5aa737e4c466a6f334a08c` (read-only)
- **NPC scope:** Rovan only; Lena Varr was not started.

### Safe work completed

- Preserved all three existing investigation routes: `formal_documents`, `independent_statements`, and `shipment_records`.
- Extended `scripts/rovan-smoke.cjs` with regression assertions that every currently null/absent source reference remains `missing`, never `verified`; each route remains `awaiting_sources`; and report submission is rejected without changing the open-case flags.
- Added a scoped source guard asserting that the Rovan case handler itself does not call XP/reward settlement or mutate currency, inventory, or reward-roll state.
- Added UI source assertions for the separate missing/unverified explanations and the statement that a verified evidence indication requires an adapter-checked source reference.
- Reviewed the player-facing text at `GameClient.tsx`: missing means the source record is absent from the current runtime; unverified means a record exists but authenticity/origin has not been checked. The current authored route requirements remain missing with null references.
- Added `docs/ROVAN_EVIDENCE_SOURCE_OWNER_DECISION.md`, a decision request only. It covers the minimum reference envelope, provenance vs authenticity vs custody, admissibility, cross-district read permissions, revocation, stable references, Damar Shipment/manifest-line/custody expectations, Vera inspection, statement independence, failure semantics and approval order. It does not authorize implementation.

### TypeScript comparison — no fix copied

- Borin's current `GameClient.tsx` uses type assertions for `req.stat` against `keyof ReturnType<typeof questEffectiveStats>` and `req.npcId` against `keyof GameState["relationships"]` in the requirement check and label expressions. These are compile-time assertions; they do not validate unknown runtime keys.
- Miri's current `GameClient.tsx` casts `cfg.places` and `cfg.rumors` through `unknown` to `Record<string,string[]>` before indexing by `district.id`. This also changes compile-time typing only; runtime lookup and the `?? []` fallback are unchanged.
- The Rovan branch still has the corresponding uncast expressions at the previously reported diagnostics. The comparison does not establish that either branch's cast is a canonical approved fix. No cast was copied and no TypeScript source was modified.

### Validation status — not executed in this environment

- `npm ci`: **NOT RUN**.
- `node scripts/rovan-smoke.cjs`: **NOT RUN**.
- `npm test`: **NOT RUN**.
- GitHub Actions lookup for the new commit returned no workflow run. A local clone attempt could not resolve `github.com`, so dependencies could not be installed and commands could not be executed in this session.
- `npm run lint` and `npm run build`: intentionally not run, because no canonical shared TypeScript fix was approved and applied to this branch.

### Remaining blockers

- Owner approval of the shared Evidence/source provenance, authenticity, custody, admissibility, revocation and access contract.
- Damar's real Shipment aggregate, stable Shipment ID, manifest-line IDs and Shipment-scoped custody event references.
- Vera's real inspection/authenticity record and stable reference.
- Lena's authenticated document record and the authored statement source with stable independence-group references.
- Source-domain permission rules and the Case reference owner.
- Runtime verification, Rovan case outcome logic, reward idempotency and end-to-end QA remain blocked until the dependencies above exist and are approved.

**Rovan remains IN PROGRESS. No evidence is verified; no case conclusion or reward settlement is enabled. Lena remains NOT STARTED / NOT AUTHORIZED.**


## 2026-12-03 — Rovan type fix and Damar Shipment integration

- **Starting SHA:** `214752aeb768fe555a13746924aab6f28e7cca6e`
- **Validated implementation SHA:** `4a7775cda71dd86d34e093f4eb599e8d698c85a8`
- **Branch:** `watch-district/phase-2-rovan`; no merge, rebase, or cherry-pick performed.

### Borin-aligned type fix

- Applied the narrow `keyof ReturnType<typeof questEffectiveStats>` typing to `req.stat` in both requirement satisfaction and label rendering.
- Applied `keyof GameState["relationships"]` typing to `req.npcId` in both requirement satisfaction and label rendering.
- Did not copy Miri's `Record<string,string[]>` casts. The remaining district text lookup now uses `Reflect.get` with explicit `string[]` local types, preserving the existing property lookup and empty-array fallback without broad casts.
- Type-only changes to the quest requirement keys do not alter runtime key values or quest outcomes.

### Damar Shipment candidate integrated

- Inspected `gate-city/phase-2-damar`: its Shipment service, store integration, Damar warehouse UI, and dedicated shipment smoke suite were present on that branch. The shared architecture already approves Shipment aggregate + Shipment-scoped custody event log + line-level receipt as the target model.
- Ported the existing `src/lib/shipmentService.ts` implementation and its `scripts/damar-shipment-smoke.cjs` regression suite into this branch; this was a file-level port, not a cherry-pick.
- Integrated Shipment state into `GameData` with save version 7, legacy v6 empty-state migration, Damar line-processing and shipment-creation store actions, and the Damar warehouse UI.
- Rovan's `shipment_records` view now reads the actual Shipment aggregate: Shipment ID, manifest-line ID, and Shipment-scoped custody-event ID are displayed as stable references. Existing records are **unverified**, never `verified`; Vera's inspection reference remains missing.
- Rovan still cannot submit a report or close the case. No Evidence model/adapter, authenticity verifier, parallel custody store, adjudication, reward settlement, or case outcome was added.

### Validation — GitHub Actions run 47111414398

| Check | Result |
|---|---|
| `npm ci` | PASS |
| Focused Rovan smoke | PASS |
| Damar Shipment smoke | PASS |
| Full `npm test` | PASS |
| `npm run lint` | PASS |
| `npm run build` | PASS |

Production build completed optimized compilation, TypeScript validation, and static page generation. `npm ci` reported 5 dependency vulnerabilities (1 moderate, 3 high, 1 critical); no dependency remediation was attempted.

**Current Rovan status:** shipment source references are available but unverified; Vera inspection and shared Evidence/adjudication contract remain blockers. No case conclusion or reward is enabled. Lena remains NOT STARTED / NOT AUTHORIZED.
