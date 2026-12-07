# Phase 0 Research: Paste HTML Content into Form Builder with Validation

No items in the Technical Context were left as `NEEDS CLARIFICATION` — every
open question was resolved by reading how the existing codebase already handles
the adjacent problem. This document records those decisions so Phase 1 design
and `/speckit-tasks` can build on them directly instead of re-deriving them.

## Decision 1: "Safe" classification reuses the existing save-time sanitize allowlist

**Decision**: The paste validator's safety check calls the exact same allowlist
`lib/req-utils.js` already defines as `htmlSanitizeConfiguration` and already
applies via `reqUtils.sanitize('body', ['html'])` on `PUT /forms/:id/` and
`POST /forms/`. It does not define a second allowlist anywhere else.

**Rationale**: Today, anything pasted straight into the builder's canvas and
saved already gets silently stripped down to this allowlist by the existing save
route — the builder currently gives the author no warning that this happened. If
the new validator used a different or independently-maintained list of "safe"
tags/attributes, its "this part is safe" verdict could drift from what the save
route actually keeps, producing exactly the false confidence this feature exists
to prevent. Reusing the one allowlist guarantees the validator's verdict and the
save route's actual behavior never disagree.

**Alternatives considered**:

- A second, hand-written allowlist colocated with the new validator — rejected:
  duplication is the direct cause of the drift risk above.
- A different/newer sanitization library — rejected: no capability gap justifies
  adding a dependency when `sanitize-html` is already in production use for this
  exact field.

## Decision 2: Structural ("will this work as a traveler control") checks run server-side with `cheerio`

**Decision**: The new shared validator (`lib/form-content-validator.js`) parses
pasted/stored HTML with `cheerio`, which is already a dependency and is already
used for this class of problem: `model/form.js`'s `pre('save')` hook already
does `cheerio.load(doc.html)` and walks `input, textarea` elements to detect
duplicate `name`/`data-userkey` and build the `mapping`/`labels`/`types` fields.
The new validator's structural checks are written to stay consistent with (and
where practical, reuse) that same walk, extended with the additional dimension
that hook does not check: whether an element sits inside the ancestor structure
(`.control-group.output-control-group` > `.control-label > span.model-label` /
`.controls`) that the compiled templates in `public/builder/input.js` actually
produce.

