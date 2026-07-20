# ContentPilot

Desktop MVP for generating, reviewing, and queueing text content with Tauri 2, React, TypeScript, Rust, and Supabase seams. External OpenAI/Facebook integrations are **not verified** in this repository; tests use fake or mocked adapters.

## Windows prerequisites

- Node.js 20+ and npm
- Rust stable MSVC (`rustup`, Visual Studio Build Tools with C++ workload)
- Supabase project for hosted data (Docker only for intentionally local Supabase)
- Chrome for the dedicated local-profile/manual-login workflow

## Quick start (cmd)

```cmd
npm install
copy .env.example .env.local
npm run dev
```

Run the desktop shell with `npm run tauri dev`. If Cargo is not found after installing Rust, open a new terminal or run `set PATH=%USERPROFILE%\.cargo\bin;%PATH%`.

## Configure Supabase

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local` using a publishable/anon key. Never put a `service_role` key in a client environment or packaged app. Apply `supabase/migrations/20260720210000_initial_schema.sql` in the SQL Editor, or link the Supabase CLI to the intended project before running `npx supabase db push`. The migration enables owner-only RLS and creates profile/settings rows for new Auth users. Verify this with two test accounts; no hosted-project verification is recorded here.

## Secrets and adapters

The OpenAI key is not wired to a real secret backend: `src-tauri/src/secrets.rs` contains a `FakeSecretStore` used by tests. Generation, publication, Facebook, and browser tests are deterministic fakes/mocks. Do not claim real OpenAI or Facebook connectivity from passing tests.

## Verification

```cmd
npm run verify
```

Individual checks: `npm run lint`, `npm run test:frontend`, `npm run test:rust`, `npm run format:rust:check`, and `npm run lint:rust`. See [`docs/runbook.md`](docs/runbook.md) for setup, RLS evidence, Chrome profile handling, and release gates.

## Facebook safety boundary

Use a dedicated local Chrome profile and test Page. Start with `dry_run` and require human approval before any publish-capable mode. Stop for CAPTCHA, 2FA, checkpoint, login, unclear UI, manual-action-required, or uncertain verification. This repository has no verified real Facebook Page smoke test, Page detection, or publication verification; never bypass challenges or retry an uncertain result blindly.
