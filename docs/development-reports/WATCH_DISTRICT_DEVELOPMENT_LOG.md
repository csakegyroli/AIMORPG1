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
