# Contract: `GET /forms/:id/preview` findings extension

Backs User Story 3 (FR-010 through FR-012). This route and view already exist
(`routes/form.js`, `views/form-viewer.jade`, `public/javascripts/form-viewer.js`,
`public/javascripts/validation.js`); this contract covers only what is added.

## Route change

The handler already does:

```js
app.get(
  '/forms/:id/preview',
  auth.ensureAuthenticated,
  reqUtils.exist('id', Form),
  reqUtils.canReadMw('id'),
  function(req, res) {
    const form = req[req.params.id];
    return res.render('form-viewer', routesUtilities.getRenderObject(req, {
      id: req.params.id,
      title: form.title,
      html: form.html,
    }));
  }
);
```

It gains one additional computed field, using the same validator and the same `Finding` shape as
`paste-validate-endpoint.md` (see `../data-model.md`), run in "whole saved form" mode (Decision 2
in `research.md`) rather than "pasted fragment" mode — so no `unsafe-content-removed` findings
are expected here in practice, since `form.html` has already been through save-time
sanitization; `unrecognized-structure`, `duplicate-name`, and `inconsistent-radio-group` remain
possible, e.g. for content a prior save let through before this feature existed, or introduced by
any means other than the paste flow:

```js
findings: formContentValidator.validateFullForm(form.html).findings,
```

Authorization gains one new restriction. Per FR-014, all three of this feature's capabilities —
including Preview and Validate — are available only while the form is in draft status. The route
keeps its existing `reqUtils.canReadMw('id')` gate (no write capability is required just to see
what's flagged) and additionally requires `reqUtils.status('id', [0])`, the same draft-only gate
already used by `PUT /forms/:id/` and the new `paste-validate` endpoint:

```js
app.get(
  '/forms/:id/preview',
  auth.ensureAuthenticated,
  reqUtils.exist('id', Form),
  reqUtils.canReadMw('id'),
  reqUtils.status('id', [0]),
  function(req, res) { /* ... */ }
);
```

This is a deliberate change from today's behavior: `GET /forms/:id/preview` previously rendered
at any `Form.status` (the toolbar's `#preview` button was not restricted to draft either — see
the Toolbar label change section below). After this change, the route — and the "Preview and
Validate" button that links to it — is only reachable while the form is a draft. This does not
remove all visibility into a non-draft form's content: a reviewer looking at a form under review
(status `0.5`) still sees its rendered `html` inline on the form-builder page itself
(`views/form-builder.jade`'s `!= html` block, which is unconditional on status). What goes away
for a non-draft form is only this separate, dedicated preview page/tab and its enabled-inputs /
validation-panel view.

## View/DOM contract

`findings` is serialized into the page (mirroring how the existing route already inlines
`title` as `var title = !{JSON.stringify(title)};`) so client script can read it without a
second request:

```jade
script(type='text/javascript').
  var title = !{JSON.stringify(title)};
  var findings = !{JSON.stringify(findings)};
```

Each finding with a non-null `selectorHint` corresponds to one rendered element in `#output`,
located the same way the existing `validationMessage()` function in `validation.js` already
walks `form.elements` / `.control-group` ancestry — by position among the form's controls, not by
adding new markup to every element up front. No new `data-*` attribute is required on every
control; the extended script locates the Nth matching finding to the Nth matching control the
same way the existing per-element loop already does.

## Behavior change to the existing toggle

`#show-validation` / `#hide-validation` (`form-viewer.js`) and `validationMessage()`
(`validation.js`) are extended, not replaced:

- `validationMessage()` keeps producing its existing per-control native-validity summary
  (required/filled, HTML5 constraint messages).
- A new, small addition appends one line per `flagged` finding to the same `#validation` summary
  panel, and adds a shared "flagged" visual treatment (reusing the existing `.invalid` class
  styling already used by `markValidity()`, extended to controls identified by a finding rather
  than only by `checkValidity()`) to the corresponding element in `#output`.
- `#show-validation` continues to reveal the (now combined) summary; `#hide-validation` continues
  to hide it and remove the per-element marks — exactly their existing responsibilities today,
  just over a combined data set.

## Toolbar label change and draft-only gating

`views/form-builder.jade`'s existing button sits in its own unconditional `.btn-group`, rendered
regardless of `status`, immediately before the `if (status === 0)` block that already holds
"Import," "Save as," and "Generate numbering":

```jade
.btn-group
  a.btn.btn-info#preview(data-toggle='tooltip', title='the form needs be saved first', href='preview', target='#{viewConfig.linkTarget}') Preview
if (status === 0)
  .btn-group
    button.btn.btn-primary#import(...) Import
  ...
```

Per FR-014, this button moves inside that same `if (status === 0)` block — alongside Import,
Save as, and Generate numbering, the other actions already restricted to draft — and its label
changes:

```jade
if (status === 0)
  .btn-group
    a.btn.btn-info#preview(data-toggle='tooltip', title='the form needs be saved first', href='preview', target='#{viewConfig.linkTarget}') Preview and Validate
  .btn-group
    button.btn.btn-primary#import(...) Import
  ...
```

No change to the existing "must save first" guard in `form-builder.js`'s `$('#preview').click`
handler (FR-012) — only the label, the button's position relative to the `if (status === 0)`
guard, and the destination page's behavior (via the route-level gate above) change.
