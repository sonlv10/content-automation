# Supabase setup

This migration is repository evidence of the intended schema, not evidence that a hosted project has been migrated.

1. Create or select a Supabase project.
2. Configure email/password Auth and decide whether email confirmation is required.
3. Apply `migrations/20260720210000_initial_schema.sql` in the SQL Editor, or link the Supabase CLI to the intended project and run `npx supabase db push` from the repository root.
4. The desktop client must use only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (publishable/anon key). Never ship a `service_role` key.
5. Verify the migration with two test accounts and an unauthenticated client: each account must see only its own user-owned rows, and unauthenticated reads/writes must be denied. Also confirm that a new Auth user receives `profiles` and `user_settings` from the trigger.

The migration enables RLS on every user-owned table and defines owner policies using `auth.uid()`. No automated remote RLS test or live Facebook/OpenAI integration is included in this repository.
