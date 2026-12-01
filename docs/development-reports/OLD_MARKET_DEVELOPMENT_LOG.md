# Régi Piac — fejlesztési munkanapló

## 2026-12-01 — Zora Fűszeres / Phase 2 implementáció

**Aktív NPC:** Zora Fűszeres  
**Implementációs ág:** `old-market/phase-2-zora`  
**Specifikációs referencia:** `old-market/phase-1-specification` (változatlan)  
**Canon-alap:** `main` — AIMORPG v2.0.0-alpha.26; kiinduló commit: `2190291a6a58fe907f5aa737e4c466a6f334a08c`

### Elvégzett fejlesztés

- A Zora `fn-zora` funkcióhoz explicit módon hozzárendeltem a már létező, alpha.26-forrásból ellenőrzött 25 Outskirts-piaci terméket: a 18 elemű explicit készletet és a 7 elemű expansion készletet.
- A meglévő NPC-kereskedői UI most már ezt az explicit katalógust jeleníti meg; nem egy nem determinisztikus fallbackből állítja össze Zora kínálatát.
- Zora pultjánál a vásárlási gomb előre jelzi és letiltja a tranzakciót, ha nincs elég gold vagy megtelt a 80 slotos inventory; a közös handler ettől függetlenül újraellenőrzi a feltételeket.
- A `spiceTrade` vásárlási útvonal a kiválasztott termék azonosítóját ellenőrzi, és elutasítja a hiányzó, nem listázott, nem definiált vagy nem piacképes terméket.
- Sikeres vásárlásnál a meglévő item-, inventory- és gold-rendszer működik: a termék `basePrice` értéke kerül levonásra, új inventory instance jön létre, és a meglévő tranzakciós napló/aktivitáskezelés fut le.
- Megmaradt a meglévő 80 tárgyas inventory-korlát és az elégtelen gold elutasítása. A sikertelen vásárlás nem von le aranyat és nem ad tárgyat.
- A meglévő Zora NPC-profil, történeti háttér, valamint a közös párbeszéd- és választási rendszer változatlanul használatban maradt. Nem került be nem jóváhagyott recept-minijáték, új item, minőségi szint, új valuta vagy készlet-visszatöltési szabály.

### Módosított forrásfájlok

- `src/lib/content.ts` — Zora explicit 25 elemű `itemIds` katalógusa.
- `src/lib/store.ts` — célzott `spiceTrade` validáció a meglévő tranzakciós útvonalban.
- `src/components/GameClient.tsx` — Zora-specifikus vásárlás előtti gold- és inventory-visszajelzés.
- `scripts/smoke-test.cjs` — Zora katalógus-, UI-, párbeszéd- és vásárlási guard ellenőrzések.

Az item/inventory típusok, a Canon, a Dynamic Layer és a 60 fő küldetés nem módosult.

### Commitok

1. `53c6b9278f501b6c2d641b32331f1aca7792d016` — [Zora explicit katalógus](https://github.com/csakegyroli/AIMORPG1/commit/53c6b9278f501b6c2d641b32331f1aca7792d016)
2. `19cfaf8b2b444f2a7cac952545207d216f83da2d` — [Zora vásárlási validáció](https://github.com/csakegyroli/AIMORPG1/commit/19cfaf8b2b444f2a7cac952545207d216f83da2d)
3. `4fbc3471b342a32e4103fd5725afd922e0c088b8` — [Zora célzott smoke-tesztek](https://github.com/csakegyroli/AIMORPG1/commit/4fbc3471b342a32e4103fd5725afd922e0c088b8)
4. `033e604b3ff1e2fff22b07a78cfd47c720452945` — [Zora vásárlási előellenőrzés a UI-ban](https://github.com/csakegyroli/AIMORPG1/commit/033e604b3ff1e2fff22b07a78cfd47c720452945)
5. `a449a19c911556a888d99d3ebab59f307e43c2bf` — [UI-előellenőrzés smoke-tesztje](https://github.com/csakegyroli/AIMORPG1/commit/a449a19c911556a888d99d3ebab59f307e43c2bf)

### Tesztállapot

- **Forrásellenőrzés: PASS** — a 25 Zora-termék pontosan egyezik az alpha.26 Outskirts explicit + expansion regionális készletével; nincs duplikált ID.
- **Katalógus-guard ellenőrzés: PASS** — a Zora-vásárlási útvonal ellenőrzi a kiválasztott ID-t és a piacképességet.
- **Gold/inventory ellenőrzés: PASS** — a meglévő gold- és 80 slotos inventory-ellenőrzések jelen vannak a közös tranzakciós handlerben.
- **UI-integrációs ellenőrzés: PASS** — a meglévő NPC-pult az explicit `fn.itemIds` katalógust jeleníti meg, a kiválasztott item ID-t küldi a közös handlernek, és előre letiltja a vásárlást elégtelen gold vagy megtelt inventory esetén.
- **Párbeszéd-forrásellenőrzés: PASS** — Zora történeti profilja és a közös `intro` / `function` témák jelen vannak.
- **Teljes `npm test`, `npm run lint`, `npm run build`: NEM FUTOTT** — a munkakörnyezetből a GitHub klónozása DNS-feloldási hiba miatt nem volt elérhető. A smoke-tesztek kódja bekerült a branchbe, de a futásuk még szükséges.

### Fennmaradó feladatok

- Futtatni a teljes smoke tesztet, lintet és buildet elérhető fejlesztői környezetben.
- Játékfuttatásban ellenőrizni a sikeres vásárlást, elégtelen gold, megtelt inventory és érvénytelen termék eseteit.
- A 25 elemű katalógus továbbra is az alpha.26-ban létező Outskirts-piaci készlet; külön fűszerrecept vagy új spice ItemDefinition nem került be, mert ilyen elfogadott item-/recipe-contract nincs a specifikációban.

### Különálló feladatok és következő lépés

- **Ilren: BLOCKED, változatlan.** Nem került Zora munkájába, nincs áthelyezés vagy Canon-módosítás.
- **Cador: NEM KEZDŐDÖTT EL.**
- **Pell: NEM KEZDŐDÖTT EL.**
- **Következő NPC:** Cador — Zora célzott tesztjeinek lefuttatása és eredményük rögzítése után.
