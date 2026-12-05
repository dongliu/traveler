# Implementation Plan: Paste HTML Content into Form Builder with Validation

**Branch**: `009-paste-html-validate` | **Date**: 2026-12-05 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/009-paste-html-validate/spec.md`

## Summary

Add a paste-HTML workflow to the draft form builder, built on three pieces that each reuse an
existing mechanism rather than inventing a parallel one:

1. A **paste-and-validate** action (US1) that sends a pasted HTML segment — together with the
   builder's current, possibly-unsaved content, captured live from `#output` — to a new,
   read-only web app endpoint. The endpoint runs the segment through the exact allowlist
   `lib/req-utils.js` already uses to sanitize `Form.html` at save time, plus new structural
   checks (built on the same `cheerio`-based walking rules `model/form.js`'s pre-save hook already
   applies to detect duplicate `name`/`data-userkey`) checked against that client-sent current
   content rather than the form's last-saved database copy, and returns a per-section
   usable/flagged classification with plain-language reasons. The builder renders the result —
   both the classification and a live preview of how the checked content will actually look —
   directly in the paste modal, with no save required. Nothing is written to the form until the
   author accepts the result.
2. A **check unique names** action (US2), purely client-side in `form-builder.js`, that turns the
   auto-naming step already triggered today only by "Done" and "Import" into an explicit,
   idempotent, whole-form check the author can run any time, with a collision guard so a newly
   generated name can never duplicate one already in the form.
3. Renaming **Preview** to **Preview and Validate** (US3) by extending the existing
   `GET /forms/:id/preview` route and the `#show-validation` / `#hide-validation` panel already
   present on `form-viewer.jade` (`validation.js`, `form-viewer.js`) to also surface the same
   structural findings used in (1), computed over the full saved form content. Per FR-014, this
   route is additionally gated to draft status like the other two capabilities — a deliberate
   change from today, where it serves any `Form.status`.

No new persisted entity, no new npm dependency, no new build step.

## Technical Context

