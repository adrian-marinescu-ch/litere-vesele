# Online and question administration setup

This feature branch is not production-ready until setup and tests are complete.

1. Create a dedicated Supabase project (EU region if appropriate). Apply migrations 001, 002, 003 in order using Supabase CLI against a disposable environment first.
2. Configure the five OAuth providers below. Put only project URL and publishable key in `site/assets/js/online-config.js`; never put OAuth secrets in that file. Keep the provider array restricted to providers actually configured and tested.
3. Deploy the publish-practice Edge Function using `supabase functions deploy publish-practice --no-verify-jwt`. The function itself verifies the bearer access token via auth.getUser and administrator RPC before privileged upload; test this explicitly. Supabase's server-side service role/secret environment must be available. Never put it in frontend config.
4. Sign in as the intended adult administrator, then use SQL Editor as project owner to grant the specific auth user UUID: `insert into lv_private.question_admins(user_id) values ('YOUR-AUTH-USER-UUID');` (replace placeholder). Never grant all users.
5. Open /admin/; choose practice + RO or EN, load bundled pack, save draft, publish. For custom categories, create stable ID and RO/EN names before importing references. Category registry export is separate from unchanged question pack format.
6. For ranked pool, import new private questions, never public repository content. Save and publish (minimum 10 per language). Exact normalized prompt overlap is checked; editorial review is still needed for paraphrases or equivalent questions. Never commit private exports.
7. Practice publishing prepares an immutable DB snapshot, reserves public prompts, uploads revision-specific Storage object through server-only function, then finalizes the manifest. On a failed publish retry same saved revision; if changed, save/publish latest revision. No direct browser writes to bucket. Public snapshots intentionally remain accessible. Cache checks manifest per language every 15 minutes on subsequent loads, downloads only changed revision, falls back to stale/bundled packs. Renamed categories refresh with manifest.
8. Test all permissions and actual deployment before enabling accounts for children. A bilingual preliminary privacy page is included; replace it with a complete reviewed notice and authorization process. OAuth end-to-end testing is still pending.

Admin panel currently uses English controls and supports both content languages. No custom category deletion or registry import yet, to preserve stable references.

## OAuth provider configuration

In the Supabase project, Authentication > URL Configuration, set Site URL to `https://adrian-marinescu-ch.github.io/litere-vesele/`. Add the exact redirect URLs below (including the language query where needed), plus an explicit local development redirect:

- `https://adrian-marinescu-ch.github.io/litere-vesele/?lang=ro`
- `https://adrian-marinescu-ch.github.io/litere-vesele/?lang=en`
- `https://adrian-marinescu-ch.github.io/litere-vesele/admin/`
- `http://localhost:8000/**` (development project only)

Use the provider callback shown in Supabase Authentication > Sign In / Providers, typically `https://PROJECT_REF.supabase.co/auth/v1/callback`. This is the redirect URI registered with the social provider, not the GitHub Pages URL.

| Provider | SDK ID | Configuration |
| --- | --- | --- |
| [Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) | google | OAuth web application in Google Cloud; configure consent screen, client ID and secret. |
| [Apple](https://supabase.com/docs/guides/auth/social-sign-in/auth-apple) | apple | Apple Developer Services ID, verified domain and return URL; manage signing key and expiring client secret. |
| [Microsoft](https://supabase.com/docs/guides/auth/social-sign-in/auth-azure) | azure | Entra app registration; choose supported account types; client secret and email scope. |
| [Facebook](https://supabase.com/docs/guides/auth/social-sign-in/auth-facebook) | facebook | Meta developer app, Facebook Login, callback, public_profile/email permissions, test roles and public launch requirements. |
| [X](https://supabase.com/docs/guides/auth/social-sign-in/auth-twitter) | x | X developer app, OAuth 2.0 client ID/secret, callback and email access. Do not select legacy Twitter OAuth 1.0a. |

The browser SDK is pinned to 2.49.4; verify X OAuth 2.0 support and upgrade to a verified published SDK version if required and loaded only when opening online features. Test the actual CDN import and all OAuth flows in a disposable project; avoid broad redirect patterns in production. Provider approval, developer membership and verification requirements may apply. Publish a final privacy notice, terms of service and deletion instructions before public provider review. X uses provider ID `x` in the JavaScript SDK (see the linked Supabase guide).

## Pilot limits and tests

Online XP is independent of local XP. An adult can manage up to five generated profiles; all are private by default. Per language/profile, the first 30 daily answers can earn ranked XP when opted in, with a 120 online answer cap per UTC day. Weekly rankings use Monday UTC; monthly rankings use calendar months UTC. Guest practice remains unlimited. These are pilot defaults, not immutable policy. Private question banks must be authored and imported separately; a minimum of 10 questions per language is required, with broader coverage recommended.

Before release, run npm test, apply the migrations in order to a disposable Supabase environment, and verify login/callbacks, ownership boundaries, idempotent submissions, points and assisted penalties, daily limits, period boundaries, opt-out, profile/account deletion, mobile rendering and export. No production service has been provisioned by this branch.

## Account linking and database change control

Enable manual identity linking in Supabase Auth settings to use the account screen's Link provider actions. Supabase handles eligible automatic linking by verified email. See [identity linking](IDENTITY.md) for flows, conflict handling and acceptance tests. No application-level email lookup/merge is implemented. Read [database infrastructure](DATABASE.md) before changing any migration or RPC. Run npm test and npm run typecheck; verify migrations and typed JSON contracts in a disposable project before enabling online play.
