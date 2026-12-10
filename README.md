# Litere Vesele · Happy Letters

A fully static, multilingual, adaptive spelling and grammar quiz designed for children and families. Deploy directly on **GitHub Pages**. No backend, subscriptions, cookies, analytics, accounts, or external runtime dependencies.

## What the first version includes

- **1,011 Romanian practice questions** (including 11 supplied directly by Carmen Ivanov) across 10 difficulty levels, covering *cratimă*, spelling, Romanian diacritics, grammar, punctuation, and vocabulary.
- **25 English starter questions** across 5 levels, ready to illustrate multilingual support.
- Single-choice, multiple-choice, and exact-text spelling questions. Correct spelling is case-insensitive but requires the correct **hyphens, characters, and diacritics**; surrounding whitespace is ignored.
- An optional **letter-tile mode** for spelling questions: children can compose the response by tapping *only the shuffled characters in the answer*. The optional hint mode earns 80% of the usual XP.
- Optional explanations: hidden until requested, both before and after submission. Revealing one forfeits all XP for that question (including previously credited XP), without changing correctness or streak. Five reveals within one 10-question round unlock the Explanation Detective badge, with no XP bonus.
- Adaptive difficulty: 3 consecutive correct answers raise the level; every 2 consecutive wrong answers lower it, within the locale's levels (Romanian 1–10, English 1–5).
- 10-question rounds, XP, streaks, progress, and up to 11 unlockable badges; no time pressure.
- Text-only questions and feedback; audio playback is deferred until dedicated voice-over recordings for questions and answers are available.
- Responsive mobile and desktop layout, keyboard access, semantic controls, and `prefers-reduced-motion` support.
- Per-language local progress using `localStorage`; no user information is sent to a server.

> **Educational scope:** This first release teaches spelling, orthography, and written grammar. Browser-generated speech is deliberately disabled in both languages. Recorded voice-over for questions and answers/explanations is planned separately; text exercises do not evaluate speaking ability.

## Try it locally

