# Phase 1 Data Model: Paste HTML Content into Form Builder with Validation

## No new persisted entity

This feature adds no new Mongoose schema, field, or collection. It reads and, on
explicit author acceptance, writes the existing `Form.html` String field
(`model/form.js`) through the existing save route (`PUT /forms/:id/`) and its
existing `pre('save')` validation. The three concepts the spec's Key Entities
section names are transient/request-scoped, not stored:

### Pasted HTML Segment

The raw HTML the author pastes into the new "Paste HTML" action. It exists only
for the duration of one validate-then-accept-or-cancel round trip against the
new endpoint (`contracts/paste-validate-endpoint.md`). It is checked against the
builder's current, on-screen content — captured from the live DOM at the moment
"Validate" is clicked, per Decision 6 in `research.md` — which may include edits
made earlier in the same session that have not yet been saved; the check never
fetches a copy from storage for this purpose (FR-002, FR-015). If accepted, its
_sanitized_ form (see Decision 1 in `research.md`) is appended to the in-browser
`#output` DOM, becoming indistinguishable from any other form content the author
built by hand — it is not tracked afterward as a distinct object, and it is only
persisted when the author subsequently clicks the existing "Save" button.

### Validation Finding

One flagged (or explicitly "clean") result produced by
`lib/form-content-validator.js`. Shape (used identically by both new endpoints —
see `contracts/paste-validate-endpoint.md` and
`contracts/preview-and-validate-findings.md`, the latter now backing
`POST /forms/:id/validate-current` rather than the retired
`GET /forms/:id/preview` — per Decision 8 in `research.md`):

| Field            | Type                      | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`             | string                    | Stable per-response identifier for the finding, used to link a list entry to its highlighted element.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `classification` | `"usable"` \| `"flagged"` | Whether this part is expected to work as a traveler control/content.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `reasonCode`     | string                    | Machine-readable reason, one of the fixed set below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `reason`         | string                    | Plain-language explanation shown to the author (FR-003).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `excerpt`        | string                    | Short, escaped HTML snippet identifying which part of the input this finding is about, for display in a findings list.                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `selectorHint`   | string \| null            | A hint (e.g., an index path or an assigned temporary marker) the client uses to locate and highlight the corresponding element in the rendered DOM. Used concretely in both surfaces, via the shared `public/javascripts/lib/finding-renderer.js` module (FR-016, Decisions 7–9 in `research.md`): in the paste modal's preview pane (against the rendered `sanitizedHtml`) and in the whole-form live preview panel (against its own rendering of the current `#output`). `null` when the finding applies to the segment as a whole (e.g., "nothing recognizable was pasted"). |

Fixed `reasonCode` set (drives the plain-language `reason` text; extend only
with a corresponding spec/plan update, not silently):

- `unsafe-content-removed` — the part could execute code or trigger an
  unexpected action (script content, an embedded active element, an
  event-handler attribute) and was stripped by the existing sanitize allowlist
  (FR-004).
- `unrecognized-structure` — the part does not match any traveler control shape
  the templates in `public/builder/input.js` produce (e.g., a bare `<input>`
  with no `.control-group` / `.controls` ancestry, or a tag/pattern the builder
  has no corresponding control for).
- `duplicate-name` — the part's `name` duplicates one already present elsewhere
  in the form, mirroring the exact condition `model/form.js`'s pre-save hook
  already rejects. This also covers two otherwise legitimate, separate radio
  groups that happen to share a `name` — confirmed by DOM containment, not just
  by type and userkey, since two different `.radios` containers sharing a name
  is a real problem even when every button's `data-userkey` happens to match too
  (research.md Decision 3's addendum).
- `duplicate-userkey` — the part's non-empty `data-userkey` duplicates one
  already present on a part with a _different_ `name` elsewhere in the form — a
  separate condition from `duplicate-name` (model/form.js's pre-save hook
  rejects this with its own, distinct message), reported with its own reasonCode
  rather than folded into `duplicate-name` (research.md Decision 10's addendum)
  — this is exactly what's left over after "Fix unique names" (US2) regenerates
  a duplicated `name` but, by design, never touches `data-userkey`.
- `inconsistent-radio-group` — radio inputs confirmed to be in the _same_ radio
  group (same `.radios`/`.control-group.radio-group`, or the same table cell for
  a table-cell radio group) share a `name` but disagree on `data-userkey`,
  mirroring the exact condition `model/form.js`'s pre-save hook already rejects.

A finding with `classification: "usable"` and no `reasonCode` represents a part
that checked out cleanly; it is still returned so the UI can show positive
confirmation (per US1's acceptance scenario 1), not just silence.

### Form Control Element

Not a new entity — this is the existing concept of one piece of form content
(informational or data-capturing) that `model/form.js`,
`public/builder/input.js`, and `form-builder.js` already define and manipulate.
This feature adds two new things the system knows about an existing element,
neither of which is persisted as new schema: whether it currently has a unique
name (derived at check-time by scanning the DOM/HTML, same as the existing
pre-save hook already does), and whether it structurally matches a recognized
control shape (derived at validate-time by `lib/form-content-validator.js`).

## State/lifecycle touchpoints

No new state is introduced. All three capabilities — including the live preview
panel, which replaces the retired `GET /forms/:id/preview` — are additionally
gated to `Form.status === 0` (draft), the same gate `PUT /forms/:id/` already
enforces, per Constitution Principle I. The existing `Form` state machine (`0`
draft → `0.5` under review → `1` released → `2` archived) is unchanged. A
rejected Save attempt (the `pre('save')` hook in `model/form.js` throwing a
`FormError`, surfaced as an HTTP error from `PUT /forms/:id/`) never changes
`Form.status` or `Form.html` — the document is simply never written — which is
precisely why the live preview panel (Decision 8) must be fed from the browser's
current content rather than from re-reading the document afterward.

In addition to the `Form.status === 0` gate, all three capabilities' UI (the
two-column layout, the live-preview toggle, "Paste HTML", and "Fix unique
names") is gated to the admin role (`isAdmin`, FR-020, research.md Decision 12)
— a view-layer-only restriction on top of the existing status/write-access gate,
not a new permission or a change to the two new routes' authorization.
