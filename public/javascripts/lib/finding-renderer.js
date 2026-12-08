// Shared client-side renderer for form-content-validator.js findings.
//
// Used by both the paste-and-validate modal (US1) and the live
// side-by-side preview panel (US3) — see
// specs/009-paste-html-validate/research.md Decisions 7-9. Deliberately
// its own module, not an extension of validation.js/form-viewer.js, since
// those files are also loaded by released-form and traveler-viewing pages
// that have nothing to do with the form builder.

/**
 * Render `html` into `$container` as a live preview (inputs enabled, no
 * edit buttons) and, for each finding at a non-null `selectorHint` (the
 * index of a top-level child of the parsed content, per
 * lib/form-content-validator.js), append its reason directly below that
 * element — mirroring the exact inline-error convention
 * `form-builder.js`'s existing `userkey_error()` already uses: the
 * message goes inside the control's `.controls` wrapper, and the
 * `.control-group` gets Bootstrap's `error` class (red label/input/
 * help-text, same as every other validation error already shown in this
 * builder) — so the issue is visible right where the author is already
 * looking, not only in a hover tooltip or a separate list elsewhere on
 * the page. A flagged element with no such wrapper (a bare, unstructured
 * control) gets the message appended right after it instead.
 *
 * Findings with a `null` selectorHint are not attached to any element —
 * the caller renders those as standalone messages.
 *
 * @param   {jQuery}  $container  where to render
 * @param   {string}  html        the (already sanitized) content to render
 * @param   {Array}   findings    Finding objects from form-content-validator.js
 * @return  {void}
 */
export function renderWithFindings($container, html, findings) {
  $container.empty();
  $container.append(html);
  $container.find('input, textarea').removeAttr('disabled');

  const topNodes = $container.children();
  (findings || []).forEach(finding => {
    if (finding.selectorHint === null || finding.selectorHint === undefined) {
      return;
    }
    const index = Number(finding.selectorHint);
    if (Number.isNaN(index) || index < 0 || index >= topNodes.length) {
      return;
    }
    const $node = topNodes.eq(index);
    if (finding.classification !== 'flagged') {
      return;
    }
    const message = `<div class="validation text-error">${finding.reason ||
      ''}</div>`;
    const $controls = $node.find('.controls');
    if ($controls.length) {
      $controls.last().append(message);
      $node.addClass('error');
    } else if ($node.is('input, textarea')) {
      $node.addClass('invalid').after(message);
    } else {
      $node.addClass('error').append(message);
    }
  });
}
