# Progress — 2026-12-10

Branch: feat/romanian-grammar-practice-bank. Replaces 67 Romanian practice questions with 1,000 generated contextual exercises (435 single, 302 spelling, 263 multiple); ten Romanian levels and five English levels. Adds five badges, content contract and separate proprietary rights notices. No ranked pool or database change. PR #3 (online leaderboard) is separate; reconcile its difficulty constraints before integrating.

Audio: removed browser speech synthesis and playback controls for both questions and feedback in RO and EN. Dedicated recorded voice-over for questions and answers/explanations is deferred; preserve keyboard and screen-reader access. PR #3 must not reintroduce browser-generated speech when integrated.

Verification: generation-time counts, ID uniqueness and answer reference checks completed. Static regression checks added for removal of browser speech synthesis, playback controls and obsolete translations. Node CI and mobile browser verification pending. Editorial review against current DOOM and source reference numbering, and publisher permission verification, required before release. Some questions reuse underlying contexts in different formats; not 1,000 independent grammar rules.
