# Rovan — közös Evidence/source adapter szerződésjavaslat

**Státusz:** PROPOSAL — nem runtime, nem elfogadott közös szerződés  
**Branch:** `watch-district/phase-2-rovan`  
**Forrásbaseline:** alpha.26; Watch Phase 1 §12.3; main Phase 2 ADR-P2-002/003  
**Tulajdonosi jóváhagyás:** szükséges, mielőtt bármely közös mező vagy adapter implementálható.

## 1. Forrásaudit

A jelenlegi Rovan branchben nincs közös Case/Evidence registry vagy source adapter. A `DynamicWorldLayer.flags` csak primitív flag értékeket tárol; a `DynamicNarrativeEvent` szabad tagekkel ellátott esemény, nem bizonyítékrekord. A `SideQuestRuntime` egy mellékküldetés runtime, nem Case aggregate.

A Damar Shipment/Custody runtime a `gate-city/phase-2-alma` branchben sem található meg. A Gate City ágban lévő `.github/workflows/phase2-ci.yml` csak teszt/lint/build pipeline, nem Shipment implementáció. A jóváhagyott ADR-P2-002 a domain-modellt rögzíti, nem bizonyítja annak forráskódos elkészültét.

A jelenlegi források alapján:
- **Hivatalos irat:** nincs dokumentum-instance hitelesítési rekord, issuer/seal/registry verifier vagy provenance adapter. A `watchSeal` item és annak `restricted` jogi címkéje nem hitelességi eredmény.
- **Független vallomás:** a meglévő NPC story/motivation/secret szövegek nem authored vallomások. Két külön NPC vagy két string nem bizonyít forrásfüggetlenséget. Nincs statement registry vagy independence group.
- **Shipment:** nincs elérhető Shipment aggregate, manifest-line vagy Shipment-scoped custody event runtime a Rovan vagy Gate City Alma branchben.
- **Vera:** nincs elérhető, típusos Vera inspection record / stabil rekordazonosító.

Ezért jelenleg mindhárom útvonal követelményei **missing** állapotúak. Nincs verified evidence; a nyomozás nem zárható le, következtetés és jutalom nem adható.

## 2. Minimális, javasolt adapter-kimenet

Az alábbi fogalmi mezők kizárólag szerződésjavaslatot alkotnak. Nem szabad ezt a dokumentumot TypeScript modellként vagy új adatbázis/runtime sémaként implementálni központi jóváhagyás nélkül.

| Fogalom | Minimum jelentés | Ellenőrzési követelmény |
|---|---|---|
| stable reference ID | stabil, egyedi source/reference azonosító | nem UI-label, item név vagy SideQuest ID |
| source type | document / statement / shipment / manifest-line / inspection / item-instance / authored-case | zárt vagy központilag kezelt taxonómia |
| source origin / provenance | kibocsátó vagy forrásdomain, eredeti rekord és megszerzésének eredete | az eredeti domain által szolgáltatott, visszakövethető |
| original record availability | eredeti rekord elérhető-e, és milyen rekordra mutat | a hivatkozás feloldható; a tartalom nem duplikálódik |
| authenticity state | missing / unverified / verified / rejected vagy központilag elfogadott ekvivalens | külön a custody állapottól |
| independence reference | statementeknél az authored source-family / independence group hivatkozás | azonos forráscsalád nem számolható kétszer |
| manifest-line reference | Shipment útvonalnál Shipment ID + line ID | a kanonikus Shipment aggregate-re mutat |
| custody event references | Shipment saját custody logjának event ID-i | eseményt nem másol; a lánc folytonosságát a Shipment domain igazolja |
| revocation / invalidation | visszavont, superseded, törölt vagy érvénytelen forrás jelzése | a korábbi hivatkozás nem maradhat csendben verified |
| Case reference | opcionális, valódi authored/runtime Case ID | nem SideQuestRuntime ID és nem quest ID automatikus átnevezése |
| acquisition time | forrás által igazolt világidő / rögzítési idő | pontos időfogalmat a közös szerződés határozza meg |

## 3. Domain-tulajdon és invariánsok

1. A Shipment aggregate az aktuális szállítmányállapot egyetlen autoritatív tulajdonosa.
2. A custody event log a Shipmenthez kötött handoff/receipt/inspection/hold/accept/reject események története. Nem általános event bus.
3. Manifest-line kimenetek line-szintűek; részleges átvétel nem jelent teljes Shipment elfogadást.
4. Evidence adapter csak hivatkozást ad át. Nem másolja le a Shipmentet, manifestet vagy custody eventeket.
5. Custody folytonosság nem azonos dokumentumhitelességgel vagy a játékos következtetésének igazságával.
6. A forrásdomain igazolja a saját rekordját; Watch csak az eredményt fogyasztja.
7. Item inventory, item instance és quest-item szabályok változatlanul a meglévő közös rendszerek tulajdonában maradnak.
8. Case ID, authored quest ID, SideQuestRuntime ID, source ID és evidence reference ID nem felcserélhető.

