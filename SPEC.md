# Spec: AI Content Automation Desktop App

## Status
Phase 1 — Specify. This document is the source of truth before implementation.

## Objective
Build a multi-user desktop application that lets a user enter one free-form prompt, generate multiple text content variations through their own OpenAI API key, review/edit/approve the results, order approved posts in a queue, and publish at most one post per hourly scheduler check to a selected Facebook Page through a local Playwright + AI browser agent.

The application is a Tauri 2 desktop app. User identity and application data are hosted in Supabase. Browser automation, scheduling, OpenAI calls, and Facebook session data run locally on the user's Automation Host.

## Target User
A user who wants to generate and manually approve marketing/social content, then automate publishing to a Facebook Page without operating a separate backend.

## Scope: MVP
- Email/password registration, email verification, login, logout, password reset via Supabase Auth.
- Free-form prompt input only.
- OpenAI Structured JSON output.
- Default 3 content items per generation; maximum 10.
- Generation history and content-item storage in Supabase.
- Content cards with status, edit, approve/reject, delete, and drag-and-drop queue ordering.
- Original AI content retained separately from the editable/current content.
- Editing an approved item automatically returns it to `draft`.
- Only approved items can enter the publishing queue.
- One default Facebook Page per user.
- One local Chrome automation profile per user.
- Local scheduler active only while the app is open; fixed hourly slots and an immediate check on startup.
- At most one publication attempt per scheduler check.
- Retry transient failures up to three attempts; stop the current check after failure.
- Dry-run, app-approval (default), browser-approval, and auto modes.
- Browser Agent chooses Playwright actions using OpenAI; action schema and domain/action guards are mandatory.
- No CAPTCHA, 2FA, checkpoint, login recovery, or anti-bot bypass.
- Post-publication verification and `verification_required` state when uncertain.
- One Automation Host per user, selected manually, with Supabase lease/heartbeat locking.
- Supabase RLS for per-user isolation.
- Automation metadata/logs in Supabase; debug screenshots stored locally by default.

## Explicitly Out of Scope
- Images, video, media generation, or media upload.
- Platforms other than Facebook Pages.
- Facebook Graph API integration.
- Shared OpenAI API key or server-side proxy.
- Billing, subscriptions, quotas, teams, and organization management.
- Separate backend or always-on cloud worker.
- Multiple default Pages per user.
- Multiple simultaneous Automation Hosts.
- AI content scoring or analytics.

## Tech Stack
- Tauri 2
- Rust for Tauri/native commands and local orchestration
- React + TypeScript for the UI
- Tailwind CSS
- shadcn/ui
- Supabase Auth and PostgreSQL with Row Level Security
- OpenAI API with Structured Outputs
- Playwright controlling a dedicated local Chrome/Chromium profile
- OS secret storage, initially Windows Credential Manager for the OpenAI API key

## Core Domain States
### Content item
`draft | approved | rejected | publishing | verifying | published | failed | verification_required`

Rules:
- `draft` and `rejected` cannot be published.
- Editing `approved` returns it to `draft`.
- `published` content is immutable; create a copy to publish a variant.
- Approved items have a queue order; published items leave the active queue.

### Publication
`queued | publishing | verifying | published | failed | verification_required | cancelled`

A publication records the target Page, mode, attempts, errors, timestamps, and published URL/identifier when available.

## User Flows
1. Register/login through Supabase Auth.
2. Configure and test an OpenAI API key; store it only in OS secret storage.
3. Initialize the local Chrome automation profile and manually sign in to Facebook.
4. Detect and select one default Facebook Page.
5. Enter a prompt and request generation.
6. Validate the structured response and create one Generation plus its Content items.
7. Review cards, edit in detail view, approve or reject items.
8. Drag approved items to set queue order.
9. Scheduler checks at fixed hour boundaries while the app is open; startup performs one immediate check.
10. Host lease is verified; the first approved un-published item is atomically claimed.
11. Browser Agent navigates the Page, prepares the post, and follows the configured mode.
12. On approval/auto completion, verify the result and persist status.
13. Show errors, retry controls, screenshots/log metadata, and manual-action requirements.

## Browser Agent Safety Contract
Allowed actions: `navigate`, `click`, `fill`, `press`, `scroll`, `wait`, `inspect`, `done`, `manual_action_required`, `stop`.

Required guards:
- Domain allowlist limited to Facebook domains required by the flow.
- Fixed maximum steps, per-action timeout, and total job timeout.
- Validate every model action against a typed schema before execution.
- No arbitrary JavaScript execution from model output.
- No password changes, settings changes, messaging, deletion, payments, or unrelated navigation.
- Stop and request manual action for login, CAPTCHA, 2FA, checkpoint, uncertain Page identity, low confidence, or unrecognized UI.
- Capture a local screenshot and structured trace on failure.

## Data Model (Initial)
- `profiles`: `id`, `email/display metadata`, timestamps.
- `user_settings`: default Page, automation mode, scheduler settings, timestamps.
- `generations`: `id`, `user_id`, prompt, model, requested count, created timestamp.
- `content_items`: `id`, `generation_id`, `user_id`, original content, current content, hashtags, status, queue order, timestamps.
- `facebook_connections`: `id`, `user_id`, local profile identifier, detected account/Page metadata, connection status, default flag.
- `publications`: `id`, `content_item_id`, `user_id`, target Page, mode, status, attempt count, published URL/ID, error, timestamps.
- `automation_hosts`: `user_id`, `host_id`, lease expiry, heartbeat, active flag, timestamps.
- `automation_runs`: `id`, `user_id`, `publication_id`, host ID, action summary, error, local screenshot references, timestamps.

