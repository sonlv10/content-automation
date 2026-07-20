# Task List: AI Content Automation Desktop App

Tasks are ordered by dependency. Each task should remain small enough for one focused implementation session.

## Scaffold

- [x] Task: Create Tauri 2 + React + TypeScript scaffold with Tailwind CSS and shadcn/ui
  - Acceptance: App launches; base layout and one shadcn/ui component render.
  - Verify: `pnpm tauri dev`, `pnpm exec tsc --noEmit`
  - Files: `package.json`, `src/`, `src-tauri/`, Tailwind/shadcn config

- [x] Task: Add frontend and Rust test/lint scripts
  - Acceptance: Test, lint, typecheck, cargo test, and clippy commands run deterministically.
  - Verify: `pnpm test`, `pnpm lint`, `cargo test --manifest-path src-tauri/Cargo.toml`
  - Files: package scripts, test config, Rust config

## Supabase and auth

- [x] Task: Add initial Supabase migrations and indexes
  - Acceptance: All MVP tables, foreign keys, status constraints, and indexes exist.
  - Verify: Apply migrations against a test Supabase project and inspect schema.
  - Files: `supabase/migrations/*`

- [x] Task: Add RLS policies for every user-owned table
  - Acceptance: Authenticated users can access only rows with their own `user_id`; unauthenticated access is denied.
  - Verify: Automated RLS integration tests with two users.
  - Files: `supabase/migrations/*`

- [x] Task: Implement Supabase email/password auth UI and session handling
  - Acceptance: Register, verify-email state, login, logout, and reset-password flows work.
  - Verify: Component tests plus manual flow against Supabase.
  - Files: `src/features/auth/*`, `src/lib/supabase*`

## Domain and content

- [x] Task: Implement content/publication state machines
  - Acceptance: Legal transitions and edit-invalidates-approval rule are enforced by typed functions.
  - Verify: Unit tests for every legal and illegal transition.
  - Files: `src/features/content/domain/*`, `src/features/publications/domain/*`

- [x] Task: Implement queue ordering and eligible-item selection
  - Acceptance: Only approved, un-published items are eligible; lowest queue order wins; published items are excluded.
  - Verify: Unit tests including ties, reorder, rejection, and concurrent claim scenarios.
  - Files: `src/features/queue/*`

- [x] Task: Implement OpenAI Structured Outputs adapter with fake adapter
  - Acceptance: Count defaults to 3, max 10 is enforced, schema is validated, and errors produce no partial persistence.
  - Verify: Adapter and persistence tests with valid/invalid/failure responses.
  - Files: `src/features/generation/*`, `src-tauri/src/openai/*`

- [x] Task: Build generation screen and content card list
  - Acceptance: User enters one prompt, starts generation, sees loading/error/success, and sees generated cards.
  - Verify: Component tests with a fake generator.
  - Files: `src/features/generation/*`, `src/routes/*`

- [x] Task: Build content editor and review actions
  - Acceptance: Original content is read-only; current content can be edited; save, approve, reject, delete work.
  - Verify: Component/integration tests including edit from approved to draft.
  - Files: `src/features/content/*`

- [x] Task: Build drag-and-drop approved queue
  - Acceptance: User can reorder approved cards and reload preserves order.
  - Verify: UI test and persistence check.
  - Files: `src/features/queue/*`

## Secrets and settings

- [x] Task: Implement OS secret storage for per-user OpenAI key
  - Acceptance: Key is stored/retrieved/deleted via Windows Credential Manager and never returned to UI/logs in full.
  - Verify: Rust tests with a fake secret store plus manual Windows check.
  - Files: `src-tauri/src/secrets/*`, `src/features/settings/*`

- [x] Task: Build settings for API test, default Page, and automation mode
  - Acceptance: User can test key, choose mode, view connection state, and save settings under RLS.
  - Verify: Component/integration tests.
  - Files: `src/features/settings/*`

## Host, scheduler, publication

- [x] Task: Implement Automation Host identity, takeover, lease, and heartbeat
  - Acceptance: One valid host lease per user; takeover invalidates old host; expired lease can be acquired safely.
  - Verify: Multi-host concurrency tests.
  - Files: `src/features/automation-host/*`, `supabase/migrations/*`, `src-tauri/src/host/*`