**Language/Version**: Node.js / Express 4.x (existing web app server) + static browser JavaScript
(ES module, matching `public/javascripts/form-builder.js`'s existing `import` usage)

**Primary Dependencies**: `sanitize-html` and `cheerio` — both already in `package.json` and
already used for this exact purpose (`lib/req-utils.js`'s `htmlSanitizeConfiguration`;
`model/form.js`'s pre-save `cheerio.load(doc.html)` walk). No new dependency is added.

**Storage**: N/A — the feature reads/checks the existing `Form.html` String field
(`model/form.js`); it introduces no new Mongoose schema, field, or collection.

**Testing**: Mocha (`test/lib/`) for the new validator module and a route smoke test on the new
endpoint, per the constitution's "every new route MUST have at least a smoke test" and "all new
`lib/` functions MUST have corresponding tests"; Playwright e2e spec following the project's
`e2e/usN-*.spec.js` convention for the three user stories.

**Target Platform**: Existing session-authenticated web app server (Jade views, jQuery +
Bootstrap, no build step), modern desktop browsers.

**Project Type**: Feature addition to an existing single-repo web application (two Express
instances already run side by side; this feature only touches the session-authenticated web app
instance, never `routes/api.js`).

**Performance Goals**: Validating a paste of a few dozen elements/paragraphs (per spec SC-001)
returns and renders within a few seconds; this is a synchronous, in-memory parse of a small HTML
string — no batching, queue, or async job is needed.

**Constraints**: No bundler/build pipeline/frontend framework may be introduced (Constitution V);
the "safe" classification MUST be driven by the single existing sanitize allowlist, not a second,
hand-duplicated one (avoids drift from what save-time sanitization already enforces); all three
actions are available only while the form is in draft status (`0`), matching the gating already
applied to `PUT /forms/:id/`; paste-time validation MUST NOT require the form to be saved first
(FR-015) and therefore MUST check against the client's current, in-browser content rather than a
database read (Decision 6 in `research.md`) — that comparison is advisory only, since
`model/form.js`'s `pre('save')` hook remains the authoritative guarantee at save time.

**Scale/Scope**: One new web app route, one extended existing web app route, one new shared `lib/`
module, targeted edits to `form-builder.jade`, `form-builder.js`, `form-viewer.jade`,
`form-viewer.js`/`validation.js`. No change to `routes/api.js` or any public REST contract.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|---|---|---|
| I. Lifecycle State Machine | PASS | Paste-validate, the unique-name check, and the extended `GET /forms/:id/preview` are all additionally gated to `status('id', [0])`, the same draft-only gate already on `PUT /forms/:id/`. This intentionally pulls the preview route into that gate too (see FR-014) even though it previously served any status; no new state, no state mutation outside existing save routes. |
| II. Permission-Layered Access Control | PASS | The new endpoint reuses `reqUtils.exist` + `reqUtils.canWriteMw` + `reqUtils.status`, the identical chain the existing save route uses. The extended preview route keeps its existing `reqUtils.canReadMw` gate. No inline permission checks are added. |
| III. Two-Server Separation | PASS | Both the new and the extended route live in `routes/form.js` (web app only). `routes/api.js` is untouched. |
| IV. Composable Model Features | N/A | No entity/schema mixin is involved (no review/share/history composition). The DRY spirit is honored by centralizing the "safe HTML" ground truth in the existing allowlist and the "structural shape" ground truth in one new shared `lib/` module used by both the paste endpoint and the preview route, instead of two divergent copies. |
| V. Minimal, Build-Free Frontend | PASS | All new client behavior is additional static jQuery code under `/public/javascripts/`, reusing the existing `#modal` Bootstrap pattern already used by "Import." No bundler, framework, or new client dependency. |

No violations — Complexity Tracking is not needed.

## Project Structure

### Documentation (this feature)

```text
specs/009-paste-html-validate/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md         # Phase 1 output
├── quickstart.md         # Phase 1 output
├── contracts/            # Phase 1 output
│   ├── paste-validate-endpoint.md
│   └── preview-and-validate-findings.md
└── tasks.md              # Phase 2 output (/speckit-tasks — not created here)
```

### Source Code (repository root)

```text
lib/
├── form-content-validator.js   # NEW — shared validator used by both touch points below
├── req-utils.js                 # existing htmlSanitizeConfiguration/sanitizeText reused as-is

model/
└── form.js                      # existing pre-save duplicate-name/userkey walk — unchanged,
                                  # read as the ground truth the new validator stays consistent with

routes/
└── form.js                      # NEW: POST /forms/:id/paste-validate
                                  # EXTENDED: GET /forms/:id/preview (passes findings to the view;
                                  # gains reqUtils.status('id', [0]) — see FR-014)

public/
├── builder/
│   └── input.js                 # existing control templates — read as the structural ground
│                                 # truth for "recognized traveler control shape"; unchanged
└── javascripts/
    ├── form-builder.js           # EXTENDED: paste modal, "Check unique names" button
    ├── form-viewer.js            # EXTENDED: renders structural findings alongside existing
    │                              # native-validity summary
    └── validation.js             # EXTENDED: adds the structural-findings summary builder

views/
├── form-builder.jade             # EXTENDED: "Preview" → "Preview and Validate", new
│                                  # "Paste HTML" and "Check unique names" buttons (status 0 only)
└── form-viewer.jade              # EXTENDED: carries findings data to the client

test/lib/
└── form-content-validator-test.js  # NEW

e2e/
└── us1-paste-and-validate.spec.js  # NEW (naming follows existing usN-*.spec.js convention)
```

**Structure Decision**: This is a feature addition inside the existing single Express application
(no separate frontend/backend split, no new service). It follows the repository's existing
layout exactly — Mongoose models in `model/`, route handlers in `routes/`, shared server logic in
`lib/`, Jade views in `views/`, static jQuery in `public/javascripts/`, Mocha specs in
`test/lib/`, Playwright specs in `e2e/` — adding one new shared library module and one new route,
and extending one existing route and the client/view files that already implement the closest
analogous behavior (the "Import" modal and the "Show validation" panel).

## Complexity Tracking

*No constitution violations — this section is intentionally empty.*
