# Kapuváros — fejlesztési napló

## 2026-12-01 — Alma Varg (Developer 01)

**Munkamód:** meglévő implementáció folytatása  
**Kiindulási HEAD:** `a1fe8c59c4b76592b033ad3e53efc856999d0d7c`  
**Aktuális kód-HEAD a naplóbejegyzés előtt:** `c87b465b494180e19c8d3e7aae3845d35e47dbbe`  
**Branch:** `gate-city/phase-2-alma`  
**PR:** [#11](https://github.com/csakegyroli/AIMORPG1/pull/11) — Open / Draft / Unmerged

### Elvégzett fejlesztés

A meglévő fogadói lifecycle változatlanul hagyása mellett javítva lett a UI callback-versenyhelyzet. Ha egy fogadói műveletet a játékos megszakít, majd rögtön újat indít, a korábbi művelet későn érkező callbackje már nem írhatja felül az új művelet UI-állapotát. A panel csak az aktuálisan aktív tranzakció callbackjét fogadja el.

A UI most kezeli a Store azonnali elutasító visszatérését és a szinkron indítási kivételt is: ilyenkor lezárja a saját pending állapotát, megpróbálja megszakítani a még pending Store-tranzakciót, és nem hagy beragadt gombzárat.

A célzott smoke teszt bővült a stale callback, az aktív callback és a cancel utáni callback-figyelmen kívül hagyás ellenőrzésével.

### Módosított forrásfájlok

- `src/lib/innService.ts` — `isInnUiSubmissionCurrent` callback-azonosító segédfüggvény.
- `src/components/GameClient.tsx` — csak az aktív tranzakció callbackje zárhatja le az UI-t; immediate reject és sync exception kezelése.
- `scripts/alma-inn-smoke.cjs` — N regressziós eset és UI-integrációs forrásellenőrzés.

### Commitok

1. [42efa2c8d638d52b006ed1e3e24dee188bbc3c87](https://github.com/csakegyroli/AIMORPG1/commit/42efa2c8d638d52b006ed1e3e24dee188bbc3c87) — `fix(alma): identify current UI submission callback`
2. [b2792be6530b5060d626887e47ce112713a41e38](https://github.com/csakegyroli/AIMORPG1/commit/b2792be6530b5060d626887e47ce112713a41e38) — `fix(alma): ignore stale callbacks and settle rejected UI submissions`
3. [c87b465b494180e19c8d3e7aae3845d35e47dbbe](https://github.com/csakegyroli/AIMORPG1/commit/c87b465b494180e19c8d3e7aae3845d35e47dbbe) — `test(alma): cover stale UI callback after cancel and restart`

### Működési eredmény

- A régi, megszakított tranzakció callbackje nem törölheti az új tranzakció UI-állapotát.
- Az aktuális tranzakció callbackje továbbra is lezárhatja a pending állapotot.
- A cancel utáni callback figyelmen kívül marad a panel szempontjából.
- A meglévő 60 gold / 1 óra / 10% max HP, heartyStew 20%, gateRations nem gyógyító, allow-list, inventory limit és tranzakciós logika nem lett újratervezve.

### Tesztállapot

**Lefutott:** egy izolált Node v22.16 futtatási ellenőrzés `--experimental-strip-types` módban, a fogadói szolgáltatás logikáját és az új callback-azonosító segédfüggvényt tartalmazó helyi tesztharnessben. Ellenőrizte a pihenési költséget/gyógyítást, full HP elutasítást, heartyStew 20%-ot, gateRations 0%-ot, allow-listet, 80-as inventory-limitet, pending/cancel/commit, duplikált beküldést és a stale callback guardot. **Ez nem a teljes repository smoke teszt futtatása.**

**Nem futott le:**
- `node scripts/alma-inn-smoke.cjs` a teljes repository checkoutban;
- `npm ci`, mert a futtatókörnyezetből a GitHub host DNS-feloldása meghiúsult;
- `npm run test`, `npm run lint`, `npm run build`;
- GitHub Actions: a commitokhoz nem jelent meg workflow run vagy státusz.

A teljes UI/Store/React Strict Mode kattintási útvonal dinamikus ellenőrzése továbbra is nyitott.

### Fennmaradó feladat

A teljes branch checkout elérhető Node/npm környezetben, a tényleges `scripts/alma-inn-smoke.cjs` futtatása, majd `npm run lint` és `npm run build`. Ezután valós React UI tesztben ellenőrizendő a cancel → azonnali új beküldés → régi callback sorrend.

### Következő lépés

Alma játékmeneti lezárásának validálása és tulajdonosi elfogadása. Damar, Petar, Vera Noll és Jarek implementációja ebben a munkacsomagban nem indult el.