## 4. Rovan útvonalak — minimum adapter-lekérdezések

### Hivatalos iratok
- document instance stabil referenciája;
- eredeti irat rekord elérhetősége;
- issuer, seal, registry entry ellenőrzési eredménye;
- provenance/origin és revocation állapot.
- A puszta `watchSeal` item birtoklása nem teljesíti a követelményt.

### Független vallomások
- két külön stable statement reference;
- mindkettőnél authored source identity/family;
- a két source-family különbözőségének igazolása;
- mindkét rekord elérhetősége és visszavonási állapota.
- Két hivatkozás ugyanarra a forrásra nem két vallomás.

### Szállítmány-nyilvántartás
- kanonikus Shipment ID és manifest-line ID;
- a Shipment-scoped custody log releváns event ID-i;
- custody lánc folytonosságának a Shipment domain által visszaadott állapota;
- Vera inspection record ID és az eredeti rekord elérhetősége.
- Egy custody event önmagában nem bizonyít manipulációt vagy bűnösséget.

## 5. Rovan kimeneti állapotok

A Rovan UI-ban használt státuszok leíró állapotok, nem új közös Evidence lifecycle:
- **missing:** a szükséges domain rekord vagy adapter-hivatkozás nem érhető el.
- **unverified:** a rekord feloldható, de provenance/authenticity/independence/custody ellenőrzése nem teljes.
- **verified:** csak a forrásdomain által szolgáltatott, ellenőrzött hivatkozás után használható.
- **rejected/revoked:** a forrás domain által érvénytelennek vagy visszavontnak jelölt rekord; a Watch nem minősítheti át.

Sikeres ügy csak a Phase 1 authored acceptance feltételei után lehetséges: két külön független forrás, megszakítás nélküli custody ahol szükséges, és az authored case key-hez illeszkedő következtetés. Részleges/kudarc kimenet, kapcsolatváltozás és egyszeri jutalom csak az adapter és a case resolver közös elfogadása után implementálható.

## 6. Függőségek / jóváhagyási sorrend

1. A közös owner jóváhagyja az Evidence/source adapter fogalmait és a Case reference tulajdonosát.
2. A Damar owner implementálja és teszteli a Shipment aggregate + manifest-line + Shipment-scoped custody runtime-ot az ADR-P2-002/003 szerint.
3. Lena dokumentumforrása csak a közös document-instance/authenticity adapter után szolgáltathat hitelesített iratot.
4. A statement source owner authored vallomásrekordokat és independence groupot ad.
5. Vera inspection recordot és stabil hivatkozást szolgáltat.
6. Rovan ezeket fogyasztja; nem hoz létre saját rekordot.
7. Rovan outcome/reward/idempotency tesztek után tulajdonosi elfogadás; csak ezután kezdődhet Lena NPC-implementációja.

## 7. Main integrációs terv — nincs automatikus átvétel

A Rovan branch a `main` ághoz képest 11 commit ahead és 2 behind; a merge base `894e9606fa84f5d609d810152e326b1cfae09b18`. A két main-only commit kizárólag ezt a dokumentumot módosítja:
- `076239c4e6c0aeffd698520125882a61c939f1d9`: §16 owner-approved ADR-P2-001..005 és nyitott kérdések;
- `2190291a6a58fe907f5aa737e4c466a6f334a08c`: §14 nyitott döntések listájának összehangolása a §16 döntéseivel.

A dokumentum tartalmi következményei Rovanra:
- Shipment aggregate + Shipment-scoped custody log és line-level receipt kötelező architekturális korlát.
- Evidence/provenance és cross-district permission továbbra is nyitott döntés.
- A dokumentum maga kifejezetten tiltja az automatikus merge/cherry-pick és a nem jóváhagyott implementáció lépéseit.

Biztonságos terv: tulajdonosi integrációs jóváhagyás után kizárólag a shared architecture dokumentum két, egymásra épülő változását kell háromutas tartalmi összevetéssel átvezetni a Rovan ágra. A teljes main merge/rebase/cherry-pick nem szükséges és nem része ennek a munkának. E munkacsomagben egyik művelet sem történt; a main és a Rovan branch változatlan maradt a dokumentációs összevetéstől.

## 8. CI és tesztelés

A Phase 2 CI workflow Node 22 + npm ci + npm test + npm run lint + npm run build futtatására készült. A Rovan branch `package.json` teszt parancsa már tartalmazza a `rovan-smoke.cjs` tesztet. A branchhez hozzáadandó `phase2-validation.yml` workflow ugyanezt a közös pipeline-t futtatja, plusz külön Rovan smoke lépést.

**Megjegyzés:** a workflow futási eredménye csak GitHub Actions run után tekinthető teszteredménynek; a workflow fájl jelenléte önmagában nem bizonyít zöld CI-t.
