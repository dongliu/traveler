# Phase 0 Research: Paste HTML Content into Form Builder with Validation

No items in the Technical Context were left as `NEEDS CLARIFICATION` — every open question was
resolved by reading how the existing codebase already handles the adjacent problem. This document
records those decisions so Phase 1 design and `/speckit-tasks` can build on them directly instead
of re-deriving them.

## Decision 1: "Safe" classification reuses the existing save-time sanitize allowlist

**Decision**: The paste validator's safety check calls the exact same allowlist
`lib/req-utils.js` already defines as `htmlSanitizeConfiguration` and already applies via
`reqUtils.sanitize('body', ['html'])` on `PUT /forms/:id/` and `POST /forms/`. It does not define
a second allowlist anywhere else.

**Rationale**: Today, anything pasted straight into the builder's canvas and saved already gets
silently stripped down to this allowlist by the existing save route — the builder currently gives
the author no warning that this happened. If the new validator used a different or
independently-maintained list of "safe" tags/attributes, its "this part is safe" verdict could
drift from what the save route actually keeps, producing exactly the false confidence this
feature exists to prevent. Reusing the one allowlist guarantees the validator's verdict and the
save route's actual behavior never disagree.

**Alternatives considered**:
- A second, hand-written allowlist colocated with the new validator — rejected: duplication is
  the direct cause of the drift risk above.
- A different/newer sanitization library — rejected: no capability gap justifies adding a
  dependency when `sanitize-html` is already in production use for this exact field.

## Decision 2: Structural ("will this work as a traveler control") checks run server-side with `cheerio`

**Decision**: The new shared validator (`lib/form-content-validator.js`) parses pasted/stored
HTML with `cheerio`, which is already a dependency and is already used for this class of problem:
`model/form.js`'s `pre('save')` hook already does `cheerio.load(doc.html)` and walks
`input, textarea` elements to detect duplicate `name`/`data-userkey` and build the
`mapping`/`labels`/`types` fields. The new validator's structural checks are written to stay
consistent with (and where practical, reuse) that same walk, extended with the additional
dimension that hook does not check: whether an element sits inside the ancestor structure
(`.control-group.output-control-group` > `.control-label > span.model-label` / `.controls`) that
the compiled templates in `public/builder/input.js` actually produce.

**Rationale**: Running the structural check server-side with the HTML-parsing library already in
the dependency tree avoids adding any browser-side HTML-parsing dependency, which would cut
against Constitution V's "no new client dependency" spirit even though it only names bundlers and
frameworks explicitly. It also means a pasted element the validator calls "usable" is checked
against the same rules that will actually accept or reject it when the author clicks the
existing "Save" button — today, a duplicate name/userkey introduced by a paste silently fails at
save time with a 400 the UI doesn't surface helpfully (`sendRequest`'s `.fail()` handler only
fades the form back in). Catching that before save, using the same rule, is exactly the gap this
feature closes.

**Alternatives considered**:
- Re-implementing the structural checks as browser-side DOM walking (`DOMParser`) for the paste
  modal, separate from a server-side implementation for the preview route — rejected: two
  implementations of "is this a recognized control shape" would drift from each other and from
  `model/form.js`'s own rules.

## Decision 3: Radio groups are checked and named as one unit, not per `<input>`

**Decision**: The unique-name check (US2) and the structural validator both treat a set of
`type="radio"` inputs that already share a `name` as a single group. If a pasted radio set has no
`name` at all, exactly one generated name is assigned to the whole group, not one per radio
button.

**Rationale**: This is how the builder already behaves when an author creates a new radio group
through the toolbar (`radio_group_name = UID.generateShort()` is assigned once per group), and it
is how `model/form.js`'s pre-save hook already interprets a repeated `name` on `type="radio"`
inputs as expected and valid (it only rejects a repeated name when the input type is not
`radio`, or when radios sharing a name have inconsistent `data-userkey`). Assigning a separate
name per radio button would both misrepresent the data model and fail the existing pre-save
check the moment the author saved.

**Alternatives considered**:
- Treating every `<input>` (including each radio button) as independently needing its own unique
  name — rejected: contradicts the existing, already-enforced radio-group data model and would
  make the "check unique names" action actively break a previously well-formed radio group pasted
  without a name.

## Decision 4: Name collisions are actively guarded, not merely assumed away

**Decision**: The new "check unique names" logic generates a candidate with the existing
`UID.generateShort()` and, before assigning it, checks it against every `name` already present in
the form (regenerating on collision) rather than trusting the generator's randomness alone.

