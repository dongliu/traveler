# Feature Specification: Paste HTML Content into Form Builder with Validation

**Feature Branch**: `009-paste-html-validate`

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "The form is defined from the WYSIWYG form builder
with some traveler-specific `div` structures, classes, and attributes. Develop a
feature to enable the user to paste a segment of HTML directly into the form
builder. This means, we need 1) an HTML validator to check what part of the user
input HTML segment is useful and which part might not work. 2) The form builder
needs to have a button to check input unique names so that if any element
missing a unique name, it can be added. 3) enhance the `Preview` to
`Preview and Validate` where the view will show how the traveler will look like,
and call out the sections that might not work in traveler."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Paste external HTML and see what will work before committing it (Priority: P1)

A form author is building a draft form template and has a procedure already
written up as HTML (for example, copied from a Word document, a wiki page, or
another internal tool). Instead of manually recreating every paragraph,
checkbox, and text field one at a time through the builder's toolbar, the author
pastes the HTML segment into the form builder. Before the pasted content becomes
a permanent part of the form, the system shows the author, directly in the
builder, both a rendering of how the pasted content will actually look and a
classification of which parts will function correctly as traveler content/fields
versus which parts are flagged as likely not to work, along with the reason for
each flag. This happens against whatever is currently on screen in the builder —
including edits made earlier in the same session that have not yet been saved —
and does not require the form to be saved first.

**Why this priority**: This is the core capability being requested — it removes
the single biggest barrier to using the paste workflow at all. Without an
upfront check, authors would only discover broken fields after saving,
submitting for review, or releasing the form, which is far more costly to fix.
This story alone delivers the primary value (faster authoring from existing
content) even if the other two stories were never built.

**Independent Test**: Paste a small HTML snippet that contains one element
matching the traveler's expected input structure and one element that does not
(e.g., an unsupported tag or a stripped-down input with no surrounding
structure). Confirm the system reports the first as usable and the second as
flagged, with a plain-language reason and a rendering of how the content looks,
that none of this required the form to be saved, and that nothing is added to
the form until the author explicitly accepts it.

**Acceptance Scenarios**:

1. **Given** a form author has a form template open in draft status, **When**
   they paste an HTML segment that matches the traveler's expected content
   structure, **Then** the system shows the segment as usable and lets the
   author insert it into the form.
2. **Given** a form author pastes an HTML segment containing a mix of
   recognizable and unrecognizable structures, **When** the system finishes
   checking the segment, **Then** it visibly distinguishes the usable parts from
   the flagged parts and gives a reason for each flagged part.
3. **Given** a form author pastes an HTML segment containing content that could
   run code (such as a script block or an embedded clickable/active element),
   **When** the system checks the segment, **Then** that content is removed or
   blocked and the author is told what was removed and why.
4. **Given** a form author has reviewed the validation results for a pasted
   segment, **When** they choose to cancel instead of inserting it, **Then**
   none of the pasted content is added to the form.
5. **Given** a form author has added or edited a field in the builder earlier in
   the same session but has not yet saved the form, **When** they paste a
   segment that reuses that same field's name, **Then** the system flags the
   duplicate using the builder's current, unsaved content as the comparison —
   not only what was last saved to the server.

---

### User Story 2 - Fix missing and pasted-in-duplicate unique field names (Priority: P2)

After pasting HTML (or at any other time while editing a draft form), a form
author wants to make sure every field that is supposed to capture traveler data
actually has a unique name assigned to it. Pasted content can be unnamed
entirely, or — since it may have been copied from elsewhere, including from this
very form — it can already carry a name that duplicates one already in use. The
author triggers a dedicated "Fix unique names" action; the system scans the
whole form and assigns a name to any data-capturing element missing one, and —
specifically within whatever was most recently pasted — replaces any name with a
freshly generated one, since a name copied along with pasted content cannot be
trusted to still be unique. Outside of that freshly-pasted section, an element's
existing name is never touched, and no generated name ever duplicates one
already used elsewhere in the form.

**Why this priority**: A data-capturing field with no unique name, or with a
name that collides with another field's, cannot reliably save what a traveler
operator enters into it, so this closes a correctness gap that pasting content
(which bypasses the builder's normal control-creation flow, and can carry names
that no longer mean what they used to) would otherwise introduce. It depends on
Story 1 existing as a source of unnamed or duplicate-named fields, which is why
it is ranked second.

