# Régi Perem — fejlesztési munkanapló

## 2026-12-01 — Eldra / 1. implementációs munkacsomag

- **Aktív NPC:** Eldra
- **Branch:** `old-edge/phase-2-eldra`
- **Canon-alap:** `main` — `2190291a6a58fe907f5aa737e4c466a6f334a08c`
- **Specifikációs referencia:** `old-edge/phase-1-specification` (nem módosult)

### Commitolt fejlesztés

1. **`4c943685226569ecfd912ae50487ec2de3987e31`** — [store.ts módosítás](https://github.com/csakegyroli/AIMORPG1/commit/4c943685226569ecfd912ae50487ec2de3987e31)
   - A `useNpcFunction` opcionális tranzakcióazonosítót fogad.
   - Eldra `fn-eldra` műveleteinél a kliens-munkameneten belül kiszűri az azonos tranzakcióazonosítóval érkező ismételt végrehajtást.
   - Sikertelen műveletnél az azonosító felszabadul, így a játékos javítás után újrapróbálhatja a műveletet.
   - Az infusion sikerüzenete a ténylegesen végrehajtott 30 perces időtartamot közli; a hatás időtartama nem változott.

2. **`050b8fa7dcd2a0ddc9e62b76b48b8af59ef6c9f4`** — [GameClient.tsx módosítás](https://github.com/csakegyroli/AIMORPG1/commit/050b8fa7dcd2a0ddc9e62b76b48b8af59ef6c9f4)
   - Eldra vásárlási és infusion gombjai azonos tranzakcióvédelmi belépési ponton keresztül hívják a meglévő NPC-funkciót.
   - A kliensoldali műveletindítás reentráns dupla aktiválás ellen véd.
   - A rune infusion felület jelzi, hogy a jelenlegi futás 30 percet alkalmaz, miközben az itemleírás 1 órát ígér.

3. **`b91fbc3ef54c15adb45868ed8d0be804e22e8ee4`** — [dupla kattintás elleni tranzakcióazonosító-újrahasználat](https://github.com/csakegyroli/AIMORPG1/commit/b91fbc3ef54c15adb45868ed8d0be804e22e8ee4)
   - Azonos Eldra művelet 1 másodpercen belüli ismételt indításakor a felület ugyanazt a tranzakcióazonosítót használja, ezért a store a második végrehajtást elutasítja.
   - Az időablakon kívüli, újabb szándékos vásárlás új tranzakcióazonosítót kap.

### Meglévő, forrásban ellenőrzött működés

- Eldra NPC-jelenlétét, helyszínét és párbeszédtémáit a meglévő NPC- és narrative-rendszer kezeli; a helyi NPC-adatlapon a `speakNpc` és `getAvailableDialogueTopics` útvonal működik.
- A négy konfigurált alkímiai tárgy vásárlása a meglévő `InventoryItem` példányokat és a közös arany-/inventory-állapotot használja.
- A tonic fogyasztása a meglévő `consumeItem` útvonalon történik.
- A rune infusion a felszerelt item `instanceId` értékéhez kötött, a meglévő `temporaryItemBuffs` állapotot használja, és az oldatot a közös inventoryból fogyasztja.
- A `craftRecipeForItem` jelenlegi szerződése felszerelés-készítéshez tartozik; nem alkímiai receptkatalógus.

### Nyitva hagyott, nem módosított kérdések

- A rune infusion 30/60 perces időtartamának központi feloldása továbbra is szükséges. Ebben a munkacsomagban csak a visszajelzés lett a tényleges 30 perchez igazítva.
- Az OE-ALC-01 recept-engine döntés, a kanonikus receptséma és a moonleaf/emberRoot fogyasztási mennyiségei nincsenek jóváhagyva; új recept vagy output nem került be.
- A tranzakcióazonosítók tárolása jelenleg munkamenet-szintű, nem tartós. A kanonikus ID-formátum, retention és eredménytörténet továbbra is központi döntés.
- Új expedíciós/felfedezési tartós állapot, Siven és Maela implementáció nem része ennek a commitcsomagnak.

### Tesztállapot

- `npm test`: nem futtatva.
- `npm run lint`: nem futtatva.
- `npm run build`: nem futtatva.
- A GitHub-integráció ebben a munkamenetben fájlmódosítást és commitot tett lehetővé, futtatható checkoutot/Node környezetet nem biztosított. Teszteredmény ezért nem állítható.

### Következő lépés

Eldra alkímiai tranzakcióinak célzott tesztelése és a fennmaradó, központilag jóváhagyott helyi funkciók folytatása. Siven csak Eldra lezárása után következhet.


## 2026-12-03 — Eldra / 2. implementációs munkacsomag

- **Aktív NPC:** Eldra
- **Branch:** `old-edge/phase-2-eldra`
- **Kiinduló állapot:** az első hullám öt commitja megőrizve; új branch nem készült.
- **Specifikációs referencia:** `old-edge/phase-1-specification` (nem módosult)

### Commitolt fejlesztés

1. **`eb52ee46635c7e7ea8177137231a9a39d3fbbba1`** — [alkímiai készlet és tonic használhatóság UI](https://github.com/csakegyroli/AIMORPG1/commit/eb52ee46635c7e7ea8177137231a9a39d3fbbba1)
   - Az Inventory részletező panel most már megjeleníti az Erőfőzet meglévő `tempStrength` hatását és az `Elfogyasztom` műveletet.
   - A művelet a meglévő `game.consumeItem(instanceId)` útvonalat hívja; nem jött létre külön consumable-rendszer.
   - A Rúnás erősítő oldatnál a UI egyértelműsíti, hogy Eldra műhelyében, felszerelt tárgyon kell alkalmazni; nem kínálja közvetlen táskabeli fogyasztásra.
   - A Holdlevél és Parázsgyökér alapanyagként jelenik meg, és a felület jelzi, hogy jelenleg nincs hozzájuk jóváhagyott alkímiai recept.
   - Eldra készletében minden tárgynál látható a játékos aktuális darabszáma.
   - A vásárlás gomb elégtelen arany vagy megtelt inventory esetén letiltott, a hiány oka látható.
   - Infusionnél a felszerelés célpontjai csak akkor aktiválhatók, ha a játékosnak van Rúnás erősítő oldata; a már erősített tárgy és az üres felszerelés is külön visszajelzést kap.

2. **`de50d509867076fca9d18fb1925874d28bcbd3a7`** — [vásárlási előfeltételek UI-visszajelzése](https://github.com/csakegyroli/AIMORPG1/commit/de50d509867076fca9d18fb1925874d28bcbd3a7)
   - A vásárlási művelet előre jelzi a hiányzó aranyat vagy a 80/80 inventory-kapacitást, és ilyen állapotban letiltja a gombot.

### Játékban használható eredmény

- A megvásárolt Erőfőzet kiválasztható az Inventoryban, és az eredeti fogyasztási rendszerrel használható.
- A meglévő store-logika szerint a tonic +1 Erőt ad egy órára, elfogyasztja a kiválasztott itempéldányt, és az új adag a meglévő azonos buffot frissíti, nem halmozza.
- A Rúnás erősítő oldat Eldra felületéről, meglévő felszerelt itemre alkalmazható; az aktuális runtime 30 perc, +1 Erő, a fogyasztott oldat a közös inventoryból tűnik el.
- A Holdlevél és Parázsgyökér megvásárolható és a közös inventoryban tartható alapanyag; tényleges alkímiai receptjük nincs implementálva.

### Nem módosított / nyitott kérdések

- Nem került be új recept, item, output, stat vagy hatás.
- A Holdlevél és Parázsgyökér receptjei, mennyiségei és elkészítési szabályai továbbra sincsenek jóváhagyva.
- Az infusion 30/60 perces eltérése továbbra is nyitott központi döntés; a jelenlegi 30 perces runtime-ot ez a hullám nem módosította.
- A store fogyasztási és infusion-szabályai nem lettek átírva; a munkacsomag a meglévő funkciók használhatóságát és előfeltétel-visszajelzését javította.
- Expedíciós/felfedezési új állapot, Siven és Maela implementáció nem történt.

### Tesztállapot

- GitHub Actions `push` workflow-run lekérdezés a legutóbbi commitra: **nem adott vissza futást**.
- `npm test`: nem futtatva.
- `npm run lint`: nem futtatva.
- `npm run build`: nem futtatva.
- A GitHub fájlmódosítási integráció nem biztosított helyi futtatható checkoutot vagy Node-környezetet, ezért tesztpasszt nem állítok.

### Következő konkrét lépés

A branch checkoutban futtass célzott UI/store ellenőrzést és a teljes `npm test` + `npm run lint` csomagot; különösen ellenőrizd a tonic fogyasztását, a buff frissítését, a rune infusion előfeltételeit és a vásárlási korlátokat. Az alkímiai receptmotor csak jóváhagyott receptadatok birtokában bővíthető. Siven csak Eldra lezárása után következhet.


## 2026-12-03 — Eldra / második hullám validáció és lezárási ellenőrzés

- **Aktív NPC:** Eldra
- **Branch:** `old-edge/phase-2-eldra`
- **Validált kódcommit:** `66a4fe0115e61112f05895b03ba43cc662c0d904`
- **CI futás:** [Phase 2 validation #17](https://github.com/csakegyroli/AIMORPG1/actions/runs/47074274892)
- **Elfogadott specifikáció:** `old-edge/phase-1-specification` → `docs/OLD_EDGE_PHASE1_SPECIFICATION.md`, Eldra szakasz
- **Jóváhagyott itemadat:** `src/lib/content.ts` → `runeInfusion.effects.tempHours: 1`, `tempItemAmount: 1`, `tempItemStat: "strength"`

### Időtartam-eltérés feloldása

A specifikáció kifejezetten egyórás, +1 statbónuszt ír elő felszerelt tárgyon; a jóváhagyott `runeInfusion` itemadat szintén `tempHours: 1` értéket tartalmazott. A Store korábban ettől eltérően 30 percet hardcode-olt.

- A Store most a meglévő itemdefiníció `tempHours`, `tempItemAmount` és `tempItemStat` értékeit olvassa.
- A UI ugyanabból az itemdefinícióból számítja a kijelzett időtartamot és mennyiséget.
- Az eredmény: **60 perc, +1 Erő**, itemenként egy aktív buff.
- Nem került be új stat, hatás, mentési mező vagy új infusion-rendszer.

### Commitolt validációs fejlesztések

1. **`25036bd11b68cc83f93fe28698da74bb9b3599c9`** — Store infusion a jóváhagyott itemadatból számítja az időtartamot és bónuszt.
2. **`236fb2bfdd1f5042853c7ddf7c1b90a4adbf1604`** — UI időtartam és bónusz kijelzése a Store/itemadat szerinti értékekkel.
3. **`9a3301298bae6e7c98c87334e72895a27727e567`** — `test:eldra` npm script.
4. **`46d08c134f6508ededf161787bf8fe10a70d72e0`** — `scripts/eldra-runtime-smoke.cjs`; a tényleges `useGameStore` callbackeket és üzleti logikát hívja, React hook-hosttal.
5. **`0cfc522198ca2035be11260017038970d0b602dc`** — `.github/workflows/phase2-validation.yml` workflow.
6. **`66a4fe0115e61112f05895b03ba43cc662c0d904`** — a build lépés akkor is lefut, ha a lint hibával zár.

### Erőfőzet — Store runtime teszt

**Eredmény: PASS** — GitHub Actions `npm run test:eldra`.

Ellenőrzött esetek:
- Erőfőzet megvásárlása és birtoklása a közös inventoryban.
- Sikeres fogyasztás a meglévő `consumeItem(instanceId)` útvonalon.
- A kiválasztott item instance eltávolítása.
- +1 Erő és 60 perces időtartam.
- Második adaggal az azonos buff lejáratának frissítése.
- A buff nem halmozódik; továbbra is egyetlen +1-es bejegyzés van.
- Hiányzó item, érvénytelen instance ID és ugyanazon instance ismételt használata elutasítva; a játékállapot változatlan.

### Rúnás erősítő oldat — Store runtime teszt

**Eredmény: PASS** — GitHub Actions `npm run test:eldra`.

Ellenőrzött esetek:
- Felszerelés nélküli állapot elutasítása.
- Felszerelt tárgy, de oldat nélküli állapot elutasítása.
- Sikeres alkalmazás a meglévő `useNpcFunction("eldra", "fn-eldra", "infuse:<instanceId>", transactionId)` útvonalon.
- +1 Erő a kiválasztott felszerelés instance-án.
- Egy oldat egyszeri elfogyasztása a közös inventoryból.
- 60 perces időtartam az elfogadott itemadat szerint.
- Azonos tranzakcióazonosítóval érkező ismétlés elutasítva.
- Már aktívan erősített felszerelés újabb infusionje elutasítva, újabb oldat elfogyasztása nélkül.

### UI és teszthatárok

- A UI forrása a Store-ral egyező, itemadatból származtatott 60 percet és +1 Erőt jelenít meg.
- A `npm test` meglévő visual UI smoke része PASS; a Next.js production fordítási lépése is sikeresen lefordította a kódot.
- **Böngészős, interaktív React UI teszt nem futott**; a smoke teszt Store-runtime teszt, nem böngészőautomatizálás. A UI tényleges kattintásos visszajelzése ezért külön manuális/böngészős ellenőrzést igényel.

### CI eredmények a validált commiton

- `npm ci`: **PASS**
- `npm run test:eldra`: **PASS**
- `npm test`: **PASS**
- `npm run lint`: **FAIL** — TypeScript-hibák a `src/components/GameClient.tsx` 412–413., 420–421. és 676–677. sorában.
- `npm run build`: **FAIL** a TypeScript ellenőrzési fázisban; a Next.js production bundle fordítása előtte **sikeres** volt.
- A lint/build hibák a közös `GameClient.tsx` quest-követelmény indexelését és district-config indexelését érintik. Az érintett kódrészletek az aktuális `main` ágon is változatlanul megtalálhatók; ezek nem az Eldra alkímiai módosításai. Ebben a munkacsomagban nem javítottam más rendszerekhez tartozó, scope-on kívüli hibákat.

### Fennmaradó kérdések és lezárási státusz

- Holdlevél és Parázsgyökér alkímiai receptje továbbra sincs jóváhagyva; új recept/output nem került be.
- Nincs új tartós mentési adatmodell.
- A kliensoldali tranzakcióvédelem továbbra sem szerveroldali authority.
- Böngészős UI kattintásos teszt még szükséges.
- A közös TypeScript hibák javítása külön, központilag koordinált feladat.
- Eldra **nem nyilvánítható teljesen lezártnak és nem tekinthető tulajdonos által elfogadottnak** pusztán a Store smoke PASS alapján. Tulajdonosi elfogadásig Siven implementációja nem kezdhető el.

### Határvédelem

- A `main` ág nem módosult.
- A `old-edge/phase-1-specification` ág nem módosult.
- Nem történt merge vagy rebase.
- Nem módosult a Canon, a 60 fő küldetés, a Dynamic Layer, másik district implementációja vagy más NPC.
- Nem készült új branch.
