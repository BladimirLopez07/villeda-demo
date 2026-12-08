# Villeda step 7: chatbot — run report (2026-12-08)
Mode: personal. Plan: `docs/superpowers/plans/2026-12-02-step7-chatbot.md` (C1–C14, each with the command that proves it). Branch `feat/step7-chatbot` (on `feat/demo-guard`), 14 commits `8a6fff4..606f882`. Environment: Local. The SiteGround demo has the owner corrections made during this run, but **not the chatbot**.

**Who built and who checked:**
- **Chatbot:** one Sonnet builder (`4d0df2c`, `20fd0bc`, `2d356cc`, `5740bba`, `8b2c169`).
- **Fixes after the checks, and your corrections during the run:** me.
- **Checks:** an independent Sonnet verifier, then the final Opus verifier, then the auditor.

## Result
The chat bubble opens the Villeda assistant on every public page and the 404, as on the Chatbot and ChatMobile boards:
- a floating panel on desktop, full screen on phones;
- no AI: guided questions and a keyword reader for what the client types.

**What it does:**
- **Watches:** man, woman or gift → brand → budget, then up to 3 real watches from the catalog. "Ver más opciones" shows the next ones; when nothing matches exactly, it offers close matches.
  - Each watch offers trying it in a store (only the stores that have it, with a link to book), buying online (only if it's sold online), or WhatsApp with the design's exact message.
- **Jewelry and wedding:** 3 or 2 quick questions, then WhatsApp with the answers already written in.
- **Other options:** stores and hours (open or closed, same rule as /tiendas/), booking, and "Hablar con un asesor".
- **"Avísame cuando llegue uno así":** asks for an email or WhatsApp right in the chat.
- **Leads:** each WhatsApp handoff saves one lead with source "chatbot" (the "Asistente virtual" leads in /portal/, visible only to managers). WhatsApp opens even if saving fails.
- **Conversation:** it's kept when you change pages, and "Empezar de nuevo" clears it.
- **Editing:** every text can be edited in the Site Editor.

## Tasks
| # | Task | Status | Evidence | Attempts |
|---|---|---|---|---|
| 1 | Chatbot (C1–C14) | verified, with the gap below | Sonnet verifier: C1–C11 and C13 proved with its own scripts (128 jewelry paths, 84 watch combinations, lead counts, rate limit, nonce, keyboard, memory). Opus final: C14 (run.sh 01–13) and customer data. Both C12 failures fixed test-first. After the last fixes: chatbot 68/68 twice, tiendas + chatbot 88/88, and run.sh 01–13 PASS. **No independent verifier re-checked after the last two fixes.** | 2 failures (C12 twice) |

## Final verification
**Task verifier (Sonnet):** C12 FAIL. "The pressed 'Es regalo' chip has ivory text on a white background: axe color-contrast 1.07:1 … The builder's tests never press the toggle." Fixed in `11913dc` (12.6:1), with a test of the pressed state at 3 widths.

**Final verifier (Opus):**
- **Passed:**
  - C14: run.sh 01–13 in 26 min;
  - C1–C11 and C13;
  - customer data: one lead per handoff; XSS stripped; managers only; no nonce 403, honeypot 400, rate limit 429; `/nonce` no-store.
- **C12 FAILED with animations on:** "at 390 the page scrolls sideways by 3 px … killing the `.vl-chat-bubble::after` ring animation (`vl-ring` scales it to 1.6) brings it back to exactly 390 / 600 … older than step 7."
  - **Second cause, which I found:** the scroll-in reveal of the wedding photo on the Home (scale 1.12).
  - **Fixed in `b4b5e43`:** the dock and those sections are clipped sideways at their own edge.
  - **New test (`1e83f0d`):** checks with animations on at 390, 600 and 834. All earlier checks ran with reduced motion.
  - In step 6 I had blamed that same overflow on "the brand carousel" without proving it.
- **The verifier's gaps, quoted:**
  - "'Ver más opciones' only ever reached the no-more-results → catalog branch; the seeded 6 watches never give more than 3 matches, so 'the next ones' was not exercised in my runs."
  - "No bubble on /?s=reloj, /category/uncategorized/, /sample-page/, /hello-world/ (all fall back to index.html)" (flag 82).

**After the fixes:**
- One check failed twice in full runs with a bare "fetch failed" (a test request from Node, not a site error). It doesn't reproduce in isolation.
- Read requests now retry once and print the cause. Since `606f882`, every run prints its retry count, and run.sh shows it even when the check passes.
- The auditor points out that my earlier note of "no retries" couldn't be proved, because run.sh hid that output at the time.

## Your corrections during the run (deployed to the demo, not part of the chatbot)
- **Stale copy in browsers:** the demo served every CSS and JS with version 0.1.0, so browsers kept the old copy after a deploy. Each file now carries its modification date (`baa8049`).
- **Store cards on the Home:**
  - a resting shadow;
  - maps the same height;
  - "Abierto ahora" always under the name;
  - "en persona" (and "al servicio del tiempo") from 3.55 to 5.04:1 (`baa8049`, `0c37146`).
- **Product cards:** the hover is a small zoom, with no rotation or photo swap (`0c37146`).
- **/tiendas/:**
  - **Badge:** a compact one under the name. The big box was a regression from my own earlier change, and the sweep now catches stretched badges.
  - **Zone buttons and pins:** they scroll to the store and highlight it instead of filtering (`6baef3b`).
  - **Map:** the illustration stays, per your decision. Its note reads only "Mapa ilustrativo" (`606f882`).
- **Phones:** no sideways scroll with animations on (`b4b5e43`).

## Assumptions (yours to overrule)
1. **Where the assistant appears:** on every page with the bottom bar, plus the 404. Not on `/portal/` (the staff app, flag 77), the blog index, or WordPress's own fallbacks (flag 82).
2. **"Ver más opciones":** the next 3 watches. Once there are no more, it links to the catalog with the same filters.
3. **Jewelry, question 3:** "Es regalo" is a chip you can switch on or off, together with the budget, as on the board.
4. **"Hablar con un asesor":** goes straight to WhatsApp after the topic. The mobile board's extra questions about the watch model weren't built.
5. **New copy, all editable:** states the board doesn't show, such as nothing found, no more results, the "Avísame" texts, and the typed-text apology.
6. **Leads:** one per handoff (a second click doesn't repeat it). The source "chatbot" lives in the lead's answers, plus the topic `chatbot`.
7. **Leads API:** topic `chatbot` doesn't require a name or contact, because the conversation continues on WhatsApp. It is still protected by nonce, honeypot and rate limit, and the answers are required.
8. **Editor previews** are now sent by POST. The assistant block has 115 fields, and a GET request was too long (414). All other blocks' previews were checked (flag 79).

## Out-of-scope flags
New: #76–#82 in `.claude/flags.md`. None are critical.
- **#79 · medium:** the editor's POST previews for blocks with 100+ fields.
- **#78 · low:** check once, on the demo, that SiteGround's cache doesn't cache `/wp-json/villeda/v1/nonce`.
- **#80 · low:** earlier, disabled chat chips are 2.23:1. Exempt from WCAG, but the history is hard to re-read.
- **#81 · low:** the chat's "Avísame" contact check is looser than the server's.
- **#76, #77, #82 · low:**
  - `/relojes/` ignores catalog visibility;
  - no assistant on `/portal/`;
  - no assistant on WordPress's fallback pages.

## Extra fixes (personal mode)
Each in its own commit, each with a test:
- **`b4b5e43` · sideways scroll:** existed since step 2 (see above).
- **`baa8049` · asset versions by file time:** without it, a fix may not reach visitors who already opened the site.
- **`1e83f0d`, `606f882` · tests:** a check with animations on; one retry of read requests with the cause printed; the retry count visible in every run.

## Auditor
Log: `~/.claude/setup-audit/log.md`, "## 2026-12-08 · villeda-demo · Villeda step 7: chatbot". **No false passes:** it re-ran the chatbot check (68/68, no retries), check 13 (183/0 + 40) and the editor check (65).
- **Medium · the fetch retry:** it probably doesn't hide a product bug, but its cause is unknown. Local's nginx closes idle connections after 3 s, which supports the idle-socket theory without proving it. The final verifier also saw "fetch failed" on a POST, which isn't retried.
  - **Suggested fix:** the retry count in the summary (done in `606f882`), then replace the retry with shorter keep-alive or `Connection: close`.
- **Medium · reduced motion everywhere:** the checks ran with reduced motion, and that hid the sideways scroll since step 2. The plan names 6 widths, but C12 used 3.
  - **Suggested fix:** the 15-page sweep in both motion modes; a rule that a defect explained away needs a command that isolates its cause.
- **Medium · cost:** this conversation dates from November 20, and every turn re-reads all of it, 49M tokens versus the builder's 39M.
  - **Suggested fix:** start each plan in a fresh session; the state lives in `state.mjs`, the plan, HANDOFF.md and the flags.
- **Deploys:** 4 deploys went out from the demo branch without a full run.sh or a verifier. That's how the stretched badge on /tiendas/ stayed live for 6 days.
  - **Suggested fix (same as the last audit, not applied):** a hook that asks before `siteground.sh code` unless a passing final is recorded for that commit.
- **Well handled:** your corrections waited while builders and verifiers ran, branches only switched with no agent running, and every fix was test-first.

## Next actions (each needs your OK)
1. **Map note:** move "Mapa ilustrativo" to the demo branch, run the **full suite there first** (the auditor's point), then deploy.
2. **Chatbot:** push `feat/step7-chatbot` and open its PR (on PR #7).
3. **Chatbot on the demo:** only with your OK; it's the first time the bot would be public.
4. **PRs #5, #6, #7:** merge them on GitHub (Claude Code blocks my merges), or allow `gh pr merge`.
5. **HANDOFF step 8 (motion, analytics, accessibility and performance QA):** in a fresh session.
