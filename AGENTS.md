# Agent Guidelines

Před zahájením práce a pročtením celého projektu načti kontext, globální pravidla a metodiku z centrálního repozitáře [Agentic Design Framework](https://github.com/tomas-kansky/agentic-design-framework) přes Git v konzoli (např. ověř lokální přítomnost v workspace nebo stáhni pomocí `git clone --depth 1 https://github.com/tomas-kansky/agentic-design-framework.git`).

## Projektový kontext

- **Repozitář:** `tomas-kansky-websites-drift-rally`
- **Produkční subdoména:** `https://rally.tomas-kansky.cz` (napojeno na sekci Playground na `tomas-kansky.cz`, včetně inline embedu `?embed=1`)
- **Stack:** React 19, TypeScript (`strict`), Vite 8, Tailwind CSS v4, Lucide Icons, Three.js (`0.188`), `cannon-es` (`0.20`), Vitest, Cloudflare Workers Static Assets (`wrangler.jsonc`).
- **Architektura:**
  - `src/engine/` — čistá deterministická logika bez závislosti na DOM a Three.js (`terrain.ts`, `course.ts`, `physicsWorld.ts`, `rallySession.ts`)
  - `src/renderer/SnowRallyRenderer.ts` — Three.js alpská 3D scéna, exact Heightfield mesh, WRC auto, sněhové stopy, částice a kamery (`chase` / `hood`)
  - `src/storage/rallyStorage.ts` — verzovaná perzistence rekordů v `localStorage` (`tk-drift-rally:v1`)
  - `src/hooks/useRallyGame.ts` — 60fps simulační a renderovací smyčka, vstupy, dotykové ovládání a podpora `?embed=1`
  - `src/components/` — Swiss-Editorial HUD a modaly (`Header`, `HudOverlay`, `FinishModal`, `RecordsModal`, `HowToPlayModal`, `ModalShell`)
- **Ověřovací příkazy:**
  - `npm run lint` (`tsc --noEmit`)
  - `npm test` (`vitest run`)
  - `npm run build` (`tsc -b && vite build`)
  - `npm run deploy:dry-run` (`npm run build && wrangler deploy --dry-run`)
- **Pravidla:** Conventional Commits (`<type>: <popisek>`), denní záznamy do `work-logs/YYYY-MM-DD.md`, nulová tolerance pro hesla/hashe/secrety v Gitu, žádné automatické browser/E2E testování bez výslovného požadavku uživatele.
