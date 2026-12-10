# Roadmap: Litere Vesele

## V1 — Offline-friendly static foundation (implemented)

- Client-side bilingual UI and independent RO/EN lesson packs.
- Adaptive difficulty, scoring, badges, round summaries, spell checking with optional letter tiles.
- Browser-local progress per language and GitHub Pages deployment workflow.

## V1.1 — Content and classroom readiness

- Editorial review by Romanian language teachers; expand to 200+ age-appropriate questions.
- Age bands or curriculum alignment (e.g. primary school grades 1–4), rather than using difficulty alone as a proxy for age.
- Question tags for curriculum skills and targeted practice modes (`cratimă`, `acord`, etc.).
- Separate teacher/parent-controlled hints and practice reports without collecting personal data.
- Deferred audio: introduce reviewed, dedicated voice-over recordings for questions and answers/explanations when available, with locale-aware asset mapping, playback controls and text fallback. Do not reintroduce browser-generated speech as a fallback. Any future speech assessment requires separate consent, accessibility, and child-data safeguards.
- Accessibility QA on VoiceOver, TalkBack, keyboard-only navigation, and smaller devices.
- Optional privacy-preserving PWA/service worker for repeat visits offline.

## V2 — Accounts or leaderboard (not implemented)

**Architecture:** Keep `site/` static on GitHub Pages. Add a separate small backend for trusted operations, for example Cloudflare Workers + D1 or a managed BaaS. Never embed privileged API keys in the static site.

Important: A client-only score can always be edited in DevTools. A leaderboard should not trust arbitrary XP totals submitted by browsers. Options:

1. **Simpler:** Clearly label scores as informal/honor-system. Add basic anti-spam limits, but don't call them verified.
2. **More trustworthy:** Have the server create per-session randomized challenges and verify submitted answers, timestamps, attempts, and score rules. Add replay protection, rate limits, and automated abuse detection. This reduces but doesn't eliminate cheating.

**Children's safety:** Avoid public real names, exact ages, full birth dates, schools, geographic locations, avatars, or free-form chat. Prefer pseudonymous avatars or private class-group comparisons controlled by teachers/parents. If the deployment collects any child data, obtain legal review for GDPR and age-appropriate parental authorization/consent where required, create retention/deletion policies, and implement access moderation. Make leaderboards optional and consider celebrating personal progress more than competition.

Possible backend endpoints: `POST /api/challenges`, `POST /api/attempts`, `GET /api/leaderboard?locale=ro&season=...`. `locale` must be included throughout so rankings from different question banks are not silently mixed. The existing per-language local progress is intentionally not synced to a server.
