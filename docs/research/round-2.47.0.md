# Research note — rewards-automator 2.47.0

Date: 2026-12-22. Goal: keep the Daily set, More activities and punch card
passes working after a Microsoft Rewards deploy, and run a real browser test
in CI with a local Rewards mock.

## What I read

| Source | What it says | What I took |
|---|---|---|
| [Next.js — Failed to find Server Action](https://nextjs.org/docs/messages/failed-to-find-server-action) | Next.js makes non-deterministic action IDs for security. The IDs can change between builds. A browser with old assets gets `Failed to find Server Action` when it calls an old ID. | A cached action ID must be tied to the build. A stale response must clear the cache and get a new ID. |
| [Next.js — Server Actions and Mutations](https://nextjs.org/docs/app/guides/server-actions) | Each Server Action is identified by an action ID that is part of the build artifacts. New deployments usually generate new IDs. The client sends a POST with the `Next-Action` header. | Read the build ID from the dashboard HTML and refresh the action ID when it moves. |
| [Next.js — generateBuildId](https://nextjs.org/docs/app/api-reference/config/next-config-js/generateBuildId) | Next.js creates a build ID during `next build` to identify the served build. With `deploymentId`, the build ID can stay constant. | The build ID is a good cache key, but it is not the only signal. Keep the stale-response retry as a second guard. |
| [Next.js PR #69190](https://github.com/vercel/next.js/pull/69190) and [server_actions.rs](https://github.com/vercel/next.js/blob/canary/crates/next-custom-transforms/src/transforms/server_actions.rs) | The client transform emits `createServerReference("id", callServer, void 0, findSourceMapURL, "name")`. Minified chunks wrap it as `(0,b.createServerReference)(...)`. `registerServerReference` is the server-side form. | Parse `createServerReference` and `registerServerReference`, allow extra arguments and a closing `)` before the name, and keep a short near-match fallback. |
| [Playwright — Continuous Integration](https://playwright.dev/docs/ci) | Install browsers with `npx playwright install --with-deps`. Run tests in CI with one worker and a global timeout. | Add a `browser` CI job that installs Playwright and Chromium, then runs `tools/browser-check.mjs`. |

## Design choices

1. **Build-aware action cache.** `ra_reportAction_v1` now stores
   `{ id, build, at }`. Old plain id strings still load. When the dashboard
   HTML shows a build ID and the cached build is empty or different, the
   script reads the chunks again and stores the new id.
2. **One discovery path for report actions.** `discoverReportAction(win, force)`
   reads `/dashboard` HTML for the build ID and the chunk paths. It also reads
   page scripts and loaded resources as a fallback. `force` clears the cache
   and scans again.
3. **Stale response retry.** A 404 or a body with `Failed to find Server Action`
   or `Server Reference ID did not match` marks the action as stale. The Daily
   set, More activities and punch card passes get a fresh id and retry the
   item once. If the id is still stale, the pass stops. More activities and
   punch card steps are not marked tried, so the next pass can retry them.
4. **Daily set finish on the live state.** The browser test found that a tick
   can call `pull()` while `completeDailySetRsc` waits on the network. That
   replaces `state`, so the old `ds` reference was orphaned and the finished
   flag was lost. The finish block now calls `dailySetToday()` again after the
   network calls.
5. **Browser check in CI.** `tools/browser-check.mjs` runs the real userscript
   in headless Chromium against a local Rewards mock. It checks the stale
   action retry for two Daily set cards and the claim click flow. It uses no
   account and no network. The `browser` job in `.github/workflows/check.yml`
   installs Playwright 1.66.1 and Chromium, then runs it.
6. **Kept out.** No new grants, matches or connect hosts. No live Bing or
   Rewards calls. No change to the update flow.

## What I could not verify here

- A real Microsoft Rewards deploy with a new Next.js build. The stale cache and
  stale response paths are covered by unit tests and the browser mock.
- A live Daily set or claim run. The browser check uses a local mock that copies
  the 2026-12 dashboard shape (Daily set cards, RSC payload, Ready to claim
  card, claim CTA).
