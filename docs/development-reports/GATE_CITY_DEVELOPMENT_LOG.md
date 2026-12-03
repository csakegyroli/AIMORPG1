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


## 2026-12-03 — Alma second-wave validation and technical closure attempt

**Validation start HEAD:** `93802752dcff6f3c5df8aefe09fb996e17acbc73`  
**Final branch HEAD for this validation pass:** [`a20605700fb113e4acdc123c051cdd3a8dae3f29`](https://github.com/csakegyroli/AIMORPG1/commit/a20605700fb113e4acdc123c051cdd3a8dae3f29)  
**Branch:** `gate-city/phase-2-alma`  
**PR:** [#11](https://github.com/csakegyroli/AIMORPG1/pull/11) — Open / Draft / Unmerged

### Kódmódosítások ebben a validációs körben

1. [`13f437a`](https://github.com/csakegyroli/AIMORPG1/commit/13f437a1970e8e370b98d3a53159651030115936) — `.github/workflows/phase2-ci.yml`: közös Phase 2 CI workflow létrehozása.
2. [`1e47895`](https://github.com/csakegyroli/AIMORPG1/commit/1e478953ae97c207cf92b07da2ca46dba5235745) — `scripts/alma-inn-smoke.cjs`: hibásan escape-elt forráshatár-jelölő javítása.
3. [`e3bc1a3`](https://github.com/csakegyroli/AIMORPG1/commit/e3bc1a3eacce1dda61bd77ae57a97b9c0cb9ef78) — `scripts/alma-inn-smoke.cjs`: a Store-részlet záróhatárának keresése az inn handler kezdete UTÁN történik.
4. [`d672bec`](https://github.com/csakegyroli/AIMORPG1/commit/d672becf6425bd9f4ee22e18720e093549fba700) — `scripts/smoke-test.cjs`: a package script szerződésellenőrzése már az Alma smoke parancsot is tartalmazó aktuális `npm test` parancsot várja.
5. [`def3145`](https://github.com/csakegyroli/AIMORPG1/commit/def3145af44fedfaad2b2699eb9b58339973433e) — `src/lib/store.ts`: egy branch-local, Alma-tól független `interactNpc` guardban a hibás `complete(); return s;` helyett a helyes korai `return s;` került be. Ez megszüntette az ottani `Cannot find name 'complete'` és az abból következő nullability TypeScript hibákat.
6. [`a206057`](https://github.com/csakegyroli/AIMORPG1/commit/a20605700fb113e4acdc123c051cdd3a8dae3f29) — `.github/workflows/phase2-ci.yml`: a test, type-check és build lépések az install után egymástól függetlenül futnak, így egy korábbi ellenőrzés hibája nem rejti el a build eredményét.

### CI szerződés és futtatási mód

A felhasználói validációs prompt hivatkozott egy „közös CI-szerződésre”, de annak külön YAML/szöveges definíciója nem szerepelt a promptban. A workflow ezért a branch tényleges `package.json` és lockfile szerződését használja:
- push: `**/phase-2-*` branchekre;
- pull request: `main` célágra;
- Node.js 22;
- `npm ci`;
- `npm test`;
- `npm run lint`;
- `npm run build`.

A workflow fájl: [`.github/workflows/phase2-ci.yml`](https://github.com/csakegyroli/AIMORPG1/blob/gate-city/phase-2-alma/.github/workflows/phase2-ci.yml).

### Helyi környezet — tényleges parancsok

Futtatási hely: `/mnt/data`  
Node: `v22.16.0`  
npm: `10.9.2`

- `git clone --branch gate-city/phase-2-alma --single-branch https://github.com/csakegyroli/AIMORPG1.git /mnt/data/AIMORPG1` — **NOT RUN / blokkolt**, exit 128: `Could not resolve host: github.com`.
- `node scripts/alma-inn-smoke.cjs` — **NOT RUN a branchen**, exit 1: `Cannot find module '/mnt/data/scripts/alma-inn-smoke.cjs'`.
- `npm test` — **NOT RUN a branchen**, exit 254: `ENOENT /mnt/data/package.json`.
- `npm run lint` — **NOT RUN a branchen**, exit 254: `ENOENT /mnt/data/package.json`.
- `npm run build` — **NOT RUN a branchen**, exit 254: `ENOENT /mnt/data/package.json`.

A helyi hálózati hiba nem akadályozta meg a távoli GitHub Actions futtatást: a hosted runner sikeresen checkoutolta a teljes PR forrást és telepítette a lockolt függőségeket.

### GitHub Actions — tényleges teljes branch futtatás

A végső validációs commiton (`a20605700fb113e4acdc123c051cdd3a8dae3f29`) a push és pull_request workflow is lefutott:
- [Push run #11](https://github.com/csakegyroli/AIMORPG1/actions/runs/47074031768)
- [PR run #12](https://github.com/csakegyroli/AIMORPG1/actions/runs/47074043211)

Hosted környezet: Node `v22.23.5`, npm `10.9.9`.

**`npm ci` — PASS**
- 72 package telepítve.
- Audit figyelmeztetés: 5 vulnerability (1 moderate, 3 high, 1 critical). Nem futott `npm audit fix`, függőségverzió nem változott.

**`npm test` — PASS**
A teljes package tesztparancs lefutott, exit 0. Tényleges kimenet:
- Alma A–F tranzakciós executor/guard esetek: PASS (7/7 reservation-order assertions).
- G–N Store submission/controller, cancel, invalid ID, full inventory, Strict Mode boundary, authored rest/food contract és stale callback: PASS.
- O — player-facing rest/food feedback: PASS.
- P — terminal cancel/commit lifecycle: PASS.
- Core gameplay/content smoke: PASS.
- TSX syntax/transpile smoke: PASS (ez nem teljes szemantikus TypeScript ellenőrzés).
- Password-hashing runtime test: PASS.
- Visual asset smoke: PASS.
- Visual UI smoke: PASS.

Fontos hatókör: az Alma smoke teszt dinamikusan a közös `innService` planner/executor/controller kódot futtatja, amelyet a Store használ. A tényleges React hook/UI click-flow és a Store `setData` renderciklus nem futott dinamikus komponens-renderelővel; a Store callsite ellenőrzése a smoke tesztben statikus forrásassertion.

**`npm run lint` — FAIL, exit 2**
- A branch-local `src/lib/store.ts` `interactNpc` hibája a `def3145` commitban javítva lett; a végső futás TypeScript kimenetében már nem szerepel Store hiba.
- Fennmaradó diagnosztikák kizárólag `src/components/GameClient.tsx` területen:
  - 413:24, 414:25, 421:134, 422:80 — TS7053 (`any` indexeli a `Stats`/relationship rekordot).
  - 677:18 és 677:60 — TS7053 (string indexelés a palace/port `cfg.places` unionon).
  - 678:1784 és 678:1786 — TS7006 (implicit `any` callback paraméterek).
- A fenti érintett forrásrészletek a `main` ágon is változatlanul szerepelnek; az Alma PR GameClient módosítása a későbbi NPC-funkció panelen van, nem ezeknél a soroknál. Ezeket a nem Alma-specifikus, mainben is jelen lévő típushibákat ebben a munkacsomagban nem refaktoráltuk.

**`npm run build` — FAIL, exit 1**
- Next.js 16.3.0 optimized production compilation: **sikeres** (`Compiled successfully`).
- A build TypeScript ellenőrzési fázisa ugyanazokkal a GameClient TS7053/TS7006 hibákkal állt le.
- A workflow most már a lint hibája után is lefuttatja a buildet, így a tényleges build eredmény látható.

### React UI dinamikus validáció

**NOT RUN.** A repository `package.json` nem tartalmaz React Testing Library, jsdom, Playwright vagy más böngészős/komponens-renderelő tesztfüggőséget. A `scripts/visual-ui-smoke.cjs` statikus forrás-, asset- és UI-szerződés ellenőrzés, nem valódi kattintási teszt.

A következők ezért nincsenek dinamikusan igazolva:
- valódi dupla kattintás React eseménykezelőn keresztül;
- pending UI render és cancel gomb;
- cancel utáni új beküldés tényleges DOM eseménnyel;
- régi callback tényleges React state frissítési sorrendben;
- Strict Mode kétszeres render/hatás viselkedése a komponensben.

A controller és a stale-callback guard külön dinamikus tesztjei PASS-ok; ez nem egyenértékű a teljes UI-teszttel.

### Main-lemaradás és biztonságos integrációs terv

A friss compare továbbra is `main`-hez képest 2 commit lemaradást jelez, merge base: `894e9606fa84f5d609d810152e326b1cfae09b18`.

Mindkét main-only commit teljes diffje ellenőrizve:
1. `076239c4e6c0aeffd698520125882a61c939f1d9`: kizárólag a `docs/OUTSKIRTS_PHASE1_SHARED_ARCHITECTURE.md` végére illeszti a §16 owner-approved ADR-P2-001..005 döntéseket (hybrid idempotency, Damar Shipment aggregate, line-level receipt, risk-tier authority, per-domain-state migration).
2. `2190291a6a58fe907f5aa737e4c466a6f334a08c`: ugyanebben a dokumentumban a §14 két nyitott döntésének megfogalmazását pontosítja.

A jelenlegi Alma branch shared architecture fájlja még nem tartalmazza a §16-ot és a §14 frissített megfogalmazását. A két commit egyetlen közös dokumentumfájlt érint; nincs közvetlen fájlszintű átfedés a kilenc aktuális Alma branch-módosított fájllal.

**Integrációs javaslat, nem végrehajtva:** tulajdonosi engedély és tiszta teljes checkout után a két dokumentumcommit rendezett átvétele sorrendben: előbb `076239c4...`, majd `2190291a...`; ezt követően `git diff --check`, a dokumentum összehasonlítása a mainnel és a teljes CI újrafuttatása. Jelen munkában nem történt cherry-pick, merge, rebase vagy main módosítás.

### Elfogadási státusz

**Javaslat: Alma technikai elfogadásra még NEM kész.**
- A teljes `npm test` PASS.
- A célzott Alma A–P dinamikus helper/controller tesztek PASS.
- Lint és production build FAIL a mainben is meglévő GameClient TypeScript hibák miatt.
- Valódi React UI kattintási teszt nincs.
- A két main-only dokumentumcommit még nincs integrálva.

PR #11 marad Open / Draft / Unmerged. Damar implementációja nem indult el; Alma végső elfogadása továbbra is tulajdonosi döntés.


### Kiegészítő önálló Alma smoke futás — 2026-12-03

A workflow-t kiegészítettem egy külön, a teljes tesztparancs előtti lépéssel, amely önállóan futtatja a kért parancsot:

`node scripts/alma-inn-smoke.cjs`

- Workflow-módosítás commit: [`e444eadbee4d4bac4e5ddb9d50eb7965074d2176`](https://github.com/csakegyroli/AIMORPG1/commit/e444eadbee4d4bac4e5ddb9d50eb7965074d2176)
- GitHub Actions push run #15: [47074403612](https://github.com/csakegyroli/AIMORPG1/actions/runs/47074403612)
- Hosted Node/npm: `v22.23.5` / `10.9.9`
- `npm ci`: PASS
- `node scripts/alma-inn-smoke.cjs`: PASS — A–P valamennyi Alma tesztcsoport sikeres
- `npm test`: PASS — az Alma smoke után a core gameplay/content, password hashing, visual assets és visual UI smoke is PASS
- `npm run lint`: FAIL — a korábban felsorolt 8 GameClient TS7053/TS7006 hiba
- `npm run build`: FAIL — Next optimized compilation PASS, majd ugyanazon GameClient TypeScript hibák miatt exit 1

Ez a futás a kért Alma parancsot külön, közvetlenül a repository teljes checkoutján hajtotta végre; nem csak az `npm test` belső részeként.
