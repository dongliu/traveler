# Contract: Live side-by-side preview and validation panel

Backs User Story 3 (FR-010 through FR-014, FR-017 through FR-019). Supersedes
the original design of this contract, which extended `GET /forms/:id/preview`;
see Decision 8 in `research.md` for why that no longer holds — a route that only
reflects a successfully-saved `Form.html` can never show the content of a
_rejected_ Save attempt, which is this capability's primary use case.

## What is retired

- `GET /forms/:id/preview` in `routes/form.js` — removed. Nothing else renders
  `form-viewer.jade` (confirmed: its only call site was this route) and, once
  the toolbar link below is removed, nothing else links to this route either.
- `views/form-viewer.jade` — removed, for the same reason.
- `public/javascripts/form-viewer.js` and `public/javascripts/validation.js` are
  **left untouched**. Both are still loaded by other, unrelated pages
  (`views/released-form.jade`; `validation.js` additionally by
  `views/traveler.jade`, `views/traveler-viewer.jade`,
  `views/traveler-print.jade`, `views/group.jade`) for viewing released forms
  and traveler data entry — see Decision 9 in `research.md`. This feature's
  client logic lives in a new, separate module instead (see "Shared rendering
  module" below).

## New route: `POST /forms/:id/validate-current`

Same middleware chain and request/response conventions as
`paste-validate-endpoint.md`'s `POST /forms/:id/paste-validate`, so an author
who can reach one can reach the other:

```js
app.post(
  '/forms/:id/validate-current',
  auth.ensureAuthenticated,
  reqUtils.exist('id', Form),
  reqUtils.canWriteMw('id'),
  reqUtils.status('id', [0]),
  function(req, res) {
    const html = req.body.currentFormHtml;
    if (typeof html !== 'string') {
      return res.status(400).send('currentFormHtml is required');
    }
    const { findings } = formContentValidator.validateFullForm(html);
    return res.status(200).json({ findings });
  }
);
```

Like `paste-validate-endpoint.md`'s route, this middleware chain is unchanged by
FR-020: the live-preview toggle button that triggers calls to this endpoint is
now shown only to admin users (research.md Decision 12), but the route itself
still has no `isAdmin` check — only button visibility is restricted, not
server-side authorization.

### Request

```json
{
  "currentFormHtml": "<the builder's #output.html() right now>"
}
```

Unlike `paste-validate`, there is only one content field — this endpoint
validates one complete document for internal consistency (structure and
duplicates within itself), not a segment against separate existing content.
`currentFormHtml` must be present and a string (400 otherwise — a malformed
request), but it is _not_ required to be non-empty: a brand-new, unsaved form
has nothing yet in `#output`, and that is a legitimate state to validate, not an
error — it simply returns no findings (`validateFullForm('')` already returns
`{ findings: [] }`, per `lib/form-content-validator.js`).

`:id` is used only for the permission and draft-status checks, exactly as in
`paste-validate` — this route never reads or writes `Form.html`.

### Response — 200 OK

```json
{
  "findings": [
    {
      "id": "f1",
      "classification": "flagged",
      "reasonCode": "duplicate-name",
      "reason": "This field's name is already used by another field in the form, so the server will reject saving until one of them is renamed.",
      "excerpt": "<div class=\"control-group output-control-group\">…</div>",
      "selectorHint": "4"
    }
  ]
}
```

Same `Finding` shape as `paste-validate-endpoint.md` (`../data-model.md`). No
`sanitizedHtml` is returned — nothing here is ever inserted anywhere; this call
is purely diagnostic, reusing `validateFullForm` (Decision 2 in `research.md`)
rather than `validateFragment`.

### Response — other statuses

`400` (`currentFormHtml` missing or not a string — not for being empty, see
above), `403` (`canWriteMw`), `404` (`exist`), and `reqUtils.status`'s existing
response when the form is not in draft status.

### Idempotency

Pure function of its input and the target form's permission/status, exactly like
`paste-validate`. Safe to call as often as the refresh triggers below require.

## Layout change: full-width by default, side-by-side when the panel is shown

`views/form-builder.jade`'s draft-only block wraps `#output` in a single well.
Today:

```jade
.well-large
  form.form-horizontal#output
    != html
```

becomes, inside the same `if (status === 0)` region that already gates the rest
of the editing toolbar (for any other status, the single-column block above is
unchanged — no live preview, no second column, no toggle button):

```jade
if (status === 0)
  .row-fluid
    .span12#output-column
      .well-large
        form.form-horizontal#output
          != html
    .span6.hide#live-preview-column
      .well
        h4 Preview and Validate
        form.form-horizontal#live-preview
        #live-preview-findings
else
  .well-large
    form.form-horizontal#output
      != html
```

Per FR-010/FR-018, the page is builder-only by default: `#output-column` starts
as `.span12` (the full width of the `.row-fluid`), and `#live-preview-column`
starts hidden (`class="hide"`, Bootstrap's existing display-none utility,
already used elsewhere in this view e.g. `.modal.hide`) — its `.span6` width
only matters once it is shown. Hidden `<div>`s don't release their grid width to
a sibling on their own in this Bootstrap 2 fixed-width-column grid, which is why
`#output-column`'s own width class has to flip between `span12` and `span6` in
lockstep with `#live-preview-column`'s visibility — see the toggle functions
below. `#live-preview` is where the shared rendering module (below) renders the
current content as a traveler would see it (inputs enabled, no edit buttons),
inside the well; `#live-preview-findings` is where it lists each flagged
finding's reason, mirroring the paste modal's layout.

The old, unconditional `#preview` button/`.btn-group` is removed entirely;
`#toggle-live-preview` is its narrower-scoped replacement, placed with the rest
of the editing toolbar in `.button-footer.container` (next to "Save") rather
than floating above the preview column — it only ever shows or hides what's
already on the page, it never navigates anywhere.

### Show/hide toggle (FR-019) and automatic opening (FR-018)

```js
// public/javascripts/form-builder.js
function showLivePreviewPanel() {
  $('#output-column')
    .removeClass('span12')
    .addClass('span6');
  $('#live-preview-column').removeClass('hide');
  $('#toggle-live-preview').text('Hide preview and validation');
}
function hideLivePreviewPanel() {
  $('#live-preview-column').addClass('hide');
  $('#output-column')
    .removeClass('span6')
    .addClass('span12');
  $('#toggle-live-preview').text('Show preview and validation');
}
$('#toggle-live-preview').click(function() {
  if ($('#live-preview-column').hasClass('hide')) showLivePreviewPanel();
  else hideLivePreviewPanel();
});
```

`refreshLivePreview(options)` (see "Refresh triggers" below) takes an optional
`{ reveal: true }` and calls `showLivePreviewPanel()` once its render completes
only when set. Only the save-rejection trigger passes `reveal: true` — the other
triggers update the panel's content whether or not it is currently shown, but
never force the side-by-side layout on by themselves, so the author is not
interrupted by the page rearranging itself during ordinary editing.

## Shared rendering module: `public/javascripts/lib/finding-renderer.js`

A new, small module — not an extension of `validation.js` or `form-viewer.js`
(Decision 9) — used by **both** the paste modal (US1,
`contracts/paste-validate-endpoint.md`'s "Modal preview/DOM contract") and this
panel:

```js
// renders `html` into `$container`, enabling inputs, and — for each finding at a
// non-null `selectorHint` — appends its `reason` directly below that element,
// mirroring form-builder.js's existing userkey_error() convention: the message
// goes inside the control's `.controls`, and the `.control-group` gets Bootstrap's
// `error` class, so the issue is visible right next to the input, not only in a
// hover tooltip or a separate list; returns nothing — callers read findings from
// the same array they passed in.
export function renderWithFindings($container, html, findings) {
  /* ... */
}
```

This panel calls it as
`renderWithFindings($('#live-preview'), currentFormHtml, findings)` after every
refresh (see below); the paste modal calls it the same way against its own
preview pane. Only findings with a `null` `selectorHint` (nothing to attach the
message to) still need to be listed separately, in
`#live-preview-findings`/`.paste-html-findings`.

## Refresh triggers

`public/javascripts/form-builder.js` calls `POST /forms/:id/validate-current`
with `{ currentFormHtml: $('#output').html() }` and re-renders the panel via
`finding-renderer.js`:

- after "Done" finishes editing a control (existing `done_button` handler) —
  `refreshLivePreview()`,
- after a paste is accepted into `#output` (US1's modal "Insert" handler) —
  `refreshLivePreview()`,
- after "Fix unique names" runs (US2's `$('#fix-unique-names').click` handler) —
  `refreshLivePreview()`,
- **and, per FR-017/FR-018, inside `sendRequest`'s existing `.fail()` handler**
  — today that handler only does `$('form#output').fadeTo('slow', 1)` with no
  detail; it is extended to also call `refreshLivePreview({ reveal: true })`, so
  the moment a Save attempt is rejected, the panel opens itself (if hidden) and
  already reflects the content that was just rejected, with no extra action from
  the author.

It is intentionally **not** refreshed on every keystroke (see Assumptions in
`../spec.md`), to avoid re-validating on every input event while the author is
still typing.
