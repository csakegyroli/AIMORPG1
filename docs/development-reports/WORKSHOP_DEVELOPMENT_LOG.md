# Műhelynegyed — fejlesztési napló

## 2026-12-01 — Borin Vasmarok / Phase 2 implementációs induló csomag

- **Aktív NPC:** Borin Vasmarok (`garran`)
- **Branch:** `workshop/phase-2-borin`
- **Kiinduló ref:** `main` — `2190291a6a58fe907f5aa737e4c466a6f334a08c`
- **Canon/runtime alap:** AIMORPG v2.0.0-alpha.26; a Phase 2 owner-approved ADR-k a main ágon szerepelnek.
- **PR #1:** Draft / unmerged; referencia marad, nem merge-öltem.
- **PR #12:** [Draft implementation review](https://github.com/csakegyroli/AIMORPG1/pull/12) — Open / Draft / Unmerged.
- **Spec branch:** `workshop/phase-1-npc-specification` — érintetlen.

### Elvégzett fejlesztés

1. Borin meglévő NPC- és forge-funkciójára építettem; nem hoztam létre külön NPC-, crafting-, inventory- vagy economy-rendszert.
2. A meglévő `craftRecipeForItem` receptsegédet használja továbbra is a UI és a store. A receptet a rendszer katalógusából olvassa; a szükséges alapanyagok mennyiségét ellenőrzi, a bemeneteket levonja, majd a meglévő `makeInventoryItem` útvonalon létrehozza az output példányt.
3. A jelenlegi specifikáció szerint nincs külön arany munkadíj; új árat vagy itemet nem vezettem be.
4. A craft és dismantle műveletek érthető visszajelzést adnak érvénytelen recept, hiányzó alapanyag, védett tárgy és megtelt táska esetén.
5. A dismantle előtt ellenőrzi a védett/történeti/quest tárgyakat, a hozam érvényességét és a 80-as inventory limitet. A craft az alapanyagok levonása utáni kimeneti kapacitást ellenőrzi.
6. Borin párbeszéd-overlayébe három, a meglévő karaktertörténethez kötött választási téma került: a penge felelőssége, az olcsó vas ára és a régi mesterpecsét. A személyesebb témák a meglévő kapcsolat/bizalom szintje szerint nyílnak meg.
7. A Phase 2 jóváhagyott hibrid tranzakciós elvéhez illeszkedő, **kliensoldali, munkamenet-élettartamú** replay guard került be. Az azonos tranzakcióazonosító ugyanazt a sikeres műveletet nem futtatja újra; azonosító-payload ütközés elutasított; sikertelen előellenőrzés nem foglalja le az azonosítót. Ez nem szerveroldali biztonság és nem tartós tranzakciós napló.

### A korábbi crafting-specialization munka kezelése

A `workshop/phase-1-crafting-specialization` és a Draft PR #1 összehasonlítva, referenciaként áttekintve. A branch Borinra javasolt weapon/shield allowlistjét **nem** emeltem át: a Borin munkacsomag WD-09 szerep-/termékkör-döntése továbbra sincs jóváhagyva, miközben a jelenlegi `fn-garran` Canon-leírás vértet és csizmát is megnevez. A nem jóváhagyott specializáció automatikus átvétele Canon-szűkítést okozna. A közös recept- és inventory-útvonalat használtam; a Velka/Nara kódjához nem nyúltam.

### Módosított fájlok

- `src/lib/npcTransaction.ts` — kliensoldali NPC tranzakció replay guard.
- `src/lib/itemSystem.ts` — védett forge tárgyak felismerése.
- `src/lib/store.ts` — Borin craft/dismantle validáció, kapacitásvédelem és tranzakcióazonosító.
- `src/components/GameClient.tsx` — Borin műhely UI, stabil kiválasztás-azonosító és műveleti visszajelzés.
- `src/lib/narrative.ts` — Borin-specifikus, kapcsolatfüggő beszélgetési témák.
- `scripts/borin-smoke.cjs` — célzott replay/collision/retry és forrásintegrációs smoke tesztek.
- `package.json` — az új Borin smoke teszt bekötése a `npm test` parancsba.
- `docs/development-reports/WORKSHOP_DEVELOPMENT_LOG.md` — ez a napló.

### Commitok

