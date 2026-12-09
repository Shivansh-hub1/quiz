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
3. **[2026-12-08] Match List and table stems use Markdown `| col |` blocks inside `q_text`**
   Do instead: Always render `q.q_text`, options, and explanations through `QuestionText` / `MathText` in `src/App.jsx` so tables, powers, and subscripts render cleanly.
4. **[2026-12-08] Examgoal PNG diagrams/graphs often have black lines on transparent backgrounds**
   Do instead: Wrap question and option `<img>` diagrams inside `bg-white` containers in `src/App.jsx` so graphs stay legible on dark `#121212` cards.

## Shell & Hosting Reliability
1. **[2026-12-08] Supabase Storage bucket `quiz-db` stores persistent JSON state (`attempts.json`, `bookmarks.json`, `custom-questions.json`)**
   Do instead: Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in `.env` (and Vercel project env vars); keep `DISABLE_REMOTE_DB=1` in offline/automated tests so live cloud data stays clean.
2. **[2026-12-08] Vercel Serverless Functions mount `/var/task` (`__dirname`) read-only (`EROFS`)**
   Do instead: Fall back to `os.tmpdir()` (`/tmp`) for local JSON writes when Supabase env vars are absent, and mirror attempts in client `localStorage` as backup.
3. **[2026-12-08] Vite does not copy root HTML files like `jee-2027-plan-review.html` into `dist/`**
   Do instead: Keep the `vite.config.js` `closeBundle` copy step (or place static pages in `public/`) so `/jee-2027-plan-review.html` resolves in production.
4. **[2026-12-09] Remote config, PIN lock, and Android APK CI live in `app-config.json` + `.github/workflows/build-android-apk.yml`**
   Do instead: Strip `admin_pin` via `sanitizePublicConfig` before returning `/api/app-config`; keep local Windows Kotlin checks clearly labeled uncompiled until GitHub Actions (`ubuntu-latest`, JDK 17, Gradle 8.9) runs on push.
5. **[2026-12-09] Supabase Auth uses ES256 JWKS (`mailer_autoconfirm: false`) + per-user `quiz-db` paths**
   Do instead: Use `/auth/v1/admin/users` (`email_confirm: true`) in `POST /api/auth/signup`, verify `ES256` tokens via `crypto.verify(..., { dsaEncoding: 'ieee-p1363' })` against `SUPABASE_JWKS_URL`, scope data under `users/<uid>/`, and strip `merged_guest_attempt_ids` from guest storage after account merge.
