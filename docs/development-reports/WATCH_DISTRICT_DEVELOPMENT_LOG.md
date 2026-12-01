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
