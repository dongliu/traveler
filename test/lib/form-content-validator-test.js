require('chai').should();

const {
  validateFragment,
  validateFullForm,
} = require('../../lib/form-content-validator');

const RECOGNIZED_TEXT_CONTROL =
  '<div class="control-group output-control-group"><div class="control-label"><span class="control-number"></span> <span class="model-label">Operator name</span></div><div class="controls"><input type="text" disabled="disabled" name="abc123" data-userkey="operator"/><span class="help-block"></span></div></div>';

function withName(html, name) {
  return html.replace('name="abc123"', `name="${name}"`);
}

describe('form-content-validator', function() {
  describe('#validateFragment', function() {
    it('flags a <script> block as unsafe-content-removed and strips it from sanitizedHtml', function() {
      const result = validateFragment('<script>alert(1)</script>', '');
      result.findings.length.should.equal(1);
      result.findings[0].classification.should.equal('flagged');
      result.findings[0].reasonCode.should.equal('unsafe-content-removed');
      result.findings[0].selectorHint === null;
      result.sanitizedHtml.should.equal('');
    });

    it('flags a bare <input> with no surrounding structure as unrecognized-structure', function() {
      const result = validateFragment('<input type="text">', '');
      result.findings.length.should.equal(1);
      result.findings[0].classification.should.equal('flagged');
      result.findings[0].reasonCode.should.equal('unrecognized-structure');
    });

    it('flags a recognized control whose name already appears in existingFormHtml as duplicate-name', function() {
      const existing = withName(RECOGNIZED_TEXT_CONTROL, 'taken');
      const pasted = withName(RECOGNIZED_TEXT_CONTROL, 'taken');
      const result = validateFragment(pasted, existing);
      result.findings.length.should.equal(1);
      result.findings[0].classification.should.equal('flagged');
      result.findings[0].reasonCode.should.equal('duplicate-name');
    });

    it('classifies a well-formed, non-duplicate control as usable', function() {
      const result = validateFragment(RECOGNIZED_TEXT_CONTROL, '');
      result.findings.length.should.equal(1);
      result.findings[0].classification.should.equal('usable');
      result.findings[0].reasonCode === null;
      result.sanitizedHtml.should.contain('abc123');
    });

    it('treats an empty or whitespace-only segment as having nothing to validate', function() {
      const result = validateFragment('   ', '');
      result.findings.length.should.equal(0);
      result.sanitizedHtml.should.equal('');
    });

    it('checks duplicate names against the posted existingFormHtml, not any stored copy', function() {
      // existingFormHtml here simulates the builder's current, unsaved DOM —
      // this function has no notion of "saved" vs "unsaved", it only sees
      // whatever string it is given (research.md Decision 6).
      const existing = withName(RECOGNIZED_TEXT_CONTROL, 'unsaved-field');
      const pasted = withName(RECOGNIZED_TEXT_CONTROL, 'unsaved-field');
      const result = validateFragment(pasted, existing);
      result.findings[0].reasonCode.should.equal('duplicate-name');
    });

    it('does not flag a radio group sharing one name with consistent userkeys', function() {
      // data-userkey lives on each <input> (per public/builder/input.js's
      // radio_button template), not on the wrapping div — a div only
      // allows class/style under lib/req-utils.js's sanitize config.
      const radioGroup =
        '<div class="control-group radio-group"><div class="control-label"><span class="model-label">Pick one</span></div><div class="controls"><div class="radios"><label class="radio"><input type="radio" name="r1" data-userkey="choice" value="a"/><span>a</span></label><label class="radio"><input type="radio" name="r1" data-userkey="choice" value="b"/><span>b</span></label></div></div></div>';
      const result = validateFragment(radioGroup, '');
      result.findings.length.should.equal(1);
      result.findings[0].classification.should.equal('usable');
    });

    it('flags an inconsistent radio group (same name, different userkey) as inconsistent-radio-group', function() {
      const radioGroup =
        '<div class="control-group radio-group"><div class="control-label"><span class="model-label">Pick one</span></div><div class="controls"><div class="radios"><label class="radio"><input type="radio" name="r1" data-userkey="choice-a" value="a"/><span>a</span></label><label class="radio"><input type="radio" name="r1" data-userkey="choice-b" value="b"/><span>b</span></label></div></div></div>';
      const result = validateFragment(radioGroup, '');
      result.findings.length.should.equal(1);
      result.findings[0].reasonCode.should.equal('inconsistent-radio-group');
    });

    it('flags two separate radio groups that share a name as duplicate-name, even with matching userkeys', function() {
      // Two distinct questions, each its own .radios container, that
      // accidentally ended up with the same name (and, to show this isn't
      // just a userkey mismatch, the same userkey too). The browser would
      // treat these four buttons as one mutually-exclusive set, breaking
      // both questions' independence, so this must be flagged regardless
      // of the userkeys matching.
      const groupOne =
        '<div class="control-group radio-group"><div class="control-label"><span class="model-label">Question 1</span></div><div class="controls"><div class="radios"><label class="radio"><input type="radio" name="shared" data-userkey="q" value="a"/><span>a</span></label><label class="radio"><input type="radio" name="shared" data-userkey="q" value="b"/><span>b</span></label></div></div></div>';
      const groupTwo =
        '<div class="control-group radio-group"><div class="control-label"><span class="model-label">Question 2</span></div><div class="controls"><div class="radios"><label class="radio"><input type="radio" name="shared" data-userkey="q" value="x"/><span>x</span></label><label class="radio"><input type="radio" name="shared" data-userkey="q" value="y"/><span>y</span></label></div></div></div>';
      const result = validateFragment(groupOne + groupTwo, '');
      result.findings.length.should.equal(2);
      result.findings[0].reasonCode.should.equal('duplicate-name');
      result.findings[1].reasonCode.should.equal('duplicate-name');
    });

    it('flags a pasted radio group that duplicates the name of an existing radio group', function() {
      const existingGroup =
        '<div class="control-group radio-group"><div class="control-label"><span class="model-label">Existing</span></div><div class="controls"><div class="radios"><label class="radio"><input type="radio" name="shared" data-userkey="q" value="a"/><span>a</span></label><label class="radio"><input type="radio" name="shared" data-userkey="q" value="b"/><span>b</span></label></div></div></div>';
      const pastedGroup =
        '<div class="control-group radio-group"><div class="control-label"><span class="model-label">Pasted</span></div><div class="controls"><div class="radios"><label class="radio"><input type="radio" name="shared" data-userkey="q" value="x"/><span>x</span></label><label class="radio"><input type="radio" name="shared" data-userkey="q" value="y"/><span>y</span></label></div></div></div>';
      const result = validateFragment(pastedGroup, existingGroup);
      result.findings.length.should.equal(1);
      result.findings[0].reasonCode.should.equal('duplicate-name');
    });

    it('does not flag a checkbox-set member with no individual control-label', function() {
      const checkboxInSet =
        '<div class="control-group output-control-group"><div class="controls"><label class="checkbox"><input type="checkbox" disabled="disabled" data-userkey="opt1"/><span>Option 1</span></label></div></div>';
      const result = validateFragment(checkboxInSet, '');
      result.findings.length.should.equal(1);
      result.findings[0].classification.should.equal('usable');
    });

    it('does not flag table-cell inputs, which have no .controls/.control-label of their own (table-builder.js)', function() {
      // Mirrors exactly what public/javascripts/lib/table-builder.js's
      // applyCellType() produces for text/checkbox/radio/file cells: each
      // input sits directly in a <td>, with only the whole table sharing
      // one .control-group.table-group ancestor.
      const table =
        '<div class="control-group table-group">' +
        '<span class="table-group-number"></span> <span class="table-group-label">Table</span>' +
        '<table class="form-table table table-bordered"><tbody>' +
        '<tr><th data-cell-type="header"><strong>Column 1</strong></th></tr>' +
        '<tr><td data-cell-type="text"><input type="text" disabled="disabled" name="cell-text" data-userkey="cell-text"/></td></tr>' +
        '<tr><td data-cell-type="checkbox"><label class="checkbox"><input type="checkbox" disabled="disabled" name="cell-check" data-userkey="cell-check"/><span>check</span></label></td></tr>' +
        '<tr><td data-cell-type="radio"><label class="radio"><input type="radio" disabled="disabled" name="cell-radio" value="a" data-userkey="cell-radio"/><span>a</span></label><label class="radio"><input type="radio" disabled="disabled" name="cell-radio" value="b" data-userkey="cell-radio"/><span>b</span></label></td></tr>' +
        '<tr><td data-cell-type="file"><input type="file" disabled="disabled" name="cell-file" data-userkey="cell-file"/></td></tr>' +
        '</tbody></table></div>';
      const result = validateFragment(table, '');
      result.findings.length.should.equal(1);
      result.findings[0].classification.should.equal('usable');
    });
  });

  describe('#validateFullForm', function() {
    it('produces no flagged findings for a clean, well-formed form', function() {
      const result = validateFullForm(RECOGNIZED_TEXT_CONTROL);
      result.findings.length.should.equal(1);
      result.findings[0].classification.should.equal('usable');
    });

    it('flags a leftover unrecognized-structure element', function() {
      const result = validateFullForm('<input type="text" name="x">');
      result.findings.length.should.equal(1);
      result.findings[0].reasonCode.should.equal('unrecognized-structure');
    });

    it('flags a leftover duplicate-name within the same document', function() {
      const one = withName(RECOGNIZED_TEXT_CONTROL, 'dup');
      const two = withName(RECOGNIZED_TEXT_CONTROL, 'dup');
      const result = validateFullForm(one + two);
      result.findings.length.should.equal(2);
      result.findings[0].reasonCode.should.equal('duplicate-name');
      result.findings[1].reasonCode.should.equal('duplicate-name');
    });

    it('flags a duplicate data-userkey as duplicate-userkey, not duplicate-name, once the names themselves are unique', function() {
      // Reproduces what "Fix unique names" leaves behind: two fields that
      // originally duplicated both name and userkey get their names
      // regenerated (now unique) but keep their original, still-duplicated
      // userkey untouched. The remaining problem is the key, not the name,
      // and must be reported as such.
      const one = withName(RECOGNIZED_TEXT_CONTROL, 'freshName1');
      const two = withName(RECOGNIZED_TEXT_CONTROL, 'freshName2');
      const result = validateFullForm(one + two);
      result.findings.length.should.equal(2);
      result.findings[0].reasonCode.should.equal('duplicate-userkey');
      result.findings[1].reasonCode.should.equal('duplicate-userkey');
    });

    it('treats an empty document as having nothing to validate', function() {
      const result = validateFullForm('');
      result.findings.length.should.equal(0);
    });
  });
});
