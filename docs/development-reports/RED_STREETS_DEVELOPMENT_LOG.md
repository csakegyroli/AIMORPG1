# AIMORPG — Vörös Utcák fejlesztési napló

## 2026-12-01 — Miri / első implementációs munkacsomag

**Aktív NPC:** Miri  
**Branch:** `red-streets/phase-2-miri`  
**Kiinduló Canon-alap:** `main` — `2190291a6a58fe907f5aa737e4c466a6f334a08c` (`2.0.0-alpha.26`)  
**Specifikációs referencia:** `red-streets/phase-1-specification` — `e79a7c2f9aa0c4e29851795117ca8eab5575a8f5` (nem módosult)

### Elvégzett fejlesztés

- Létrejött az implementációs branch a kijelölt alpha.26 Canon-alapról.
- Miri meglévő NPC- és `fn-miri` funkcióbekötése változatlanul megmaradt.
- A meglévő `rumor` handler Miri-specifikus, ismétlésbiztos hálózatbemutató ágat kapott.
- Az első használat a meglévő `worldMemories` rendszerben, stabil `miri-lead:network-introduction` címkével rögzíti a bejegyzést.
- Ismételt kérésnél a játékos visszajelzést kap; nincs újabb jutalom vagy ismételt állapotváltozás.
- A Miri-felület külön jelzi, hogy a bevezető bejegyzés már ismert-e.
- Nem került be új pénzmozgás, item, quest flag, véletlen feloldás vagy párhuzamos információs/quest rendszer.
- Hozzáadtuk a célzott `npm run test:miri` smoke-check parancsot.

### Módosított forrásfájlok

- `src/lib/store.ts`
- `src/components/GameClient.tsx`
- `scripts/miri-smoke.cjs`
- `package.json`

### Commitok

1. `4e1ae15c8bed5f8838d18dd46bbd363af7ec8f43` — [Miri ismétlésbiztos hálózatbemutató](https://github.com/csakegyroli/AIMORPG1/commit/4e1ae15c8bed5f8838d18dd46bbd363af7ec8f43)
2. `a616bd3ccd00e336a8ceba435d9a1e3622abb4bd` — [Miri interakciós panel](https://github.com/csakegyroli/AIMORPG1/commit/a616bd3ccd00e336a8ceba435d9a1e3622abb4bd)
3. `4eb5f4aab8e2798fd56e79a031f17b9ef4ca9b29` — [Miri célzott smoke teszt](https://github.com/csakegyroli/AIMORPG1/commit/4eb5f4aab8e2798fd56e79a031f17b9ef4ca9b29)
4. `92383b5c01f0cb110ea466ad67ab4f1c7c3a5e25` — [Miri tesztparancs](https://github.com/csakegyroli/AIMORPG1/commit/92383b5c01f0cb110ea466ad67ab4f1c7c3a5e25)
5. `ccc78d4e31385afaa9d734349e491af0e0a032df` — [Ismételt Miri-kérés állapotsemleges kezelése](https://github.com/csakegyroli/AIMORPG1/commit/ccc78d4e31385afaa9d734349e491af0e0a032df)

### Működő eredmény

A játékos Miri paneljén megismerheti az információs hálózatának meglévő, forrásban rögzített bemutatását. A bejegyzés a meglévő Világkrónika/World Memories rendszerben marad meg; az ismétlés nem farmol jutalmat.

### Tesztállapot

- Forrásellenőrző tesztfeltételek: **8/8 PASS** (NPC-funkció bekötése, stabil lead-azonosító, ismétlésvédelem, első és ismételt visszajelzés, gazdasági/item/quest/RNG mellékhatás hiánya, UI-állapot).
- A `npm run test:miri` parancsot, a TypeScript lintet és a buildet ebben a környezetben nem lehetett ténylegesen lefuttatni.
- A branchhez jelenleg nem tartozik GitHub Actions workflow-futás; a futtatott forrásellenőrzés nem helyettesíti a buildet vagy a böngészős játéktesztet.

### Fennmaradó feladat / specifikációs korlát

A referencia-dokumentum saját státusza továbbra is **SPECIFICATION IN PROGRESS**, és az öt NPC-t **IN PROGRESS** állapotúnak jelöli. Miri esetében megadja a témaválasztás, forrásmegbízhatóság, információvásárlás/ingyenes pletyka és Vera/Cador/Rovan irányú keresztellenőrzés általános hurkát, de nem rögzít konkrét lead-témákat, lead-szövegeket, megbízhatósági átmeneteket, jóváhagyott árakat, illetve meglévő quest- vagy itemazonosítókat. A 10/20/30 gold értékek javaslatként szerepelnek; ezért nem kerültek implementálásra. A jelen munkacsomag ennek megfelelően a hálózatbemutató és az ismétlésbiztos alap bekötése, nem Miri teljes gameplay-specifikációjának lezárása.

### Következő lépés

Miri lead-témáinak, forrásminőségi átmeneteinek és keresztellenőrzési kimeneteinek jóváhagyott, konkrét adatainak rögzítése után a Miri-interakció bővíthető a meglévő NPC-, kapcsolat-, memória- és questrendszereken belül. Havel munkája csak Miri lezárása után indulhat.
