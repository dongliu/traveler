# Quickstart: Validating the Paste-HTML Feature End-to-End

This is a runnable validation guide, not a test suite — it proves the feature works the way the
spec describes. Full assertions belong in Mocha (`test/lib/`) and Playwright (`e2e/`) specs
written during implementation; see the naming hooks below for where those live.

## Prerequisites

- Config present at `../etc/traveler-config/` (or `TRAVELER_CONFIG_REL_PATH`), including the
  required `email.json`.
- `node app.js` (or `npx nodemon` for auto-restart) running the web app and API servers.
- A logged-in session with permission to create/edit a draft form (any account with the default
  `user` role already can, per `lib/permission.js`).
- For the e2e run specifically: the docker stack + `E2E_*` settings `npm run e2e` already
  requires per `CLAUDE.md`.

## Scenario 1 — Paste-time validation (US1 / FR-001–FR-005, FR-015, FR-016)

1. Open the form builder for a draft (`status: 0`) form. Do not save after this step — everything
   through step 6 below must work against the builder's current, unsaved state.
2. Trigger the new "Paste HTML" action and paste a segment containing:
   - one element shaped like an existing recognized control (e.g., copy an existing
     `.control-group.output-control-group` text field block from another part of the same form),
   - one `<script>alert(1)</script>` block,
   - one bare `<input type="text">` with no surrounding structure.
3. **Expect**: a live rendered preview of the segment appears in the modal (not just a text
   list), with three findings — `usable` for the first, `flagged`/`unsafe-content-removed` for
   the second, and `flagged`/`unrecognized-structure` for the third — each shown with a
   plain-language reason next to the matching element in that rendering (contract:
   `contracts/paste-validate-endpoint.md`'s "Modal preview/DOM contract"). None of this required
   saving the form.
4. Cancel. **Expect**: `#output` is unchanged; nothing was added.
5. Before pasting again, add one more field via the toolbar (status `0` only) and do **not**
   save. Then paste a segment reusing that new field's name. **Expect**: it is flagged
   `duplicate-name`, proving the check used the builder's current, unsaved content as context —
   not the form's last-saved copy (`research.md` Decision 6).
6. Cancel that paste, then repeat step 2's segment and accept instead. **Expect**: the sanitized
   version (script removed) is appended to `#output`; the unrecognized bare `<input>` is still
   present as pasted (flagging is diagnostic, not auto-fixing, per the spec's Assumptions) but
   visibly marked.
7. Save the form. **Expect**: save succeeds (no 400 from `model/form.js`'s pre-save hook) because
   nothing duplicated an existing name/userkey.

Automate as `test/lib/form-content-validator-test.js` (unit-level: feed the three snippets
directly to `lib/form-content-validator.js` and assert the three classifications) plus a route
smoke test on `POST /forms/:id/paste-validate` (including the unsaved-duplicate case from step 5).

## Scenario 2 — Unique-name check (US2 / FR-006–FR-009)

1. In the same draft form, after accepting the paste from Scenario 1 (which left one unnamed
   bare `<input>`), trigger "Check unique names."
2. **Expect**: a report that one element was missing a name; that element now has a generated
   name; no existing names changed.
3. Trigger the check again immediately. **Expect**: a report that nothing needed to change, and
   no DOM mutation occurs.
4. Separately, paste a radio-button group with no `name` at all on any of its inputs and accept
   it; trigger the check. **Expect**: all radio inputs in that group receive the *same* generated
   name (Decision 3 in `research.md`), not one name each.

Automate as part of `test/lib/form-content-validator-test.js` if the grouping/collision logic is
exposed as a pure function, plus an e2e assertion in the same spec as Scenario 1 or 3.

## Scenario 3 — Preview and Validate (US3 / FR-010–FR-012, FR-014)

1. With unsaved edits present, click "Preview and Validate." **Expect**: the existing
   "save first" modal appears (unchanged behavior) instead of navigating away.
2. Save, then click "Preview and Validate" again. **Expect**: navigation to the existing preview
   page, now carrying the `findings` computed over the saved `form.html`
   (`contracts/preview-and-validate-findings.md`).
3. Click "Show validation." **Expect**: the existing native-validity summary appears, now
   including a line for the still-unrecognized bare `<input>` from Scenario 1, with its element
   visibly marked in `#output` the same way an invalid required field already is.
4. Open "Preview and Validate" on a form with no outstanding findings. **Expect**: the summary
   shows no flagged entries.
5. Submit the form for review (advancing it out of draft status). **Expect**: the "Preview and
   Validate" button no longer appears on the form builder page, and navigating directly to
   `GET /forms/:id/preview` no longer succeeds — per FR-014, all three of this feature's
   capabilities, including this one, are draft-only. The form's rendered content is still visible
   inline on the form-builder page itself for anyone who can read it (e.g. a reviewer at status
   `0.5`), so this only removes the separate preview page/tab, not all visibility into the form.

Automate as `e2e/us1-paste-and-validate.spec.js` (or split across `us1`/`us2`/`us3` files
matching the spec's user-story numbering, consistent with the existing `e2e/us1-form-lifecycle.spec.js`
/ `e2e/us2-traveler-lifecycle.spec.js` convention), driving the real builder and preview pages
rather than calling the endpoint directly.

## Success criteria traceability

| Spec SC | Covered by |
|---|---|
| SC-001 (fast, pre-save feedback) | Scenario 1, step 3 |
| SC-002 (100% unsafe content removed) | Scenario 1, steps 3 and 6 |
| SC-003 (no missing/duplicate names after check) | Scenario 2 |
| SC-004 (flagged ⇒ genuinely broken) | Scenario 1 step 3 cross-checked against Scenario 1 step 7 (save succeeds) and Scenario 3 step 3 (same element still flagged post-save) |
| SC-005 (fewer review rejections from non-functional fields) | Not directly runnable here — tracked operationally after rollout, not a one-time quickstart check |
