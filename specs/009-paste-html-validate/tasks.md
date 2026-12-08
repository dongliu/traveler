# Tasks: Paste HTML Content into Form Builder with Validation

**Input**: Design documents from `/specs/009-paste-html-validate/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/,
quickstart.md (all present)

**Tests**: Included. The feature spec itself doesn't mandate TDD, but the
project constitution (`.specify/memory/constitution.md`, Development Workflow)
requires "every new route MUST have at least a smoke test" and "all new `lib/`
functions MUST have corresponding tests in `test/lib/`", and `plan.md`'s
Technical Context already commits to Mocha + Playwright coverage. Test tasks are
listed before the implementation task they cover within each user story, per the
task ordering rules; they MUST fail (or not yet apply) until the paired
implementation task lands.

**Organization**: Tasks are grouped by user story (matching spec.md's P1/P2/P3
priorities) so each story can be implemented, tested, and demoed independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete
  task)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Every task names its exact file path(s)

## Path Conventions

Existing single-repo Express application (no `src/`/`backend/`/`frontend/`
split). Real paths used below, per `plan.md`'s Project Structure: `lib/`,
`routes/`, `model/`, `views/`, `public/javascripts/`, `public/javascripts/lib/`,
`public/builder/`, `test/lib/`, `e2e/`.

---

## Phase 1: Setup

**Purpose**: Scaffold the new files this feature adds, with no logic yet, so
later tasks only ever add to files that already exist.

- [x] T001 [P] Create `lib/form-content-validator.js` with a module header
      comment and an empty `module.exports = {};` — no logic yet.
- [x] T002 [P] Create `test/lib/form-content-validator-test.js` with a top-level
      `describe('form-content-validator', function () { ... });` block and no
      test cases yet.
- [x] T003 [P] Create `public/javascripts/lib/finding-renderer.js` with a module
      header comment and an empty `export function renderWithFindings() {}` — no
      logic yet. This is a new, standalone client module (not an extension of
      `form-viewer.js` or `validation.js` — see Decision 9 in `research.md`).
- [x] T004 [P] Create `e2e/us1-paste-and-validate.spec.js` with a top-level
      `test.describe(...)` block and no test cases yet, following the existing
      `e2e/us1-form-lifecycle.spec.js` / `e2e/us2-traveler-lifecycle.spec.js`
      naming convention.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Build the two shared pieces every later story builds on exactly
once, per `research.md` Decisions 1–4 and 8–9, so no story reimplements or
diverges from them: the server-side structural validator core, and the
client-side render-and-mark module. User Story 2 has no dependency on either and
is not blocked by this phase.

**⚠️ CRITICAL**: T009–T015 (US1) and T020–T028 (US3) cannot start until this
phase is complete.

- [x] T005 In `lib/form-content-validator.js`, define the fixed `reasonCode` set
      and the `Finding` shape from `data-model.md`'s "Validation Finding" table
      verbatim: a finding has fields `id` (string), `classification` (`"usable"`
      | `"flagged"`), `reasonCode` (string or `null`), `reason` (string),
      `excerpt` (string), `selectorHint` (string or `null`); the fixed
      `reasonCode` values are exactly `unsafe-content-removed`,
      `unrecognized-structure`, `duplicate-name`, and
      `inconsistent-radio-group`.
- [x] T006 In `lib/form-content-validator.js`, implement the shared structural
      "recognized traveler control shape" walk using `cheerio` (already a
      dependency — see `model/form.js`'s `require('cheerio')`): for each
      `input, textarea` found, check it sits inside the ancestor structure the
      compiled templates in `public/builder/input.js` produce
      (`.control-group.output-control-group` containing a
      `.control-label > span.model-label` and a `.controls` wrapper) — emit
      `unrecognized-structure` when it doesn't. Mirror `model/form.js`'s
      `pre('save')` hook (lines ~90–168) for duplicate detection: emit
      `duplicate-name` when a `name` or non-empty `data-userkey` repeats outside
      of a radio group, and `inconsistent-radio-group` when `type="radio"`
      inputs confirmed to be in the _same_ radio group (by DOM containment —
      same `.radios`/`.control-group.radio-group`, or the same `<td>`/`<th>` for
      a table-cell radio group) share a `name` but disagree on `data-userkey` —
      per Decision 3 in `research.md` (including its addendum), a radio group
      sharing one `name` with consistent `data-userkey` values is one unit, not
      several violations, but two _separate_ radio groups sharing a name is
      `duplicate-name` regardless of userkey agreement, since containment alone
      — not type-and-userkey matching — is what proves they're the same group.
      Expose this as an internal function reused by both `validateFragment`
      (US1) and `validateFullForm` (US3). Depends on: T005.
- [x] T007 [P] In `test/lib/form-content-validator-test.js`, add unit tests for
      the T006 walk: a well-formed control (matching the `input.js` template
      shape) is not flagged; a bare `<input type="text">` with no
      `.control-group`/`.controls` ancestry is flagged `unrecognized-structure`;
      two inputs sharing a non-radio `name` are flagged `duplicate-name`; a
      radio group sharing one `name` with consistent `data-userkey` values is
      not flagged; the same group with one inconsistent `data-userkey` is
      flagged `inconsistent-radio-group`. Depends on: T006.
- [x] T008 In `public/javascripts/lib/finding-renderer.js`, implement
      `renderWithFindings($container, html, findings)` per
      `contracts/preview-and-validate-findings.md`'s "Shared rendering module"
      section: render `html` into `$container` as real DOM with
      `input`/`textarea` elements enabled (not disabled, so the author can test
      them exactly as a traveler would); for each finding with a non-null
      `selectorHint`, locate the element at that position among `$container`'s
      matching elements and, mirroring `form-builder.js`'s existing
      `userkey_error()` convention (read for reference only, not imported, per
      Decision 9), append `<div class="validation text-error">{reason}</div>`
      inside its `.controls` wrapper and add Bootstrap's `error` class to the
      `.control-group` — or, for an element with no such wrapper (a bare,
      unstructured control), add class `invalid` and append the message right
      after it instead — so the issue is visible directly below the input, not
      only via a hover tooltip; findings with a `null` `selectorHint` are left
      for the caller to render as standalone messages rather than attached to
      any element. This function has no server dependency and is used
      identically by both the paste modal (US1) and the live preview panel
      (US3).

**Checkpoint**: Both shared modules are ready. US1 and US3 implementation can
now begin; US2 was never blocked and can start any time after Phase 1.

---

## Phase 3: User Story 1 - Paste external HTML and see what will work before committing it (Priority: P1) 🎯 MVP

**Goal**: An author pastes an HTML segment into the draft form builder and sees,
before anything is added to the form, which parts will work as traveler content
and which are flagged with a plain-language reason and a live rendering —
including unsafe content being removed — checked against the builder's current,
possibly-unsaved content, and can accept or cancel.

**Independent Test**: Paste a segment with one recognized-shape element, one
`<script>` block, and one bare unstructured `<input>`; confirm the three are
classified `usable`, `flagged`/`unsafe-content-removed`, and
`flagged`/`unrecognized-structure` respectively, that a live rendering (not just
text) shows this, that none of it required saving the form, and that cancelling
leaves the form completely unchanged (per `quickstart.md` Scenario 1).

### Tests for User Story 1

- [x] T009 [P][us1] In `test/lib/form-content-validator-test.js`, add unit tests
      for a new `validateFragment(html, existingFormHtml)` function: a
      `<script>alert(1)</script>` segment produces a
      `flagged`/`unsafe-content-removed` finding and a `sanitizedHtml` with the
      script removed; a bare `<input type="text">` produces
      `flagged`/`unrecognized-structure`; an input whose `name` already appears
      in `existingFormHtml` produces `flagged`/`duplicate-name` (note: at this
      lib level `existingFormHtml` is just a string argument — the test does not
      care whether it represents saved or unsaved content, only that the
      function honors whatever it's given); a segment matching the recognized
      control shape produces a `usable` finding with `reasonCode: null`; an
      empty or whitespace-only segment is detected as having nothing to
      validate. These tests fail until T011 lands. Depends on: T007.
- [x] T010 [P][us1] Add a route-level smoke test (new file
      `test/lib/paste-validate-route-test.js`, matching the project's existing
      per-route Mocha smoke-test pattern) for `POST /forms/:id/paste-validate`:
      200 with `findings`/`sanitizedHtml` on a valid draft-form request; 400
      when `html` is missing or empty, or when `currentFormHtml` is present but
      not a string; 403 when the requester cannot write the form (not owner/no
      write access); request rejected when the form's `status` is not `0`; and —
      per FR-002/FR-015 — posting a `name` that only appears in the request's
      `currentFormHtml` (not in the form's saved `Form.html`) still produces a
      `duplicate-name` finding, proving the check uses the posted current
      content rather than reading the database. These tests fail until T012
      lands. No dependency on T009 — different file, can be drafted in parallel
      with it.

### Implementation for User Story 1

- [x] T011 [US1] In `lib/form-content-validator.js`, implement
      `validateFragment(html, existingFormHtml)` per
      `contracts/paste-validate-endpoint.md` and `research.md` Decision 1:
      sanitize `html` by calling `lib/req-utils.js`'s existing
      `sanitizeText`/`htmlSanitizeConfiguration` (do not define a second
      allowlist), emit an `unsafe-content-removed` finding for each
      node/attribute the sanitizer stripped, then run the result through the
      T006 structural walk against `existingFormHtml`'s existing names/userkeys
      to additionally emit `unrecognized-structure`/`duplicate-name`/
      `inconsistent-radio-group` findings; return `{ findings, sanitizedHtml }`.
      Depends on: T006. Satisfies: T009.
- [x] T012 [US1] In `routes/form.js`, add
      `app.post('/forms/:id/paste-validate', auth.ensureAuthenticated, reqUtils.exist('id', Form), reqUtils.canWriteMw('id'), reqUtils.status('id', [0]), ...)`
      per `contracts/paste-validate-endpoint.md`: validate `req.body.html` is a
      non-empty string (400 otherwise) and `req.body.currentFormHtml` is a
      string when present (400 otherwise, default `''` when absent); call
      `formContentValidator.validateFragment(req.body.html, req.body.currentFormHtml || '')`
      — per `research.md` Decision 6, this is deliberately
      `req.body.currentFormHtml`, **not** `req[req.params.id].html` (the form's
      last-saved copy), so the duplicate check reflects whatever the author
      currently has on screen, including unsaved edits; and respond `200` with
      `{ findings, sanitizedHtml }`. `:id` is used only for the
      permission/status middleware above; this route does not read or write
      `Form.html` and must not call `saveWithHistory`. Depends on: T011.
      Satisfies: T010.
- [x] T013 [US1] In `views/form-builder.jade`, add a `#paste-html` button next
      to the existing `#import` button inside the `if (status === 0)` toolbar
      block, e.g.
      `button.btn.btn-primary#paste-html(data-toggle='tooltip', title='paste an HTML segment to check and insert') Paste HTML`.
