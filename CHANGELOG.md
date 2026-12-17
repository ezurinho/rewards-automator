# Changelog

## 2.4.0 - 2026-12-17

- The update button is a visible pill in the footer with a status dot: `check update` -> `checking…` -> `update vX.Y.Z` (brass) or `up to date` / `retry update`. It shows ONE short changelog line from the release notes and a **download & install** link to the release page. The title text says what the click does.
- One reused work tab: the handle from `GM_openInTab` (or the named `ra_work` window) is kept in `workTabHandle` and closed on stop/finish, so each run uses the same single dedicated Bing tab (`?ra=work`) and the dashboard never navigates.
- Headless render/contract tool `tools/render.mjs` (Playwright, local routes, no network): renders 1920/1440/390 px into `docs/renders/` and proves one `GM_openInTab("https://www.bing.com/?ra=work")` per start, no dashboard navigation, the tab closed on stop, and the work tab adopted without opening another.
- Tests: `tests/rewards.test.js` (8 headless checks).

## 2.3.0 - 2026-12-17

- New panel: "ink & brass" dark card (ivory text, brass accent, one progress rail), no violet gradient or glow; 120-220 ms opacity/transform motion, off under reduce-motion.
- One dedicated search tab: Start auto opens ONE Bing tab (`?ra=work`) and reuses it for every search of the run. The dashboard tab never navigates; the two tabs stay in sync through a broadcast ping.
- Update button with a short changelog line (one bullet from the latest GitHub release) and a link to the release.
- Meter with a big done count, percent and one chip per phase (Desktop / Mobile).
- Tests: `tests/rewards.test.js` (6 headless checks, no network).

## 2.2.1 - 2026-12-16

- First public drop of the panel, pacing, cooldown breaks and captcha pause.