- [x] Task: Implement fixed hourly scheduler and startup check
  - Acceptance: Scheduler checks at hour boundaries while app is open, checks once on startup, and processes at most one item per check.
  - Verify: Fake-clock unit tests.
  - Files: `src-tauri/src/scheduler/*`, `src/features/publications/*`

- [x] Task: Implement publication coordinator with fake publisher
  - Acceptance: Claims atomically, respects queue order, handles modes, retries transient failures at most three times, and stops on blockers.
  - Verify: Unit/integration tests for every mode and failure path.
  - Files: `src/features/publications/*`, `src-tauri/src/publication/*`

- [x] Task: Build automation monitor and run history
  - Acceptance: User sees active step, status, attempts, errors, retry/cancel/manual-action controls.
  - Verify: Component tests with fake runs.
  - Files: `src/features/automation-monitor/*`

## Browser Agent and Facebook

- [x] Task: Define Browser Agent action schema and safety validator
  - Acceptance: Only allowlisted actions/domains pass; invalid actions, arbitrary JS, unsafe targets, step limits, and timeouts are rejected.
  - Verify: Security-focused unit tests.
  - Files: `src-tauri/src/browser_agent/*`, `src/features/automation/*`

- [x] Task: Implement OpenAI Browser Agent adapter with mocked Playwright
  - Acceptance: Agent can prepare, request approval, complete, stop for manual action, and verify using mocked snapshots.
  - Verify: Deterministic tests with no real browser.
  - Files: `src-tauri/src/browser_agent/*`, test fixtures

- [x] Task: Implement dedicated local Chrome profile management
  - Acceptance: Profile is created/reset locally, never uploaded, and can be opened for manual login.
  - Verify: Manual profile lifecycle check; inspect logs for no cookie leakage.
  - Files: `src-tauri/src/chrome_profile/*`, settings UI

- [ ] Task: Implement Facebook Page detection/default connection
  - Acceptance: User can manually log in, app detects candidate Page/account, user selects one default Page, and connection test reports blockers.
  - Verify: Dedicated test Page smoke test; no CAPTCHA/2FA automation.
  - Files: `src-tauri/src/facebook/*`, `src/features/facebook/*`

- [x] Task: Integrate guarded Facebook dry-run
  - Acceptance: Browser Agent reaches the final pre-publish state, captures preview, and does not click Publish.
  - Verify: Deterministic adapter tests; no real browser or GUI.
  - Files: `src/features/publications/facebookPublisher.ts`, tests

- [x] Task: Add app approval, browser approval, and auto modes
  - Acceptance: App approval waits for Tauri confirmation; browser approval waits for user browser action; auto publishes only after guards.
  - Verify: Deterministic adapter tests; no real browser or GUI.
  - Files: `src/features/publications/facebookPublisher.ts`

- [x] Task: Add publication verification and safe uncertain-result handling
  - Acceptance: Success signals are combined; uncertain results become `verification_required`; no blind retry occurs.
  - Verify: Mocked and manual success/failure/uncertain scenarios.
  - Files: Facebook publisher, publication domain, monitor UI

## Hardening and release

- [x] Task: Add local screenshot/trace redaction and retention controls
  - Acceptance: Screenshots are local by default, sensitive logs are redacted, and user can delete run artifacts.
  - Verify: Redaction tests and manual artifact cleanup.
  - Files: `src/lib/artifactPrivacy.ts`

- [x] Task: Add migrations/setup/runbook documentation
  - Acceptance: Fresh developer can configure Supabase, understand migration/RLS verification, fake-adapter boundaries, Chrome profile safety, and run the app using npm/Windows commands. Live OpenAI/Facebook integration is explicitly not claimed.
  - Verify: README and `docs/runbook.md` checked against `package.json`, migration, and adapter implementations; hosted Supabase/Facebook smoke tests remain pending.
  - Files: `README.md`, `docs/runbook.md`, `supabase/README.md`

- [ ] Task: Run full verification and package Tauri installer
  - Acceptance: Frontend/Rust tests, lint, typecheck, build, and manual smoke test pass; no secrets are packaged.
  - Verify: `pnpm test`, `pnpm lint`, `pnpm exec tsc --noEmit`, `cargo test --manifest-path src-tauri/Cargo.toml`, `pnpm tauri build`
  - Files: release config, CI/build files