- [x] T014 [US1] In `public/javascripts/form-builder.js`, implement the
      paste-and-validate modal per `contracts/paste-validate-endpoint.md`'s
      "Modal preview/DOM contract" and `research.md` Decisions 6–7:
      `$('#paste-html').click` opens `#modal` (mirroring the existing
      `$('#import').click` handler) with a `<textarea>` for the pasted segment,
      a preview pane (reusing the Import modal's existing `.form-preview`-pane
      markup pattern), and a "Validate" button; on "Validate", POST
      `{ html: <textarea value>, currentFormHtml: $('#output').html() }` to
      `/forms/:id/paste-validate` via `$.ajax` — capturing `#output`'s live
      content, not a saved copy, so the duplicate check reflects any unsaved
      edits (FR-002, FR-015) — then call
      `renderWithFindings($pane, sanitizedHtml, findings)` from
      `public/javascripts/lib/finding-renderer.js` (T008) to render the preview
      and mark flagged elements, and list any `null`-`selectorHint` findings as
      standalone messages (FR-016). Show an "Insert" button only once validation
      has returned, which appends the response's `sanitizedHtml` to `#output`
      (mirroring the existing `$('#modal button[value="confirm"]')`
      Import-accept handler) and closes the modal; a "Cancel" button closes the
      modal without any change to `#output`. None of this requires the form to
      be saved first. Depends on: T008, T012, T013.

