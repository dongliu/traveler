# Implementation Plan: Paste HTML Content into Form Builder with Validation

**Branch**: `009-paste-html-validate` | **Date**: 2026-12-05 | **Spec**:
[spec.md](./spec.md)

**Input**: Feature specification from `/specs/009-paste-html-validate/spec.md`

## Summary

Add a paste-HTML workflow to the draft form builder, built on three pieces that
each reuse an existing mechanism rather than inventing a parallel one:

1. A **paste-and-validate** action (US1) that sends a pasted HTML segment —
   together with the builder's current, possibly-unsaved content, captured live
   from `#output` — to a new, read-only web app endpoint. The endpoint runs the
   segment through the exact allowlist `lib/req-utils.js` already uses to
   sanitize `Form.html` at save time, plus new structural checks (built on the
   same `cheerio`-based walking rules `model/form.js`'s pre-save hook already
   applies to detect duplicate `name`/`data-userkey`) checked against that
   client-sent current content rather than the form's last-saved database copy,
   and returns a per-section usable/flagged classification with plain-language
   reasons. The builder renders the result — both the classification and a live
   preview of how the checked content will actually look — directly in the paste
   modal, with no save required. Nothing is written to the form until the author
   accepts the result.
2. A **check unique names** action (US2), purely client-side in
   `form-builder.js`, that turns the auto-naming step already triggered today
   only by "Done" and "Import" into an explicit, idempotent, whole-form check
   the author can run any time, with a collision guard so a newly generated name
   can never duplicate one already in the form.
3. A **live, side-by-side preview and validation panel** (US3) that replaces the
   builder's prior separate "Preview" action/page entirely: the draft form
   builder page gains a second column next to the existing editing canvas
   (`#output`), showing the current content rendered as a traveler would see it,
   with the same kind of flagged call-outs as (1) — computed from the builder's
   current, in-browser content via a new endpoint, never from a database read.
   It refreshes on meaningful edit boundaries and, critically, whenever a Save
   attempt is rejected by the server — the one moment an author is otherwise
   left with no feedback, since a rejected save was never persisted.
   `GET /forms/:id/preview` and `views/form-viewer.jade` (used by nothing else)
   are retired; `public/javascripts/form-viewer.js` and `validation.js` are left
   untouched, since both are still used by `released-form.jade` and several
   traveler views for an unrelated purpose (see Decision 9 in `research.md`).

No new persisted entity, no new npm dependency, no new build step.

## Technical Context

**Language/Version**: Node.js / Express 4.x (existing web app server) + static
browser JavaScript (ES module, matching `public/javascripts/form-builder.js`'s
existing `import` usage)

**Primary Dependencies**: `sanitize-html` and `cheerio` — both already in
`package.json` and already used for this exact purpose (`lib/req-utils.js`'s
`htmlSanitizeConfiguration`; `model/form.js`'s pre-save `cheerio.load(doc.html)`
walk). No new dependency is added.

**Storage**: N/A — the feature reads/checks the existing `Form.html` String
field (`model/form.js`); it introduces no new Mongoose schema, field, or
collection.

**Testing**: Mocha (`test/lib/`) for the new validator module and a route smoke
test on each new endpoint, per the constitution's "every new route MUST have at
least a smoke test" and "all new `lib/` functions MUST have corresponding
tests"; Playwright e2e spec following the project's `e2e/usN-*.spec.js`
convention for the three user stories.

**Target Platform**: Existing session-authenticated web app server (Jade views,
jQuery + Bootstrap, no build step), modern desktop browsers.

**Project Type**: Feature addition to an existing single-repo web application
(two Express instances already run side by side; this feature only touches the
session-authenticated web app instance, never `routes/api.js`).

**Performance Goals**: Validating a paste of a few dozen elements/paragraphs
(per spec SC-001) returns and renders within a few seconds; this is a
synchronous, in-memory parse of a small HTML string — no batching, queue, or
async job is needed.

**Constraints**: No bundler/build pipeline/frontend framework may be introduced
(Constitution V); the "safe" classification MUST be driven by the single
existing sanitize allowlist, not a second, hand-duplicated one (avoids drift
from what save-time sanitization already enforces); all three capabilities are
available only while the form is in draft status (`0`), matching the gating
already applied to `PUT /forms/:id/`; neither the paste check nor the live
preview may require the form to be saved first (FR-012, FR-015), so both MUST
check against the client's current, in-browser content rather than a database
read (Decisions 6 and 8 in `research.md`) — that comparison is advisory only,
since `model/form.js`'s `pre('save')` hook remains the authoritative guarantee
at save time; `public/javascripts/form-viewer.js` and `validation.js` MUST NOT
be modified for this feature, since both are shared with `released-form.jade`
and traveler-viewing pages that have nothing to do with the form builder
(Decision 9).

