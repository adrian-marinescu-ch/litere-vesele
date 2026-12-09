# Litere Vesele · Happy Letters

A multilingual, adaptive spelling and grammar quiz designed for children and families. The frontend is hosted on **GitHub Pages**. Guest play works without a backend; optional online play uses Supabase for adult sign-in, child profiles, progress and verified rankings.

## What the first version includes

- **67 Romanian questions** across 5 difficulty levels, covering *cratimă*, spelling, Romanian diacritics, grammar, punctuation, and vocabulary.
- **25 English starter questions** across the same 5 levels, ready to illustrate multilingual support.
- Single-choice, multiple-choice, and exact-text spelling questions. Correct spelling is case-insensitive but requires the correct **hyphens, characters, and diacritics**; surrounding whitespace is ignored.
- An optional **letter-tile mode** for spelling questions: children can compose the response by tapping *only the shuffled characters in the answer*. The optional hint mode earns 80% of the usual XP.
- Adaptive difficulty: 3 consecutive correct answers raise the level; every 2 consecutive wrong answers lower it, within levels 1–5.
- 10-question rounds, XP, streaks, progress, and 5 unlockable badges; no time pressure.
- Optional browser-based read-aloud for questions/explanations (availability and voice quality depend on the device; it does not assess pronunciation).
- Responsive mobile and desktop layout, keyboard access, semantic controls, and `prefers-reduced-motion` support.
- Per-language guest progress using `localStorage`; no guest scores are uploaded. Optional online mode stores separate progress in the authenticated adult account.

> **Educational scope:** This first release teaches spelling, orthography, and written grammar. Spoken language and pronunciation require a separate audio/speech stage; text exercises by themselves do not evaluate speaking ability.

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
3. Push to `main`. The workflow runs automated tests and deploys everything under `site/` after the tests pass.
4. Open the published URL shown in **Settings → Pages**. For a project repository, it will normally be `https://YOUR-USERNAME.github.io/litere-vesele/`.

Paths in the site are relative, so it works both on a subpath and on a custom root domain without configuration. The site does not use a client-side router, so refreshing the page also works.

## Architecture

```text
litere-vesele/
├── .github/workflows/pages.yml   # Tests + GitHub Pages deployment
├── site/                         # Entire deployable site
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

Edit `site/content/ro.json`, add an object to `questions` with a **unique** `id`, one of `difficulty: 1..5`, a category, a clear `prompt`, and a helpful `explanation`. Supported formats:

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
2. Create `site/content/XX.json` with `locale: "XX"` and questions written for the language being studied. You can have completely different rules, topics, and question counts per language, but each should cover levels 1–5.
3. Add `XX` to the `allowed` set in `site/assets/js/i18n.js`.
4. Add an `<option value="XX">...</option>` to `#languageSelect` in `site/index.html`.
5. Update the question validation tests to include the new language. Run `npm test`.

The **engine, scoring, progress, hint mode, and adaptive difficulty are shared** and don't need translating or duplicating. Switching languages starts a new round, but does not erase the other language's saved progress. The selector also updates `?lang=ro` / `?lang=en`, so the language is shareable through a link without requiring a router.

### Privacy and accessibility

Guest mode does not require sign-in. Optional online mode loads the pinned Supabase browser SDK and uses a separate authenticated account. There is no advertising or behavioral advertising tracking. Browser `localStorage` is used strictly for language preferences and game progress. Children can erase their local progress using **Reset**. There is no timer, and colorful effects respect reduced-motion preferences. We recommend educator review for learning outcomes and broader device/assistive-technology testing before a public school rollout.

## Optional online play

Google, Apple, Microsoft, Facebook and X login options, parent-managed pseudonymous profiles, activity summaries, and optional language-specific weekly/monthly/all-time rankings. Supabase issues private questions and validates scores; guest XP is not promoted into rankings. Online play is disabled until configuration is provided. See [online setup](docs/ONLINE_SETUP.md) and [progress](PROGRESS.md) for deployment steps and verification status. The privacy notice is preliminary and must be completed before public launch.

## License and content

This MVP is offered as source code for adaptation. Before redistributing publicly, add a license appropriate for the owner and perform editorial review of the questions with a Romanian-language educator.

## Database contracts and account linking

Read [database infrastructure](docs/DATABASE.md) and [identity linking](docs/IDENTITY.md) before modifying online features. Recorded migrations are append-only and public RPCs are versioned contracts. Run `npm test` and `npm run typecheck` (pinned development-only TypeScript). Guest play still needs no build or runtime dependency. See [PROGRESS.md](PROGRESS.md) for strict-typing and live verification gaps.