- `ecc1ed29ddf8c8838642f674298a7efd25a32df8` — transaction guard.
- `dca5d6b63f49b85f0b670296e8a3c59aba0af99a` — protected-item helper.
- `7f0cf19492d046a032d2aabd51f11a7ac0789979` — store craft/dismantle hardening.
- `dfb84c4660526fdca0b3f134f9334cc22fd64af1` — Borin workbench UI.
- `7a19c0215895b2d45c33b88d292d5879a9af13f4` — Borin dialogue choices.
- `5c6bb64b4b1b232c16023b188c54d6624bf0197b` — focused smoke tests.
- `fd0bb7424fb63d7b65e1d7398b1d302a46d14171` — npm test integration.
- `e2085e53607d9b22c58b72814c814e1baa773060` — GameState API type.
- `c4bc61e674154ad06827c0d4dcef20efb46d119d` — quest-bound item protection.

### Tesztállapot

- **Új célzott teszt:** megírva és `npm test` alá bekötve; ebben a munkamenetben nem futtattam le.
- **Teljes `npm test`, `npm run lint`, `npm run build`:** nem futott le. Nincs ebben a munkamenetben teljes, futtatható helyi repository checkout és dependency-környezet.
- **Böngészős UI / mentés-visszatöltés / dupla kattintás manuális QA:** még nem igazolt.
- A smoke teszt hozzáadása nem jelent PASS teszteredményt.

### Fennmaradó feladatok

- A Borin–Velka termékkör (WD-09), a kanonikus recipe/output szerződés, dismantle yield gazdasági következményei és a tranzakcióazonosítók hosszú távú tárolása továbbra is nyitott központi kérdés.
- A kliensoldali guard munkamenet-végi/újratöltés utáni replay-védelmet nem ad; trusted vagy multiplayer gazdasági elszámolásra nem használható.
- Mechanikai repair, durability, +1–+9 enhancement és profession mastery nem került bevezetésre.
- A teljes automatizált tesztfuttatás és böngészős ellenőrzés szükséges a PR review előtt.

### Következő lépés

Borin célzott tesztjeinek futtatása teljes checkoutban, majd a UI és a mentés/reload viselkedés kézi ellenőrzése. Ezután Borin PR review/owner acceptance; Velka implementációja csak Borin lezárása után indulhat.


## 2026-12-03 — Borin Vasmarok / Second implementation wave

- **Aktív NPC:** Borin Vasmarok (`garran`)
- **Aktív branch:** `workshop/phase-2-borin` — az első hullám commitjai megőrizve; új branch nem készült.
- **Kiinduló állapot:** az első hullám PR #12 Draft ágának aktuális HEAD-je.
- **PR #12:** Open / Draft / Unmerged; automatikus merge nem történt.
- **PR #1:** változatlanul Draft / Unmerged referencia.
- **WD-09:** továbbra is PENDING; Borin–Velka slot- és szerepkör-allowlistet nem vezettem be.

### Elvégzett fejlesztés

1. **Teljesebb receptkatalógus Borinnál:** a Borin műhely most minden olyan, meglévő itemdefiníciót megjelenít, amely a jelenlegi régióhoz vagy régiós felszereléskészlethez tartozik, slotos, nem védett, és amelyhez a meglévő `craftRecipeForItem` receptet ad. Eltűnt a Borin-katalógus korábbi 8 elemű és közönséges ritkaságra korlátozó UI-szűkítése. Új recept, item, ár vagy stat nem készült.
2. **Alapanyagkimutatás:** a kiválasztott recept minden inputjánál megjelenik az item neve, a játékos birtokában lévő darabszám, a szükséges darabszám és a hiányzó mennyiség. A hiányzó alapanyag piros figyelmeztetést kap; a craft gomb csak teljes inputkészlet és érvényes nettó inventory-kapacitás mellett aktív.
3. **Crafting-integráció:** a store továbbra is a közös receptsegédet, inventoryt és item-instance létrehozást használja. Borin esetén szerver/handler oldalon is ellenőrzi a katalógus régiós elérhetőségét és a védett/quest tárgyakat; a UI-szűrés önmagában nem jogosultsági határ. A sikerüzenet felsorolja a ténylegesen felhasznált alapanyagokat és jelzi, hogy külön aranydíj nincs.
4. **Állapottal igazolt eredmény:** Borin műhely UI-ja csak akkor jelenít meg sikeres eredményt, ha a játékos inventoryjában igazolható a craft inputok levonása és az output példány megjelenése, vagy dismantle esetén a kiválasztott instance eltűnése és a visszanyert anyagok hozzáadása. A sikertelen művelet nem kap sikeres státuszt.
5. **Inventory-kapacitás:** a craft UI a felhasznált inputok levonása UTÁNI nettó táskaméretet számolja. A dismantle előnézet megmutatja a várható kimeneti darabszámot és a művelet utáni táskaméretet; a store továbbra is végső 80-as korlátot ellenőriz.
6. **Dismantle UI:** Borinnál a teljes, szétszerelhető inventory-lista látható, nem csak az első 10 tárgy. A visszanyerhető anyagok a meglévő `dismantleYieldsForItem` helperből származnak.
7. **Kereszt-NPC védelem:** a kibővített katalógus, a teljes dismantle-lista és az állapot-visszaigazoló UI Borinra van korlátozva. Velka és a többi forge NPC korábbi 8 common craft / 10 dismantle lista-megjelenítése megmaradt. Nem módosítottam más városrész kódját.