**Independent Test**: Paste an HTML segment containing a plain data-entry
element with no name, accept it into the form, then trigger "Fix unique names."
Confirm the element now has a generated unique name, no existing names were
changed, and no two elements in the form share the same name afterward.
Separately, paste a field whose name duplicates an existing field's name, accept
it anyway, and confirm "Fix unique names" regenerates the pasted field's name
while leaving the original field's name untouched.

**Acceptance Scenarios**:

1. **Given** a draft form contains one or more data-capturing elements with no
   unique name, **When** the author triggers "Fix unique names," **Then** the
   system assigns a unique name to each one that was missing it.
2. **Given** the section most recently pasted into the form contains an element
   whose name duplicates one already used elsewhere, **When** the author
   triggers "Fix unique names," **Then** that element's name is replaced with a
   freshly generated one, and the other, non-pasted element keeps its original
   name unchanged.
3. **Given** a draft form has no elements missing a unique name and nothing has
   been pasted since the last fix, **When** the author triggers "Fix unique
   names," **Then** the system reports that nothing needed fixing and makes no
   modifications.
4. **Given** a draft form already has unique names assigned to its elements
   outside of any freshly-pasted section, **When** the author triggers "Fix
   unique names," **Then** none of those existing names are altered.

---

### User Story 3 - Live side-by-side preview and validation while editing (Priority: P3)