### End-to-end for User Story 1

- [x] T015 [P][us1] In `e2e/us1-paste-and-validate.spec.js`, implement
      `quickstart.md` Scenario 1: open a draft form's builder, click "Paste
      HTML", paste the three-part mixed segment, assert the three
      classifications and reasons render alongside a live rendered preview (not
      just text) with the flagged elements visually marked, and that none of
      this required saving the form first; click "Cancel" and assert `#output`
      is unchanged; repeat and click "Insert", assert the sanitized content
      appears in `#output` with the script removed; separately, add an unsaved
      field via the toolbar, then paste a segment reusing that field's name, and
      assert it is flagged as a duplicate even though the form was never saved;
      finally save the form and assert the save succeeds (no error from
      `model/form.js`'s pre-save duplicate check). Depends on: T014.

**Checkpoint**: User Story 1 is fully functional and independently
testable/demoable — this is the MVP.

---

## Phase 4: User Story 2 - Fix missing and pasted-in-duplicate unique field names (Priority: P2)

**Goal**: An author triggers an explicit "Fix unique names" action that finds
every data-capturing element missing a unique name and assigns one
automatically, force-regenerates every name within whatever was most recently
pasted (since a pasted name can duplicate one already in the form even when it
isn't technically "missing"), never touches an existing name anywhere else,
never creates a duplicate, and reports "nothing to fix" when there's nothing to
do.

**Independent Test**: Accept a pasted plain `<input>` with no name into the
form, trigger "Fix unique names", confirm it now has a generated name and no
existing names changed; run it again and confirm it reports nothing to fix.
Separately, paste a field whose name duplicates an existing field's, accept it
anyway, and confirm "Fix unique names" regenerates the pasted field's name while
leaving the original untouched (per `quickstart.md` Scenario 2).

### Implementation for User Story 2

- [x] T016 [US2] In `views/form-builder.jade`, add a `#fix-unique-names` button
      inside the `if (status === 0 && canEdit)` toolbar block, e.g.
      `button.btn#fix-unique-names(data-toggle='tooltip', title='name any input missing a unique name, and regenerate names in the section just pasted from HTML') Fix unique names`.
- [x] T017 [US2] In `public/javascripts/form-builder.js`, implement
      `checkUniqueNames($out)`: scan `input, textarea` under `$out` for a
      missing/empty `name`; group `type="radio"` inputs that already share a
      non-empty `name` as one unit, and treat an entirely unnamed set of radio
      inputs belonging to the same radio group container as one unit needing
      exactly one generated name (per `research.md` Decision 3) rather than one
      per radio button; for each name that must be generated, call
      `UID.generateShort()` and, before assigning it, check it against every
      `name` already present anywhere in `$out`, regenerating on collision (per
      `research.md` Decision 4) — this must never duplicate an existing name and
      must never modify an element that already has one; return a count of
      elements that were given a new name. Also add a module-level
      `lastPastedNodes` (initially `null`) and, in the paste modal's "Insert"
      handler (T014), set it to the jQuery collection of the nodes just appended
      to `#output`. Implement `fixUniqueNames($out)` (FR-008a, `research.md`
      Decision 10): if `lastPastedNodes` is set and still attached to `#output`,
      clear (`removeAttr('name')`, never `data-userkey`) the `name` of every
      `input, textarea` within it, set `lastPastedNodes = null`, then call
      `checkUniqueNames($out)` so those cleared elements are reassigned fresh,
      collision-checked names alongside any other missing ones; return both the
      count regenerated from the pasted section and the total assigned by
      `checkUniqueNames`.
- [x] T018 [US2] In `public/javascripts/form-builder.js`, wire
      `$('#fix-unique-names').click` to call `fixUniqueNames($('#output'))` and
      show the result using the existing `#message` alert pattern already used
      for save confirmations (e.g. "regenerated N name(s) in the section just
      pasted from HTML; and assigned a name to M field(s) that were missing
      one." or "No fields needed a name fixed."). Depends on: T017.

### End-to-end for User Story 2

- [x] T019 [P][us2] In `e2e/us2-fix-unique-names.spec.js` (new file, following
      the existing `usN-*.spec.js` convention), implement `quickstart.md`
      Scenario 2: paste-and-accept an unnamed input, click "Fix unique names",
      assert it now has a name and the report shows one field fixed; click again
      and assert the report shows nothing to fix; paste and accept an entirely
      unnamed radio group, run the fix, and assert every radio input in the
      group received the same generated name; separately, with an existing named
      field already in the form, paste a field reusing that same name, accept it
      despite the paste-time duplicate-name warning, run "Fix unique names", and
      assert the pasted field's name was regenerated to something different
      while the original field's name is unchanged. Depends on: T018.

**Checkpoint**: User Stories 1 and 2 are both independently functional.

---

## Phase 5: User Story 3 - Live side-by-side preview and validation while editing (Priority: P3)

**Goal**: While editing a draft form, the builder shows the editing canvas on
the left and a live preview of the current content, rendered as a traveler would
see it, on the right — with flagged sections called out — computed from whatever
is currently in the browser, never from a database read. The panel refreshes on
meaningful edits and, above all, whenever a Save attempt is rejected, since a
rejected save was never persisted and there is otherwise no way to see what
caused it.

**Independent Test**: Edit a draft form so a Save attempt will be rejected
(e.g., give two fields the same name), click Save, and confirm the save is
rejected and the right-side panel refreshes to call out the offending field with
a reason, without navigating anywhere. Separately, confirm the panel shows a
clean rendering for a form with no outstanding issues, and that no such panel
appears once a form has left draft status (per `quickstart.md` Scenario 3).

### Tests for User Story 3

- [x] T020 [P][us3] In `test/lib/form-content-validator-test.js`, add unit tests
      for a new `validateFullForm(html)` function: a clean, well-formed saved
      form produces no `flagged` findings; a saved form containing a leftover
      `unrecognized-structure` or `duplicate-name` element produces the matching
      flagged finding. These tests fail until T022 lands. Depends on: T007.
- [x] T021 [P][us3] Add a route-level smoke test (new file
      `test/lib/validate-current-route-test.js`) for
      `POST /forms/:id/validate-current`: 200 with `findings` for a valid
      draft-form request; 400 when `currentFormHtml` is missing or empty; 403
      when the requester cannot write the form; request rejected when the form's
      `status` is not `0`. These tests fail until T023 lands. No dependency on
      T020 — different file, can be drafted in parallel with it.

### Implementation for User Story 3

- [x] T022 [US3] In `lib/form-content-validator.js`, implement
      `validateFullForm(html)` per `contracts/preview-and-validate-findings.md`
      and `research.md` Decision 2: run the T006 structural walk directly over
      the posted `html` (no sanitize-strip pass, since this is always either
      already-saved content or live builder content the author is actively
      editing, not an unmediated paste) and return `{ findings }`. Depends on:
      T006. Satisfies: T020.
- [x] T023 [US3] In `routes/form.js`, add
      `app.post('/forms/:id/validate-current', auth.ensureAuthenticated, reqUtils.exist('id', Form), reqUtils.canWriteMw('id'), reqUtils.status('id', [0]), ...)`
      per `contracts/preview-and-validate-findings.md`: validate
      `req.body.currentFormHtml` is a non-empty string (400 otherwise), call
      `formContentValidator.validateFullForm(req.body.currentFormHtml)`, and
      respond `200` with `{ findings }` (no `sanitizedHtml` — nothing is ever
      inserted here). `:id` is used only for the permission/status middleware;
      this route does not read or write `Form.html`. Depends on: T022.
      Satisfies: T021.
- [x] T024 [US3] In `routes/form.js`, remove the `GET /forms/:id/preview` route,
      and delete `views/form-viewer.jade`, per `research.md` Decision 8 and
      `contracts/preview-and-validate-findings.md`'s "What is retired" section —
      confirmed that nothing else renders `form-viewer.jade` or (once T025
      removes the toolbar link) links to this route. Do **not** touch
      `public/javascripts/form-viewer.js` or `public/javascripts/validation.js`
      — both remain in use by `views/released-form.jade` and several
      traveler-viewing views for an unrelated purpose (Decision 9).
- [x] T025 [US3] In `views/form-builder.jade`, remove the old, unconditional
      `#preview` button and its `.btn-group`, and — inside the existing
      `if (status === 0)` block only — wrap the existing `#output` well in a
      `.row-fluid` with two columns per
      `contracts/preview-and-validate-findings.md`'s "Layout change" section:
      `#output-column` (`.span12` by default — the full row) keeps `#output`
      exactly as today; `#live-preview-column` (`.span6`, starting with class
      `hide`) holds a well-like, titled panel (heading "Preview and Validate")
      with `#live-preview` (where the rendering goes) and
      `#live-preview-findings` (where flagged reasons are listed). Add a
      `#toggle-live-preview` button to the `.button-footer.container` toolbar,
      next to "Save" — not floating above the preview column — per
      FR-010/FR-018/FR-019. For any status other than `0`, the page keeps
      today's single-column `#output` block with no second column, no toggle,
      and no panel. Depends on: T024.
- [x] T026 [US3] In `public/javascripts/form-builder.js`, implement
      `refreshLivePreview(options)`: POST
      `{ currentFormHtml: $('#output').html() }` to
      `/forms/:id/validate-current` via `$.ajax`, then call
      `renderWithFindings($('#live-preview'), currentFormHtml, findings)` from
      `public/javascripts/lib/finding-renderer.js` (T008) and list any
      `null`-`selectorHint` findings' reasons in `#live-preview-findings`; when
      `options.reveal` is set, additionally call `showLivePreviewPanel()`.
      Implement `showLivePreviewPanel()` (`#output-column` from `span12` to
      `span6`, `#live-preview-column` removes `hide`, `#toggle-live-preview`
      label to "Hide preview and validation") and `hideLivePreviewPanel()` (the
      reverse), and wire `$('#toggle-live-preview').click(...)` between them per
      FR-019 — a hidden `<div>` in this Bootstrap 2 grid does not hand its width
      back to its sibling on its own, so `#output-column`'s width class must
      flip in lockstep with `#live-preview-column`'s visibility, not just the
      visibility alone. Call `refreshLivePreview()` (no reveal) from three
      existing points this feature already touches: the end of the `done_button`
      handler, the end of the paste "Insert" handler (T014), and the end of
      `fixUniqueNames`'s click handler (T018). Depends on: T023, T025, T008,
      T014, T018.
- [x] T027 [US3] Per FR-017/FR-018, in `public/javascripts/form-builder.js`,
      extend `sendRequest`'s existing `.fail()` handler (today just
      `$('form#output').fadeTo('slow', 1)` with no detail) to also call
      `refreshLivePreview({ reveal: true })` when a Save attempt is rejected —
      so the page turns side by side and the panel opens itself (even if the
      author had it hidden) and reflects exactly the content that was just
      rejected, calling out whatever caused it, without the author taking any
      extra action. Depends on: T026.

### End-to-end for User Story 3

- [x] T028 [P][us3] In `e2e/us3-live-preview.spec.js` (new file, following the
      existing `usN-*.spec.js` convention), implement `quickstart.md` Scenario
      3: assert `#output-column` is `span12` and `#live-preview-column` is
      hidden by default, and that the toggle button shows/hides the panel
      (flipping `#output-column` to `span6` and back, and flipping the button's
      label each time); give two fields the same name in a draft form with the
      panel hidden, click Save, assert the save is rejected and the page turns
      side by side on its own, calling out the duplicate with a reason, without
      navigating anywhere; with the panel shown, make a plain edit with no save
      attempt and assert the panel updates to match without closing; assert a
      form with no outstanding issues shows a clean panel; assert that a
      non-draft form shows the existing single-column, read-only rendering with
      no toggle button, no `#output-column`, and no panel at all. Depends on:
      T025, T026, T027.

**Checkpoint**: All three user stories are independently functional — the
feature is complete.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Final repo-wide checks across everything added above.

- [x] T029 [P] Run `npx eslint .` and `npx prettier --write .` (per
      `CLAUDE.md`'s Commands) over every file touched by T001–T028 and fix any
      findings. `prettier --write` ran clean on every touched file. `eslint`
      could not run in this environment: `.eslintrc` requires
      `eslint-config-airbnb-base`, which is not installed and not listed in
      `package.json` — a pre-existing gap unrelated to this feature (confirmed
      by the same failure on an untouched file, e.g. `lib/req-utils.js`).
      Flagging rather than silently skipping; run `npx eslint .` in an
      environment with that dependency installed before merging.
- [x] T030 [P] Run `npx mocha test/lib/` and confirm
      `form-content-validator-test.js`, `paste-validate-route-test.js`, and
      `validate-current-route-test.js` pass alongside the full existing suite.
      Ran as `npx mocha test/lib/*.js` minus `ldap-client-test.js`, which fails
      to even load in this environment
      (`Cannot find module '../../config/ad.json'` — the external config
      directory CLAUDE.md documents as living outside the repo isn't present
      here; a pre-existing environment gap, not a regression). All 354 tests
      across the rest of the suite pass, including all three new suites.
- [ ] T031 Run
      `npm run e2e -- e2e/us1-paste-and-validate.spec.js e2e/us2-fix-unique-names.spec.js e2e/us3-live-preview.spec.js`
      against the docker stack with `E2E_*` settings configured, per
      `CLAUDE.md`. Not run: this environment has no docker stack / `E2E_*`
      configuration available. The three spec files are written and
      syntax-checked; run this command in an environment with the e2e stack up
      before merging.
- [ ] T032 Manually walk through `specs/009-paste-html-validate/quickstart.md`
      end-to-end once and confirm its Success Criteria traceability table
      (SC-001 through SC-004, SC-006); SC-005 is noted there as tracked
      operationally after rollout, not as a one-time check here. Not done: this
      requires a running app + browser, which isn't available in this session;
      the Mocha coverage above exercises the same logic at the unit/route level,
      but a real end-to-end browser walkthrough is still needed before merging.
- [x] T033 Per FR-020, gate all three capabilities' UI to admin users: in
      `views/form-builder.jade`, add `&& isAdmin` to the two-column-layout
      condition and to the
      `#toggle-live-preview`/`#paste-html`/`#fix-unique-names` button block,
      leaving the other `status === 0 && canEdit` editing-toolbar block (Save,
      Import, Save as, etc.) unchanged. Verified by rendering the template
      through a node+jade harness across four states (admin+draft+canEdit,
      non-admin+draft+canEdit, admin+draft+non-writer, admin+non-draft) and
      confirming the three buttons/layout appear only in the first. No change to
      the two POST routes' authorization (research.md Decision 12). Updated
      header comments in `e2e/us1-paste-and-validate.spec.js`,
      `e2e/us2-fix-unique-names.spec.js`, and `e2e/us3-live-preview.spec.js`
      noting these specs rely on `primary` already holding the admin role in the
      e2e environment (confirmed by `e2e/global-setup.js`'s
      `checkPrimaryIsAdmin()`, which already asserts this for unrelated
      reasons). No new e2e test added for the non-admin case: this suite's
      established pattern for role/permission differences is API status-code
      assertions (`role-permission-separation.spec.js`), not opening a second,
      differently-authenticated browser context to diff rendered DOM, and
      inventing that pattern wasn't asked for.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately.
- **Foundational (Phase 2)**: Depends on Phase 1. BLOCKS User Story 1 (Phase 3)
  and User Story 3 (Phase 5). Does **not** block User Story 2 (Phase 4), which
  has no dependency on it.
- **User Story 1 (Phase 3)**: Depends on Phase 2. Independently testable and
  shippable as the MVP.
- **User Story 2 (Phase 4)**: Depends only on Phase 1. Can proceed in parallel
  with Phase 2/3.
- **User Story 3 (Phase 5)**: Depends on Phase 2 for T020–T024 (its own
  module/endpoint/retirement work, which can proceed independently of Phases
  3–4). T026 is the one exception: wiring the refresh trigger into the
  paste-insert handler and the unique-name-check handler means T026 genuinely
  depends on T014 (US1) and T018 (US2) already existing — unlike Phase 4, Phase
  5 is **not** fully independent of the other two stories for that specific
  task, which is expected for a capstone/integration story layered on top of the
  first two.
- **Polish (Phase 6)**: Depends on whichever of Phases 3–5 were completed.

### Within Each User Story

- US1: T009, T010 (tests) before T011, T012 (implementation) they each pair
  with; T013 → T014 (view button before the script that binds to it); T015 (e2e)
  last.
- US2: T016 → T017 → T018 (button, then logic, then wiring); T019 (e2e) last.
- US3: T020, T021 (tests) before T022, T023 (implementation) they each pair
  with; T024 → T025 (remove the old route/view before replacing the old layout);
  T025 → T026 → T027 (layout, then refresh logic, then the save-rejection hook);
  T028 (e2e) last.

### Parallel Opportunities

- T001–T004 (Setup) — different files, run together.
- T007 (Foundational test) can be written in parallel with starting T009/T010
  drafts, though both ultimately depend on T006 being complete.
- T008 (the shared client renderer) has no dependency on T005–T007 and can be
  built in parallel with them within Phase 2.
- Once Phase 2 is done: Phase 3 (US1) and Phase 5's T020–T024 touch different
  route handlers and different files aside from the shared
  `lib/form-content-validator.js` (already finished in Phase 2) — they can be
  staffed in parallel up until T026, which needs T014 (US1) done.
- Phase 4 (US2) can be staffed in parallel with Phases 2, 3, and 5 from the
  start, up until T026 needs T018 done.
- T015, T019, T028 (the three e2e specs) are independent files and can be
  written in parallel once their respective story's implementation tasks land.
- T029, T030 (Polish) are independent commands and can run in parallel; T031 and
  T032 should run after T029/T030 are clean.

---

## Parallel Example: User Story 1

```bash
# After Phase 2 (Foundational) is complete:
Task: "Unit tests for validateFragment in test/lib/form-content-validator-test.js"       # T009
Task: "Route smoke test for POST /forms/:id/paste-validate in test/lib/paste-validate-route-test.js"  # T010
# (both can be drafted in parallel; both fail until T011/T012 land respectively)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 (Setup) and Phase 2 (Foundational).
2. Complete Phase 3 (User Story 1: T009–T015).
3. **STOP and VALIDATE**: run `quickstart.md` Scenario 1 end-to-end.
4. Ship — authors can already paste-and-validate before inserting, the single
   biggest ask in the feature description.

### Incremental Delivery

1. Setup + Foundational → shared validator core and client renderer ready.
2. Add User Story 1 → validate independently → ship (MVP).
3. Add User Story 2 (can have been built in parallel all along) → validate
   independently → ship.
4. Add User Story 3 (its endpoint/layout/retirement work in parallel with 2–3;
   its refresh-wiring task, T026, only after both land) → validate independently
   → ship.
5. Polish (Phase 6) once all three are in.

### Parallel Team Strategy

With more than one implementer:

- Developer A: Phase 1 + Phase 2 (Foundational), then Phase 3 (US1).
- Developer B: Phase 4 (US2) starting right after Phase 1 — no need to wait on
  Foundational.
- Developer C: Phase 5's T020–T025 starting right after Phase 2 completes, in
  parallel with Developers A and B; T026–T028 wait until A and B finish
  T014/T018.
