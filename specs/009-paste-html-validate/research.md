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

## Decision 5 (superseded by Decision 8): "Preview and Validate" extends the existing preview page

**Original decision**: `GET /forms/:id/preview` (rendering `form-viewer.jade`) already shows the
form as a traveler would see it and already has a `#show-validation` / `#hide-validation` toggle
(`validation.js`, `form-viewer.js`) that builds a summary from the live DOM. US3 was to extend
this existing route, view, and toggle — computing structural findings over the full *saved*
`form.html` — instead of building a second, parallel preview surface.

**Why this no longer holds**: That design required a successful save before it could show
anything (it read `Form.html` from the database). A later review of this spec established that
the one moment this capability is most needed — right after a Save attempt is *rejected* — is
exactly the moment nothing new has been persisted, so a save-dependent, database-backed preview
can never reflect what the author is trying to diagnose. See Decision 8.

**What was kept from this decision**: Reuse over duplication, and matching the feature
description's ask for "a view that shows how the traveler will look and calls out what won't
work" — Decision 8 keeps both, just sourced from the builder's current content instead of a
database read, and delivered as an always-present panel instead of a separate page.

## Decision 8: "Preview and Validate" is a live, side-by-side panel fed by the current builder content, not a separate save-gated page

**Decision**: The draft form builder page (`views/form-builder.jade`) gains a second column next
to `#output`, showing the current content rendered as a traveler would see it with flagged
sections called out, computed by posting the live `#output.html()` to a new endpoint
(`POST /forms/:id/validate-current`) that runs it through `lib/form-content-validator.js`'s
`validateFullForm`. The existing `GET /forms/:id/preview` route and `views/form-viewer.jade` are
retired — nothing else renders or links to them (confirmed: `form-viewer.jade` is rendered only
by that one route, and that route is linked only from the toolbar button this feature removes).
The panel refreshes on meaningful edit boundaries (finishing an edit, inserting an accepted paste,
running the unique-name check) and, specifically, whenever a Save attempt is rejected by the
server.

**Rationale**: A form's `html` field only changes via a successful save (`PUT /forms/:id/`,
gated by `model/form.js`'s `pre('save')` duplicate-name/userkey check). That means a *rejected*
save, by definition, leaves `Form.html` exactly as it was before the attempt — the content that
was rejected never reaches the database at all. A preview that reads `Form.html` therefore cannot
ever show the author what just failed; it can only show the last thing that successfully saved,
which is not what they need to diagnose. Sourcing the preview from the builder's current,
in-browser content instead — the same approach already adopted for paste-time validation in
Decision 6 — means the exact content that was just rejected is what the author sees called out,
immediately, without the author doing anything beyond attempting the save that failed. Showing it
as an always-present side panel rather than a one-off action also means the author never has to
remember to go check it — it is simply what the right side of the page already shows.

**Alternatives considered**:
- Keep the original design (save-gated, database-backed) — rejected for the reason above: it is
  structurally incapable of showing a rejected save's content, which is the capability's primary
  motivating use case.
- Feed the existing, separate full-page view (`form-viewer.jade`) with the current content via
  `sessionStorage` or a `postMessage` handshake with a newly-opened tab, preserving the "separate
  page" feel — rejected: materially more complex (cross-window data passing, a new query-param
  code path in an otherwise server-rendered view) for no behavioral gain over a panel on the same
  page the author is already looking at, and the user's own direction asked for "side by side,"
  not a second window.
- Toggle `#output` itself in place between "edit mode" and "preview mode" on the same single
  column, instead of adding a second column — rejected: side-by-side was the explicit, stated
  design the user asked for over a toggle, and a second column lets the author compare the two
  continuously rather than switching back and forth.

## Decision 9: The new panel does not touch `form-viewer.js` or `validation.js`

**Decision**: The client-side rendering/marking logic for both the paste modal (US1) and the new
live preview panel (US3) lives in one new shared module
(`public/javascripts/lib/finding-renderer.js`), not inside `public/javascripts/form-viewer.js` or
`public/javascripts/validation.js`.

**Rationale**: `form-viewer.js` is also loaded by `views/released-form.jade` (for viewing a
released form snapshot), and `validation.js` is also loaded by `views/released-form.jade`,
`views/traveler.jade`, `views/traveler-viewer.jade`, `views/traveler-print.jade`, and
`views/group.jade` — all legitimate, unrelated uses (native HTML5 validity summaries for actual
traveler data entry) that predate this feature and must not be put at risk by it. Modifying either
file to add form-builder-specific, structural-finding concerns would mean every one of those
pages loads code that only ever matters on the one page being changed here. A new, dedicated
module keeps this feature's client logic isolated to the files this feature actually owns
(`form-builder.jade`, `form-builder.js`).

**Alternatives considered**: Extend `validationMessage()` in `validation.js` to also render
structural findings, as an earlier draft of this plan proposed when US3 was still going to reuse
`form-viewer.jade` — superseded along with Decision 5, and rejected on its own merits now that
the shared-usage risk above is identified.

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
positional `selectorHint` matching that the whole-form live preview panel (Decision 8) uses —
via the shared `finding-renderer.js` module (Decision 9) — rather than only listing findings as
text.

**Rationale**: FR-016. A textual classification alone doesn't show the author how the content
will actually look, which is the other half of "the builder can show the preview and validation"
right after a paste. Sharing the exact same `selectorHint`-based matching mechanism between the
paste modal and the whole-form panel — rather than inventing a second one — keeps the two
surfaces consistent and gives `selectorHint` a concrete, consistent use in both places.

**Alternatives considered**: A flat, text-only findings list (the feature's original design) —
superseded by FR-016, since it didn't show "how it will actually look," only a classification. A
rich, contenteditable/syntax-highlighted textarea for the raw pasted text — rejected: unnecessary
complexity that risks cutting against Constitution V's "no new frontend framework" spirit;
rendering the already-produced `sanitizedHtml` as real DOM is simpler and reuses existing CSS/JS.