By default, a form author editing a draft form sees only the builder, with the
editing canvas given the full width of the page — nothing about this feature is
in the way. A dedicated button, with the rest of the editing toolbar, offers to
show a live preview and validation panel; clicking it turns the page side by
side, shrinking the editing canvas to make room for a titled, well-like panel
showing how the form will look and behave as a traveler, with any sections that
will not work correctly called out. Clicking the same button again returns the
page to its default, full-width layout. Wherever it is shown, the panel reflects
whatever is currently in the builder, including edits not yet saved, and matters
most at exactly one moment: right after the author tries to Save and the server
rejects the attempt (for example, because a pasted or hand-typed field ends up
duplicating another field's name). A rejected save was never persisted, so there
is no newly-saved copy to inspect — the only way to see what's wrong is to check
the content still sitting, unsaved, in the builder, which is exactly what the
live preview already does. Because that is the one moment this capability is
indispensable, a rejected save turns the page side by side and opens the panel
automatically, even if the author had it hidden.

**Why this priority**: This is a safety net layered on top of Stories 1 and 2
rather than the primary workflow — it depends on there being a form to check,
and it reuses the same validation signal introduced for pasted content. Every
save attempt is already guarded by the form's existing duplicate-name/userkey
check (`model/form.js`'s pre-save hook), so a rejected save is the one point in
the normal workflow where an author is otherwise left with no feedback on what's
actually wrong. This story exists specifically to fill that gap, which is why it
is independently valuable even though it is ranked last.

**Independent Test**: With the builder open on a draft form and the preview
panel hidden, edit the content so a save attempt will be rejected (e.g., give
two fields the same name), click Save, and confirm the save is rejected and the
panel opens on its own, calling out the offending field with a reason — without
the author clicking anything to reveal it and without the save having succeeded.
Separately, confirm the show/hide button toggles the same panel on demand, and
that it shows no flagged sections for a form with no outstanding issues.

**Acceptance Scenarios**:

1. **Given** a form author opens the draft form builder, **When** the page
   loads, **Then** the editing canvas has the full width of the page, the
   preview panel is hidden, and a labeled button alongside the rest of the
   editing toolbar offers to show it.
2. **Given** the panel is hidden and the editing canvas has the full width,
   **When** the author clicks the show/hide button, **Then** the page becomes
   side by side — the editing canvas shrinks and a clearly titled, well-like
   panel holding the preview and its findings appears next to it; clicking the
   same button again returns the page to its default, full-width layout.
3. **Given** a form author clicks Save on a draft form and the server rejects
   the attempt, **When** the rejection is returned, **Then** the page turns side
   by side and the panel opens itself (if it was hidden) and refreshes to
   reflect the content that was just rejected, calling out whatever caused the
   rejection, without the author navigating anywhere, clicking anything to
   reveal it, or the save having succeeded.
4. **Given** a form author has the draft form builder open and is actively
   editing, **When** they make a change on the left (inserting a paste,
   finishing an edit to a control, running the unique-name check), **Then** the
   panel's content is kept up to date with that change, whether or not the panel
   is currently shown.
5. **Given** the current content contains a section that will not work correctly
   as a traveler, **When** the panel is shown, **Then** that section is visibly
   called out with a plain-language reason, the same way User Story 1 calls out
   problems in a pasted segment.
6. **Given** a form has no outstanding issues, **When** the author shows the
   panel, **Then** it shows a clean rendering of the form with nothing called
   out.

---

### Edge Cases

- What happens when the pasted content has no recognizable structure at all
  (e.g., plain text with only visual formatting, or an empty clipboard
  selection)? The system should indicate there is nothing usable to insert
  rather than silently inserting or silently failing.
- What happens when a pasted element's name would duplicate a name already used
  elsewhere in the form? The duplicate must be flagged the same way the form
  builder already flags duplicate names today, rather than silently allowed in.
- What happens when the pasted segment contains structures that are visually
  plausible but not part of the traveler's supported set (e.g., an element type
  the builder doesn't know how to render as a traveler control)? It must be
  flagged as not expected to work, not silently accepted as-is.
- What happens when an extremely large HTML segment is pasted (e.g., an entire
  multi-page document)? The check must still complete and report results without
  leaving the builder unresponsive or in a partially-updated state.
- What happens when the pasted content's uniqueness check needs to compare
  against a field the author just added or edited in this same session but has
  not yet saved? The check MUST use the builder's current, on-screen content as
  the comparison baseline, not only the form's last-saved copy, so a duplicate
  introduced by an unsaved edit is still caught.
- What happens when the author accepts a pasted field despite a duplicate-name
  warning, then runs "Fix unique names"? The pasted field's name MUST be
  regenerated (FR-008a) even though it was not "missing" — a name arriving with
  pasted content cannot be trusted to still be unique just because it was
  present.
- What happens when the author pastes a second time without running "Fix unique
  names" in between? Only the section from the most recent paste is
  force-regenerated; a duplicate name carried in by an earlier, still-unfixed
  paste is not separately addressed just because a second paste happened — the
  author should run "Fix unique names" after each paste they want checked,
  rather than batching several.
- What happens when "Fix unique names" is triggered with nothing pasted since
  the last fix and no missing names? It MUST report that nothing needed fixing
  and make no modifications, same as before this feature's pasted-section
  regeneration was added.
- What happens if the form is not in draft status? None of this feature's three
  capabilities are available once a form has left draft status (`0`), consistent
  with the editing restrictions already in place for other form-editing actions.
  The side-by-side editing/preview view only appears alongside the editing
  toolbar it already requires draft status to show; any other status continues
  to show the existing single-column, read-only rendering.
- What happens to the live preview when there is nothing in the current content
  to flag? It must still work and show a clean rendering with nothing called
  out, since the check is a property of the form's current content, not of how
  that content was created (pasted, imported, or built by hand).
- What happens when a Save attempt is rejected by the server? The panel MUST
  refresh using the content that was just attempted — not a database read, since
  nothing from that attempt was persisted — and MUST open itself if it was
  hidden, so the author can see exactly what caused the rejection without having
  to remember to look.
- What happens if the author hides the panel right after a rejected Save, then
  immediately rejects another Save attempt? It MUST open again — the automatic
  opening in FR-018 happens every time the refresh in FR-017 runs, not only the
  first time.
- What happens while the live preview is recomputing (e.g., after a large edit)?
  The left-side editing canvas must remain usable; recomputing the right side
  must not block or lock the author out of editing, mirroring the same
  large-input responsiveness requirement already called out above for pasting.
- What happens when a non-admin user with write access opens a draft form
  builder? The three capabilities added by this feature (Paste HTML, Fix unique
  names, the live preview toggle and panel, and the side-by-side layout) MUST
  NOT be shown; the rest of the editing toolbar continues to work exactly as it
  did before this feature.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The form builder MUST let a form author paste a segment of HTML
  into a draft form as an alternative to building each field individually
  through the existing toolbar.
- **FR-002**: Before any pasted content is added to the form, the system MUST
  check it against the form's current content as it stands in the builder right
  now — including any edits made in this session that have not yet been saved —
  and classify each distinguishable part as either expected to work correctly as
  traveler content, or flagged as not expected to work.
- **FR-003**: For every part flagged in FR-002, the system MUST show the form
  author a plain-language reason the part was flagged.
- **FR-004**: The system MUST remove or block any pasted content capable of
  executing code or triggering unexpected actions (such as script content or
  embedded active elements) before it can reach the form, and MUST tell the
  author what was removed.
- **FR-005**: The form author MUST be able to either accept the checked content
  into the form or cancel the paste entirely before anything is added;
  cancelling MUST leave the form unchanged.
- **FR-006**: The form builder MUST provide a dedicated, author-triggered "Fix
  unique names" action that scans every data-capturing element currently in the
  form for a missing unique name.
- **FR-007**: When the action in FR-006 finds one or more data-capturing
  elements missing a unique name, the system MUST assign a unique name to each
  one automatically, without requiring the author to type a name by hand.
- **FR-008**: The automatic name assignment in FR-007 MUST NOT produce a name
  that duplicates a name already used elsewhere in the same form, and — except
  for the section described in FR-008a — MUST NOT change a name that an element
  already has.
- **FR-008a**: The same action in FR-006 MUST additionally replace, with a
  freshly generated name, the name of every data-capturing element within the
  section most recently inserted by an accepted paste, regardless of whether
  that element already had a name, since a name arriving with pasted content
  cannot be trusted to still be unique; an element's `data-userkey`, if any,
  MUST NOT be touched by this replacement.
- **FR-009**: When the action in FR-006 finds nothing to fix — no missing names,
  and no freshly-pasted section left to regenerate — the system MUST tell the
  author no changes were needed and MUST make no modifications to the form.
- **FR-010**: While a draft form is open for editing, the form builder MUST
  offer a live preview of the form's current content rendered as it would appear
  to a traveler, presented in a clearly titled, well-like panel the author can
  show or hide; showing it MUST turn the page side by side (shrinking the
  editing canvas to make room for the panel beside it), and hiding it MUST
  return the editing canvas to the full width of the page — replacing the
  builder's prior separate "Preview" action and page, which this feature
  retires.
- **FR-011**: The live preview in FR-010 MUST visibly call out any sections of
  the current content that are not expected to work correctly as a traveler,
  including (at minimum) sections flagged during a paste that were never fixed
  and any duplicate unique names present in the current content.
- **FR-012**: The live preview in FR-010 MUST reflect the builder's current,
  in-browser content and MUST NOT require the form to be saved first, since the
  content most in need of this check is exactly the content a rejected Save
  attempt leaves unsaved.
- **FR-013**: The form author MUST be able to keep editing the form on the left
  at all times without the live preview on the right ever blocking or replacing
  the editing canvas, so addressing a flagged issue — from a paste, from the
  unique-name check, or from the live preview itself — never requires leaving or
  losing the rest of the form's content.
- **FR-014**: All three capabilities (paste validation, the unique-name check,
  and the live preview in FR-010) MUST be available only while the form is in
  the same draft status that already permits other form-editing actions; for any
  other status, the page MUST show its existing single-column, read-only
  rendering instead of the side-by-side editing/preview view.
- **FR-015**: The check in FR-002 MUST run entirely within the builder and MUST
  NOT require the form to be saved first.
- **FR-016**: Alongside the classification and reasons required by FR-002 and
  FR-003, the system MUST show the form author a rendering of how the checked
  content would actually appear, not a textual description alone.
- **FR-017**: When a Save attempt is rejected by the server, the system MUST
  refresh the live preview in FR-010 using the content that was just rejected,
  without requiring the author to take any extra action to trigger that refresh.
- **FR-018**: The panel in FR-010, and the side-by-side layout it implies, MUST
  start hidden (the editing canvas has the full page width by default), and MUST
  turn on automatically — regardless of whatever shown/hidden state the author
  last left it in — whenever the refresh in FR-017 runs, so the author is never
  left looking at the default, builder-only layout at exactly the moment the
  panel's content matters most.
- **FR-019**: The form builder MUST provide a single, labeled control, placed
  with the rest of the editing toolbar, that toggles the panel and the
  side-by-side layout in FR-010 on demand, independent of the automatic opening
  in FR-018.
- **FR-020**: The three capabilities in FR-001–FR-019 (paste validation, "Fix
  unique names", and the live preview toggle/panel/side-by-side layout) MUST be
  visible only to users holding the admin role; a non-admin author with write
  access to the draft form MUST continue to see and use the form builder's other
  existing editing actions (such as Save, Import, and Save as) exactly as before
  this feature.

### Key Entities

- **Pasted HTML Segment**: The block of HTML content a form author submits for
  checking. It exists only transiently during the paste workflow — it is either
  accepted (becoming part of the form's content) or discarded (if the author
  cancels). It is checked against the builder's current, on-screen content,
  which may include edits made this session that have not yet been saved — not
  against a copy fetched from storage.
- **Validation Finding**: A flag raised against a specific part of the form's
  content (whether just pasted or already present), consisting of the
  location/section it applies to and a plain-language reason it is not expected
  to work as a traveler, shown together with a rendering of the content it
  applies to rather than as text alone.
- **Form Control Element**: An existing concept — a piece of form content that
  is either purely informational or capable of capturing traveler data; this
  feature adds a unique-name completeness check and a working/flagged
  classification to elements that already exist in the form.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A form author pasting a procedure of typical length (on the order
  of a few dozen fields and paragraphs) sees the usable/flagged classification
  for the entire pasted segment within a few seconds, and without having to save
  or release the form first.
- **SC-002**: 100% of pasted content capable of executing code or triggering
  unexpected actions is removed or blocked before it becomes part of any form.
- **SC-003**: After running "Fix unique names" once per paste (i.e., before
  pasting again), 0% of that form's data-capturing elements are missing a unique
  name, and no two elements share the same name.
- **SC-004**: 100% of sections that Preview and Validate calls out as flagged
  correspond to content that would in fact fail to capture or display data
  correctly if the form were released as-is.
- **SC-005**: Forms built using the paste workflow reach review with no more
  review rejections attributable to non-functional fields than forms built
  entirely by hand.
- **SC-006**: When a Save attempt is rejected, the author can identify the
  specific field or section that caused the rejection directly from the live
  preview, without guessing, inspecting page source, or contacting support.

## Assumptions

- The paste workflow is a distinct, author-initiated action within the existing
  form builder (in the same spirit as the builder's existing "Import" action,
  which brings content in from another form and then auto-assigns missing names)
  rather than a raw, unmediated browser paste directly onto the live form
  canvas; this keeps validation and accept/cancel steps possible before content
  is committed.
- Pasted content that the author accepts is appended to the end of the form's
  current content, matching how the existing "Import" action behaves today,
  rather than being inserted at an arbitrary cursor position.
- "Fix unique names" (Story 2) has two different scopes by design: the
  missing-name fill-in applies to the whole current form, not just the most
  recently pasted segment, since manually-built or previously-imported content
  could also be missing a name; the force-regenerate-on-paste behavior (FR-008a)
  is deliberately narrower, scoped to only the most recently pasted section,
  since that is the one place a name can arrive already looking "present" while
  actually being untrustworthy.
- The live preview validates the form's entire current content (whatever its
  origin — pasted, imported, or manually built), not only content that came from
  a paste, since the goal is a continuously-available, whole-form check rather
  than one scoped only to pasted content.
- The validator diagnoses and classifies pasted content; it does not attempt to
  automatically rewrite or restructure unsupported HTML into a working traveler
  control. An author who wants a flagged section to work must edit it (or
  rebuild it using the existing toolbar) and re-check it.
- "Unique name" refers to the same per-form uniqueness concept the builder
  already enforces today for other fields; this feature extends that existing
  rule to content introduced by pasting rather than introducing a new kind of
  identifier.
- Restricting the live preview to draft status (FR-014) is a deliberate change
  from today's behavior, where the existing, separate Preview action and page
  were available at any form status. A reviewer looking at a form under review
  (status `0.5`) still sees the form's rendered content inline on the form
  builder page itself, so this removes only the editable, side-by-side view —
  not all visibility into a non-draft form's content.
- The side-by-side editing/preview view described in User Story 3 is shown
  whenever the draft form builder's editing toolbar is shown (status `0`) —
  i.e., whenever the author is in the form's editable "HTML edit" state — and
  reverts to the existing single-column, read-only rendering for any other
  status, consistent with FR-014.
- The right-side live preview refreshes on meaningful edit boundaries —
  finishing an edit ("Done"), inserting an accepted paste, running "Fix unique
  names," and above all after a rejected Save (FR-017) — rather than on every
  keystroke, to avoid unnecessary rework while the author is still typing.
- The rendering shown alongside paste-time validation (FR-016) is a
  lighter-weight preview scoped to just the pasted segment (FR-002/FR-015),
  distinct from the whole-form live preview in User Story 3 by scope, not by
  mechanism — both now work the same way, directly against the builder's
  current, possibly-unsaved content, with no save required for either.
- The panel in FR-010 is hidden by default, with the editing canvas given the
  full page width (FR-018), rather than the page always sitting side by side —
  since most edits don't need the panel, and a permanently split layout would
  cost screen space on every visit even when nothing needs checking; the
  automatic opening on a rejected Save (FR-017/FR-018) is what keeps this
  consistent with SC-006 despite the layout usually starting builder-only.
- Visibility of the three capabilities is restricted to the admin role (FR-020)
  — the same role already checked elsewhere in the application via `isAdmin` —
  rather than gated by a new permission, since this is a scoped restriction on
  who sees this author tooling, not a new access-control category; a non-admin
  writer's ability to edit and save the form is unaffected. This is a
  client-side/view-layer restriction on button and panel visibility, not a new
  server-side authorization rule on the underlying routes, which remain governed
  by the form's existing write-access and draft-status checks.