The site must be opened through a web server because it loads JSON files with `fetch` (opening `index.html` directly from a file URL won't work).

```bash
# From the project root (Python 3)
python3 -m http.server 8000 --directory site
# Open http://localhost:8000
```

Optional: run the zero-dependency test suite with Node.js 20+:

```bash
npm test
```

## Deploy on GitHub Pages

1. Create a GitHub repository, for example `litere-vesele`, and commit this project's files to its `main` branch, preserving the `.github/workflows/pages.yml` file.
2. Open **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Push to `main`. The workflow tests and builds `site/` into a versioned `dist/` artifact, then deploys exactly that artifact. PRs run the same tests and build, and upload an isolated downloadable artifact; they do not overwrite the live site.
4. Open the published URL shown in **Settings → Pages**. For a project repository, it will normally be `https://YOUR-USERNAME.github.io/litere-vesele/`.

Paths in the site are relative, so it works both on a subpath and on a custom root domain without configuration. The site does not use a client-side router, so refreshing the page also works.

### Build versions and cache invalidation

- `npm run build` creates a clean `dist/` with `version.json`, a generated root HTML entry, and `releases/<build-id>/` containing CSS, JavaScript modules, icons, UI translations and bundled question packs. GitHub Actions uses the commit SHA, workflow run ID and attempt number; local builds use a random UUID. A rebuild never reuses an earlier asset URL.
- The HTML checks `version.json` with a cache-busted, no-store request before loading the quiz, on returning to the tab, and every minute while visible. A new deployment is loaded automatically on entry or before the next round; an active round is not interrupted. Query parameters (including language), fragment and local progress are retained. The CDN may take time to propagate a new build.
- The latest artifact contains only its own release assets. Old browser HTTP-cache entries may remain until browser eviction but are not reused by newer versions. Never clear all site storage or cache to upgrade. No service worker or forced per-request cache disabling.
- The stable root HTML and version manifest are deployment pointers, not immutable assets. Do not fetch bundled JSON from a hard-coded unversioned root URL: resolve it relative to its versioned module. The first release from the old unversioned app may require a one-time normal reload after CDN/browser expiry.
- Local source development is unchanged (`npm run serve`); to test the deployment layout run `npm run build && npm run serve:build`.

## Architecture

```text
litere-vesele/
├── .github/workflows/pages.yml   # Tests + GitHub Pages deployment
├── scripts/                      # Versioned build and update runtime
├── site/                         # Source site (build output: dist/)
│   ├── index.html
│   ├── assets/
│   │   ├── styles.css
│   │   ├── favicon.svg
│   │   └── js/
│   │       ├── main.js           # Rendering, interactions, rounds
│   │       ├── engine.js         # Pure, language-agnostic quiz rules
│   │       ├── i18n.js           # Locale / pack loader
│   │       └── storage.js        # Per-language local persistence
│   ├── i18n/
│   │   ├── ro.json               # Romanian user interface
│   │   └── en.json               # English user interface
│   └── content/
│       ├── ro.json               # Romanian question pack
│       └── en.json               # English question pack
├── tests/
└── docs/
    └── ROADMAP.md
```

### Adding more Romanian questions

See [Question formats](docs/QUESTION_FORMAT.md) for the canonical specification.

Edit `site/content/ro.json`, add an object to `questions` with a **unique** `id`, an integer `difficulty: 1..10`, a category, a clear `prompt`, and a helpful `explanation`. Supported formats:

**Spelling:**

```json
{
  "id": "ro-101",
  "type": "spelling",
  "difficulty": 2,
  "category": "hyphen",
  "prompt": "Completează: „Ana ___ întors acasă.”",
  "answer": "s-a",
  "explanation": "„S-a” se scrie cu cratimă."
}
```

**One correct option:**

```json
{
  "id": "ro-102",
  "type": "single",
  "difficulty": 2,
  "category": "grammar",
  "prompt": "Care variantă este corectă?",
  "options": [
    { "id": "a", "text": "Eu citesc." },
    { "id": "b", "text": "Eu citești." }
  ],
  "correct": "a",
  "explanation": "La persoana I, verbul este „citesc”."
}
```

**Multiple correct options:** use `type: "multiple"` and `correct: ["a", "c"]`. All and only the correct choices must be selected. Always validate that the question has one unambiguous answer set and the explanation teaches the underlying rule.

### Adding a new language

1. Copy `site/i18n/en.json` to `site/i18n/XX.json` and translate **all UI strings**, including category labels and badges.
2. Create `site/content/XX.json` with `locale: "XX"` and questions written for the language being studied. You can have completely different rules, topics, and question counts per language, but each should cover consecutive levels from 1 to its maximum (up to 10).
3. Add `XX` to the `allowed` set in `site/assets/js/i18n.js`.
4. Add an `<option value="XX">...</option>` to `#languageSelect` in `site/index.html`.
5. Update the question validation tests to include the new language. Run `npm test`.

The **engine, scoring, progress, hint mode, and adaptive difficulty are shared** and don't need translating or duplicating. Switching languages starts a new round, but does not erase the other language's saved progress. The selector also updates `?lang=ro` / `?lang=en`, so the language is shareable through a link without requiring a router.

### Privacy and accessibility

There is no sign-in, external analytics, profile identifier, third-party CSS/font, or server in version 1. Browser `localStorage` is used strictly for language preferences and game progress. Children can erase their local progress using **Reset**. There is no timer, and colorful effects respect reduced-motion preferences. We recommend educator review for learning outcomes and broader device/assistive-technology testing before a public school rollout.

## Later leaderboard

See [docs/ROADMAP.md](docs/ROADMAP.md). A *real, cross-user* leaderboard cannot be implemented securely with GitHub Pages alone: it requires a hosted service/database with server-side score verification, abuse controls, and strong child privacy protections. The current version deliberately shows no fake rankings and collects no personal identifiers.

## License and content

This project uses separate, proprietary rights notices:

- **Application source code:** © 2026 Adrian Marinescu. All rights reserved. This is not an open-source project. See [LICENSE](LICENSE).
- **Romanian question bank** (`site/content/ro.json`): © 2026 Carmen Ivanov. All rights reserved, subject to the rights of the source publisher and other lawful rightsholders. See [the question-bank notice](site/content/ro.LICENSE.md) for attribution, the project-specific permission and the explicit restriction on AI training.

Public visibility does not grant a general right to redistribute or reuse the software or educational content. Confirm the scope of the written permissions and complete educational review before production release.
