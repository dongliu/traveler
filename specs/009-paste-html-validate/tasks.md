# Tasks: Paste HTML Content into Form Builder with Validation

**Input**: Design documents from `/specs/009-paste-html-validate/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md (all present)

**Tests**: Included. The feature spec itself doesn't mandate TDD, but the project constitution
(`.specify/memory/constitution.md`, Development Workflow) requires "every new route MUST have at
least a smoke test" and "all new `lib/` functions MUST have corresponding tests in `test/lib/`",
and `plan.md`'s Technical Context already commits to Mocha + Playwright coverage. Test tasks are
listed before the implementation task they cover within each user story, per the task ordering
rules; they MUST fail (or not yet apply) until the paired implementation task lands.

**Organization**: Tasks are grouped by user story (matching spec.md's P1/P2/P3 priorities) so each
story can be implemented, tested, and demoed independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Every task names its exact file path(s)

## Path Conventions

Existing single-repo Express application (no `src/`/`backend/`/`frontend/` split). Real paths
used below, per `plan.md`'s Project Structure: `lib/`, `routes/`, `model/`, `views/`,
`public/javascripts/`, `public/builder/`, `test/lib/`, `e2e/`.

---

## Phase 1: Setup

**Purpose**: Scaffold the new files this feature adds, with no logic yet, so later tasks only
ever add to files that already exist.

- [ ] T001 [P] Create `lib/form-content-validator.js` with a module header comment and an empty
      `module.exports = {};` — no logic yet.
- [ ] T002 [P] Create `test/lib/form-content-validator-test.js` with a top-level
      `describe('form-content-validator', function () { ... });` block and no test cases yet.
- [ ] T003 [P] Create `e2e/us1-paste-and-validate.spec.js` with a top-level
      `test.describe(...)` block and no test cases yet, following the existing
      `e2e/us1-form-lifecycle.spec.js` / `e2e/us2-traveler-lifecycle.spec.js` naming convention.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Build the one shared piece both User Story 1 and User Story 3 depend on — the
structural validator core and its fixed result shape — exactly once, per `research.md` Decisions
1–4, so neither story reimplements or diverges from it. User Story 2 has no dependency on this
phase and is not blocked by it.

**⚠️ CRITICAL**: T007–T013 (US1) and T018–T025 (US3) cannot start until this phase is complete.

- [ ] T004 In `lib/form-content-validator.js`, define the fixed `reasonCode` set and the
      `Finding` shape from `data-model.md`'s "Validation Finding" table verbatim: a finding has
      fields `id` (string), `classification` (`"usable"` | `"flagged"`), `reasonCode` (string or
      `null`), `reason` (string), `excerpt` (string), `selectorHint` (string or `null`); the fixed
      `reasonCode` values are exactly `unsafe-content-removed`, `unrecognized-structure`,
      `duplicate-name`, and `inconsistent-radio-group`.
- [ ] T005 In `lib/form-content-validator.js`, implement the shared structural "recognized
      traveler control shape" walk using `cheerio` (already a dependency — see `model/form.js`'s
      `require('cheerio')`): for each `input, textarea` found, check it sits inside the ancestor
      structure the compiled templates in `public/builder/input.js` produce
      (`.control-group.output-control-group` containing a `.control-label > span.model-label`
      and a `.controls` wrapper) — emit `unrecognized-structure` when it doesn't. Mirror
      `model/form.js`'s `pre('save')` hook (lines ~90–168) for duplicate detection: emit
      `duplicate-name` when a `name` or non-empty `data-userkey` repeats outside of a radio
      group, and `inconsistent-radio-group` when `type="radio"` inputs share a `name` but
      disagree on `data-userkey` — per Decision 3 in `research.md`, a radio group sharing one
      `name` with consistent `data-userkey` values is one unit, not several violations. Expose
      this as an internal function reused by both `validateFragment` (US1) and `validateFullForm`
      (US3). Depends on: T004.
- [ ] T006 [P] In `test/lib/form-content-validator-test.js`, add unit tests for the T005 walk:
      a well-formed control (matching the `input.js` template shape) is not flagged; a bare
      `<input type="text">` with no `.control-group`/`.controls` ancestry is flagged
      `unrecognized-structure`; two inputs sharing a non-radio `name` are flagged `duplicate-name`;
      a radio group sharing one `name` with consistent `data-userkey` values is not flagged; the
      same group with one inconsistent `data-userkey` is flagged `inconsistent-radio-group`.
      Depends on: T005.

**Checkpoint**: Shared validator core is ready. US1 and US3 implementation can now begin; US2 was
never blocked and can start any time after Phase 1.

---

## Phase 3: User Story 1 - Paste external HTML and see what will work before committing it (Priority: P1) 🎯 MVP

**Goal**: An author pastes an HTML segment into the draft form builder and sees, before anything
is added to the form, which parts will work as traveler content and which are flagged with a
plain-language reason — including unsafe content being removed — and can accept or cancel.

**Independent Test**: Paste a segment with one recognized-shape element, one `<script>` block,
and one bare unstructured `<input>`; confirm the three are classified `usable`,
`flagged`/`unsafe-content-removed`, and `flagged`/`unrecognized-structure` respectively, and that
cancelling leaves the form completely unchanged (per `quickstart.md` Scenario 1).

### Tests for User Story 1

- [ ] T007 [P] [US1] In `test/lib/form-content-validator-test.js`, add unit tests for a new
      `validateFragment(html, existingFormHtml)` function: a `<script>alert(1)</script>` segment
      produces a `flagged`/`unsafe-content-removed` finding and a `sanitizedHtml` with the script
      removed; a bare `<input type="text">` produces `flagged`/`unrecognized-structure`; an input
      whose `name` already appears in `existingFormHtml` produces `flagged`/`duplicate-name`
      (note: at this lib level `existingFormHtml` is just a string argument — the test does not
      care whether it represents saved or unsaved content, only that the function honors
      whatever it's given); a segment matching the recognized control shape produces a `usable`
      finding with `reasonCode: null`; an empty or whitespace-only segment is detected as having
      nothing to validate. These tests fail until T009 lands. Depends on: T006.
- [ ] T008 [P] [US1] Add a route-level smoke test (new file `test/lib/paste-validate-route-test.js`,
      matching the project's existing per-route Mocha smoke-test pattern) for
      `POST /forms/:id/paste-validate`: 200 with `findings`/`sanitizedHtml` on a valid draft-form
      request; 400 when `html` is missing or empty, or when `currentFormHtml` is present but not
      a string; 403 when the requester cannot write the form (not owner/no write access); request
      rejected when the form's `status` is not `0`; and — per FR-002/FR-015 — posting a `name`
      that only appears in the request's `currentFormHtml` (not in the form's saved `Form.html`)
      still produces a `duplicate-name` finding, proving the check uses the posted current
      content rather than reading the database. These tests fail until T010 lands. No dependency
      on T007 — different file, can be drafted in parallel with it.

### Implementation for User Story 1

- [ ] T009 [US1] In `lib/form-content-validator.js`, implement
      `validateFragment(html, existingFormHtml)` per `contracts/paste-validate-endpoint.md` and
      `research.md` Decision 1: sanitize `html` by calling `lib/req-utils.js`'s existing
      `sanitizeText`/`htmlSanitizeConfiguration` (do not define a second allowlist), emit an
      `unsafe-content-removed` finding for each node/attribute the sanitizer stripped, then run
      the result through the T005 structural walk against `existingFormHtml`'s existing
      names/userkeys to additionally emit `unrecognized-structure`/`duplicate-name`/
      `inconsistent-radio-group` findings; return `{ findings, sanitizedHtml }`. Depends on: T005.
      Satisfies: T007.
- [ ] T010 [US1] In `routes/form.js`, add
      `app.post('/forms/:id/paste-validate', auth.ensureAuthenticated, reqUtils.exist('id', Form), reqUtils.canWriteMw('id'), reqUtils.status('id', [0]), ...)`
      per `contracts/paste-validate-endpoint.md`: validate `req.body.html` is a non-empty string
      (400 otherwise) and `req.body.currentFormHtml` is a string when present (400 otherwise,
      default `''` when absent); call
      `formContentValidator.validateFragment(req.body.html, req.body.currentFormHtml || '')` —
      per `research.md` Decision 6, this is deliberately `req.body.currentFormHtml`, **not**
      `req[req.params.id].html` (the form's last-saved copy), so the duplicate check reflects
      whatever the author currently has on screen, including unsaved edits; and respond `200`
      with `{ findings, sanitizedHtml }`. `:id` is used only for the permission/status middleware
      above; this route does not read or write `Form.html` and must not call `saveWithHistory`.
      Depends on: T009. Satisfies: T008.
- [ ] T011 [US1] In `views/form-builder.jade`, add a `#paste-html` button next to the existing
      `#import` button inside the `if (status === 0)` toolbar block (around line 134), e.g.
      `button.btn.btn-primary#paste-html(data-toggle='tooltip', title='paste an HTML segment to check and insert') Paste HTML`.