**Rationale**: Running the structural check server-side with the HTML-parsing
library already in the dependency tree avoids adding any browser-side
HTML-parsing dependency, which would cut against Constitution V's "no new client
dependency" spirit even though it only names bundlers and frameworks explicitly.
It also means a pasted element the validator calls "usable" is checked against
the same rules that will actually accept or reject it when the author clicks the
existing "Save" button — today, a duplicate name/userkey introduced by a paste
silently fails at save time with a 400 the UI doesn't surface helpfully
(`sendRequest`'s `.fail()` handler only fades the form back in). Catching that
before save, using the same rule, is exactly the gap this feature closes.

**Alternatives considered**:

- Re-implementing the structural checks as browser-side DOM walking
  (`DOMParser`) for the paste modal, separate from a server-side implementation
  for the preview route — rejected: two implementations of "is this a recognized
  control shape" would drift from each other and from `model/form.js`'s own
  rules.

## Decision 3: Radio groups are checked and named as one unit, not per `<input>`

**Decision**: The unique-name check (US2) and the structural validator both
treat a set of `type="radio"` inputs that already share a `name` as a single
group. If a pasted radio set has no `name` at all, exactly one generated name is
assigned to the whole group, not one per radio button.

**Rationale**: This is how the builder already behaves when an author creates a
new radio group through the toolbar (`radio_group_name = UID.generateShort()` is
assigned once per group), and it is how `model/form.js`'s pre-save hook already
interprets a repeated `name` on `type="radio"` inputs as expected and valid (it
only rejects a repeated name when the input type is not `radio`, or when radios
sharing a name have inconsistent `data-userkey`). Assigning a separate name per
radio button would both misrepresent the data model and fail the existing
pre-save check the moment the author saved.

**Alternatives considered**:

- Treating every `<input>` (including each radio button) as independently
  needing its own unique name — rejected: contradicts the existing,
  already-enforced radio-group data model and would make the "check unique
  names" action actively break a previously well-formed radio group pasted
  without a name.

**Addendum**: "Already share a name" on its own is not sufficient to prove two
radio inputs are the _same_ group — two otherwise legitimate, separate radio
groups (each its own `.radios` container) can share a `name` by mistake (e.g., a
paste that duplicates an existing group's name), and the browser would then
treat all of their buttons as one mutually-exclusive set, breaking both groups'
independence, even if every button happens to carry the same `data-userkey` too.
The structural validator's duplicate check (`lib/form-content-validator.js`'s
`detectDuplicates`) therefore also compares each radio's _containing_
`.radios`/`.control-group.radio-group` element (or, inside a table-cell radio
group, its containing `<td>`/`<th>` — table cells have neither wrapper of their
own, see the table-cell exception in `hasRecognizedStructure`) — a shared name
across two different containers is flagged `duplicate-name` regardless of
userkey agreement; only inputs confirmed to share the same container fall
through to the userkey-consistency check above. This does not change the "named
as one unit" decision for the _missing-name fill-in_ half of "Fix unique names"
(US2), which still groups radios by whatever shared container they are already
in when assigning a name none of them has yet. It does inform the _other_ half
(FR-008a, Decision 10 below): since a shared `name` is no longer, by itself,
proof of a legitimate single group, force-regenerating names within a freshly
pasted section cannot skip a radio group just because its buttons already agree
with each other — the group might still be a duplicate of one elsewhere in the
form.

## Decision 4: Name collisions are actively guarded, not merely assumed away

**Decision**: The new "check unique names" logic generates a candidate with the
existing `UID.generateShort()` and, before assigning it, checks it against every
`name` already present in the form (regenerating on collision) rather than
trusting the generator's randomness alone.

**Rationale**: The spec's FR-008 is an explicit MUST — no generated name may
duplicate one already in the form. The existing call sites (`done_button`, the
"Import" flow) call `UID.generateShort()` without checking for a collision
against the form's existing names, relying on the generator's output space being
large enough in practice. That is a reasonable bar for the existing flows
(adding one control at a time, or importing a whole second form), but this
feature's own success criterion (SC-003: "no two elements share the same name")
is a hard guarantee, not a probabilistic one, so the new check adds the explicit
guard rather than inheriting the older call sites' assumption unexamined.

**Alternatives considered**:

- Leaving the collision check implicit as the existing call sites do — rejected:
  does not meet SC-003 as a guarantee, only as a near-certainty.

## Decision 5 (superseded by Decision 8): "Preview and Validate" extends the existing preview page

**Original decision**: `GET /forms/:id/preview` (rendering `form-viewer.jade`)
already shows the form as a traveler would see it and already has a
`#show-validation` / `#hide-validation` toggle (`validation.js`,
`form-viewer.js`) that builds a summary from the live DOM. US3 was to extend
this existing route, view, and toggle — computing structural findings over the
full _saved_ `form.html` — instead of building a second, parallel preview
surface.

**Why this no longer holds**: That design required a successful save before it
could show anything (it read `Form.html` from the database). A later review of
this spec established that the one moment this capability is most needed — right
after a Save attempt is _rejected_ — is exactly the moment nothing new has been
persisted, so a save-dependent, database-backed preview can never reflect what
the author is trying to diagnose. See Decision 8.

**What was kept from this decision**: Reuse over duplication, and matching the
feature description's ask for "a view that shows how the traveler will look and
calls out what won't work" — Decision 8 keeps both, just sourced from the
builder's current content instead of a database read, and delivered as an
always-present panel instead of a separate page.

## Decision 8: "Preview and Validate" is a live, side-by-side panel fed by the current builder content, not a separate save-gated page

**Decision**: The draft form builder page (`views/form-builder.jade`) can turn
into a two-column layout next to `#output`, showing the current content rendered
as a traveler would see it with flagged sections called out, computed by posting
the live `#output.html()` to a new endpoint (`POST /forms/:id/validate-current`)
that runs it through `lib/form-content-validator.js`'s `validateFullForm`. The
existing `GET /forms/:id/preview` route and `views/form-viewer.jade` are retired
— nothing else renders or links to them (confirmed: `form-viewer.jade` is
rendered only by that one route, and that route is linked only from the toolbar
button this feature removes). The panel refreshes on meaningful edit boundaries
(finishing an edit, inserting an accepted paste, running the unique-name check)
and, specifically, whenever a Save attempt is rejected by the server. By
default, the page is builder-only — `#output` occupies the full row and the
preview column is hidden — and a single show/hide toggle button, placed with the
rest of the editing toolbar, actually resizes the page: showing the panel
shrinks `#output`'s column and reveals the preview column beside it; hiding it
does the reverse. A rejected Save turns the page side by side and opens the
panel the same way, regardless of whatever shown/hidden state the author left it
in, since that is the one moment this capability is indispensable.

**Rationale**: A form's `html` field only changes via a successful save
(`PUT /forms/:id/`, gated by `model/form.js`'s `pre('save')`
duplicate-name/userkey check). That means a _rejected_ save, by definition,
leaves `Form.html` exactly as it was before the attempt — the content that was
rejected never reaches the database at all. A preview that reads `Form.html`
therefore cannot ever show the author what just failed; it can only show the
last thing that successfully saved, which is not what they need to diagnose.
Sourcing the preview from the builder's current, in-browser content instead —
the same approach already adopted for paste-time validation in Decision 6 —
means the exact content that was just rejected is what the author sees called
out, immediately, without the author doing anything beyond attempting the save
that failed. Showing it as a side panel on the same page rather than a one-off
navigated action also means there is nowhere else to go look for it — it is
always the right side of the same page, whether currently shown or not — and the
automatic opening on a rejected save means hiding it by default never costs the
author the one moment they actually need it.

**Alternatives considered**:

- Keep the original design (save-gated, database-backed) — rejected for the
  reason above: it is structurally incapable of showing a rejected save's
  content, which is the capability's primary motivating use case.
- Feed the existing, separate full-page view (`form-viewer.jade`) with the
  current content via `sessionStorage` or a `postMessage` handshake with a
  newly-opened tab, preserving the "separate page" feel — rejected: materially
  more complex (cross-window data passing, a new query-param code path in an
  otherwise server-rendered view) for no behavioral gain over a panel on the
  same page the author is already looking at, and the user's own direction asked
  for "side by side," not a second window.
- Toggle `#output` itself in place between "edit mode" and "preview mode" on the
  same single column, instead of adding a second column — rejected: side-by-side
  was the explicit, stated design the user asked for over a toggle, and a second
  column lets the author compare the two continuously rather than switching back
  and forth.
- Leaving the panel always visible once the second column exists — superseded by
  a later, explicit request: hide it by default behind a single show/hide
  button, so it only takes up space when the author actually wants it, while
  still opening itself on a rejected save so that default never hides the one
  case that matters most (FR-018).
- Keeping the preview column's width fixed and only toggling its own visibility
  (`display:none`) without also resizing `#output`'s column — superseded by a
  further, explicit request: in a Bootstrap 2 fixed-width-column grid, a hidden
  sibling does not hand its width back to the column next to it, so that design
  would have left `#output` stuck at half width with an empty gap on the right
  whenever the panel was hidden, instead of the full-width-by-default layout
  that was actually asked for. `#output-column`'s own width class now flips
  between `span12` and `span6` in lockstep with the preview column's visibility.

## Decision 9: The new panel does not touch `form-viewer.js` or `validation.js`

**Decision**: The client-side rendering/marking logic for both the paste modal
(US1) and the new live preview panel (US3) lives in one new shared module
(`public/javascripts/lib/finding-renderer.js`), not inside
`public/javascripts/form-viewer.js` or `public/javascripts/validation.js`.

**Rationale**: `form-viewer.js` is also loaded by `views/released-form.jade`
(for viewing a released form snapshot), and `validation.js` is also loaded by
`views/released-form.jade`, `views/traveler.jade`, `views/traveler-viewer.jade`,
`views/traveler-print.jade`, and `views/group.jade` — all legitimate, unrelated
uses (native HTML5 validity summaries for actual traveler data entry) that
predate this feature and must not be put at risk by it. Modifying either file to
add form-builder-specific, structural-finding concerns would mean every one of
those pages loads code that only ever matters on the one page being changed
here. A new, dedicated module keeps this feature's client logic isolated to the
files this feature actually owns (`form-builder.jade`, `form-builder.js`).

**Alternatives considered**: Extend `validationMessage()` in `validation.js` to
also render structural findings, as an earlier draft of this plan proposed when
US3 was still going to reuse `form-viewer.jade` — superseded along with Decision
5, and rejected on its own merits now that the shared-usage risk above is
identified.

## Decision 6: Paste-time duplicate-check context is the client's current content, not the server's saved copy

**Decision**: The `POST /forms/:id/paste-validate` request carries the author's
current `#output` HTML — captured client-side at the moment "Validate" is
clicked — as the context used to detect
`duplicate-name`/`inconsistent-radio-group` findings (FR-002, FR-015), instead
of the server re-reading `Form.html` from MongoDB.

**Rationale**: The entire point of paste-time validation is to catch problems
before any save happens. If the duplicate check used the form's last-saved copy,
it would miss a collision against any field the author added or edited earlier
in the same session but has not yet saved — exactly the gap a
round-trip-to-saved-copy design leaves open, and exactly the scenario FR-002's
"including any edits made in this session that have not yet been saved" now
calls out explicitly. Sourcing the comparison content from the client's live DOM
instead closes that gap, and costs nothing extra, since the builder already
holds this content in memory. This check remains advisory only: the server
trusts the client-sent content as-is, because there is no security property
riding on it — the authoritative, unbypassable guarantee against duplicate
names/userkeys is, and remains, `model/form.js`'s `pre('save')` hook, which
validates the actual document being saved, not anything the client claimed about
it beforehand.

**Alternatives considered**: Re-fetching `Form.html` from the database, as the
original design of this endpoint did — rejected: exactly the staleness gap
above, which a prior review of this spec flagged directly ("if preview is loaded
from a saved copy from the server, then it will not [catch an unsaved
duplicate]"). Requiring the author to save before pasting — rejected: defeats
the purpose of paste-time validation and contradicts FR-015's explicit "MUST NOT
require the form to be saved first."

## Decision 7: Paste-time validation renders a live preview, not only a text list

**Decision**: The paste modal renders the endpoint's returned `sanitizedHtml`
into a preview pane inside the modal (reusing the existing Import modal's
`.form-preview`-pane pattern already present in `form-builder.js`) and marks
each flagged element within that rendering using the same positional
`selectorHint` matching that the whole-form live preview panel (Decision 8) uses
— via the shared `finding-renderer.js` module (Decision 9) — rather than only
listing findings as text.

**Rationale**: FR-016. A textual classification alone doesn't show the author
how the content will actually look, which is the other half of "the builder can
show the preview and validation" right after a paste. Sharing the exact same
`selectorHint`-based matching mechanism between the paste modal and the
whole-form panel — rather than inventing a second one — keeps the two surfaces
consistent and gives `selectorHint` a concrete, consistent use in both places.

**Alternatives considered**: A flat, text-only findings list (the feature's
original design) — superseded by FR-016, since it didn't show "how it will
actually look," only a classification. A rich,
contenteditable/syntax-highlighted textarea for the raw pasted text — rejected:
unnecessary complexity that risks cutting against Constitution V's "no new
frontend framework" spirit; rendering the already-produced `sanitizedHtml` as
real DOM is simpler and reuses existing CSS/JS.

## Decision 10: "Fix unique names" force-regenerates names within the most recently pasted section, not just missing ones

**Decision**: Renamed from "Check unique names" to "Fix unique names" (FR-006),
the action keeps its original behavior — fill in a name for any data-capturing
element that is missing one, grouping radios by shared container per Decision 3
— and adds a second, narrower pass (FR-008a): before that fill-in runs, every
`name` within the section most recently inserted by an accepted paste is
unconditionally cleared, regardless of whether it already had one, so the
fill-in pass then assigns it a fresh, collision-checked name exactly as if it
had always been missing. `data-userkey` is never touched by this clearing — only
`name`, the internal identifier this feature already treats as auto-managed (see
the "Unique name" assumption in `spec.md`). The client tracks which DOM nodes
belong to "the most recently pasted section" with a plain in-memory reference
(`lastPastedNodes`, set when a paste is accepted and cleared once consumed by
the next "Fix unique names" click) — not a persisted marker in the saved HTML.

**Rationale**: `checkUniqueNames`'s original guarantee (FR-008, Decision 4) —
never touch a name that already exists — was sound for content built through the
toolbar, which never produces a duplicate on its own. It does not hold for
pasted content: a paste can carry a `name` copied verbatim from wherever it came
from, including from elsewhere in this very form, and the paste-time validator
(US1) only _warns_ about that — FR-005 lets the author insert it anyway. If "Fix
unique names" only ever filled in _missing_ names, a duplicate the author chose
to accept despite the warning would have no remaining path to get fixed
automatically at all. Scoping the more aggressive, overwrite-anything treatment
to only the freshly-pasted section (rather than re-scanning the whole form for
any duplicate, pasted or not) keeps the action predictable: content the author
placed and has already lived with is never silently renamed out from under them,
exactly as FR-008 still promises for everything outside that one section.

**Alternatives considered**:

- Scan the whole form for any duplicate `name` (not just within the
  freshly-pasted section) and regenerate every duplicate found — rejected: would
  also silently rename long-standing, previously-accepted content the author
  never asked to change, contradicting FR-008's existing promise and risking
  confusion if some other part of the system had come to depend on that name.
- Track "the pasted section" with a persistent marker (a class or `data-*`
  attribute) written into the DOM/saved HTML instead of an in-memory reference —
  rejected: would leak a builder-internal bookkeeping detail into `Form.html`
  unless carefully stripped before save, for no benefit over a plain JS variable
  that already survives exactly as long as it needs to (until the next paste or
  the next "Fix unique names" click, both of which happen in the same page
  session).
- Leave the button named "Check unique names" and only change its behavior —
  rejected per explicit direction: the new behavior actively changes existing
  names, which "check" undersells; "Fix" better signals that something may be
  altered, not merely inspected.

**Addendum**: Regenerating only `name` and never `data-userkey` (by design,
above) has a direct consequence the validator has to report correctly: two parts
that originally duplicated _both_ `name` and `data-userkey` end up, after one
"Fix unique names" run, with unique names but a _still_-duplicated userkey — a
real, separate problem (`model/form.js`'s pre-save hook rejects a duplicate
userkey with its own distinct message, independent of whether the names match).
The validator's duplicate check originally reported this leftover case as
`duplicate-name` too, since it only ever had that one reasonCode for "two
records collide" — which is actively misleading once the names genuinely are
unique: the author sees "name" in the message, checks the name, finds it already
fixed, and has no way to tell what is actually still wrong. Fixed by giving this
case its own `duplicate-userkey` reasonCode (`lib/form-content-validator.js`'s
`detectDuplicates`), reported only when the userkey match spans records with
_different_ names — a record already flagged `duplicate-name` keeps that
reasonCode even if it also shares a userkey with someone else, since the name
collision is the more actionable, primary problem to fix first. This also
removed an unrelated, overly narrow guard (`if (byName.size)`) that skipped the
duplicate-userkey check entirely whenever no record had a `name` at all yet; the
check now always runs.

## Decision 11: Finding reasons are shown inline, right below the flagged element, not only in a separate list

**Decision**: `finding-renderer.js`'s `renderWithFindings` (shared by the
paste-preview modal and the live preview panel, per Decisions 7-9) now appends
each flagged element's reason as a `<div class="validation text-error">`
directly inside that element's `.controls` wrapper, and adds Bootstrap's `error`
class to its `.control-group` — the exact convention `form-builder.js`'s
pre-existing `userkey_error()` already uses for every other validation error in
this builder. A flagged element with no `.controls` wrapper (a bare,
unstructured input/textarea) gets the message appended immediately after it
instead. The separate findings list (`.paste-html-findings` /
`#live-preview-findings`) continues to hold only findings with no element to
anchor to (`selectorHint: null`).

**Rationale**: Requested directly — the author should not have to look back and
forth between a list of reasons and the rendered content to work out which
element each reason is about; putting the message right where the eye already is
(same place every other validation error in this builder already appears)
removes that lookup entirely.

**Alternatives considered**:

- A tooltip/title attribute on the flagged element — rejected: invisible until
  hovered, and this builder has no existing convention of hiding validation
  state behind hover.
- Keep reasons only in the separate findings list and have it link/scroll to the
  element — rejected: more code for a worse result than simply moving the
  message to where the element already renders, and inconsistent with
  `userkey_error()`'s established inline convention.

## Decision 12: The three capabilities are visible only to admin users

**Decision**: Requested directly (FR-020) — the two-column layout, the
live-preview toggle button, the "Paste HTML" button, and the "Fix unique names"
button are all wrapped in the existing `isAdmin` check (`views/layout.jade`'s
`isAdmin`, computed from `res.locals.session.roles`, already used elsewhere in
the app and reachable in `form-builder.jade` without any new plumbing) alongside
the pre-existing `status === 0 && canEdit` check. A non-admin writer's other
editing actions (Save, Import, Save as, Generate numbering, etc.) are in their
own, unchanged `status === 0 && canEdit` block and are completely unaffected.

**Rationale**: This is a restriction on who sees this specific author tooling,
not a new access-control category — reusing the role the rest of the app already
checks is simpler and more consistent than introducing a new permission for it.
It is also deliberately a view-layer-only change: `routes/form.js`'s
`POST /forms/:id/paste-validate` and `POST /forms/:id/validate-current` keep
exactly the authorization they already had (authenticated, write access, draft
status) and gained no new `isAdmin` check of their own, since the request was to
hide the buttons, not to lock the routes down for writers who could otherwise
already edit and save the form.

**Alternatives considered**:

- Gate on a new, dedicated permission in `permission.json` instead of the
  `admin` role — rejected: heavier than what was asked, and this isn't a
  resource-access decision (anyone who can write the form can already change its
  content and trigger a rejected save) so much as a choice about which authoring
  tools to surface to which users.
- Also add `isAdmin` enforcement to the two POST routes — rejected as out of
  scope: the request was about button visibility, and the routes' existing
  write-access/draft-status gate already governs who may legitimately call them.

## Bugfix: `POST /forms/:id/validate-current` wrongly 400'd on a brand-new form

**Bug**: On creating a new form, the page's initial, automatic
`refreshLivePreview()` call (`public/javascripts/form-builder.js`, run on every
page load per FR-010/FR-012) sent `currentFormHtml: ''` — a brand-new form's
`#output` is legitimately empty — and the route rejected it with
`400 currentFormHtml is required`, surfacing that raw error text to the author
on a page where nothing was actually wrong.

**Root cause**: The route's guard,
`if (typeof currentFormHtml !== 'string' || !currentFormHtml.trim())`, was
written on the mistaken assumption (documented, and now corrected, in
`contracts/preview-and-validate-findings.md`) that "there is always _something_
in `#output` once a form builder page has loaded" — true for an existing form
being edited, false for one just created. `lib/form-content-validator.js`'s
`validateFullForm` already handles empty input correctly (returns
`{ findings: [] }`); the route never reached it.

**Fix**: Narrowed the guard to `typeof currentFormHtml !== 'string'` — still a
400 for a genuinely malformed request (the field missing or of the wrong type),
but an empty or whitespace-only string (a form with nothing in it yet) now
reaches `validateFullForm` and correctly comes back as a clean "nothing to flag"
result, matching how the live preview already behaves for any other form with no
outstanding issues (quickstart.md Scenario 3, step 7).

## Bugfix: the live preview went stale after removing, duplicating, or reordering a control on the left

**Bug**: `refreshLivePreview()` (FR-012/FR-013) was only called from the edit
cycle's "Done" button, "Fix unique names", and an accepted paste — not from the
three toolbar actions that mutate `#output`'s committed content directly,
without going through that edit/Done cycle: the per-control "remove" button, the
per-control "duplicate" button, and finishing a drag-and-drop reorder (clicking
"Adjust location" a second time, to turn it back off). After any of these, the
panel kept showing whatever it last rendered until some other, unrelated action
happened to refresh it — e.g. the panel could still show a now-deleted field's
old duplicate-name warning, or miss a genuinely new duplicate introduced by a
duplicated control.

**Fix**: Added a `refreshLivePreview()` call right after each of the three
actions' DOM mutation in `public/javascripts/form-builder.js`: the "remove"
click handler (alongside its existing `updateSectionNumbers()` call), the
"duplicate" click handler (same), and the `#adjust` toggle's "turn reordering
off" branch (alongside `$('#output').sortable('destroy')`). Checkbox-set and
table-cell edits were already covered — those are made within a
`.control-group-wrap[data-status="editing"]` well and only committed via the
same generic "Done" button (`done_button()`) that already calls
`refreshLivePreview()`.
