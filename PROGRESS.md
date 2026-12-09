# Litere Vesele — progress
Updated 2026-12-09. Status: merged = code on main, branch = committed but not released, pending = missing, blocked = external setup. Never equate code with verified deployment.

| Feature | Status | Notes |
|---|---|---|
| V1 Static RO/EN game | Merged | Three types, adaptive XP, local progress |
| V1.1 Mobile gamification | Merged | PR #1 |
| V1.2 iOS viewport | Merged | PR #2; physical device verification pending |
| V2 Social login, profiles, online scores and leaderboard | Branch | Five providers configured as options; Supabase and OAuth testing pending |
| V3 Question administration schema | Branch | Migration 002 |
| V3.1 Visual administration panel | Branch | /admin/, CRUD, import merge/replace, export, preview, publication |
| V3.2 Practice cache integration | Branch | Manifest, immutable CDN revisions, 15-minute memory/persistent cache, fallback |
| V3.3 Categories | Branch | Migration 003; stable IDs, RO/EN editable labels, category registry export |
| V3.4 Supabase deployment and verification | Blocked | Project credentials, migrations, Edge Function, admin provisioning, private ranked bank |
| V4 Classroom and teacher features | Pending | Future |

Branch: feat/social-login-leaderboard. No production merge requested.

## Next actions
- [ ] Run current CI and syntax checks, then test migrations and publisher in disposable Supabase.
- [ ] Verify non-admin and anonymous access denials, concurrent publishing, immutable snapshots, ranked/public overlap and ownership.
- [ ] Configure OAuth providers, including verifying X SDK support; test all callbacks. Add /admin/ redirect URL.
- [ ] Replace the bilingual privacy information draft with a complete privacy notice; review parental authorization and data retention before production.
- [ ] Test admin UI on desktop/mobile and cache fallback/refresh on real browser; admin interface currently English, questions and category labels support RO/EN.
- [ ] Publish bundled practice banks; create separate private ranked content. Never commit ranked exports.
- [ ] Review online round state and error handling; validate scoring, replay protection, account deletion, leaderboard and accessibility.
- [ ] Add category registry import if needed for transferring custom categories between deployments (currently export and manual create/edit). Keep stable IDs.
- [ ] Add broader editorial workflow, revision history UI, bulk edits, question analytics and PWA as later features.

## Handoff rules
Update this file after every feature. Record actual test commands/results, PR/commit and blockers. Preserve old question JSON format. Category registry is separate; create referenced categories before importing a pack. Category names refresh at the next manifest check. Do not delete category IDs referenced by history. Public snapshots contain answers only for practice. Ranked content is never published or cached publicly.

## Online feature implementation update — 2026-12-09
- Implemented online profile selection, server-issued questions, adaptive server-side scoring, answer replay handling, weekly/monthly/all-time leaderboards, activity summary, profile export/deletion and account deletion. Added Facebook and X alongside Google, Apple and Microsoft. Pinned Supabase JS 2.120.0 (published release); OAuth callbacks not yet tested.
- Added preliminary bilingual privacy information, setup instructions and online static/unit tests. Existing question admin and practice publication work is also on this branch.
- Validation still required: CI, disposable database migrations/authorization tests, live OAuth, mobile UI and privacy/retention review. Supabase configuration deliberately blank. No production service or private ranked content provisioned.

## Database documentation and account linking — 2026-12-09
- Added database reference (10 private tables, 20 public RPCs), identity model, strict TypeScript wire contracts, checked identity helper, type-level examples, CI typecheck and migration/RPC baseline tests. No SQL schema changes. Supabase Auth remains canonical; automatic linking uses its eligible verified-email flow, and RO/EN account UI offers authenticated manual linking. Existing separate accounts are never silently merged.
- Prior feature CI run 48387370551 succeeded (before these changes). CI run [48392302091](https://github.com/adrian-marinescu-ch/litere-vesele/actions/runs/48392302091) on commit fa98a7082cd64fce9a906d44124cd3819e6d0e71 passed both strict contract type checks and the Node test suite (deployment skipped for PR). This follow-up only records verification evidence. Full legacy JS/RPC runtime validation, generated catalog types, live DB upgrade/security tests and real provider linking scenarios remain release blockers. Enable manual linking in Supabase and test same verified email, different/missing email, and existing identity conflicts before launch.