**Scale/Scope**: One new web app route (paste-validate), a second new web app
route (live-preview validate), one retired existing web app route and its view
(`GET /forms/:id/preview`, `form-viewer.jade`), one new shared `lib/` module,
one new shared client-side rendering module, targeted edits to
`form-builder.jade` and `form-builder.js`. No change to `routes/api.js`, any
public REST contract, or to `form-viewer.js`/`validation.js`.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle                             | Status | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Lifecycle State Machine            | PASS   | Paste-validate and the new live-preview-validate endpoint are both gated to `status('id', [0])`, the same draft-only gate already on `PUT /forms/:id/`; the side-by-side view they back only renders alongside the editing toolbar that already requires draft status. `GET /forms/:id/preview` is retired rather than carried forward with a new gate. No new state, no state mutation outside existing save routes.                                    |
| II. Permission-Layered Access Control | PASS   | Both new endpoints reuse `reqUtils.exist` + `reqUtils.canWriteMw` + `reqUtils.status`, the identical chain the existing save route uses. No inline permission checks are added.                                                                                                                                                                                                                                                                          |
| III. Two-Server Separation            | PASS   | Both new routes live in `routes/form.js` (web app only). `routes/api.js` is untouched.                                                                                                                                                                                                                                                                                                                                                                   |
| IV. Composable Model Features         | N/A    | No entity/schema mixin is involved (no review/share/history composition). The DRY spirit is honored by centralizing the "safe HTML" ground truth in the existing allowlist, the "structural shape" ground truth in one shared `lib/` module used by both new endpoints, and the "render + mark flagged elements" client logic in one shared client module used by both the paste modal and the live preview panel — instead of several divergent copies. |
| V. Minimal, Build-Free Frontend       | PASS   | All new client behavior is additional static jQuery code under `/public/javascripts/`, reusing the existing `#modal` Bootstrap pattern already used by "Import." No bundler, framework, or new client dependency.                                                                                                                                                                                                                                        |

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
├── form-content-validator.js   # NEW — shared validator used by both new endpoints below
├── req-utils.js                 # existing htmlSanitizeConfiguration/sanitizeText reused as-is

model/
└── form.js                      # existing pre-save duplicate-name/userkey walk — unchanged,
                                  # read as the ground truth the new validator stays consistent with

routes/
└── form.js                      # NEW: POST /forms/:id/paste-validate
                                  # NEW: POST /forms/:id/validate-current (US3 — validates the
                                  # posted current #output content, not a saved copy)
                                  # RETIRED: GET /forms/:id/preview (no longer reachable once the
                                  # #preview link is removed from form-builder.jade)

public/
├── builder/
│   └── input.js                 # existing control templates — read as the structural ground
│                                 # truth for "recognized traveler control shape"; unchanged
└── javascripts/
    ├── form-builder.js           # EXTENDED: paste modal, "Check unique names" button, the
    │                              # right-side live preview panel and its refresh triggers
    │                              # (Done, paste-insert, name-check, and save rejection)
    └── lib/
        └── finding-renderer.js   # NEW — shared client module: renders an HTML string into a
                                   # container and marks elements by `selectorHint`/`reason`;
                                   # used by both the paste modal (US1) and the live preview
                                   # panel (US3). `form-viewer.js` and `validation.js` are
                                   # untouched (shared with released-form/traveler views).

views/
└── form-builder.jade             # EXTENDED: "Preview" button and its `.btn-group` removed;
                                   # new "Paste HTML" and "Check unique names" buttons (status 0
                                   # only); `#output` wrapped in a two-column layout with a new
                                   # live-preview panel column, shown only when status is 0

test/lib/
└── form-content-validator-test.js  # NEW

e2e/
└── us1-paste-and-validate.spec.js  # NEW (naming follows existing usN-*.spec.js convention)
```

**Structure Decision**: This is a feature addition inside the existing single
Express application (no separate frontend/backend split, no new service). It
follows the repository's existing layout exactly — Mongoose models in `model/`,
route handlers in `routes/`, shared server logic in `lib/`, Jade views in
`views/`, static jQuery in `public/javascripts/`, Mocha specs in `test/lib/`,
Playwright specs in `e2e/` — adding two new routes and one new shared `lib/`
module, retiring one route/view that becomes unreachable, and otherwise confined
to `form-builder.jade`/ `form-builder.js` plus one new shared client module, so
that the files `released-form.jade` and traveler-viewing pages depend on
(`form-viewer.js`, `validation.js`) are never touched.

## Complexity Tracking

_No constitution violations — this section is intentionally empty._
