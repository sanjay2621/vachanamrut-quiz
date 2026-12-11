# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Static React 18 + Vite site (no backend, no router library, hash routing in `src/App.jsx`), Gujarati (default) + English. Site name **અક્ષરજ્ઞાન / Akshargnan**. Deployed on Vercel from committed files.

## Keep token use low

- Never read generated/bulky files: `public/data/quizzes*.json`, `sankali.json`, `psm*.json`, `adhiveshan*.json`, `videos.json`, `prashna.json`, `public/data/saar.json`, `scripts/study-source.json`, `package-lock.json`, images. They are blocked in `.claude/settings.json`. To inspect one, run a small `node -e` query that prints only what's needed.
- Load the detailed doc only for the area being touched: [docs/data-pipeline.md](docs/data-pipeline.md) (generator, numbering, subjects, English source) or [docs/sections.md](docs/sections.md) (one heading per site section / admin feature).
- Hand-edited data is split or line-oriented; read only the part needed:
  - `scripts/content/<sectionId>.json`: content questions, one question per line, keyed by vachno.
  - `scripts/saar.json`: one line per Vachanamrut.
  - `scripts/sankali-reviewed.json`: one line per theme.
  - `public/data/prapti.json`, `public/data/pravachan.json`: append-only, so read only the tail.
- Cached full text is one file per Vachanamrut in `scripts/.cache/` (git-ignored); read only the Vachanamrut needed.

## Commands

- `npm run dev` / `npm run build` (to `dist/`) / `npm run preview`
- `npm run generate`: rebuild `public/data/quizzes.json` + `quizzes.en.json`. Run after touching the generator or its inputs. No test runner or linter; the generator's coverage checks (throws if a Vachanamrut is missing) are the correctness gate.
- `npm run fetch-text`: download the full gu + en text of all 273 into `scripts/.cache/` (skips cached files, ~10 min fresh). Most `build-*` scripts need it.
- Full quiz pipeline: `fetch-text` → `tag-subjects` → `build-extra` → `build-en` → `build-study` → `build-askers` → `generate`. Only `generate` is needed when just the generator changes; the committed JSON files are its inputs.
- `import-subjects` (`subjects-app-lists.mjs` → `subjects-manual.json`), `tag-subjects` (→ `scripts/subjects.json`)
- `fetch-adhiveshan` / `build-adhiveshan`, `build-prashna`, `build-videos`
- `build-saar`: throws on an answer over 6 words; `--strict` also throws on a missing Vachanamrut.
- `build-sankali`: `--report` prints links per theme, `--all` ignores the hand review. `node scripts/sankali-find.mjs "<regex>"` lists matching Vachanamrut with snippets.

## Core rules

- **Numbering:** `scripts/vachnos.mjs` is shared by every script. `vachno` 1–262 standard, 264–274 the 11 extras, 263 excluded; Amdavad is non-contiguous. Use `sectionOfNo`/`positionOf`, never vachno arithmetic.
- **Generator stability:** saved scores are keyed by quiz id and the RNG is seeded per language. Keep output identical for unchanged inputs and add new generation steps *after* existing ones. English quiz ids carry an `en-` prefix.
- **UI text:** all strings live in `src/i18n.js` (`useLang()` → `t`, `num`, `link`). Never hardcode UI text in components.
- **Storage:** `src/storage.js`, one localStorage key `vachanamrut-quiz:v1`, every access try/caught.
- **Quiz kinds** share `data.quizzes`, told apart by `q.kind`: absent = knowledge, `titles`, `topics`, `study`, `subject`, `custom`, `ramayan`, `mahabharat`. Practice quizzes (ids start with `practice`) are built client-side and not scored.
- **Exact quotes:** text quoted from sources (Vachanamrut, pravachan PDFs, anirdesh) is copied exactly. Evidence and sankali `"vachno@words"` must match the cache byte for byte; avoid spans with ZWJ/LRM.
- **Admin pages** (`#/enabledisablequizes/*`) are gated by a hashed access code and save to GitHub from the browser. `public/data/quiz-config.json` holds the disabled ids and custom quizzes.
- **Secrets:** the Firebase config comes from the `VITE_FIREBASE_CONFIG` env var. Never commit it.
- **Theme:** `data-theme` on `<html>`; styles are in `styles.css`. `src/noCopy.js` blocks copying site-wide except in form fields.
