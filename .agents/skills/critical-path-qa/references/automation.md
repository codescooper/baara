# Automation reference

## Minimum test layers

| Layer | Purpose | Release evidence |
|---|---|---|
| API/domain | Validation, permissions, idempotency, calculations | Fast deterministic suite |
| Browser E2E | Real navigation and persistence | Critical journeys pass |
| Visual regression | Overlap, overflow, missing controls, layout drift | Reviewed baselines and diffs |
| Constrained conditions | Slow network, narrow/old device, offline recovery | Completion plus usability assertions |
| Human UX | Meaning, confidence, perceived friction | Signed field checklist and observations |

## Payment providers

Prefer, in order:

1. Official sandbox with test credentials.
2. Local fake that implements the provider contract: checkout creation, redirect, signed webhook, idempotent completion, and success/failure return URLs.
3. Route interception only for a shallow UI smoke test; do not present it as payment integration proof.

Test at least successful payment, refusal/unavailable provider, duplicate webhook, invalid signature, wrong environment, and a refresh after successful completion. Never log secrets or real payment data.

## Visual regression

Playwright `toHaveScreenshot` is the portable default. Percy or Applitools may be added when the project already uses them or the user wants hosted review and approval workflows.

- Capture account creation, login error, core dashboard, transaction/cart, confirmation/receipt, and payment status.
- Use a stable locale/timezone and deterministic fixtures.
- Mask generated identifiers, timestamps, QR pixels, or avatars only when their exact pixels are irrelevant.
- Keep the surrounding container visible so size and alignment regressions remain detectable.
- Use a small non-zero tolerance for font antialiasing, not for structural movement.

## Real-condition profiles

A representative low-end mobile profile may use 360 × 640 CSS pixels, touch input, device scale factor 1, an older Android user agent, 400 ms latency, about 750 kbit/s download and 200 kbit/s upload. Adjust to actual field evidence when available.

Assert more than timing:

- no horizontal document overflow;
- primary actions remain visible or reachable;
- tap targets work without hover;
- loading/error states explain what is happening;
- interruption and retry do not duplicate transactions;
- offline work is preserved and later synchronized without silent overwrite.

## Gate output

Report: command run, pass/fail counts, elapsed time, browser/device/network, visual diffs, provider mode, human checks still pending, blockers, and owner for each follow-up. A green automated suite is “verified for the tested conditions,” never “100% bug-free.”
