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
