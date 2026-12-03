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


---

## 2026-12-03 — Miri / második implementációs hullám

**Aktív NPC:** Miri  
**Branch:** `red-streets/phase-2-miri`  
**Kiinduló HEAD átvéve:** `eaacfbd06648f0238e3eed785dad2fe3dd09d1bb`  
**Mód:** meglévő implementáció folytatása; új branch és merge nem történt.

### Elvégzett fejlesztés

- A korábbi hálózatbemutató és ismétlésvédelem változatlanul megmaradt.
- Miri egy stabil azonosítójú információs nyomot tud felvenni a játékos birtokában lévő, már létező bizonyítékból: `blackCoin`, `blackCoinLedgerFragment`, `blackArchiveIndex`.
- A nyom azonosítója: `miri-black-coin-pattern`. A felvétel a meglévő `worldMemories` rendszerben tárolódik, és ismételt felvételkor nem ad új jutalmat.
- A nyom minősége a specifikáció szerinti 0–2 szinten jelenik meg: 0 = pletyka/ellenőrizetlen, 1 = megerősített, 2 = ellenőrzött.
- A minőség kizárólag a meglévő, feltárható NPC-forrásokból származik: Vera fekete szegélyű érméről szóló személyes észlelése és Cador régi könyvben talált mintázata. A források a meglévő dialogue runtime titok-témáján keresztül nyithatók meg; a tényleges szöveg az authored `NPC_STORIES` adatokból jelenik meg.
- Rovan eltűnt bizonyítékládájáról szóló titka külön őrségi szálként jelenik meg. Nem emeli a fekete szegélyű érme nyomának minőségét, mert a jelenlegi authored adatok nem kapcsolják közvetlenül a két tényt.
- A játékos a már feltárt forrásokról egyszer adhat visszajelzést: a források kilétének védelme Miri bizalmát +1-gyel, felfedése −1-gyel módosítja. A döntés a meglévő relationship facets és world memories rendszerben rögzül; ismétlés nem lehetséges.
- Az ellentmondó források hiánya explicit módon látható; nincs kitalált cáfolat.
- Az általános pletyka-adatkészlet jelenleg nem található a forrásban. A UI ezt jelzi, és nem gyárt hírt.
- A 10/20/30 aranyas költségek a specifikációban javaslatként szerepelnek, ezért ebben a hullámban nincs információvásárlás vagy aranylevonás.
- Nem jött létre párhuzamos információs, bizonyíték- vagy quest-adatmodell; a meglévő `NPC_STORIES`, `NPCS`, dialogue runtime, `worldMemories`, inventory és relationship facets használatban maradtak.

### Módosított forrásfájlok

- `src/lib/store.ts`
- `src/components/GameClient.tsx`
- `scripts/miri-smoke.cjs`

### Commitok

