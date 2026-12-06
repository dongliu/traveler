# Quickstart: Validating the Paste-HTML Feature End-to-End

This is a runnable validation guide, not a test suite — it proves the feature
works the way the spec describes. Full assertions belong in Mocha (`test/lib/`)
and Playwright (`e2e/`) specs written during implementation; see the naming
hooks below for where those live.

## Prerequisites

- Config present at `../etc/traveler-config/` (or `TRAVELER_CONFIG_REL_PATH`),
  including the required `email.json`.
- `node app.js` (or `npx nodemon` for auto-restart) running the web app and API
  servers.
- A logged-in session with permission to create/edit a draft form (any account
  with the default `user` role already can, per `lib/permission.js`) **and**
  holding the `admin` role (FR-020) — the "Paste HTML", "Fix unique names", and
  live-preview-toggle buttons, and the two-column layout they drive, are only
  shown to admin users; a non-admin writer sees the rest of the editing toolbar
  unaffected but none of these three.
- For the e2e run specifically: the docker stack + `E2E_*` settings
  `npm run e2e` already requires per `CLAUDE.md`.

## Scenario 1 — Paste-time validation (US1 / FR-001–FR-005, FR-015, FR-016)

1. Open the form builder for a draft (`status: 0`) form. Do not save after this
   step — everything through step 6 below must work against the builder's
   current, unsaved state.
2. Trigger the new "Paste HTML" action and paste a segment containing:
   - one element shaped like an existing recognized control (e.g., copy an
     existing `.control-group.output-control-group` text field block from
     another part of the same form),
   - one `<script>alert(1)</script>` block,
   - one bare `<input type="text">` with no surrounding structure.