All user-owned tables include `user_id` and use RLS policies requiring `user_id = auth.uid()`. No Supabase `service_role` key may ship in the client.

## Commands
These commands are provisional until the project scaffold exists:

```text
Install: pnpm install
Dev: pnpm tauri dev
Build: pnpm tauri build
Typecheck: pnpm exec tsc --noEmit
Lint: pnpm lint
Unit tests: pnpm test
E2E tests: pnpm test:e2e

Rust checks: cargo test --manifest-path src-tauri/Cargo.toml
Rust lint: cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets --all-features -- -D warnings
```

## Project Structure
Proposed:

```text
content-automation/
├── src/
│   ├── components/          # UI and shadcn/ui composition
│   ├── features/            # auth, generations, queue, settings, automation
│   ├── lib/                 # Supabase client, validation, shared utilities
│   ├── types/               # shared TypeScript types
│   └── routes/               # application screens
├── src-tauri/
│   ├── src/                 # Rust commands and local orchestration
│   └── migrations/          # local native migrations/config if needed
├── supabase/
│   └── migrations/          # PostgreSQL schema and RLS policies
├── tests/                   # unit/integration tests
├── e2e/                     # deterministic UI tests; no real Facebook account
├── docs/                    # setup and operational docs
└── tasks/                   # plan and task list after this spec is approved
```

## Code Style
- TypeScript strict mode; use `camelCase` for variables/functions and `PascalCase` for React components/types.
- Rust follows rustfmt and idiomatic `snake_case`; errors are typed and user-safe.
- Keep side effects behind deep modules with narrow interfaces: `ContentGenerator`, `QueueManager`, `PublicationCoordinator`, `BrowserAgent`, and `AutomationHostLease`.
- Validate external data at the seam with Zod/JSON Schema on the frontend/native boundary and database constraints/RLS in Supabase.
- Do not expose OpenAI keys, cookies, raw tokens, or sensitive browser data in logs.

Example interface:

```ts
export interface BrowserAgent {
  preparePublication(input: PublicationInput): Promise<PreparationResult>;
  confirmPublication(runId: string): Promise<PublicationResult>;
  cancelPublication(runId: string): Promise<void>;
}
```

## Testing Strategy
- Unit tests for state transitions, queue ordering, retry policy, claim/lock rules, lease expiry, JSON validation, and scheduler slot calculation.
- Integration tests for Supabase repositories using a local/test project and RLS checks.
- Tauri command tests for secret-storage boundaries and native orchestration.
- Component tests for auth, generation cards, editor, approval, queue drag/drop, and automation monitor.
- Browser Agent tests use mocked snapshots and a fake Playwright adapter; never use a real Facebook account in CI.
- End-to-end tests cover the happy path with fake OpenAI and fake publisher adapters.
- Manual smoke test on a dedicated Facebook Page before enabling real Auto mode.
- Every implementation task must include a verification command or manual check.

## Boundaries
### Always do
- Keep the spec and migrations in version control.
- Run typecheck, tests, and Rust checks before commits.
- Validate all model output and external input.
- Use RLS and never ship a service-role key.
- Keep secrets, cookies, and screenshots out of logs by default.
- Stop on authentication challenges or uncertain publication verification.

### Ask first
- Changing the database schema or RLS model.
- Adding an external provider or platform.
- Adding a dependency that handles credentials/browser automation.
- Changing publication safety rules or enabling a new destructive browser action.
- Moving OpenAI calls or browser automation to a backend.
- Enabling default Auto mode.

### Never do
- Commit API keys, passwords, cookies, access tokens, or Chrome profiles.
- Bypass CAPTCHA, 2FA, checkpoints, or platform security controls.
- Ship Supabase service-role credentials in the desktop client.
- Publish to a Page without validating target identity and final content.
- Retry an unverified publication blindly.
- Delete failing tests to make the build pass.

## Success Criteria
1. A user can register, verify email, log in, and access only their own Supabase data.
2. A user can save/test an OpenAI key without it appearing in SQLite/Supabase/logs.
3. A prompt without a count creates exactly 3 validated content items; a valid count up to 10 is honored.
4. Invalid model output is rejected without partial generation data.
5. A user can edit, approve, reject, and reorder content cards.
6. Editing an approved item removes it from the active queue until re-approved.
7. Only one Automation Host can hold a valid lease for a user.
8. A scheduler check claims at most one eligible item and cannot double-claim it.
9. Dry-run stops before publication; app-approval waits for Tauri confirmation; auto mode proceeds only after all guards pass.
10. Transient failures retry no more than three times; blocker/manual-action failures stop safely.
11. Successful posts are verified and persisted as `published` with a URL/ID when available.
12. Uncertain posts become `verification_required` and are never blindly retried.
13. CI/test automation completes without real credentials or Facebook access.

## Open Questions
- Exact Tauri/React project scaffold and package manager.
- Supabase project URL and environment-variable strategy.
- Exact OpenAI model and Structured Outputs schema version.
- Facebook domains and Page UI flow to support in the first browser-agent implementation.
- Whether queue order should be a dense integer or fractional/rank key.
- Retention period for automation logs and local screenshots.
- Whether email verification is mandatory before using the app.

## Approval Gate
Do not create `tasks/plan.md`, `tasks/todo.md`, or production code until the human reviews and approves this specification.