**Rationale**: The spec's FR-008 is an explicit MUST — no generated name may duplicate one
already in the form. The existing call sites (`done_button`, the "Import" flow) call
`UID.generateShort()` without checking for a collision against the form's existing names,
relying on the generator's output space being large enough in practice. That is a reasonable bar
for the existing flows (adding one control at a time, or importing a whole second form), but this
feature's own success criterion (SC-003: "no two elements share the same name") is a hard
guarantee, not a probabilistic one, so the new check adds the explicit guard rather than
inheriting the older call sites' assumption unexamined.

**Alternatives considered**:
- Leaving the collision check implicit as the existing call sites do — rejected: does not meet
  SC-003 as a guarantee, only as a near-certainty.

## Decision 5: "Preview and Validate" extends the existing preview page rather than creating a new one

**Decision**: `GET /forms/:id/preview` (rendering `form-viewer.jade`) already shows the form as a
traveler would see it and already has a `#show-validation` / `#hide-validation` toggle
(`validation.js`, `form-viewer.js`) that builds a summary from the live DOM. US3 extends this
existing route, view, and toggle — computing the same structural findings used by the paste
endpoint over the full saved `form.html` and adding them to the existing summary — instead of
building a second, parallel preview surface.

**Rationale**: The feature description's ask ("the view will show how the traveler will look
like, and call out the sections that might not work") describes a surface that already exists
almost exactly as specified; building a second one would duplicate the "render form.html as a
traveler" logic the existing route and view already provide, and would give the author two
different places to check the same form.

**Alternatives considered**: A dedicated new "Preview and Validate" page/route distinct from the
existing preview — rejected: duplicates working functionality for no behavioral gain and
contradicts the constitution's general DRY intent.

## Decision 6: Paste-time duplicate-check context is the client's current content, not the server's saved copy

**Decision**: The `POST /forms/:id/paste-validate` request carries the author's current `#output`
HTML — captured client-side at the moment "Validate" is clicked — as the context used to detect
`duplicate-name`/`inconsistent-radio-group` findings (FR-002, FR-015), instead of the server
re-reading `Form.html` from MongoDB.

**Rationale**: The entire point of paste-time validation is to catch problems before any save
happens. If the duplicate check used the form's last-saved copy, it would miss a collision
against any field the author added or edited earlier in the same session but has not yet saved —
exactly the gap a round-trip-to-saved-copy design leaves open, and exactly the scenario FR-002's
"including any edits made in this session that have not yet been saved" now calls out explicitly.
Sourcing the comparison content from the client's live DOM instead closes that gap, and costs
nothing extra, since the builder already holds this content in memory. This check remains
advisory only: the server trusts the client-sent content as-is, because there is no security
property riding on it — the authoritative, unbypassable guarantee against duplicate
names/userkeys is, and remains, `model/form.js`'s `pre('save')` hook, which validates the actual
document being saved, not anything the client claimed about it beforehand.

**Alternatives considered**: Re-fetching `Form.html` from the database, as the original design of
this endpoint did — rejected: exactly the staleness gap above, which a prior review of this spec
flagged directly ("if preview is loaded from a saved copy from the server, then it will not
[catch an unsaved duplicate]"). Requiring the author to save before pasting — rejected: defeats
the purpose of paste-time validation and contradicts FR-015's explicit "MUST NOT require the form
to be saved first."

## Decision 7: Paste-time validation renders a live preview, not only a text list

**Decision**: The paste modal renders the endpoint's returned `sanitizedHtml` into a preview pane
inside the modal (reusing the existing Import modal's `.form-preview`-pane pattern already present
in `form-builder.js`) and marks each flagged element within that rendering using the same
positional `selectorHint` matching `contracts/preview-and-validate-findings.md` already defines
for the whole-form preview page — rather than only listing findings as text.

**Rationale**: FR-016. A textual classification alone doesn't show the author how the content
will actually look, which is the other half of "the builder can show the preview and validation"
right after a paste. Reusing the exact same `selectorHint`-based matching mechanism as the
whole-form preview page — rather than inventing a second one — keeps the two surfaces consistent
and gives `selectorHint` a concrete, consistent use in both places.

**Alternatives considered**: A flat, text-only findings list (the feature's original design) —
superseded by FR-016, since it didn't show "how it will actually look," only a classification. A
rich, contenteditable/syntax-highlighted textarea for the raw pasted text — rejected: unnecessary
complexity that risks cutting against Constitution V's "no new frontend framework" spirit;
rendering the already-produced `sanitizedHtml` as real DOM is simpler and reuses existing CSS/JS.
