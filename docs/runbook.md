# MVP setup and operations runbook

This repository contains a desktop MVP and deterministic adapters. It does **not** contain a verified OpenAI or Facebook production integration. Treat every external-system step below as a manual prerequisite or future integration check.

## Windows prerequisites

- Node.js 20 or newer and npm (the lockfile is npm-generated).
- Rust stable MSVC, `rustup`, and Visual Studio Build Tools with the Desktop development with C++ workload.
- A Supabase project for hosted data. Docker is only needed if you intentionally run Supabase locally.
- Google Chrome for the local-profile/manual-login workflow.

Use PowerShell or cmd from the repository root (`C:\Projects\content-automation`). npm commands are used below; do not substitute the old pnpm examples in `tasks/todo.md`.

## Local configuration and secrets

1. Copy the template without overwriting an existing local file:

   ```cmd
   copy .env.example .env.local
   ```

2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (publishable/anon key only). These are Vite client variables and are not suitable for secrets. Never put a Supabase `service_role` key in `.env`, `.env.local`, source, or a packaged app.
3. The OpenAI key is not configured by an environment variable in this MVP. `src-tauri/src/secrets.rs` currently provides a `FakeSecretStore` for tests; a production Windows Credential Manager adapter is not present. Do not claim that OS secret storage is implemented or enter a live key into the fake store.
4. Keep `.env`, `.env.local`, and credentials out of commits. The checked-in `.env.example` contains placeholders only.

## Supabase migration and RLS

1. Create/select a Supabase project and configure email/password Auth. Decide whether email confirmation is required; the UI supports the auth calls but a hosted Auth flow still needs manual verification.
2. Apply `supabase/migrations/20260720210000_initial_schema.sql` in the Dashboard SQL Editor, or from cmd/PowerShell use:

   ```cmd
   npx supabase db push
   ```

   The CLI must be linked/configured for the target project first; do not run this against an unknown project.
3. The migration creates profiles, settings, generations, content, Facebook connections, publications, host/run tables, indexes, triggers, and owner-only RLS policies. A signup trigger creates `profiles` and `user_settings`.
4. Verify with two test accounts: each authenticated account can read/write only its own rows, and an unauthenticated client receives no user-owned rows. This repository has no automated hosted-project RLS test and no evidence that a remote migration has been applied.

## Start and verify

```cmd
npm install
npm run dev
```

For the Tauri desktop shell:

```cmd
npm run tauri dev
```

If Cargo is not found after installing Rust, open a new terminal or run:

```cmd
set PATH=%USERPROFILE%\.cargo\bin;%PATH%
```

Run deterministic checks:

```cmd
npm run verify
```

Individual checks are `npm run lint`, `npm run test:frontend`, `npm run test:rust`, `npm run format:rust:check`, and `npm run lint:rust`. `npm run tauri build` is a packaging check, not evidence of a real Facebook integration.

## Adapters, Chrome, and Facebook safety

- Generation, publication, Facebook connection, secret storage, and browser tests use fake/mocked seams. Passing tests prove contracts only; they do not call OpenAI, Supabase RLS, Chrome, or Facebook.
- The Rust Chrome profile manager creates/resets a validated local profile path and can request manual login. It does not prove that Chrome is installed, that login succeeded, or that cookies are safe to upload. Use a dedicated profile and test Page; never upload the profile or cookies.
- Facebook automation is allowlisted and must stop for CAPTCHA, 2FA, checkpoint, login, unclear UI, manual-action-required, or uncertain verification states. Never bypass a challenge or retry an uncertain publish blindly.
- Start with `dry_run`, then `app_approval`/`browser_approval`. `auto` is not evidence-backed here. The current code has no verified real Facebook smoke test, Page detection against Facebook, or publication verification against a live Page.

## Release/evidence checklist

- [ ] Apply migration to a disposable/test Supabase project and record the migration result.
- [ ] Verify RLS with two accounts and unauthenticated access.
- [ ] Configure `.env.local` with placeholders replaced locally; confirm no secrets are committed.
- [ ] Implement and manually verify a real Windows Credential Manager adapter (currently pending).
- [x] Run `npm run verify` (local deterministic checks; rerun after changes).
- [ ] Run `npm run tauri build`.
- [ ] Perform a manual Facebook dry-run on a dedicated Page only after the real adapter exists.
- [ ] Verify successful, failed, and uncertain publication outcomes without blind retries.