1. `d04d08b644f1bb8c5f1d30b13a3ad27ce6104e6a` — [Bizonyítékhoz kötött Miri lead és forrásvédelmi döntés](https://github.com/csakegyroli/AIMORPG1/commit/d04d08b644f1bb8c5f1d30b13a3ad27ce6104e6a)
2. `25dd4daee51eb17cea6bf0964ffd4141d796d2bf` — [Forráshálózati és keresztellenőrzési UI](https://github.com/csakegyroli/AIMORPG1/commit/25dd4daee51eb17cea6bf0964ffd4141d796d2bf)
3. `78c819cbca430475db65283cc37989f8f5b27456` — [Célzott Miri második hullámos smoke tesztek](https://github.com/csakegyroli/AIMORPG1/commit/78c819cbca430475db65283cc37989f8f5b27456)
4. `e2b0f74bf0d4f0b8a27e0fe963a46791be461a73` — [Ellentmondó forrás hiányának jelzése](https://github.com/csakegyroli/AIMORPG1/commit/e2b0f74bf0d4f0b8a27e0fe963a46791be461a73)
5. `f96ae8942ec16a3e71d64559c2f3af1b0a8b7d9e` — [Ellentmondó forrás ellenőrzésének tesztje](https://github.com/csakegyroli/AIMORPG1/commit/f96ae8942ec16a3e71d64559c2f3af1b0a8b7d9e)

### Játékban használható eredmény

- A játékos a meglévő Fekete Érme-bizonyítékát felveheti Miri hálózati jegyzékébe.
- A Vera és Cador által már feltárt személyes források alapján a nyom 0–2 közötti minősége automatikusan frissül.
- Rovan külön őrségi információs kapcsolódási pontja megjelenik, de nem hamisítja meg a bizonyíték értékelését.
- A forrásvédelemről vagy forrásfelfedésről szóló játékosdöntés egyszeri, tartós kapcsolati következménnyel jár.

### Tesztállapot

- GitHubról újraolvasott forrásokon végzett célzott statikus ellenőrzés: **16/16 PASS**.
- A teszt ellenőrzi a meglévő NPC-bekötést, az első hullám megőrzését, az item-ID-k korlátozását, a stabil leadId-t, az ismétlésvédelmet, a 0–2 forrásminőséget, a dialogue runtime használatát, Rovan elkülönítését, a forrásvédelmi döntés idempotenciáját és a közös adatmodell változatlanságát.
- A `npm run test:miri`, `npm run lint` és `npm run build` nem futott le. A helyi GitHub-klónozási kísérlet DNS-feloldási hibával megállt (`Could not resolve host: github.com`); ezért futtatott Node/TypeScript/build eredményt nem állítunk.
- A statikus ellenőrzés nem helyettesíti a tényleges Node-futtatást és a böngészős UI-tesztet.

### Fennmaradó függőségek

- A specifikációban említett általános pletykák konkrét lead-témái és forrásszövegei nincsenek authored adatként jelen a jelenlegi mentésben.
- A 10/20/30 gold információs árak továbbra is javaslatok, nem elfogadott gazdasági értékek.
- Rovan őrségi bizonyítékládája külön nyom; nincs igazolt közvetlen adatkapcsolata a Fekete Érme leadhez.
- A források titok-témái a meglévő dialogue runtime bizalmi feltételeihez kötöttek.
- Nincs jelenleg rögzített ellentmondó forrás; ezért a rendszer nem állít elő ellentmondást.
- A tényleges futtatás (Miri smoke teszt, lint, build) és a játékbeli UI-próba továbbra is szükséges.

### Következő lépés

A tényleges Node/TypeScript/build tesztek futtatása elérhető környezetben, majd Miri megmaradt információs témáinak bővítése csak már authored, forrással rendelkező adatokkal. Havel implementációja Miri lezárása előtt nem indulhat.


---

## 2026-12-03 — Miri / második hullám runtime-validáció és CI

**Aktív NPC:** Miri  
**Branch:** `red-streets/phase-2-miri`  
**Validációs commit:** `dc72056613057238ff72168c1528b7d69dfa9c28`  
**GitHub Actions:** [Phase 2 validation · run #30](https://github.com/csakegyroli/AIMORPG1/actions/runs/47074545488) — **SUCCESS**  
**Node:** `v22.23.5` · **npm:** `10.9.9`

### CI és ténylegesen lefuttatott parancsok

A branch megkapta a közös `.github/workflows/phase2-validation.yml` workflow-t. Push, pull request és kézi workflow-indítás esetén Node 22 környezetben telepíti a lockolt függőségeket, majd külön lépésként futtatja a Miri smoke tesztet, a teljes tesztcsomagot, a TypeScript ellenőrzést és a production buildet. A `npm run test:miri` a statikus ellenőrzés mellett az új, célzott handler-runtime tesztet is futtatja.

A #30-as CI-futtatás tényleges eredményei:

| Parancs | Eredmény |
|---|---|
| `npm ci` | **PASS** |
| `node scripts/miri-smoke.cjs` | **PASS** |
| `npm run test:miri` | **PASS** |
| `npm test` | **PASS** |
| `npm run lint` | **PASS** |
| `npm run build` | **PASS** |

A production build sikeresen lefordult, lefutott a TypeScript-ellenőrzés, és a statikus oldalgenerálás is befejeződött.

### Miri handler-runtime tesztek

Az új `scripts/miri-runtime-smoke.cjs` a `src/lib/store.ts` tényleges `rumor` switch-ágát emeli ki, és determinisztikus tesztduplákkal futtatja. Ez valódi Node-végrehajtás a store-handler kódján, de nem teljes böngészős vagy end-to-end alkalmazásteszt.

Ellenőrzött esetek:

- Mindhárom létező bizonyíték (`blackCoin`, `blackCoinLedgerFragment`, `blackArchiveIndex`) birtoklása esetén a nyom felvehető.
- Üres inventory esetén a felvétel elutasított.
- Ismeretlen item ID nem jogosít fel a nyom felvételére.
- A bizonyítéktárgy nem fogy el, és a művelet nem von le aranyat.
- A `leadId:miri-black-coin-pattern` stabil azonosítóval történő ismételt végrehajtás nem hoz létre új world memory-t és nem változtatja meg újra az állapotot.
- A Vera/Cador forrásállapotokból számolt minőség: egyik forrás sem ismert = 0; csak Vera vagy csak Cador = 1; mindkettő = 2.
- Rovan titok-témája önmagában 0 minőséget eredményez; a külön őrségi szál nem erősíti a Fekete Érme-nyomot.
- Forrásvédelmi döntés csak felvett nyom és legalább egy feltárt Vera/Cador-forrás mellett engedélyezett.
- Forrásvédelem: Miri trust +1; a meglévő relationship facets, összesített relationship, world memory, journal és GM message frissül.
- Forrásfelfedés: Miri trust −1; ugyanazok a meglévő állapotcsatornák rögzítik a következményt.
- Mindkét döntés egyszeri; ismétléskor a teljes állapot változatlan marad.

### UI, narrative és Rovan elkülönítése

A statikus Miri smoke ellenőrzi, hogy a UI a meglévő `getAvailableDialogueTopics`, `game.speakNpc` és authored `NPC_STORIES[sourceId].secret` útvonalakat használja, és hogy a minőség kizárólag Vera és Cador feltárt forrásaiból származik. Rovan külön őrségi szálként marad meg.

**Korlát:** a fenti runtime teszt a már feltárt források `topicsSeen` állapotát adja át a store-handlernek; nem automatizálja Vera és Cador teljes, játékoskapcsolati feltételekhez kötött párbeszéd-feltárását. Böngészős UI-interakciós/E2E teszt sem futott. A UI-forrásbekötés statikus ellenőrzése és a production build sikeres, de ez nem azonos a játékban végigjátszott teszttel.

### Típusellenőrzési javítások

A CI első futása feltárta a Miri forrásvédelmi journal-bejegyzésének nem támogatott `choice` típusát; ezt a jelenlegi `JournalEntry` által támogatott `system` típusra javítottuk. A teljes TypeScript-ellenőrzés további, meglévő `GameClient.tsx` kulcsindexelési hibákat is jelzett; a szükséges szűkítő típusassertionök nem változtatják meg a futásidejű viselkedést. A javítások után a lint és a build is PASS.

### Módosított fájlok ebben a validációs körben

- `.github/workflows/phase2-validation.yml`
- `scripts/miri-runtime-smoke.cjs`
- `package.json`
- `src/lib/store.ts`
- `src/components/GameClient.tsx`
- `docs/development-reports/RED_STREETS_DEVELOPMENT_LOG.md`

### Fennmaradó korlátok és authored adathiányok

- Továbbra sincs authored, forrással megjelölt általános pletyka-adatkészlet vagy további konkrét Miri lead-téma.
- Nincs jóváhagyott 10/20/30 gold információs ár; költség nem kerül levonásra.
- Rovan eltűnt bizonyítékládájának nincs authored, közvetlen bizonyíték-kapcsolata a Fekete Érme-nyommal.
- Nincs authored ellentmondó forrás; a rendszer nem talál ki ilyet.
- A tényleges Vera/Cador dialogue-feltárás és a böngészős UI/E2E-validáció továbbra is kézi vagy külön automatizálandó teszt.
- A `npm ci` auditja 5 függőségi sérülékenységet jelzett (1 moderate, 3 high, 1 critical); ez nem akadályozta a teszteket vagy a buildet, de külön dependency-audit feladatként követendő.

### Állapot / következő lépés

A célzott handler-runtime esetek, a teljes tesztcsomag, a lint és a production build a GitHub Actions #30 futásban sikeresek. Ez a technikai validációs kör sikeres, de a fent felsorolt dialogue-feltárási és böngészős tesztkorlátok miatt **Miri még nem tekinthető tulajdonos által elfogadottnak vagy lezártnak**. Havel implementációja nem indult el, és Miri tulajdonosi elfogadásáig nem is indulhat.
