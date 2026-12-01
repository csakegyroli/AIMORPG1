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
