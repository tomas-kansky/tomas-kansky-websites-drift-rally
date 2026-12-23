# Drift Rally 3D — Fyzikální jízda na sněhu (`rally.tomas-kansky.cz`)

Interaktivní 3D rally hra na zasněžené horské trati s reálnou fyzikou vozidla (`cannon-es` + `Three.js`), nasazená jako samostatná subdoména a živá ukázka v sekci **Playground** osobního portfolia [tomas-kansky.cz](https://tomas-kansky.cz).

## ✨ Hlavní funkce a architektura

- **Reálná 3D fyzika (`cannon-es`):** `CANNON.World` + `Heightfield` + `RaycastVehicle` s nezávislým odpružením všech 4 kol, AWD pohonem (42/58), sklonem terénu, odlepením na horizontech a kolizemi se stromy i kameny.
- **Alpská 3D scéna (`Three.js`):** Terénní mesh generovaný 1:1 z výškové matice fyzikálního `Heightfield`u, zasněžená trať se směrovými sloupky, vzdálené horské štíty, padající sníh, stopy pneumatik, odletující sníh při driftu a dvě kamery (`Chase` / `Kapota`).
- **Herní režimy:**
  - **Časovka (8 zlatých bran):** Sekvenční měření času, mezičasy, dynamický horní kompas + maják nad aktivní branou, medaile (Zlatá / Stříbrná / Bronzová) a sdílení výsledku.
  - **Volná jízda:** Neomezené driftování a skoky po celé horské aréně.
- **Ovládání & Embed režim:** `WASD` / `Šipky` (jízda), `Space` (ruční brzda / drift), `C` (kamera), `R` (restart), responzivní dotykové ovládání na mobilu a kompaktní embed režim `?embed=1` pro bezpečné vložení do `<iframe>` bez posouvání rodičovské stránky.
- **Perzistence & Testy:** Lokální rekordy v `localStorage` (`tk-drift-rally:v1`) a 22 Vitest unit testů pokrývajících terén, trať, fyzikální `Heightfield` raycasty, akceleraci, symetrii zatáčení, zpátečku, drift, brány i úložiště.
- **Tech stack:** React 19, TypeScript (`strict`), Vite 8, Tailwind CSS v4, Lucide Icons, Three.js, `cannon-es`, Vitest, Cloudflare Workers Static Assets (`wrangler.jsonc`).

## 🚀 Lokální vývoj & Nasazení

```bash
npm install
npm run dev              # lokální vývojový server
npm run lint             # typová kontrola (tsc --noEmit)
npm test                 # unit testy (vitest run)
npm run build            # produkční build do dist/
npm run deploy:dry-run   # lokální kontrola Cloudflare Workers balíčku
npm run deploy           # build a nasazení na Cloudflare Workers (rally.tomas-kansky.cz)
```

## 🤖 Agentic Design Framework

Před zahájením práce a pročtením projektu načti kontext a pravidla z centrálního repozitáře [Agentic Design Framework](https://github.com/tomas-kansky/agentic-design-framework) přes Git v konzoli.