- [ ] T012 [US1] In `public/javascripts/form-builder.js`, implement the paste-and-validate modal
      per `contracts/paste-validate-endpoint.md`'s "Modal preview/DOM contract" and `research.md`
      Decisions 6–7: `$('#paste-html').click` opens `#modal` (mirroring the existing
      `$('#import').click` handler around line 1477) with a `<textarea>` for the pasted segment,
      a preview pane (reusing the Import modal's existing `.form-preview`-pane markup pattern),
      and a "Validate" button; on "Validate", POST
      `{ html: <textarea value>, currentFormHtml: $('#output').html() }` to
      `/forms/:id/paste-validate` via `$.ajax` — capturing `#output`'s live content, not a saved
      copy, so the duplicate check reflects any unsaved edits (FR-002, FR-015) — then render the
      response's `sanitizedHtml` into the preview pane as real DOM (not just text) and, for each
      returned finding with a non-null `selectorHint`, mark the corresponding element in that
      rendering (reusing the existing `.invalid` class styling) and list its reason next to it;
      findings with a `null` `selectorHint` are shown as standalone messages (FR-016). Show an
      "Insert" button only once validation has returned, which appends the response's
      `sanitizedHtml` to `#output` (mirroring the existing `$('#modal button[value="confirm"]')`
      Import-accept handler) and closes the modal; a "Cancel" button closes the modal without any
      change to `#output`. None of this requires the form to be saved first. Depends on: T010,
      T011.

### End-to-end for User Story 1

- [ ] T013 [P] [US1] In `e2e/us1-paste-and-validate.spec.js`, implement `quickstart.md` Scenario 1:
      open a draft form's builder, click "Paste HTML", paste the three-part mixed segment, assert
      the three classifications and reasons render alongside a live rendered preview (not just
      text) with the flagged elements visually marked, and that none of this required saving the
      form first; click "Cancel" and assert `#output` is unchanged; repeat and click "Insert",
      assert the sanitized content appears in `#output` with the script removed; separately, add
      an unsaved field via the toolbar, then paste a segment reusing that field's name, and assert
      it is flagged as a duplicate even though the form was never saved; finally save the form and
      assert the save succeeds (no error from `model/form.js`'s pre-save duplicate check).
      Depends on: T012.

**Checkpoint**: User Story 1 is fully functional and independently testable/demoable — this is
the MVP.

---

## Phase 4: User Story 2 - Check and fill in missing unique field names (Priority: P2)

**Goal**: An author triggers an explicit, whole-form check that finds every data-capturing
element missing a unique name and assigns one automatically, without ever touching an existing
name or creating a duplicate, and reports "nothing to change" when the form is already clean.

**Independent Test**: Accept a pasted plain `<input>` with no name into the form, trigger "Check
unique names", confirm it now has a generated name and no existing names changed; run the check
again and confirm it reports no changes (per `quickstart.md` Scenario 2).

### Implementation for User Story 2

- [ ] T014 [US2] In `views/form-builder.jade`, add a `#check-names` button inside the
      `if (status === 0)` toolbar block, e.g.
      `button.btn#check-names(data-toggle='tooltip', title='find and name any input missing a unique name') Check unique names`.
- [ ] T015 [US2] In `public/javascripts/form-builder.js`, implement
      `checkUniqueNames($out)`: scan `input, textarea` under `$out` for a missing/empty `name`;
      group `type="radio"` inputs that already share a non-empty `name` as one unit, and treat an
      entirely unnamed set of radio inputs belonging to the same radio group container as one unit
      needing exactly one generated name (per `research.md` Decision 3) rather than one per radio
      button; for each name that must be generated, call `UID.generateShort()` and, before
      assigning it, check it against every `name` already present anywhere in `$out`, regenerating
      on collision (per `research.md` Decision 4) — this must never duplicate an existing name and
      must never modify an element that already has one; return a count of elements that were
      given a new name.
- [ ] T016 [US2] In `public/javascripts/form-builder.js`, wire
      `$('#check-names').click` to call `checkUniqueNames($('#output'))` and show the result using
      the existing `#message` alert pattern already used for save confirmations (e.g. "Assigned a
      name to N field(s) that were missing one." or "No fields were missing a unique name.").
      Depends on: T015.

### End-to-end for User Story 2

- [ ] T017 [P] [US2] In `e2e/us2-check-unique-names.spec.js` (new file, following the existing
      `usN-*.spec.js` convention), implement `quickstart.md` Scenario 2: paste-and-accept an
      unnamed input, click "Check unique names", assert it now has a name and the report shows one
      field fixed; click again and assert the report shows nothing to change; separately paste and
      accept an entirely unnamed radio group, run the check, and assert every radio input in the
      group received the same generated name. Depends on: T016.

**Checkpoint**: User Stories 1 and 2 are both independently functional.

---

## Phase 5: User Story 3 - Preview and Validate the form as it will appear to a traveler (Priority: P3)

**Goal**: The "Preview" action becomes "Preview and Validate"; the existing preview page shows
the form as a traveler would see it and visibly calls out, within its existing validation panel,
any sections that are not expected to work correctly — using the same findings concept as US1,
computed over the full saved form.

**Independent Test**: Open "Preview and Validate" on a form containing one known-flagged element
and confirm it is called out in the validation summary; open it on a form with no issues and
confirm the summary shows nothing flagged (per `quickstart.md` Scenario 3).

### Tests for User Story 3

- [ ] T018 [P] [US3] In `test/lib/form-content-validator-test.js`, add unit tests for a new
      `validateFullForm(html)` function: a clean, well-formed saved form produces no `flagged`
      findings; a saved form containing a leftover `unrecognized-structure` or `duplicate-name`
      element produces the matching flagged finding. These tests fail until T019 lands. Depends
      on: T006.

### Implementation for User Story 3

- [ ] T019 [US3] In `lib/form-content-validator.js`, implement `validateFullForm(html)` per
      `contracts/preview-and-validate-findings.md` and `research.md` Decision 2: run the T005
      structural walk directly over the already-saved `html` (no sanitize-strip pass, since
      `Form.html` has already been through save-time sanitization) and return `{ findings }`.
      Depends on: T005. Satisfies: T018.
- [ ] T020 [US3] In `routes/form.js`, extend the existing
      `GET /forms/:id/preview` handler (around line 567) to compute
      `findings: formContentValidator.validateFullForm(form.html).findings` and pass it into the
      `routesUtilities.getRenderObject(...)` call alongside the existing `id`, `title`, `html`
      fields. The route's existing `reqUtils.canReadMw('id')` gate is kept, and
      `reqUtils.status('id', [0])` is added to the middleware chain per FR-014 and
      `contracts/preview-and-validate-findings.md` — like the other two capabilities, Preview and
      Validate is now reachable only while the form is in draft status; this intentionally changes
      existing behavior, since the route previously served any `Form.status`. Depends on: T019.
- [ ] T021 [US3] In `views/form-viewer.jade`, serialize `findings` into the page next to the
      existing inlined `title` (around line 14):
      `var findings = !{JSON.stringify(findings)};`.
- [ ] T022 [US3] In `public/javascripts/validation.js`, extend `validationMessage(form)` to also
      append one line per `flagged` finding from the page's `findings` (reusing the existing
      colored-`<p>`/`<span class="validation">` presentation already used for native-validity
      results), without changing its existing native-validity output for each control. Depends
      on: T021.
- [ ] T023 [US3] In `public/javascripts/form-viewer.js`, extend the `#show-validation` handler to
      pass the page's `findings` into the extended `validationMessage()` from T022 and to add the
      existing `.invalid` visual treatment (already used by `markValidity()` in `validation.js`)
      to each flagged element in `#output`; extend `#hide-validation` to remove those marks along
      with its existing behavior. Depends on: T022.
- [ ] T024 [US3] In `views/form-builder.jade`, move the existing `#preview` button's `.btn-group`
      (currently an unconditional block at line 130-131, rendered regardless of `status`) inside
      the `if (status === 0)` block that already holds "Import"/"Save as"/"Generate numbering"
      (starting line 132), per FR-014 and `contracts/preview-and-validate-findings.md`'s "Toolbar
      label change and draft-only gating" section, and change its label from `Preview` to
      `Preview and Validate`. Keep its `id`, `href='preview'`, `target`, and the existing "the
      form needs be saved first" tooltip/guard in `public/javascripts/form-builder.js`'s
      `$('#preview').click` handler unchanged. Note for the record: a reviewer at status `0.5`
      still sees the form's rendered content inline on this same page via the unconditional
      `!= html` block (line ~88), so this removes only the separate full-page preview view for a
      non-draft form, not all visibility into its content.

### End-to-end for User Story 3

- [ ] T025 [P] [US3] In `e2e/us3-preview-and-validate.spec.js` (new file, following the existing
      `usN-*.spec.js` convention), implement `quickstart.md` Scenario 3: confirm the unsaved-
      changes "save first" guard still appears unchanged; save a form containing a known-flagged
      element, open "Preview and Validate", click "Show validation", and assert the flagged
      element appears in the summary and is visually marked; repeat on a form with no issues and
      assert the summary shows nothing flagged; additionally, per FR-014, advance a form past
      draft status (e.g. submit for review) and assert the "Preview and Validate" button is no
      longer shown and `GET /forms/:id/preview` no longer succeeds for it, while the form's
      content is still visible inline on the form-builder page itself. Depends on: T020, T021,
      T022, T023, T024.

**Checkpoint**: All three user stories are independently functional — the feature is complete.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Final repo-wide checks across everything added above.

- [ ] T026 [P] Run `npx eslint .` and `npx prettier --write .` (per `CLAUDE.md`'s Commands) over
      every file touched by T001–T025 and fix any findings.
- [ ] T027 [P] Run `npx mocha test/lib/` and confirm `form-content-validator-test.js` and
      `paste-validate-route-test.js` pass alongside the full existing suite.
- [ ] T028 Run `npm run e2e -- e2e/us1-paste-and-validate.spec.js e2e/us2-check-unique-names.spec.js e2e/us3-preview-and-validate.spec.js`
      against the docker stack with `E2E_*` settings configured, per `CLAUDE.md`.
- [ ] T029 Manually walk through `specs/009-paste-html-validate/quickstart.md` end-to-end once and
      confirm its Success Criteria traceability table (SC-001 through SC-004); SC-005 is noted
      there as tracked operationally after rollout, not as a one-time check here.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately.
- **Foundational (Phase 2)**: Depends on Phase 1. BLOCKS User Story 1 (Phase 3) and User Story 3
  (Phase 5). Does **not** block User Story 2 (Phase 4), which has no dependency on it.
- **User Story 1 (Phase 3)**: Depends on Phase 2. Independently testable and shippable as the MVP.
- **User Story 2 (Phase 4)**: Depends only on Phase 1. Can proceed in parallel with Phase 2/3.
- **User Story 3 (Phase 5)**: Depends on Phase 2. Reuses (but does not require completion of)
  User Story 1's work — it extends the same shared `lib/form-content-validator.js` module, so it
  can start as soon as Phase 2 is done, independently of Phase 3's status.
- **Polish (Phase 6)**: Depends on whichever of Phases 3–5 were completed.

### Within Each User Story

- US1: T007, T008 (tests) before T009, T010 (implementation) they each pair with; T011 → T012
  (view button before the script that binds to it); T013 (e2e) last.
- US2: T014 → T015 → T016 (button, then logic, then wiring); T017 (e2e) last.
- US3: T018 (test) before T019 (implementation); then T020 → T021 → T022 → T023 → T024 in file
  dependency order (route → view data → message builder → event handlers → label); T025 (e2e)
  last.

### Parallel Opportunities

- T001, T002, T003 (Setup) — different files, run together.
- T006 (Foundational test) can be written in parallel with starting T007/T008 drafts, though both
  ultimately depend on T005 being complete.
- Once Phase 2 is done: Phase 3 (US1) and Phase 5 (US3) touch different route handlers and
  different view/script files aside from the shared `lib/form-content-validator.js` (which Phase
  2 already finished) and `views/form-builder.jade` (US1 adds a button at one spot, US3 edits a
  different existing button's label) — they can be staffed in parallel.
- Phase 4 (US2) touches only `views/form-builder.jade` (a different button) and
  `public/javascripts/form-builder.js` (new functions, not the Import/Done code paths it extends
  conceptually but does not share a file-edit point with T012) — it can be staffed in parallel
  with Phases 2, 3, and 5 from the start.
- T013, T017, T025 (the three e2e specs) are independent files and can be written in parallel
  once their respective story's implementation tasks land.
- T026, T027 (Polish) are independent commands and can run in parallel; T028 and T029 should run
  after T026/T027 are clean.

---

## Parallel Example: User Story 1

```bash
# After Phase 2 (Foundational) is complete:
Task: "Unit tests for validateFragment in test/lib/form-content-validator-test.js"       # T007
Task: "Route smoke test for POST /forms/:id/paste-validate in test/lib/paste-validate-route-test.js"  # T008
# (both can be drafted in parallel; both fail until T009/T010 land respectively)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 (Setup) and Phase 2 (Foundational).
2. Complete Phase 3 (User Story 1: T007–T013).
3. **STOP and VALIDATE**: run `quickstart.md` Scenario 1 end-to-end.
4. Ship — authors can already paste-and-validate before inserting, the single biggest ask in the
   feature description.

### Incremental Delivery

1. Setup + Foundational → shared validator core ready.
2. Add User Story 1 → validate independently → ship (MVP).
3. Add User Story 2 (can have been built in parallel all along) → validate independently → ship.
4. Add User Story 3 → validate independently → ship.
5. Polish (Phase 6) once all three are in.

### Parallel Team Strategy

With more than one implementer:

- Developer A: Phase 1 + Phase 2 (Foundational), then Phase 3 (US1).
- Developer B: Phase 4 (US2) starting right after Phase 1 — no need to wait on Foundational.
- Developer C: Phase 5 (US3) starting right after Phase 2 completes, in parallel with Developer A.
