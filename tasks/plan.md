# Implementation Plan: AI Content Automation Desktop App

## Approach
Build in vertical slices, keeping external systems behind adapters and using fakes for tests. Do not connect to real Facebook until the deterministic workflow and safety gates pass.

## Dependency Graph

```text
P0 Scaffold
 ├── P1 Supabase schema/auth
 ├── P2 Domain model + state transitions
 │    └── P3 Content generation UI/service
 │         └── P4 Review/editor/queue UI
 ├── P5 Secrets/configuration
 ├── P6 Host lease + hourly scheduler
 │    └── P7 Publication coordinator + fake publisher
 ├── P8 Browser Agent contract + mocked Playwright adapter
 │    └── P9 Local Chrome profile/Facebook connection
 │         └── P10 Real Facebook dry-run/approval/auto integration
 └── P11 Automation monitor/logging

P3 + P4 + P7 + P10 → P12 End-to-end hardening and release packaging
```

## Phases

### Phase 0 — Scaffold and conventions
Create Tauri 2, React, TypeScript, Tailwind, shadcn/ui project. Establish strict checks, environment handling, test setup, and directory structure.

**Checkpoint:** app launches in dev mode; typecheck, frontend tests, Rust tests, and lint pass.

### Phase 1 — Supabase foundation
Create migrations for profiles, settings, generations, content items, connections, publications, hosts, and runs. Add constraints, indexes, foreign keys, and RLS policies. Implement email/password auth and session handling.

**Checkpoint:** authenticated test user can only read/write own records; migrations apply cleanly.

### Phase 2 — Domain workflow
Implement typed content/publication states, legal transitions, queue ordering, edit-invalidates-approval rule, retry policy, and publication claim/lock semantics. Keep this independent from UI and network calls.

**Checkpoint:** comprehensive unit tests cover all transitions, queue selection, idempotency, and failed/uncertain publication handling.

### Phase 3 — Content generation vertical slice
Implement OpenAI adapter with Structured Outputs, prompt/count parsing behavior, validation, transactional persistence, and generation UI.

**Checkpoint:** fake OpenAI tests pass; real key can be tested manually without leaking secrets; invalid output creates no partial records.

### Phase 4 — Review and queue UI
Build cards, detail editor, original/current content display, approve/reject, delete, and drag-and-drop queue. Add Supabase persistence and optimistic/conservative refresh behavior.

**Checkpoint:** user can generate, edit, approve, reorder, and see state changes reflected after reload.

### Phase 5 — Local secrets and settings
Implement OS credential storage for OpenAI key, test connection, masked display, replacement/removal, automation mode, and default Page settings. Never persist secrets to Supabase.

**Checkpoint:** secret boundary tests and manual Windows Credential Manager check pass.

### Phase 6 — Automation host and scheduler
Implement host identity, manual host takeover, lease/heartbeat, fixed hourly slot calculation, startup check, one-item-per-check policy, and safe shutdown.

**Checkpoint:** simulated multi-host tests prove only the valid lease holder can claim/run a publication.

### Phase 7 — Publication coordinator and fake publisher
Implement publication orchestration, mode handling, retry classification, verification states, idempotent claiming, and a fake publisher for deterministic tests.

**Checkpoint:** dry-run, app approval, browser approval, auto, retry, blocker, and uncertain-verification scenarios pass without Facebook.

### Phase 8 — Browser Agent
Define typed action schema, prompt/context contract, allowlists, step/time limits, confirmation boundary, trace capture, and Playwright adapter with mocked snapshots.

**Checkpoint:** agent cannot execute invalid/unsafe actions; mocked browser tests cover recognized, uncertain, login, CAPTCHA, and verification cases.

### Phase 9 — Local Chrome profile and Facebook connection
Create/manage a dedicated local profile, manual login flow, Page detection/default selection, connection test, and reset. Do not automate CAPTCHA/2FA/checkpoints.

**Checkpoint:** dedicated profile works on a test account/Page and no cookies/profile data leave the machine.

### Phase 10 — Real Facebook dry-run and guarded publishing
Integrate real Page flow first in dry-run, then app approval, then optional browser approval/auto. Add screenshot-on-failure and manual-action states.

**Checkpoint:** manual smoke test on a dedicated Page; no blind retry after uncertain result; published URL/ID recorded when available.

### Phase 11 — Monitor, hardening, and packaging
Build automation monitor, logs, retry/cancel controls, privacy cleanup, error UX, migrations documentation, release config, and installer packaging.

**Checkpoint:** full test suite, Rust checks, production build, and a documented setup/runbook pass.

## Risks and Mitigations
- Facebook UI changes: AI agent + strict guards + dry-run first; retain manual-action fallback.
- Duplicate posts: atomic publication claim, host lease, verifying state, no blind retry.
- Credential leakage: OS secret store, no service-role key, redacted logs.
- Supabase direct-client security: RLS, typed queries, least-privilege publishable key.
- AI action loops: step/time limits and terminal actions.
- App closed at slot: startup check; only one item processed per check.
- Multi-machine races: one active host and expiring lease.

## Verification Checkpoints
Every phase must pass its checkpoint before the next phase begins. Real Facebook integration is the final integration phase, not a prerequisite for domain/UI work.