3. **Expect**: a live rendered preview of the segment appears in the modal (not
   just a text list), with three findings — `usable` for the first,
   `flagged`/`unsafe-content-removed` for the second, and
   `flagged`/`unrecognized-structure` for the third — each shown with a
   plain-language reason next to the matching element in that rendering
   (contract: `contracts/paste-validate-endpoint.md`'s "Modal preview/DOM
   contract"). None of this required saving the form.
4. Cancel. **Expect**: `#output` is unchanged; nothing was added.
5. Before pasting again, add one more field via the toolbar (status `0` only)
   and do **not** save. Then paste a segment reusing that new field's name.
   **Expect**: it is flagged `duplicate-name`, proving the check used the
   builder's current, unsaved content as context — not the form's last-saved
   copy (`research.md` Decision 6).
6. Cancel that paste, then repeat step 2's segment and accept instead.
   **Expect**: the sanitized version (script removed) is appended to `#output`;
   the unrecognized bare `<input>` is still present as pasted (flagging is
   diagnostic, not auto-fixing, per the spec's Assumptions) but visibly marked.
7. Save the form. **Expect**: save succeeds (no 400 from `model/form.js`'s
   pre-save hook) because nothing duplicated an existing name/userkey.

Automate as `test/lib/form-content-validator-test.js` (unit-level: feed the
three snippets directly to `lib/form-content-validator.js` and assert the three
classifications) plus a route smoke test on `POST /forms/:id/paste-validate`
(including the unsaved-duplicate case from step 5).

## Scenario 2 — Fix unique names (US2 / FR-006–FR-009, FR-008a)

1. In the same draft form, after accepting the paste from Scenario 1 (which left
   one unnamed bare `<input>`), trigger "Fix unique names."
2. **Expect**: a report that one field was missing a name; that element now has
   a generated name; no existing names changed.
3. Trigger "Fix unique names" again immediately. **Expect**: a report that
   nothing needed fixing, and no DOM mutation occurs.
4. Separately, paste a radio-button group with no `name` at all on any of its
   inputs and accept it; trigger "Fix unique names." **Expect**: all radio
   inputs in that group receive the _same_ generated name (Decision 3 in
   `research.md`), not one name each.
5. With a field already in the form named, say, `taken`, paste a segment reusing
   that exact name (`contracts/paste-validate-endpoint.md` flags it
   `duplicate-name` at paste time) and accept it anyway. **Expect**: before
   running "Fix unique names," two fields share the name `taken`. Trigger "Fix
   unique names." **Expect**: the report mentions a name regenerated in the
   section just pasted from HTML; the pasted field now has a different, freshly
   generated name; the original field's name is still `taken`, unchanged
   (`research.md` Decision 10).
6. Paste a _second_ segment reusing an existing name, but do **not** run "Fix
   unique names" before pasting a third, unrelated segment. **Expect**: running
   "Fix unique names" now only regenerates names in the third (most recent)
   section — the second paste's duplicate is left as it was, since only the most
   recently pasted section is force-regenerated at any one time.

Automate as part of `test/lib/form-content-validator-test.js` for the
grouping/collision logic exposed as a pure function, plus
`e2e/us2-fix-unique-names.spec.js` for the end-to-end button behavior (steps 1-5
above; step 6 is covered by the spec's documented limitation, not a separate
assertion).

## Scenario 3 — Live side-by-side preview and validation (US3 / FR-010–FR-014, FR-017–FR-019)

1. Open the form builder for a draft (`status: 0`) form. **Expect**: the editing
   canvas (`#output`) has the full width of the page, and a "Show preview and
   validation" button (`#toggle-live-preview`), sitting with the rest of the
   editing toolbar at the bottom (next to "Save"), offers to show the preview.
   No navigation, no separate tab, and no second column yet.
2. Click the toggle button. **Expect**: the page becomes side by side — the
   editing canvas shrinks and a titled well (heading "Preview and Validate")
   appears beside it, showing a live preview
   (`#live-preview`/`#live-preview-findings`) rendering the current content as a
   traveler would see it — and the button's label changes to "Hide preview and
   validation." Click it again: **Expect** the well disappears and the editing
   canvas returns to the full width.
3. With the panel hidden again, edit two different fields so they end up with
   the same name (e.g., hand-type the same userkey into two controls' edit
   forms, or paste a segment from Scenario 1 that reuses an existing field's
   name and accept it). Do **not** fix it yet.
4. Click "Save." **Expect**: the server rejects the save (`model/form.js`'s
   pre-save hook, same 400 it already returns today), and — per FR-017/FR-018 —
   the page turns side by side and the panel opens itself even though it was
   hidden, refreshed with the content that was just rejected and calling out the
   duplicated field with a reason. No navigation occurred; the save did not
   succeed.
5. Fix the duplicate and click Save again. **Expect**: the save succeeds, and
   the panel still reflects the current (now-valid) content.
6. With the panel shown, make an unrelated edit (finish editing a control,
   insert a paste, or run the unique-name check) without attempting to save.
   **Expect**: the panel updates to reflect that edit on its own, without a save
   attempt, and without being closed by the edit.
7. Open the builder on a form with no outstanding issues and show the panel.
   **Expect**: it shows a clean rendering with nothing called out.
8. Advance a form out of draft status (e.g., submit for review). **Expect**: the
   two-column layout, the toggle button, and the panel are all gone — the page
   shows the existing single-column, read-only rendering instead, since per
   FR-014 this capability is draft-only, same as the other two.
9. Open the same draft form's builder as a non-admin account that still has
   write access. **Expect**: per FR-020, the two-column layout and all three
   buttons ("Paste HTML", "Fix unique names", "Show preview and validation") are
   absent; "Save", "Import", "Save as", and the rest of the editing toolbar are
   present and work exactly as they did before this feature.

Automate as `e2e/us3-live-preview.spec.js` (naming per the existing
`e2e/us1-form-lifecycle.spec.js` / `e2e/us2-traveler-lifecycle.spec.js`
convention), driving the real builder page — including a real rejected Save —
rather than calling `POST /forms/:id/validate-current` directly.

## Success criteria traceability

| Spec SC                                                       | Covered by                                                                                                                                                                          |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SC-001 (fast, pre-save feedback)                              | Scenario 1, step 3                                                                                                                                                                  |
| SC-002 (100% unsafe content removed)                          | Scenario 1, steps 3 and 6                                                                                                                                                           |
| SC-003 (no missing/duplicate names after fix)                 | Scenario 2                                                                                                                                                                          |
| SC-004 (flagged ⇒ genuinely broken)                           | Scenario 1 step 3 cross-checked against Scenario 1 step 7 (save succeeds) and Scenario 3 step 4 (same field flagged, and the save that would have persisted it is in fact rejected) |
| SC-005 (fewer review rejections from non-functional fields)   | Not directly runnable here — tracked operationally after rollout, not a one-time quickstart check                                                                                   |
| SC-006 (diagnose a rejected save from the live preview alone) | Scenario 3, step 4 (panel opens itself from hidden)                                                                                                                                 |
