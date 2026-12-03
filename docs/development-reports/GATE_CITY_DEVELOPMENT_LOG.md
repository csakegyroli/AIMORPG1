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


## 2026-12-03 — Alma Varg (Developer 01) — második implementációs munkacsomag

**Munkamód:** meglévő implementáció folytatása; kizárólag Alma Varg  
**Kiindulási PR HEAD:** `32505bd35f0a7f86ac3fc898fc45a05151f6324d`  
**Branch:** `gate-city/phase-2-alma`  
**PR:** [#11](https://github.com/csakegyroli/AIMORPG1/pull/11) — Open / Draft / Unmerged  
**Végső munkacsomag-commit:** [`11710e1f2572c320bf4582acc3b12deb8049161d`](https://github.com/csakegyroli/AIMORPG1/commit/11710e1f2572c320bf4582acc3b12deb8049161d)

### Elvégzett fejlesztés

A meglévő fogadói tranzakciós végrehajtó, 256 elemű session guard, pending/cancel controller és NPC UI-integráció megtartása mellett javítva lett a játékosnak megjelenített tranzakciós eredmény.

- Új, tiszta `formatAlmaInnPlayerFeedback` segédfüggvény került a meglévő `innService.ts` modulba.
- A sikeres pihenés visszajelzése a tényleges Store-állapotkülönbségből mutatja a gyógyított HP-t és a ténylegesen levont aranyat.
- A sikeres ételvásárlás a tényleges levonást, a tárgy nevét és a táskába kerülést jelzi.
- Elégtelen arany esetén az ételvásárlási útvonal az adott étel tényleges árát mutatja; nem jeleníti meg tévesen a pihenés 60 gold költségét.
- A full HP, elégtelen gold, tele inventory, duplikált tranzakció, collision, érvénytelen étel és cancel visszajelzése egyértelműen jelzi a sikertelenséget; a releváns esetek közlik, hogy nem történt levonás.
- A Store továbbra is az eredeti `executeAlmaInnSubmission` és `executeAlmaInnTransaction` útvonalat használja. A tranzakciós azonosító-foglalási sorrend, a commit/cancel életciklus és a játékszabályok nem lettek átírva.

### Módosított forrásfájlok

- `src/lib/innService.ts` — játékosoldali eredményformázó a tényleges tranzakciós állapotkülönbség alapján.
- `src/lib/store.ts` — a Store a közös formázót használja sikeres és sikertelen tranzakciók után.
- `scripts/alma-inn-smoke.cjs` — új O tesztcsoport a pihenés/ételvásárlás költség- és eredményüzeneteire; új P tesztcsoport a dupla cancel/commit, cancel utáni commit tiltása és új beküldés lifecycle ellenőrzésére.

A korábbi UI- és tranzakciós forrásfájlok ebben a munkacsomagban nem lettek újratervezve.

### Commitok

1. [`0086c2f50441380305fcfcfa2fa6b5c095fa6838`](https://github.com/csakegyroli/AIMORPG1/commit/0086c2f50441380305fcfcfa2fa6b5c095fa6838) — `fix(alma): align inn feedback with committed transaction`
2. [`b9d0e5f2ef28985c078f85037e900fba40a8c56d`](https://github.com/csakegyroli/AIMORPG1/commit/b9d0e5f2ef28985c078f85037e900fba40a8c56d) — `fix(alma): report actual inn costs and outcomes`
3. [`1592020be315a39f9fdb5eae6c5aaa7f557f0bf0`](https://github.com/csakegyroli/AIMORPG1/commit/1592020be315a39f9fdb5eae6c5aaa7f557f0bf0) — `test(alma): verify player-facing inn transaction feedback`
4. [`11710e1f2572c320bf4582acc3b12deb8049161d`](https://github.com/csakegyroli/AIMORPG1/commit/11710e1f2572c320bf4582acc3b12deb8049161d) — `test(alma): cover terminal cancel and commit lifecycle`

### Játékbeli használhatóság

- A fogadói UI meglévő útvonalán a pihenési és ételvásárlási tranzakció ugyanazon Store-végrehajtón keresztül halad.
- A visszajelzés most a tényleges állapotváltozást és a kiválasztott művelet árát írja le.
- A 60 gold / 1 óra / 10% max HP pihenési szabály, a full HP díjmentessége, a meglévő `heartyStew` és `gateRations` definíciók, az allow-list és a 80-as inventory-limit változatlanok.
- A vásárlás továbbra is tárgyat helyez a táskába; nem fogyasztja el automatikusan és nem alkalmazza az étel hatását vásárláskor.
- A GitHub branch forrása frissítve van, de teljes játék-runtime ellenőrzés a jelenlegi futtatókörnyezetből nem történt; ezért a teljes UI kattintási útvonal nem minősül dinamikusan igazoltnak.

### Tesztek — tényleges futtatási állapot

**Új tesztkód hozzáadva, de a teljes branch smoke teszt ebben a munkamenetben NEM FUTOTT LE.** A tesztfájl a következő további ellenőrzéseket tartalmazza:
- pihenés tényleges +HP és 60 gold visszajelzése;
- étel tényleges ára és tárgynév a sikeres vásárlásnál;
- étel elégtelen gold esetén az étel ára jelenik meg, nem a pihenés ára;
- full HP esetén nincs levonásról szóló visszajelzés;
- cancel/commit dupla végrehajtás tiltása és új tranzakció indíthatósága;
- a Store a közös visszajelző segédfüggvényt használja.

**Környezeti diagnosztika:**
- Node: `v22.16.0`
- npm: `10.9.2`
- `/mnt/data`: nincs `.git`, `package.json`, `package-lock.json` vagy `node_modules`.
- `npm test`: a repository tesztparancs nem futott; a `/mnt/data` könyvtárban végzett diagnosztikai próbálkozás `ENOENT: package.json` hibával állt le (exit 254).
- `npm run lint`: ugyanilyen hiányzó `package.json` miatt nem futott (exit 254).
- `npm run build`: ugyanilyen hiányzó `package.json` miatt nem futott (exit 254).
- `git ls-remote https://github.com/csakegyroli/AIMORPG1.git refs/heads/gate-city/phase-2-alma`: DNS-hiba, `Could not resolve host: github.com` (exit 128).
- A GitHub Actions lekérdezés a munkacsomag utolsó commitjához nem adott vissza workflow run-t vagy státuszellenőrzést.
- `npm ci`: nem futott, mert nincs helyi checkout és lockfile.

A fenti környezetben tehát a célzott tesztkód elkészült és commitolva lett, de PASS eredmény nem állítható. A teljes React UI/Store click-flow dinamikus tesztje továbbra is nyitott.

### Fennmaradó feladatok

1. Teljes `gate-city/phase-2-alma` checkoutban futtatni: `npm ci`, `npm test`, `npm run lint`, `npm run build`.
2. Valós React UI tesztkörnyezetben ellenőrizni a pihenés/vásárlás kattintási, cancel → azonnali új beküldés és késő callback sorrendeket.
3. Ellenőrizni a Store visszajelzéseit futó játékban és a mentés/újratöltés kompatibilitását.
4. A PR #11 teljes diffjének tulajdonosi review-ja és explicit elfogadása.

### Következő konkrét lépés

A teljes branch checkout elérhetővé tétele után a commitolt `scripts/alma-inn-smoke.cjs` tényleges futtatása, majd a három projektellenőrzés lefuttatása. Alma tulajdonosi elfogadásáig más NPC implementáció nem indulhat.

**PR státusz:** Open / Draft / Unmerged. Automatikus merge nem történt. Damar, Petar, Vera Noll és Jarek implementációja nem indult el.