### Nyitott szolgáltatások és döntések

- **Repair / durability:** nem implementáltam, mert WD-02 és WD-03 továbbra is PENDING; a jelenlegi item-instance modellben nincs condition mező.
- **+1–+9 enhancement / profession mastery:** nem implementáltam; WD-01 és WD-04 PENDING.
- **Borin–Velka termékkör:** nem szűkítettem Borint fegyver/pajzs slotokra; WD-09 PENDING. A mostani katalógus a meglévő régiós katalógus és recept helper jelenlegi jogosultságát követi.
- A dismantle hozam továbbra is a meglévő fél-recept / minimum-1 szabály; nem változtattam gazdasági képletet.

### Második hullámban módosított fájlok

- `src/components/GameClient.tsx` — Borin teljes receptkatalógusa, anyaghiány-kimutatás, inventory-visszaigazolt eredmény, teljes dismantle-lista és kapacitás-előnézet; más forge NPC-k régi UI-viselkedése megőrizve.
- `src/lib/store.ts` — Borin régiós katalógus- és protected-item validáció; pontos felhasznált inputok a craft sikerüzenetében.
- `src/app/globals.css` — recept- és alapanyagstátusz UI stílusai.
- `scripts/borin-smoke.cjs` — kiegészített célzott teszt a közös öt slot receptjeire és dismantle hozamaira, tranzakció replay/collision/retry viselkedésre, protected-item ellenőrzésre, katalógusra, inputhiányra és kapacitás-előnézetre.
- `docs/development-reports/WORKSHOP_DEVELOPMENT_LOG.md` — második hullám naplóbejegyzése.

### Fontos commitok

