# Account identity and social provider linking

## Canonical account model

Supabase manages auth.users and auth.identities. The canonical account key is auth.users.id (UUID). Each provider identity belongs to one account. lv_private.profiles.owner_id references that UUID; progress, sessions and scores belong to child profile IDs. Admin membership also uses the account UUID. Never key ownership by email or provider subject, copy OAuth credentials, or create a parallel users table.

If Google and Facebook return the same eligible verified email, Supabase's automatic identity linking can resolve them to one account UUID. This preserves existing profiles and scores. The provider claims and Auth configuration determine eligibility; a matching unverified email is not proof of identity. Different email addresses, Apple private relay and missing email need a separate linking flow.

## Explicit linking

1. Sign in with an existing method.
2. Open Account and profiles → Linked sign-in methods. The interface uses auth.getUserIdentities() to display linked provider names, not emails or provider subjects.
3. Select an unlinked provider and confirm. Use auth.linkIdentity({provider, options}) while authenticated; never substitute signInWithOAuth. Enable manual identity linking in Supabase Auth configuration. Use the same allowlisted redirect URLs as sign-in.
4. After the OAuth callback, verify the canonical user UUID and existing player IDs are unchanged. OAuth errors and conflicts are localized. On sign-out or session-owner change, clear active player state. No child profile is automatically created on login.

## Already existing duplicate accounts

Do not move identities or merge scores by email. If a provider identity already belongs to another account, fail safely, preserve both accounts and show a conflict. Any future account recovery/merge facility must verify control of both accounts using trusted authentication, require explicit approval, audit profile ownership, admin privileges and visibility, and use supported Auth APIs. It needs transaction-safe transfer, conflict resolution, backup/restore and revocation tests. No account-merge RPC exists.

## Release acceptance tests (disposable Auth project)

- Google then Facebook with same eligible verified email: one Auth user UUID, two identities, same player IDs/scores. Test reverse order and other supported providers where verified email is available.
- Different email or Apple relay: sign in original, manually link new provider, sign out and sign in using new provider; same UUID and data. Unverified/missing email must never cause unsafe merge.
- Provider already linked elsewhere, OAuth cancellation, linking disabled, invalid callback and sign-out/account switch mid-game: no cross-account state or data loss.
- Anon cannot inspect profiles or identities. User A cannot see, submit for, export or delete user B's profile after linking. Deleting a child profile does not delete login methods; deleting the account removes owned data. Verify stale JWT and provider/session revocation behavior.
- Verify all five real provider configurations, email claims and callback URLs with synthetic adult accounts. No real child data in tests.

References: [Supabase identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking), [linkIdentity](https://supabase.com/docs/reference/javascript/auth-linkidentity), [getUserIdentities](https://supabase.com/docs/reference/javascript/auth-getuseridentities).

The code is committed; real OAuth linking and conflict scenarios have not yet been verified.
