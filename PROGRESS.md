# Progress — 2026-12-10

Branch: feat/romanian-grammar-practice-bank. Replaces 67 Romanian practice questions with 1,000 generated contextual exercises (435 single, 302 spelling, 263 multiple); ten Romanian levels and five English levels. Adds five badges, content contract and separate proprietary rights notices. No ranked pool or database change. PR #3 (online leaderboard) is separate; reconcile its difficulty constraints before integrating.

Audio: removed browser speech synthesis and playback controls for both questions and feedback in RO and EN. Dedicated recorded voice-over for questions and answers/explanations is deferred; preserve keyboard and screen-reader access. PR #3 must not reintroduce browser-generated speech when integrated.

Verification: generation-time counts, ID uniqueness and answer reference checks completed. Static regression checks added for removal of browser speech synthesis, playback controls and obsolete translations. Node CI and mobile browser verification pending. Editorial review against current DOOM and source reference numbering, and publisher permission verification, required before release. Some questions reuse underlying contexts in different formats; not 1,000 independent grammar rules.

## Direct author contribution

Added 11 questions supplied directly by Carmen Ivanov on 2026-12-10, bringing the Romanian practice bank to 1,011 questions (445 single, 302 spelling, 264 multiple). Original answer key preserved; fixed a duplicated phrase in the supat prompt and made the multiple-answer instruction explicit. Explanations and difficulty levels are editorial additions. IDs use ro-ci-chat-001 through ro-ci-chat-011. No changes to the earlier 1,000 questions or English content. Content rights remain governed by site/content/ro.LICENSE.md.

## Versioned Pages deployment — 2026-12-10

Branch: fix/versioned-pages-cache. Introduces unique release directories, a no-store cache-busted version manifest check and safe updates before the next quiz round. PRs generate isolated downloadable build artifacts; main deploys the exact validated artifact. Progress and language storage are retained. PR #3 remains separate: reconcile the workflow and extend versioned build support for any new online/admin routes when integrating it. No database or practice bank changes.

Verification: build/version-controller automated tests added; CI and live browser/CDN propagation verification pending. The legacy unversioned page cannot discover an update until it is refreshed normally; do not promise control of browser or CDN cache eviction.


## Optional explanations and Explanation Detective badge

Practice branch: feat/optional-explanation-xp. Explanations hidden by default, both before and after answering (RO/EN). Explicit reveal forfeits current-question XP exactly once, including any previously credited XP, and counts toward a badge at 5 distinct reveals in one 10-question round. Correctness, streak, levels and other badges are unchanged; badge grants no XP. New questions reset reveal state, spelling tile toggles do not. Existing progress loads with a default explanation counter. Ranked implementation remains separate in PR #3: server-private explanations, atomic server-scored forfeiture and usage accounting are required before ranked integration. Engine tests and static regression coverage added; browser and CI verification pending.

PR #7 synchronized with the latest main, preserving author-supplied questions, versioned build workflow and automatic update hook. Live previews depend on the trusted publisher on main; CI verification pending.

## Mobile viewport correction — 2026-12-11

Branch: fix/mobile-quiz-viewport. Removed conflicting fixed-navigation and flex overrides. The mobile app uses bounded grid rows with a single scrollable question body, always-visible submit/next/replay row and normal-flow bottom navigation. Reduced decorative chrome, added landscape/coarse-pointer support, visualViewport offset/keyboard handling and Enter submission. Kept score rules, explanation opt-in, and question packs unchanged. Very long content still scrolls internally for readability. Added static regression checks and Chromium/WebKit browser coverage in CI; full mobile-device testing and publication verification pending.