- [Teljes Borin receptkatalógus](https://github.com/csakegyroli/AIMORPG1/commit/824eb3a80c58b0e3f264594cfe78ebbbc50bb84e) — `824eb3a`
- [Inventory-visszaigazolt műveleti eredmény](https://github.com/csakegyroli/AIMORPG1/commit/8bbb3ec2ed6ff98ddc5a1b5fbb6baa8f6913c411) — `8bbb3ec`
- [Recept és anyaghiány UI](https://github.com/csakegyroli/AIMORPG1/commit/3c69ae51a9664bf591ff76c5d381aae76d337218) — `3c69ae5`
- [Teljes dismantle-lista és kapacitás-előnézet](https://github.com/csakegyroli/AIMORPG1/commit/adb4a68bfb58fc5fd6f104b2c36ecccab0162750) — `adb4a68`
- [Borin régiós és védett tárgy validáció](https://github.com/csakegyroli/AIMORPG1/commit/9531868f315f3e2bd30f94f32e9b0b95aff296d5) — `9531868`
- [Craft success input-kimutatás](https://github.com/csakegyroli/AIMORPG1/commit/9abb4b761950269da92da5c6f6e6e3c95c9fef38) — `9abb4b7`
- [Bővített Borin smoke teszt](https://github.com/csakegyroli/AIMORPG1/commit/fe678a673eb6e542f637293034d9d51a54f7093d) — `fe678a6`

### Tesztállapot

- A `scripts/borin-smoke.cjs` célzott tesztcsomag kibővült; **a tesztfájl nem lett lefuttatva**.
- `npm test`, `npm run lint`, `npm run build`: **NOT RUN**.
- Ebben a munkamenetben nincs helyi repository checkout vagy projektfüggőség-környezet. A GitHub elérése a konténerből DNS-hiba miatt nem működik (`Could not resolve host: github.com`); ezért nem tudtam a branchet lokálisan checkoutolni és a teszteket végrehajtani.
- GitHub Actions workflow run / commit status nem érkezett a PR headhez.
- A forrásfájlok GitHubon visszaolvasva ellenőrizve; ez nem helyettesíti a TypeScript typechecket, a futtatott smoke tesztet vagy a böngészős QA-t.

### Következő lépés

A branchet teljes helyi checkoutban kell ellenőrizni: `node scripts/borin-smoke.cjs`, majd `npm test`, `npm run lint`, `npm run build` és böngészős craft/dismantle teszt. Borin csak ezek és projektgazdai review után zárható le; Velka implementációja addig nem indul.


## 2026-12-03 — Borin second-wave validation

- **Branch:** `workshop/phase-2-borin`
- **Validation workflow:** `.github/workflows/phase2-validation.yml`
- **Final validation run at this entry:** [GitHub Actions run #23](https://github.com/csakegyroli/AIMORPG1/actions/runs/47074305508)
- **Validated commit:** `2d36a293a62cc0c896ddecf225d012458281d923`
- **PR #12:** Open / Draft / Unmerged. No merge or rebase.

### Automated results

The final Phase 2 Validation run completed with **success**. Each requested command ran as a separate CI step under Node.js 22:

| Command | Result | Exit |
|---|---:|---:|
| `npm ci` | PASS | 0 |
| `node scripts/borin-smoke.cjs` | PASS | 0 |
| `npm test` | PASS | 0 |
| `npm run lint` | PASS | 0 |
| `npm run build` | PASS | 0 |

- The focused smoke test now loads the actual authored content modules rather than an empty content stub.
- It found **12 eligible Borin recipes across all five equipment slots** in the existing authored content.
- It exercised the shared `craftRecipeForItem` and `dismantleYieldsForItem` helpers against those actual definitions, verifying positive input/yield counts and that recipe material IDs exist.
- It checked that protected items are excluded from Borin's catalogue, and retained the five-slot helper fixtures, quest-protection assertion, transaction replay/collision/retry checks and source-level store/UI assertions.
- The full suite also passed core gameplay/content, password-hashing, visual-assets and visual-UI smoke tests.
- The production build compiled and generated all static pages successfully.

### Fixes required by actual execution

1. The first full-suite run exposed an obsolete exact-string assertion in `scripts/smoke-test.cjs` that still expected the pre-Borin `npm test` script. Updated it to include `borin-smoke.cjs`.
2. The first TypeScript lint run exposed implicit-any index access and an untyped palace/harbor district config union in `GameClient.tsx`. Added narrow type-safe index casts and a shared typed config shape. The subsequent lint and build passed.
3. Expanded `borin-smoke.cjs` to load actual authored content and validate the real Borin recipe catalogue and helper yields, rather than only testing synthetic slot fixtures.

### Remaining validation gaps — not accepted as complete

- **Browser QA: NOT RUN.** No interactive browser session was available in this workflow.
- The smoke test does **not** yet simulate a real game-state crafting transaction end-to-end: actual inventory input deduction, output instance creation, and before/after state assertions still require runtime integration/browser verification.
- Dismantle helper yields are executed against actual authored equipment, but actual selected-instance removal and returned-material insertion into a live inventory are not exercised end-to-end.
- The 80-item limit, protected/history/quest item rejection at store execution, duplicate clicks in the live UI, and success banner timing are covered by source assertions and isolated transaction-guard checks, not by a full interactive gameplay test.
- `npm ci` reported **5 dependency audit findings** (1 moderate, 3 high, 1 critical). No automatic dependency upgrade or audit fix was applied.

### Owner decisions and next gate

- **WD-09 Borin–Velka slot/role boundary:** PENDING; unchanged.
- Repair, durability, +1–+9 enhancement, profession mastery and a new recipe registry remain unimplemented and unresolved.
- PR #12 remains Draft. Automated CI is green, but Borin is **not marked closed** until the remaining live gameplay/browser checks and owner acceptance are completed.
- **Velka must not start** before Borin's remaining QA and owner acceptance.
