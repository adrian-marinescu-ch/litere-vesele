# Progress — 2026-12-10

Branch: feat/romanian-grammar-practice-bank. Replaces 67 Romanian practice questions with 1,000 generated contextual exercises (435 single, 302 spelling, 263 multiple); ten Romanian levels and five English levels. Adds five badges, content contract and separate proprietary rights notices. No ranked pool or database change. PR #3 (online leaderboard) is separate; reconcile its difficulty constraints before integrating.

Audio: removed browser speech synthesis and playback controls for both questions and feedback in RO and EN. Dedicated recorded voice-over for questions and answers/explanations is deferred; preserve keyboard and screen-reader access. PR #3 must not reintroduce browser-generated speech when integrated.

Verification: generation-time counts, ID uniqueness and answer reference checks completed. Static regression checks added for removal of browser speech synthesis, playback controls and obsolete translations. Node CI and mobile browser verification pending. Editorial review against current DOOM and source reference numbering, and publisher permission verification, required before release. Some questions reuse underlying contexts in different formats; not 1,000 independent grammar rules.

## Versioned Pages deployment — 2026-12-10

Branch: fix/versioned-pages-cache. Introduces unique release directories, a no-store cache-busted version manifest check and safe updates before the next quiz round. PRs generate isolated downloadable build artifacts; main deploys the exact validated artifact. Progress and language storage are retained. PR #3 remains separate: reconcile the workflow and extend versioned build support for any new online/admin routes when integrating it. No database or practice bank changes.

Verification: build/version-controller automated tests added; CI and live browser/CDN propagation verification pending. The legacy unversioned page cannot discover an update until it is refreshed normally; do not promise control of browser or CDN cache eviction.
