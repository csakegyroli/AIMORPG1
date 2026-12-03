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


## 2026-12-03 — Zora Fűszeres / Second implementation wave

**Aktív NPC:** Zora Fűszeres  
**Implementációs ág:** `old-market/phase-2-zora` (az első hullám ága folytatva)  
**Mód:** meglévő kód folytatása; új branch és merge nem történt.

### Elvégzett fejlesztés

- Zora katalógusának megjelenített és backend által felszámított ára most a meglévő `marketPrice` függvényből származik. A képlet ugyanazokat az adatokat használja a UI-ban és a tranzakcióban: item `basePrice`, itemenkénti `marketDemand`, Zorával fennálló kapcsolat, felszerelésből származó kereskedői kedvezmény, régió és itemazonosító.
- Sikeres Zora-vásárlás a közös gazdasági rendszerben növeli az adott termék keresletét `+4` értékkel (legfeljebb 40-ig), és az economic reputation értéket `+1`-gyel. Nincs új pénznem, árlista vagy külön készletmodell.
- A backend a kiválasztott terméknél az explicit Zora-katalógust, a piacképességet és az Outskirts-régiós elérhetőséget is ellenőrzi. Az invalid vagy más régióhoz tartozó itemet visszautasítja.
- A kereskedői UI ugyanazt a dinamikus árat jeleníti meg, amelyet a backend levon. Elérhetetlenség esetén jelzi, ha a játékos nem a Régi Piacon van, vagy Zora nincs jelen; a gold- és inventory-korlátot is előre ellenőrzi.
- A UI nem állít kitalált darabszámú raktárkészletet: jelzi, hogy a 25 tétel a rögzített katalógus része, de a jelenlegi adatmodell nem tart nyilván darabszámot.
- A kereskedői panelről közvetlenül megnyitható a meglévő Zora-párbeszéd. A közös narrative topic-rendszer témái a már elfogadott Zora-profil tényleges `history`, `motivation`, `secret` és NPC-szolgáltatás adatait jelenítik meg; nem került be új Canon-esemény vagy quest-ág.
- Sikeres vásárláskor a játékos a ténylegesen levont árat és a tranzakció utáni gold-egyenleget kapja visszajelzésként. A vásárlás bekerül a journalba, world memory-be és a Dynamic Layer `world_flag` eseményei közé.
- A Zora-vásárlási hívásokra 500 ms-os, store-példányon belüli ismétlésvédelmi cooldown került. Ez a gyors dupla kattintásból eredő ismétlést fogja meg; nem szerveroldali, tartós idempotenciakulcs, mert a jelenlegi kliensoldali store nem rendelkezik ilyen tranzakciós szerződéssel.

### Módosított forrásfájlok

- `src/lib/store.ts` — közös piaci árképzés, kereslet- és gazdasági mutató frissítése, purchase memory és Dynamic Layer esemény, gyors ismétlésvédelem.
- `src/components/GameClient.tsx` — dinamikus árak, elérhetőség és készletmodell korlátainak megjelenítése, beszélgetés elérése a kereskedői panelből, Zora-profilra épülő párbeszédválaszok.
- `scripts/smoke-test.cjs` — célzott forrásellenőrzések a dinamikus árképletre, régiós jogosultságra, keresletváltozásra, ismétlésvédelemre és narrative összekötésre.

### Commitok

1. `a9d461c1c6275140c75b564e74e7634a49e9ed34` — [Közös piaci árképzés Zoránál](https://github.com/csakegyroli/AIMORPG1/commit/a9d461c1c6275140c75b564e74e7634a49e9ed34)
2. `b387be9a9bfe827025e48e4e9dd78f5c80fa44b4` — [Zora dialógus és piaci információk](https://github.com/csakegyroli/AIMORPG1/commit/b387be9a9bfe827025e48e4e9dd78f5c80fa44b4)
3. `eedce055f6fe4150c6196d257f6bbc9037a8604c` — [Vásárlási művelet template-javítása](https://github.com/csakegyroli/AIMORPG1/commit/eedce055f6fe4150c6196d257f6bbc9037a8604c)
4. `0c31385846d4752f131bb1aff97b7e82e6006e53` — [Dinamikus ár gombfeliratának javítása](https://github.com/csakegyroli/AIMORPG1/commit/0c31385846d4752f131bb1aff97b7e82e6006e53)
5. `63c8cd5a3ca4097a72b6bb9474fe6bf932170125` — [Second wave célzott smoke-ellenőrzések](https://github.com/csakegyroli/AIMORPG1/commit/63c8cd5a3ca4097a72b6bb9474fe6bf932170125)
6. `9319d1333f4ed3694520474a05dcb1082ca7e234` — [Vásárlási visszajelzés assertion pontosítása](https://github.com/csakegyroli/AIMORPG1/commit/9319d1333f4ed3694520474a05dcb1082ca7e234)

### Tesztállapot

- **Smoke-teszt JavaScript szintaxisellenőrzése: PASS** — a módosított `scripts/smoke-test.cjs` JavaScript parse ellenőrzése sikeres.
- **Célzott forrásassertion-egyeztetés: PASS** — a végleges store- és UI-forrásban ellenőrzött minden, a smoke fájlba felvett Zora-specifikus elvárás, köztük a tényleges ár és gold-egyenleg visszajelzése.
- **Célzott forrásellenőrzések: PASS** — a branchben ellenőriztem, hogy a UI és backend ugyanazt a piaci árképletet használja, a vásárlás frissíti a keresletet és a gazdasági mutatót, a hibás itemet régiós validáció elutasítja, a UI megjeleníti az elérhetőséget és a tényleges árakat, a Zora-dialógus a meglévő profiladatokra támaszkodik.
- **Workflow futás: NINCS** — a legutóbbi push commithez nem tartozik GitHub Actions workflow run.
- **Teljes `npm test`, `npm run lint`, `npm run build` és interaktív runtime teszt: NEM FUTOTT** — a jelenlegi GitHub-eszközkörnyezet nem biztosított futtatható checkoutot. A forrásellenőrzés nem helyettesíti a tényleges játékbeli tesztet.

### Fennmaradó feladatok

- Elérhető fejlesztői checkoutban futtatni a teljes smoke tesztet, lintet és buildet.
- Játékfuttatásban ellenőrizni: aktuális ár kijelzése és levonása, keresletváltozás, elégtelen gold, 80/80 inventory, hibás item, NPC távolléte, gyors dupla kattintás és Zora dialógusai.
- Ha később szerveroldali, valódi idempotenciagarancia szükséges, ahhoz a szerver-authority tranzakciós szerződés elfogadása kell; a jelenlegi cooldown nem állít tartós vagy több kliensre kiterjedő védelmet.

### Különálló feladatok és következő lépés

- **Ilren: BLOCKED, változatlan.** Nem került Zora munkájába.
- **Zora:** a második hullám kódja commitolva; a teljes runtime tesztelés még hiányzik, ezért a lezárás feltételes.
- **Következő NPC:** Cador — csak a Zora tesztjeinek lefuttatása és a lezárási feltételek elfogadása után.
- **Pell:** Cador után következik.
