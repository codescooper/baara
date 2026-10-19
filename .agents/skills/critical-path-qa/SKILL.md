---
name: critical-path-qa
description: Automate and audit release-critical web journeys with end-to-end tests, visual regression, degraded mobile/network simulations, and a human UX pass. Use for release readiness, MVP validation, checkout/authentication confidence, or recurring regression gates; do not use for unit-test-only requests.
---

# Critical Path QA

Protect the few user journeys whose failure would make the product unusable or untrustworthy. Treat automated checks and human UX review as complementary evidence, never as a guarantee that defects are impossible.

## Workflow

1. Read the repository instructions and discover the existing stack, scripts, environments, authentication, data reset strategy, and payment providers before editing.
2. List the critical paths in user language. At minimum consider account creation, login/logout/recovery, core transaction or cart, payment, confirmation/receipt, persistence after reconnect, and the highest-risk role restrictions.
3. Reuse the project's end-to-end framework. If none exists, prefer Playwright for web projects because it covers browser journeys, screenshots, device emulation, tracing, and network throttling in one portable tool.
4. Isolate test data. Use a dedicated database/directory, deterministic accounts, sandbox provider credentials, and explicit cleanup limited to the test workspace. Never use production customer data or trigger a real charge.
5. Automate successful and important failure paths. Assert outcomes visible to users plus durable effects such as changed stock, saved orders, active subscriptions, permanent receipts, or rejected permissions.
6. Add visual baselines for the critical screens. Disable animation, mask only genuinely dynamic regions, keep representative mobile and desktop viewports, and fail on meaningful layout change. Do not hide actual overflow or overlap to make snapshots pass.
7. Simulate at least one constrained device/network profile representative of the audience. Check completion time, horizontal overflow, usable controls, error recovery, and persistence after reconnect.
8. Produce a short human terrain checklist. A human must judge comprehension, confidence, readability, perceived speed, wording, and whether the next action is obvious.
9. Run the full gate, inspect screenshots/traces for failures, and issue a go/no-go report separating verified facts, untested integrations, and residual risks.

## Release rules

- A failed critical path blocks release.
- A missing live-provider credential does not justify testing production. Use the official sandbox or a contract-faithful local fake and label that limitation.
- Visual baselines are reviewed before being updated. Never update snapshots merely to turn a failure green.
- Record exact environment, device profile, network profile, commit, and date in the report.
- Keep selectors user-facing and accessibility-based where possible; avoid brittle CSS selectors for interactions.
- Save failure artifacts: trace, screenshot, video when useful, console errors, and the shortest reproduction path.

## Detailed guidance

- For test layers, payment fakes, visual thresholds, and network profiles, read [references/automation.md](references/automation.md).
- For the human UX session and field report, read [references/human-ux.md](references/human-ux.md).
- For installing this same skill in Codex, Claude, or another agent workspace, read [references/portability.md](references/portability.md).
