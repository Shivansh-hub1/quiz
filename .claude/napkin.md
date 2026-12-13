# Napkin Runbook

## Curation Rules
- Re-prioritize on every read.
- Keep recurring, high-value notes only.
- Max 10 items per category.
- Each item includes date + "Do instead".

## Execution & Validation (Highest Priority)
1. **[2026-12-08] `dist/` is git-tracked in this repo (`vercel.json` serves `dist/`)**
   Do instead: Always run `npm run build` after any edit under `src/` or `index.html` before verifying or pushing to deploy.
2. **[2026-12-08] Question bank `options` shapes are mixed**
   Do instead: Normalize `q.options` (handles `[{ badge, text }]` arrays from `jee-main-question-bank.json`, `{ A, B, C, D }` objects from Admin edits, and `[]` for numerical/missing-option questions) in one helper before rendering or editing.
3. **[2026-12-09] Offline PWA + Android APK assets derive from `shared/quizEngine.js` & `dist/offline-bank.json`**
   Do instead: Keep quiz/grading/progress/analytics logic in `shared/quizEngine.js` (used by both `server.js` and `src/offlineStore.js`) and run `npm run build` before committing so `dist/sw.js` precaches current hashed assets and `dist/offline-bank.json`.

## Domain Behavior Guardrails
1. **[2026-12-08] `CHAPTER_CALENDAR` names differ from `jee-main-question-bank.json` `chapter` fields**
   Do instead: Keep `CHAPTER_ALIASES` / `resolveChapter` in `server.js` as the single source of truth shared across `/api/chapters`, `/api/quiz/*`, and `/api/progress`.
2. **[2026-12-08] 198 numerical questions in the bank had `options: []` and `correct_ans: ""`**
   Do instead: Re-run `scripts/repair-question-bank.js` if updating the scraped bank so tabular Match Lists, A–D option order, and solution-derived `correct_ans` stay clean; keep `ungraded` handling in `/api/submit-test` for the remaining unresolvable items.
3. **[2026-12-11] Source bank (`jee-main-question-bank.json`) uses `$...$` / `$$...$$` LaTeX reconstructed from MathJax 3 SVG AST (`scripts/repair-mathjax-equations.js`)**
   Do instead: Run `scripts/repair-mathjax-equations.js` (with `dns.setDefaultResultOrder('ipv4first')` and bundled `katex`) if re-scraping `questions.examside.com`; always split Markdown tables safely outside `$...$` spans (`splitTableCells`) and avoid `\operatorname{adj}` / `\not` / `\{` syntax traps validated by `katex.renderToString(..., { throwOnError: true })`.
4. **[2026-12-13] Chapter expansion (`scripts/expand-question-bank.js`, `3,799` Qs) & Priority Batch / 75Q-3Hr routing live in `shared/quizEngine.js`**
   Do instead: Use `scripts/expand-question-bank.js` (which imports `convertHtmlFragment`/`runPool`/`unknownGlyphs` from `scripts/repair-mathjax-equations.js`) to expand chapters up to `TARGET_PER_CHAPTER = 100` (`4` tests × `25` Qs) stratified by `P1/P2/P3`; keep `buildCustomQuiz` (`chapters`, `priority`, `75` Qs → `180` mins) and `buildChapterQuiz(..., priority)` in `shared/quizEngine.js` as the single source of truth.
5. **[2026-12-08] Examgoal PNG diagrams/graphs often have black lines on transparent backgrounds**
   Do instead: Wrap question and option `<img>` diagrams inside `bg-white` containers in `src/App.jsx` so graphs stay legible on dark `#121212` cards.

## Shell & Hosting Reliability
1. **[2026-12-11] Vercel/Supabase env vars can contain accidental subpaths (`/auth/v1`), quotes, or mismatched JWKS config**
   Do instead: Sanitize `SUPABASE_*` env vars to `.origin` in `server.js`, parse upstream auth JSON safely without crashing HTML error pages into 502, keep `/auth/v1/user` fallback on `verifySupabaseJwt`, and verify live Vercel `/api/auth/signup` + `/api/auth/login` + `/api/auth/me` directly after deploy (`DISABLE_REMOTE_DB=1` in offline/automated tests).
2. **[2026-12-08] Vercel Serverless Functions mount `/var/task` (`__dirname`) read-only (`EROFS`)**
   Do instead: Fall back to `os.tmpdir()` (`/tmp`) for local JSON writes when Supabase env vars are absent, and mirror attempts in client `localStorage` as backup.
3. **[2026-12-08] Vite does not copy root HTML files like `jee-2027-plan-review.html` into `dist/`**
   Do instead: Keep the `vite.config.js` `closeBundle` copy step (or place static pages in `public/`) so `/jee-2027-plan-review.html` resolves in production.
4. **[2026-12-09] Remote config, PIN lock, and Android APK CI live in `app-config.json` + `.github/workflows/build-android-apk.yml`**
   Do instead: Strip `admin_pin` via `sanitizePublicConfig` before returning `/api/app-config`; keep local Windows Kotlin checks clearly labeled uncompiled until GitHub Actions (`ubuntu-latest`, JDK 17, Gradle 8.9) runs on push.
5. **[2026-12-09] Supabase Auth uses ES256 JWKS (`mailer_autoconfirm: false`) + per-user `quiz-db` paths**
   Do instead: Use `/auth/v1/admin/users` (`email_confirm: true`) in `POST /api/auth/signup`, verify `ES256` tokens via `crypto.verify(..., { dsaEncoding: 'ieee-p1363' })` against `SUPABASE_JWKS_URL`, scope data under `users/<uid>/`, and strip `merged_guest_attempt_ids` from guest storage after account merge.
