# Contract: `POST /forms/:id/paste-validate`

Internal endpoint on the **session-authenticated web app** server only
(Constitution III — this is never added to `routes/api.js`). Backs User Story 1
(FR-001 through FR-005, FR-015, FR-016).

## Purpose

Given a segment of HTML an author just pasted into the form builder, classify
each distinguishable part as usable or flagged (with a reason), and return a
version of the segment with any unsafe content already removed — all without
writing anything to the form, and without requiring the form to have been saved
(FR-015). The author's subsequent "Insert" action (client-side) appends the
returned `sanitizedHtml` to `#output`; nothing from this endpoint is persisted
by itself. The same `sanitizedHtml` also doubles as what the paste modal renders
as a live preview before the author decides whether to insert it (FR-016,
Decision 7 in `research.md`).

## Request

```
POST {prefix}/forms/:id/paste-validate
Content-Type: application/json
Cookie: <existing session>
```

```json
{
  "html": "<the raw pasted HTML segment as the browser clipboard provided it>",
  "currentFormHtml": "<the builder's #output.html() at the moment Validate was clicked>"
}
```

`:id` is still used to check the requester's permission to write the form and
that its status is draft (`0`) — see "Authorization and state gating" below —
but `:id` is **not** used to fetch the comparison content for duplicate
detection. That comparison content is `currentFormHtml`, sent by the client from
its own live DOM, per Decision 6 in `research.md`: using the form's last-saved
database copy instead would miss a duplicate against any field the author added
or edited earlier in the same session but has not yet saved, defeating the
purpose of pre-save validation (FR-002). `currentFormHtml` is optional — a
brand-new, still-empty form has nothing to compare against — and is treated as
an empty string when omitted; if present, it must be a string (400 otherwise).
It is advisory only: the server trusts it as given, since nothing is persisted
here and the authoritative, unbypassable guarantee against duplicate
names/userkeys remains `model/form.js`'s `pre('save')` hook, which validates the
real document at save time regardless of what this endpoint was told beforehand.

## Authorization and state gating

Identical middleware chain to the existing `PUT /forms/:id/` save route, so this
endpoint is only reachable by someone who could save the form anyway, and only
while it is safe to do so:

```js
auth.ensureAuthenticated,
reqUtils.exist('id', Form),
reqUtils.canWriteMw('id'),
reqUtils.status('id', [0]),
```

No `saveWithHistory`, no version increment, no mutation — this route doesn't
read or write `Form.html` at all; `:id` is used only for the permission and
status checks above, and the duplicate-check context comes from the request
body's `currentFormHtml` (see "Request").

This middleware chain is unchanged by FR-020's admin-only _button_ visibility
(research.md Decision 12): the "Paste HTML" button that calls this endpoint is
now shown only to admin users, but the route itself gained no `isAdmin` check of
its own — any writer who could already reach this route by hand still can. The
restriction is client-side UI scoping, not a new server-side authorization rule.

## Response — 200 OK

```json
{
  "findings": [
    {
      "id": "f1",
      "classification": "usable",
      "reasonCode": null,
      "reason": "Looks like a text field the builder recognizes; it will capture traveler input as expected.",
      "excerpt": "<div class=\"control-group output-control-group\">…</div>",
      "selectorHint": "0"
    },
    {
      "id": "f2",
      "classification": "flagged",
      "reasonCode": "unsafe-content-removed",
      "reason": "This part could run code in the browser, so it was removed and will not be inserted.",
      "excerpt": "<script>…</script>",
      "selectorHint": "1"
    },
    {
      "id": "f3",
      "classification": "flagged",
      "reasonCode": "unrecognized-structure",
      "reason": "This looks like a plain input field, but it isn't wrapped the way the builder's controls need to be, so it won't display or save traveler data correctly.",
      "excerpt": "<input type=\"text\">",
      "selectorHint": "2"
    }
  ],
  "sanitizedHtml": "<the segment with unsafe nodes already removed, ready to insert if accepted>"
}
```

Field meanings are defined once in `../data-model.md` under "Validation Finding"
and reused verbatim by `contracts/preview-and-validate-findings.md`.

## Response — other statuses

- `400` — `html` missing from the body, not a string, or empty/whitespace-only
  after trimming (edge case: "nothing recognizable was pasted" — returned as a
  400 with a message, not as a 200 with an empty `findings` array, since there
  is nothing to accept either way); also `400` when `currentFormHtml` is present
  but not a string.
- `403` — existing `canWriteMw` behavior (not the document's writer).
- `404` — existing `exist('id', Form)` behavior (no such form).
- `409`/whatever `reqUtils.status` already returns today — existing behavior
  when the form is not in draft status.

No new error shape is introduced; this endpoint returns errors the same way the
existing form routes already do.

## Modal preview/DOM contract

Per FR-016 and Decision 7 in `research.md`, the paste modal does not only list
`findings` as text — it renders `sanitizedHtml` into a preview pane inside the
modal (the same `.form-preview`-pane pattern the existing "Import" modal already
uses), all before the author saves anything, by calling the shared
`renderWithFindings($pane, sanitizedHtml, findings)` from
`public/javascripts/lib/finding-renderer.js` (Decision 9 in `research.md`) — the
same function `contracts/preview-and-validate-findings.md`'s whole-form live
preview panel calls. Each finding with a non-null `selectorHint` corresponds to
one element in that rendered preview, located by position among the preview's
matching elements, so its reason is appended directly below that element —
mirroring `form-builder.js`'s existing `userkey_error()` convention (the message
inside `.controls`, `.control-group` marked with Bootstrap's `error` class) —
rather than only being discoverable via a hover tooltip. A finding with a `null`
`selectorHint` (e.g., "nothing recognizable was pasted") is shown as a
standalone message in `.paste-html-findings` instead, since there is no element
to attach it to.

## Idempotency

Pure function of its inputs (the posted `html` and `currentFormHtml`) and the
target form's permission/status — calling it twice with the same inputs returns
the same findings, and calling it never changes form state (and never reads or
depends on `Form.html` in the database). Safe to call repeatedly as the author
edits the pasted text, or continues editing the rest of the form, before
accepting.
