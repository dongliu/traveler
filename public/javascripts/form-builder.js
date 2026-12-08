/* eslint-disable no-param-reassign */
/* global formStatus, released_form_version_mgmt, selectColumn, titleColumn, versionColumn, releasedOnColumn, releasedByColumn, releasedFormLinkColumn, sDomPage, selectMultiEvent, filterEvent, fnAddFilterFoot, selectOneEvent, fnGetSelectedInPage, id  */

/* global tinymce: false, rivets: false, UID: false, input: false, spec: false,
 ajax401: false, disableAjaxCache:false, prefix: false, updateAjaxURL: false,
 formType, livespan, Holder, moment */

/* eslint max-nested-callbacks: [2, 4], complexity: [2, 20] */

import {
  checkbox_set_edit,
  binding_checkbox_set_events,
} from './lib/checkbox-set.js';
import { table_edit, binding_table_events } from './lib/table-builder.js';
import { mceConfig } from './lib/mce-config.js';
import { renderWithFindings } from './lib/finding-renderer.js';

let initHtml = '';

// The top-level #output nodes most recently inserted by an accepted paste
// (specs/009-paste-html-validate User Story 2's "Fix unique names"), or
// null once consumed/if nothing has been pasted since the last fix. A
// paste can carry over names copied from elsewhere, so this section gets
// its names force-regenerated rather than just filled in when missing.
let lastPastedNodes = null;

/**
 * send request with data, and exec cb on response
 *
 * @param   {Object}  data    request body data
 * @param   {function}  cb    callback
 * @param   {string}  option  available options
 *
 * @return  {void}
 */
function sendRequest(data, cb, option) {
  const path = window.location.pathname;
  let url;
  let type;
  if (option === 'saveas') {
    url = `${prefix}/forms/`;
    type = 'POST';
  } else if (option === 'review') {
    url = `${path}review/results`;
    type = 'POST';
  } else if (option === 'status') {
    url = `${path}status`;
    type = 'PUT';
  } else if (option === 'release') {
    url = `${path}released`;
    type = 'PUT';
  } else {
    url = path;
    type = 'PUT';
  }
  $.ajax({
    url,
    type,
    async: true,
    data: JSON.stringify(data),
    contentType: 'application/json',
    processData: false,
  })
    .done(function(responseData, textStatus, request) {
      const timestamp = request.getResponseHeader('Date');
      if (responseData.location) {
        $('#message').append(
          `<div class="alert alert-success"><button class="close" data-dismiss="alert">x</button>New resource is available at <a href="${responseData.location}">${responseData.location}</a></div>`
        );
      } else {
        $('#message').append(
          `<div class="alert alert-success"><button class="close" data-dismiss="alert">x</button>The changes were saved ${livespan(
            timestamp
          )}.</div>`
        );
      }
      $.livestamp.resume();
      if (cb) {
        cb();
      }
    })
    .fail(function() {
      $('form#output').fadeTo('slow', 1);
      // FR-017: a rejected save was never persisted, so the live preview
      // (if present) must reflect exactly the content that was just
      // rejected, not a database read — refresh it here rather than
      // requiring the author to do anything else. The panel is hidden by
      // default, so reveal it too: this is exactly the moment the author
      // needs to see it, and it would otherwise update invisibly.
      refreshLivePreview({ reveal: true });
    });
}

/**
 * Switch the page into the side-by-side layout: shrink the editing column
 * to make room for the live preview and validation column, show that
 * column, and flip the toggle button's label to match.
 *
 * @return  {void}
 */
function showLivePreviewPanel() {
  $('#output-column')
    .removeClass('span12')
    .addClass('span6');
  $('#live-preview-column').removeClass('hide');
  $('#toggle-live-preview').text('Hide preview and validation');
}

/**
 * Return to the default, builder-only layout: hide the live preview and
 * validation column, give the editing column the full width back, and
 * flip the toggle button's label to match.
 *
 * @return  {void}
 */
function hideLivePreviewPanel() {
  $('#live-preview-column').addClass('hide');
  $('#output-column')
    .removeClass('span6')
    .addClass('span12');
  $('#toggle-live-preview').text('Show preview and validation');
}

/**
 * Recompute and re-render the live side-by-side preview and validation
 * panel (specs/009-paste-html-validate User Story 3) from the builder's
 * current #output content. A safe no-op when the panel isn't present on
 * the page (non-draft status, or read-only viewer — see
 * views/form-builder.jade's `canEdit` gate). The panel is hidden by
 * default; this always refreshes its content regardless, so it is current
 * whenever the author chooses to look, and only forces it open when
 * `options.reveal` is set (specifically, on a rejected save).
 *
 * @param   {Object}  [options]
 * @param   {boolean} [options.reveal]  force the panel open once refreshed
 *
 * @return  {void}
 */
function refreshLivePreview(options) {
  const reveal = Boolean(options && options.reveal);
  const $livePreview = $('#live-preview');
  if ($livePreview.length === 0) {
    return;
  }
  cleanBeforeSave();
  const currentFormHtml = $('#output').html();
  $.ajax({
    url: `${window.location.pathname}validate-current`,
    type: 'POST',
    contentType: 'application/json',
    data: JSON.stringify({ currentFormHtml }),
  }).done(function(result) {
    renderWithFindings($livePreview, currentFormHtml, result.findings);
    // Findings attached to an element (selectorHint !== null) are already
    // shown inline, right below that element, by renderWithFindings;
    // only standalone findings (nothing to attach to) need to be listed
    // here too.
    const $findingsList = $('#live-preview-findings').empty();
    result.findings
      .filter(function(finding) {
        return (
          finding.classification === 'flagged' && finding.selectorHint === null
        );
      })
      .forEach(function(finding) {
        $findingsList.append(
          `<div class="alert alert-error">${finding.reason}</div>`
        );
      });
    if (reveal) {
      showLivePreviewPanel();
    }
  });
}

function archive_prior_released_forms(target) {
  if (!target) {
    return;
  }
  for (const [key, value] of Object.entries(target)) {
    $.ajax({
      url: `/released-forms/${key}/status`,
      type: 'PUT',
      async: false,
      data: JSON.stringify(value),
      contentType: 'application/json',
      processData: false,
    })
      .done(function(data) {
        $('#message').append(
          `<div class="alert alert-success"><button class="close" data-dismiss="alert">x</button>${data}</div>`
        );
      })
      .fail(function(data) {
        $('#message').append(
          `<div class="alert alert-error"><button class="close" data-dismiss="alert">x</button>${data}</div>`
        );
      });
  }
}

function userkey_error($userkey, msg) {
  if (!$userkey.closest('.control-group').hasClass('error')) {
    $userkey
      .closest('.controls')
      .append(`<div class="validation text-error">${msg}</div>`)
      .closest('.control-group')
      .addClass('error');
  }
}

function updateSectionNumbers() {
  let sectionNumber = 0;
  let instructionNumber = 0;
  let controlNumber = 0;
  // assign the sequence number to all legend
  $('#output')
    .find('legend, .control-label, .rich-instruction, .table-group')
    .each(function() {
      if ($(this).is('legend')) {
        sectionNumber += 1;
        // reset control number
        controlNumber = 0;
        instructionNumber = 0;
        $(this)
          .find('.section-number')
          .text(sectionNumber);
      } else if ($(this).is('div.rich-instruction')) {
        instructionNumber += 1;
        // reset control number
        controlNumber = 0;

        $(this)
          .find('.rich-instruction-number')
          .text(`${sectionNumber}.${instructionNumber}`);
      } else if ($(this).is('.table-group')) {
        instructionNumber += 1;
        controlNumber = 0;
        $(this)
          .find('.table-group-number')
          .first()
          .text(`${sectionNumber}.${instructionNumber}`);
      } else {
        controlNumber += 1;
        $(this)
          .find('.control-number')
          .text(`${sectionNumber}.${instructionNumber}.${controlNumber}`);
      }
    });
}

function addSectionNumbers() {
  $('#output')
    .find('legend, .control-label, .tinymce, .table-group')
    .each(function() {
      if ($(this).is('legend')) {
        prependSpanIfNotExists(this, 'section-number');
      } else if ($(this).is('div.tinymce')) {
        const instructionParent = this.parentElement;
        addSectionNumberToRichInstruction(instructionParent);
      } else if ($(this).is('.table-group')) {
        prependSpanIfNotExists(this, 'table-group-number');
      } else {
        prependSpanIfNotExists(this, 'control-number');
      }
    });
}

function addSectionNumberToRichInstruction(richInstructionParent) {
  let target = richInstructionParent;
  if (richInstructionParent.className !== 'rich-instruction') {
    const tinymceChild = $(richInstructionParent).find('.tinymce')[0];
    richInstructionParent.removeChild(tinymceChild);

    const richInstructionDiv = document.createElement('div');
    richInstructionDiv.className = 'rich-instruction';
    richInstructionDiv.appendChild(tinymceChild);
    richInstructionParent.appendChild(richInstructionDiv);
    target = richInstructionDiv;
  }

  prependSpanIfNotExists(target, 'rich-instruction-number');
}

function prependSpanIfNotExists(element, sectionName) {
  if ($(element).find(`.${sectionName}`).length === 0) {
    $(element).prepend(`<span class="${sectionName}"></span>&nbsp;`);
  }
}

function done_button(view, $out) {
  return function(e) {
    e.preventDefault();
    // validate the userkey according to current form
    const userKeyInput = $('.well.spec input[name="userkey"]');
    let userkey = userKeyInput.val();
    if (typeof userkey !== 'undefined') {
      userkey = userkey.trim();
      if (!userKeyInput[0].validity.valid) {
        userkey_error(userKeyInput, 'Invalid userkey format');
        return;
      }
      if (
        userkey &&
        $(
          `.control-group-wrap[data-status!="editing"] input[data-userkey="${userkey}"]`
        ).length >= 1
      ) {
        userkey_error(userKeyInput, 'duplicated userkey found');
        return;
      }
    }
    view.unbind();
    $(this)
      .closest('.spec')
      .remove();
    // assign unique name if not yet
    $('input, textarea', $out).each(function() {
      if (!$(this).attr('name')) {
        $(this).attr('name', UID.generateShort());
      }
    });

    // assign id to legend, id is used for side nav
    $('legend', $out).each(function() {
      if (!$(this).attr('id')) {
        $(this).attr('id', UID.generateShort());
      }
    });

    updateSectionNumbers();
    $out.closest('.control-group-wrap').removeAttr('data-status');
    refreshLivePreview();
  };
}

/**
 * Scan every input/textarea under `$out` for a missing unique `name` and
 * assign one automatically (specs/009-paste-html-validate User Story 2).
 * A set of `type="radio"` inputs that already share a name, or that are
 * found entirely unnamed within the same radio-group container, is
 * treated as one unit needing exactly one generated name — see
 * research.md Decision 3 — rather than one per radio button. Every
 * generated name is checked against every name already present anywhere
 * in `$out` and regenerated on collision (Decision 4), so this never
 * produces a duplicate and never touches an element that already has a
 * name.
 *
 * @param   {jQuery}  $out  the form content to scan (typically #output)
 *
 * @return  {number}  how many elements were given a new name
 */
function checkUniqueNames($out) {
  const existingNames = new Set();
  $('input, textarea', $out).each(function() {
    const name = $(this).attr('name');
    if (name) {
      existingNames.add(name);
    }
  });

  function freshName() {
    let candidate = UID.generateShort();
    while (existingNames.has(candidate)) {
      candidate = UID.generateShort();
    }
    existingNames.add(candidate);
    return candidate;
  }

  let fixedCount = 0;
  const handledRadioGroups = new Map();

  $('input, textarea', $out).each(function() {
    const $el = $(this);
    if ($el.attr('name')) {
      return;
    }
    if ($el.attr('type') === 'radio') {
      const $group = $el.closest('.radios, .control-group');
      if ($group.length) {
        const groupEl = $group[0];
        if (handledRadioGroups.has(groupEl)) {
          $el.attr('name', handledRadioGroups.get(groupEl));
          fixedCount += 1;
          return;
        }
        const name = freshName();
        handledRadioGroups.set(groupEl, name);
        $('input[type="radio"]', $group).each(function() {
          if (!$(this).attr('name')) {
            $(this).attr('name', name);
            fixedCount += 1;
          }
        });
        return;
      }
    }
    $el.attr('name', freshName());
    fixedCount += 1;
  });

  return fixedCount;
}

/**
 * The "Fix unique names" action: force-regenerate every `name` within the
 * section most recently inserted by an accepted paste (`lastPastedNodes`),
 * since a paste can carry over names copied from elsewhere in the form —
 * then fill in any still-missing names across the rest of `$out` via
 * `checkUniqueNames`. Regenerating only ever clears `name`, never
 * `data-userkey`, which the author may have set deliberately.
 *
 * @param   {jQuery}  $out  the form content to scan (typically #output)
 *
 * @return  {{regeneratedCount: number, missingFixed: number}}
 *   `regeneratedCount` is how many names were cleared and reassigned from
 *   the pasted section; `missingFixed` is the total assigned by the
 *   subsequent fill-in-missing pass, which includes those same elements.
 */
function fixUniqueNames($out) {
  let regeneratedCount = 0;
  if (lastPastedNodes && lastPastedNodes.closest('#output').length) {
    $('input, textarea', lastPastedNodes).each(function() {
      if ($(this).attr('name')) {
        $(this).removeAttr('name');
        regeneratedCount += 1;
      }
    });
  }
  lastPastedNodes = null;
  const missingFixed = checkUniqueNames($out);
  return { regeneratedCount, missingFixed };
}

function add_new_cgr($cgr, $new_cgr, $buttons, $edit) {
  $new_cgr.prepend($buttons.hide());
  if ($cgr) {
    if ($('span.fe-type', $cgr).text() !== 'radio') {
      // reserve important attributes that are not covered but rivet model binding like unique name
      $('input, textarea, img', $new_cgr).attr(
        'name',
        $('input, textarea, img', $cgr).attr('name')
      );
    }
    // reserve legend id
    $('legend', $new_cgr).attr('id', $('legend', $cgr).attr('id'));

    $cgr.replaceWith($new_cgr);
    $new_cgr.after($edit);
  } else {
    $('#output').append($new_cgr);
    $('#output').append($edit);
  }
}

function binding($edit, $out, model, $done) {
  $('input:text', $edit).on('input', function() {
    model[$(this).attr('name')] = $(this)
      .val()
      .trim();
    if ($(this).attr('name') === 'userkey') {
      // remove validation message if any
      if (
        $(this)
          .closest('.control-group')
          .hasClass('error')
      ) {
        $(this)
          .closest('.control-group')
          .removeClass('error')
          .find('.validation')
          .remove();
      }
    }
  });

  $('input[type="number"]', $edit).on('input', function() {
    const val = $(this)
      .val()
      .trim();
    if (val === '') {
      model[$(this).attr('name')] = null;
    } else {
      model[$(this).attr('name')] = Number($(this).val());
    }
    if ($(this).attr('name') === 'min' || $(this).attr('name') === 'max') {
      model.range = rangeText(model.min, model.max);
    }
  });

  $('select', $edit).change(function() {
    model[$(this).attr('name')] = $(this).val();
  });

  $('input:checkbox', $edit).change(function() {
    model[$(this).attr('name')] = $(this).prop('checked');
  });

  const view = rivets.bind($out, {
    model,
  });

  // clean all click handlers to the $done button first
  $done.unbind('click');
  $done.click(done_button(view, $out));

  return view;
}

/**
 * add the count to radio button in the model to the $raido_group with spec in the #radio_value_spec
 * @param {$} $radio_group      the radio group object
 * @param {$} $radio_value_spec the radio value/text spec object
 * @param {$} $done             the done button object
 * @param {int} count           the number of radio to add
 * @param {object} model        the model
 *
 * @return {undefined}
 */
function add_radio($radio_group, $radio_value_spec, $done, count, model) {
  // Add radio button text configuration screen
  const $radio_text = $(
    spec.generic_text_input({ label: `Radio button ${count} value` })
  );
  $('input', $radio_text).attr('name', `radio_text_${count}`);
  $($radio_value_spec).append($radio_text);

  // Add radio button input control
  const $radio_button_control = $(input.radio_button());
  $('input', $radio_button_control).attr(
    'rv-value',
    `model.radio_text_${count}`
  );
  $('span.radio_text', $radio_button_control).attr(
    'rv-text',
    `model.radio_text_${count}`
  );
  $radio_group.find('.controls .radios').append($radio_button_control);

  // Add button and handler to remove radio button
  $($radio_text)
    .find('.controls')
    .append(
      '<button value="remove-radio-button" class="btn btn-warning">-</button>'
    );
  $radio_text.on('click', 'button[value="remove-radio-button"]', function(e) {
    e.preventDefault();

    const value = $(e.delegateTarget)
      .find('input')
      .val();
    const name = $(e.delegateTarget)
      .find('input')
      .prop('name');
    const radio = $radio_group
      .find(`input[type="radio"][value="${value}"]`)
      .parent();
    model[name] = undefined;
    radio.remove();
    e.delegateTarget.remove();
  });

  let radio_text = `radio_text_${count}`;

  if (model[`radio_text_${count}`]) {
    radio_text = model[`radio_text_${count}`];
  }

  $('input', $radio_text).val(radio_text);
}

function radio_edit($cgr) {
  $('#output .well.spec').remove();

  let radio_group_name;

  let label = 'label';
  let userkey = '';
  let required = false;
  let help = '';
  // get all input components
  const $radio_group = $(input.radiogroup());
  const $buttons = $(input.button());

  // get configuration (spec) view components
  const $label = $(spec.label());
  const $userkey = $(spec.userkey());
  const $required = $(spec.required());
  const $help = $(spec.help());

  const $add_radio_button = $(spec.add_radio_button());
  const $radio_value_spec = $('<div class="radio-value-spec"></div>');
  const $done = $(spec.done());

  let radio_button_count = 0;

  if ($cgr) {
    label = $('.control-label span.model-label', $cgr).text();
    const inputs = $cgr.find('.controls').find('input');
    help = $('.controls span.help-block', $cgr).text();
    if (inputs.length > 0) {
      radio_group_name = inputs[0].name;
      userkey = $(inputs[0]).data('userkey');
      required = $(inputs[0]).prop('required');
    }
  }

  if (!radio_group_name) {
    radio_group_name = UID.generateShort();
  }

  // Assign components to the configure view
  const $edit = $('<div class="well spec"></div>').append(
    $label,
    $userkey,
    $required,
    $help,
    $add_radio_button,
    $radio_value_spec,
    $done
  );

  const $new_cgr = $(
    '<div class="control-group-wrap" data-status="editing"><span class="fe-type">radio</span></div>'
  ).append($radio_group);
  add_new_cgr($cgr, $new_cgr, $buttons, $edit);
  const model = {
    label,
    userkey,
    required,
    name: radio_group_name,
    help,
  };
  $('input', $label).val(label);
  $('input', $userkey).val(userkey);
  $('input', $required).prop('checked', required);
  $('input', $help).val(help);

  // add all the radio buttons
  if ($cgr) {
    // load the radio buttons for edit mode
    const radio_buttons = $cgr.find('.controls').find('input');
    $.map(radio_buttons, function(button, i) {
      model[`radio_text_${i}`] = $(button).prop('value');
    });
    const length = radio_buttons.size();
    for (let i = 0; i < length; i += 1) {
      add_radio(
        $radio_group,
        $radio_value_spec,
        $done,
        radio_button_count,
        model
      );
      radio_button_count += 1;
    }
  } else {
    // Add initial radio button
    model[
      `radio_text_${radio_button_count}`
    ] = `radio_text_${radio_button_count}`;
    add_radio(
      $radio_group,
      $radio_value_spec,
      $done,
      radio_button_count,
      model
    );
    radio_button_count += 1;
  }

  let radio_group_view = binding($edit, $radio_group, model, $done);

  $add_radio_button.unbind('click');

  // Add functionality for adding and removing radio buttons in the group
  $add_radio_button.on('click', 'button', function(e) {
    e.preventDefault();
    model[
      `radio_text_${radio_button_count}`
    ] = `radio_text_${radio_button_count}`;
    add_radio(
      $radio_group,
      $radio_value_spec,
      $done,
      radio_button_count,
      model
    );

    radio_button_count += 1;

    // we need unbind the $radio_group view and bind again
    radio_group_view.unbind();
    radio_group_view = binding($edit, $radio_group, model, $done);
  });
}

function checkbox_edit($cgr) {
  $('#output .well.spec').remove();
  let label = 'label';
  let userkey = '';
  let checkbox_text = 'checkbox text';
  let required = false;
  if ($cgr) {
    label = $('.control-label span.model-label', $cgr).text();
    userkey = $('.controls input', $cgr).data('userkey');
    checkbox_text = $('.controls label span', $cgr).text();
    required = $('input', $cgr).prop('required');
  }
  const $checkbox = $(input.checkbox());
  const $buttons = $(input.button());
  const $label = $(spec.label());
  const $userkey = $(spec.userkey());
  const $checkbox_text = $(spec.checkbox_text());
  const $required = $(spec.required());
  const $done = $(spec.done());
  const $edit = $('<div class="well spec"></div>').append(
    $label,
    $userkey,
    $checkbox_text,
    $required,
    $done
  );
  const $new_cgr = $(
    '<div class="control-group-wrap" data-status="editing"><span class="fe-type">checkbox</span></div>'
  ).append($checkbox);
  add_new_cgr($cgr, $new_cgr, $buttons, $edit);
  const model = {
    label,
    userkey,
    checkbox_text,
    required,
  };
  $('input', $label).val(label);
  $('input', $userkey).val(userkey);
  $('input', $checkbox_text).val(checkbox_text);
  $('input', $required).prop('checked', required);

  binding($edit, $checkbox, model, $done);
}

function text_edit($cgr) {
  $('#output .well.spec').remove();
  let label = 'label';
  let userkey = '';
  let placeholder = '';
  let help = '';
  let required = false;
  if ($cgr) {
    label = $('.control-label span.model-label', $cgr).text();
    userkey = $('.controls input', $cgr).data('userkey');
    placeholder = $('.controls input', $cgr).attr('placeholder');
    help = $('.controls span.help-block', $cgr).text();
    required = $('.controls input', $cgr).prop('required');
  }
  const $text = $(input.text());
  const $buttons = $(input.button());
  const $label = $(spec.label());
  const $userkey = $(spec.userkey());
  const $placeholder = $(spec.placeholder());
  const $help = $(spec.help());
  const $required = $(spec.required());
  const $done = $(spec.done());
  const $edit = $('<div class="well spec"></div>').append(
    $label,
    $userkey,
    $placeholder,
    $help,
    $required,
    $done
  );
  const $new_cgr = $(
    '<div class="control-group-wrap" data-status="editing"><span class="fe-type">text</span></div>'
  ).append($text);
  add_new_cgr($cgr, $new_cgr, $buttons, $edit);
  const model = {
    label,
    userkey,
    placeholder,
    help,
    required,
  };
  $('input', $label).val(label);
  $('input', $userkey).val(userkey);
  $('input', $placeholder).val(placeholder);
  $('input', $help).val(help);
  $('input', $required).prop('checked', required);
  binding($edit, $text, model, $done);
}

function figure_edit($cgr) {
  $('#output .well.spec').remove();
  let src = '';
  let alt = '';
  let figcaption = '';
  let width = '';
  if ($cgr) {
    src = $('img', $cgr).attr('src');
    alt = $('img', $cgr).attr('alt');
    figcaption = $('figcaption', $cgr).text();
    width = $('img', $cgr).attr('width') || $('img', $cgr).prop('clientWidth');
  }
  const $figure = $(input.figure());
  const $buttons = $(input.button());
  const $file = $(spec.imagefile());
  const $alt = $(spec.alt());
  const $figcaption = $(spec.figcaption());
  const $width = $(spec.width());
  const $done = $(spec.done());
  const $edit = $('<div class="well spec"></div>').append(
    $file,
    $alt,
    $width,
    $figcaption,
    $done
  );
  const $new_cgr = $(
    '<div class="control-group-wrap" data-status="editing"><span class="fe-type">figure</span></div>'
  ).append($figure);
  add_new_cgr($cgr, $new_cgr, $buttons, $edit);

  // need a handler here for the $done button if no image exist or updated
  $done.click(function(e) {
    e.preventDefault();
    $edit.remove();
    $new_cgr.remove();
  });

  let model;
  if ($cgr) {
    $('img', $figure).prop('src', src);
    // enable the spec inputs
    $('input', $alt).removeAttr('disabled');
    $('input', $figcaption).removeAttr('disabled');
    $('input', $width).removeAttr('disabled');

    $('input', $alt).val(alt);
    $('input', $figcaption).val(figcaption);
    $('input', $width).val(width);

    model = {
      alt,
      figcaption,
      width,
    };

    binding($edit, $figure, model, $done);
  }

  // handle image upload here
  $('input:file', $file).change(function(e) {
    e.preventDefault();
    const file = this.files[0];
    if (file === undefined) {
      $file.children('.file-upload-buttons').remove();
      return;
    }

    let $validation = $file.find('.validation');
    if ($validation.length) {
      $validation = $($validation[0]);
    } else {
      $validation = $('<div class="validation"></div>').appendTo(
        $file.find('.controls')
      );
    }

    if (!/image\/(gif|jpe?g|png)$/i.test(file.type)) {
      $validation.html(
        `<p class="text-error">${file.type} is not allowed to upload</p>`
      );
      $file.children('.file-upload-buttons').remove();
      return;
    }

    if (file.size > 5000000) {
      $validation.html(
        `<p class="text-error">${file.size} is too large to upload</p>`
      );
      $file.children('.file-upload-buttons').remove();
      return;
    }

    // clear validation message if any
    $validation.empty();

    if ($file.children('.control-group-buttons').length === 0) {
      $file.prepend(
        '<div class="pull-right file-upload-buttons"><button value="upload" class="btn btn-primary">Upload</button> <button value="cancel" class="btn">Cancel</button></div>'
      );
    }
  });

  $file.on('click', 'button[value="upload"]', function(e) {
    e.preventDefault();
    // ajax to save the current value
    const $this = $(this);
    $this.attr('disabled', true);
    const input = $file.find('input')[0];
    const data = new FormData();
    data.append('type', input.type);
    data.append('file', input.files[0]);
    $.ajax({
      url: './uploads/',
      type: 'POST',
      processData: false,
      contentType: false, // important for jqXHR
      data,
    })
      .done(function(res, status, jqXHR) {
        const location = jqXHR.getResponseHeader('Location');
        const timestamp = jqXHR.getResponseHeader('Date');
        $('#message').append(
          `<div class="alert alert-success"><button class="close" data-dismiss="alert">x</button>File uploaded ${livespan(
            timestamp
          )}</div>`
        );
        $.livestamp.resume();

        // set the figure attributes
        $('img', $figure).attr(
          'name',
          location.substr(location.lastIndexOf('/') + 1)
        );
        $('img', $figure).attr('src', location);
        $this.closest('.file-upload-buttons').remove();

        // enable the spec inputs
        $('input', $alt).removeAttr('disabled');
        $('input', $figcaption).removeAttr('disabled');
        $('input', $width).removeAttr('disabled');

        alt = input.files[0].name;
        figcaption = input.files[0].name;

        $('input', $alt).val(alt);
        $('input', $figcaption).val(figcaption);

        model = {
          alt,
          figcaption,
          width,
        };

        binding($edit, $figure, model, $done);
      })
      .fail(function(jqXHR) {
        if (jqXHR.status !== 401) {
          $('#message').append(
            `<div class="alert alert-error"><button class="close" data-dismiss="alert">x</button>Cannot upload the file: ${jqXHR.responseText ||
              'unknown'}</div>`
          );
          $(window).scrollTop($('#message div:last-child').offset().top - 40);
        }
      })
      .always(function() {});
  });

  $file.on('click', 'button[value="cancel"]', function(e) {
    e.preventDefault();
    $(this)
      .closest('.file-upload-buttons')
      .remove();
  });
}

function other_edit($cgr) {
  $('#output .well.spec').remove();
  let label = 'label';
  let userkey = '';
  let placeholder = '';
  let help = '';
  let type = 'text';
  let required = false;
  if ($cgr) {
    label = $('.control-label span.model-label', $cgr).text();
    userkey = $('.controls input', $cgr).data('userkey');
    placeholder = $('.controls input', $cgr).attr('placeholder');
    type = $('.controls input', $cgr).attr('type');
    help = $('.controls span.help-block', $cgr).text();
    required = $('input', $cgr).prop('required');
  }
  const $other = $(input.other());
  const $buttons = $(input.button());
  const $label = $(spec.label());
  const $userkey = $(spec.userkey());
  const $placeholder = $(spec.placeholder());
  const $type = $(spec.type());
  const $help = $(spec.help());
  const $required = $(spec.required());
  const $done = $(spec.done());
  const $edit = $('<div class="well spec"></div>').append(
    $type,
    $label,
    $userkey,
    $placeholder,
    $help,
    $required,
    $done
  );
  const $new_cgr = $(
    '<div class="control-group-wrap" data-status="editing"><span class="fe-type">other</span></div>'
  ).append($other);
  add_new_cgr($cgr, $new_cgr, $buttons, $edit);

  const model = {
    label,
    userkey,
    placeholder,
    type,
    help,
    required,
  };
  $('input', $label).val(label);
  $('input', $userkey).val(userkey);
  $('select', $type).val(type);
  $('input', $placeholder).val(placeholder);
  $('input', $help).val(help);
  $('input', $required).prop('checked', required);

  binding($edit, $other, model, $done);
}

function textarea_edit($cgr) {
  $('#output .well.spec').remove();
  let label = 'label';
  let userkey = '';
  let placeholder = '';
  let rows = 3;
  let help = '';
  let required = false;

  if ($cgr) {
    label = $('.control-label span.model-label', $cgr).text();
    userkey = $('.controls textarea', $cgr).data('userkey');
    placeholder = $('.controls textarea', $cgr).attr('placeholder');
    help = $('.controls span.help-block', $cgr).text();
    rows = $('.controls textarea', $cgr).attr('rows');
    required = $('textarea', $cgr).prop('required');
  }

  const $textarea = $(input.textarea());
  const $buttons = $(input.button());
  const $label = $(spec.label());
  const $userkey = $(spec.userkey());
  const $placeholder = $(spec.placeholder());
  const $rows = $(spec.rows());
  const $help = $(spec.help());
  const $required = $(spec.required());
  const $done = $(spec.done());
  const $edit = $('<div class="well spec"></div>').append(
    $label,
    $userkey,
    $placeholder,
    $rows,
    $help,
    $required,
    $done
  );
  const $new_cgr = $(
    '<div class="control-group-wrap" data-status="editing"><span class="fe-type">textarea</span></div>'
  ).append($textarea);
  add_new_cgr($cgr, $new_cgr, $buttons, $edit);

  const model = {
    label,
    userkey,
    placeholder,
    rows,
    help,
    required,
  };

  $('input', $label).val(label);
  $('input', $userkey).val(userkey);
  $('input', $placeholder).val(placeholder);
  $('input', $help).val(help);
  $('input', $rows).val(rows);
  $('input', $required).prop('checked', required);

  binding($edit, $textarea, model, $done);
}

function rangeText(min, max) {
  const output = [];
  if (typeof min === 'number') {
    output.push(`min: ${min}`);
  }
  if (typeof max === 'number') {
    output.push(`max: ${max}`);
  }
  return output.join(', ') || null;
}

function number_edit($cgr) {
  $('#output .well.spec').remove();
  let label = 'label';
  let userkey = '';
  let placeholder = '';
  let help = '';
  let required = false;
  let min = null;
  let max = null;
  let range = null;
  if ($cgr) {
    label = $('.control-label span.model-label', $cgr).text();
    userkey = $('.controls input', $cgr).data('userkey');
    placeholder = $('.controls input', $cgr).attr('placeholder');
    help = $('.controls span.help-block', $cgr).text();
    required = $('input', $cgr).prop('required');
    if ($('input', $cgr).prop('min')) {
      min = Number($('input', $cgr).prop('min'));
    }
    if ($('input', $cgr).prop('max')) {
      max = Number($('input', $cgr).prop('max'));
    }
    range = rangeText(min, max);
  }

  const $number = $(input.number());
  const $buttons = $(input.button());
  const $label = $(spec.label());
  const $userkey = $(spec.userkey());
  const $placeholder = $(spec.placeholder());
  const $help = $(spec.help());
  const $min = $(spec.min());
  const $max = $(spec.max());
  const $required = $(spec.required());
  const $done = $(spec.done());
  const $edit = $('<div class="well spec"></div>').append(
    $label,
    $userkey,
    $placeholder,
    $help,
    $min,
    $max,
    $required,
    $done
  );
  const $new_cgr = $(
    '<div class="control-group-wrap" data-status="editing"><span class="fe-type">number</span></div>'
  ).append($number);
  add_new_cgr($cgr, $new_cgr, $buttons, $edit);

  const model = {
    label,
    userkey,
    placeholder,
    help,
    required,
    min,
    max,
    range,
  };

  $('input', $label).val(label);
  $('input', $userkey).val(userkey);
  $('input', $placeholder).val(placeholder);
  $('input', $help).val(help);
  $('input', $required).prop('checked', required);
  if (min !== null) {
    $('input', $min).val(min);
  }
  if (max !== null) {
    $('input', $max).val(max);
  }
  binding($edit, $number, model, $done);
}

function file_edit($cgr) {
  $('#output .well.spec').remove();
  var label = 'label';
  var required = false;
  var userkey = '';
  var help = '';
  var filetype = '';
  if ($cgr) {
    label = $('.control-label span.model-label', $cgr).text();
    required = $('input', $cgr).prop('required');
    userkey = $('.controls input', $cgr).data('userkey');
    filetype = $('.controls input', $cgr).data('filetype');
    help = $('.controls span.help-block', $cgr).text();
  }

  var $upload = $(input.upload());
  var $label = $(spec.label());
  var $required = $(spec.required());
  var $userkey = $(spec.userkey());
  var $filetype = $(spec.filetype());

  var $help = $(spec.help());
  var $done = $(spec.done());
  var $edit = $('<div class="well spec"></div>').append(
    $label,
    $required,
    $userkey,
    $filetype,
    $help,
    $done
  );
  const $new_cgr = $(
    '<div class="control-group-wrap" data-status="editing"><span class="fe-type">file</span></div>'
  ).append($upload);
  if ($cgr) {
    $cgr.replaceWith($new_cgr);
    $new_cgr.after($edit);
  } else {
    $('#output').append($new_cgr);
    $('#output').append($edit);
  }

  const model = {
    label: label,
    required: required,
    userkey: userkey,
    filetype: filetype,
    help: help,
  };

  $('input', $label).val(label);
  $('input', $required).prop('checked', required);
  $('input', $userkey).val(userkey);
  $('input', $filetype).val(filetype);
  $('input', $help).val(help);

  binding($edit, $upload, model, $done);
}

function section_edit($cgr) {
  $('#output .well.spec').remove();
  let legend = 'Section name';
  if ($cgr) {
    legend = $('legend span.label-text', $cgr).text();
  }
  const $section = $(input.section());
  const $legend = $(spec.legend());
  const $done = $(spec.done());
  const $edit = $('<div class="well spec"></div>').append($legend, $done);
  const $new_cgr = $(
    '<div class="control-group-wrap" data-status="editing"><span class="fe-type">section</span></div>'
  ).append($section);
  if ($cgr) {
    $cgr.replaceWith($new_cgr);
    $new_cgr.after($edit);
  } else {
    $('#output').append($new_cgr);
    $('#output').append($edit);
  }
  const model = {
    legend,
  };

  $('input', $legend).val(legend);

  binding($edit, $section, model, $done);
}

function rich_edit($cgr) {
  $('#output .well.spec').remove();
  let html = '';
  if ($cgr) {
    html = $('.tinymce', $cgr).html();
  }
  const $rich = $(input.rich());
  const $rich_textarea = $(spec.rich_textarea());
  const $done = $(spec.done());
  const $edit = $('<div class="well spec"></div>').append(
    $rich_textarea,
    $done
  );
  const $new_cgr = $(
    '<div class="control-group-wrap" data-status="editing"><span class="fe-type">rich</span></div>'
  ).append($rich);
  if ($cgr) {
    $('.tinymce', $rich).html(html);
    $cgr.replaceWith($new_cgr);
    $new_cgr.after($edit);
  } else {
    $('#output').append($new_cgr);
    $('#output').append($edit);
  }
  const $mceTextarea = $('textarea', $rich_textarea);
  $mceTextarea.html(html);
  $mceTextarea.tinymce(mceConfig);
  $done.click(function(e) {
    e.preventDefault();
    const editor = $mceTextarea.tinymce();
    const content = editor ? editor.getContent() : '';
    if (content === '') {
      // nothing was done
      if (editor) editor.remove();
      $edit.remove();
      $new_cgr.remove();
    } else {
      $('.tinymce', $rich).html(editor.getContent());
      editor.remove();
      $(this)
        .closest('.spec')
        .remove();
      $rich.closest('.control-group-wrap').removeAttr('data-status');
      const resultParent = $rich[0];
      addSectionNumberToRichInstruction(resultParent);
      updateSectionNumbers();
    }
  });
}

function init() {
  $('#output')
    .find('img')
    .each(function() {
      const $this = $(this);
      if ($this.attr('name')) {
        if ($this.attr('src') === undefined) {
          $($this.attr('src', `${prefix}/formfiles/${$this.attr('name')}`));
          return;
        }
        if ($this.attr('src').indexOf('http') === 0) {
          $($this.attr('src', `${prefix}/formfiles/${$this.attr('name')}`));
          return;
        }
        if (prefix && $this.attr('src').indexOf(prefix) !== 0) {
          $($this.attr('src', `${prefix}/formfiles/${$this.attr('name')}`));
        }
      }
    });

  initHtml = $('#output').html();

  $('span.time').each(function() {
    $(this).text(
      moment($(this).text()).format('dddd, MMMM Do YYYY, h:mm:ss a')
    );
  });
  // update every 30 seconds
  // $.livestamp.interval(30 * 1000);

  rivets.binders.required = function(el, value) {
    const attrToSet = 'required';

    if (value) {
      el.setAttribute(attrToSet, value);
    } else {
      // we have to do this for a boolean attribute
      el.removeAttribute(attrToSet);
    }
  };
}

function scrollToBottom() {
  const scrollingElement = document.scrollingElement || document.body;
  scrollingElement.scrollTop = scrollingElement.scrollHeight;
}

function working() {
  $('#add-checkbox').click(function(e) {
    e.preventDefault();
    checkbox_edit();
    scrollToBottom();
  });

  $('#add-checkbox-set').click(function(e) {
    e.preventDefault();
    checkbox_set_edit();
    scrollToBottom();
  });

  $('#add-radio').click(function(e) {
    e.preventDefault();
    radio_edit();
    scrollToBottom();
  });

  $('#add-text').click(function(e) {
    e.preventDefault();
    text_edit();
    scrollToBottom();
  });

  $('#add-figure').click(function(e) {
    e.preventDefault();
    figure_edit();
    scrollToBottom();
  });

  $('#add-par').click(function(e) {
    e.preventDefault();
    textarea_edit();
    scrollToBottom();
  });

  $('#add-number').click(function(e) {
    e.preventDefault();
    number_edit();
    scrollToBottom();
  });

  $('#add-file').click(function(e) {
    e.preventDefault();
    file_edit();
    scrollToBottom();
  });

  $('#add-rich').click(function(e) {
    e.preventDefault();
    rich_edit();
    scrollToBottom();
  });

  $('#add-section').click(function(e) {
    e.preventDefault();
    section_edit();
    scrollToBottom();
  });

  $('#add-other').click(function(e) {
    e.preventDefault();
    other_edit();
    scrollToBottom();
  });

  $('#add-table').click(function(e) {
    e.preventDefault();
    table_edit();
    scrollToBottom();
  });
}

function modalAlert(label, body) {
  $('#modalLabel').html(label);
  $('#modal .modal-body').empty();
  $('#modal .modal-body').append(body);
  $('#modal .modal-footer').html(
    '<button data-dismiss="modal" aria-hidden="true" class="btn">OK</button>'
  );
  $('#modal').modal('show');
}

function cleanBeforeSave() {
  // clean control-focus class and .control-group-buttons element
  $('#output .control-focus').removeClass('control-focus');
  $('#output .control-group-buttons').remove();
  $('#output .checkbox-set-buttons').remove();
  // remove any table edit-only UI that was left behind without clicking Done
  $('#output .table-edit-ui').remove();
  // clean status
  $('#output .control-group-wrap').removeAttr('data-status');
  // remove tinymce
  tinymce.remove();
}

function binding_events() {
  $('#adjust').click(function(e) {
    e.preventDefault();
    if ($(this).text() === 'Adjust location') {
      $(this).text('Done');
      $('#input-items').attr('disabled', true);
      $('#struct-items').attr('disabled', true);
      $('#save').attr('disabled', true);
      $('#paste-html').attr('disabled', true);
      $('#fix-unique-names').attr('disabled', true);
      $('#more').attr('disabled', true);
      $('#output').sortable({
        placeholder: 'ui-state-highlight',
        update() {
          updateSectionNumbers();
        },
      });
    } else {
      $(this).text('Adjust location');
      $('#input-items').removeAttr('disabled');
      $('#struct-items').removeAttr('disabled');
      $('#save').removeAttr('disabled');
      $('#paste-html').removeAttr('disabled');
      $('#fix-unique-names').removeAttr('disabled');
      $('#more').removeAttr('disabled');
      $('#output').sortable('destroy');
      refreshLivePreview();
    }
  });
  $('#output').on('mouseenter', '.control-group-wrap', function(e) {
    e.preventDefault();
    // check if it is normal edit mode
    $('.control-group-wrap', '#output').removeClass('control-focus');
    $('.control-group-buttons', '#output').hide();
    // not adjust location
    if ($('#adjust').text() === 'Adjust location') {
      if (!$(this).hasClass('control-focus')) {
        $(this).addClass('control-focus');
        if ($('.control-group-buttons', $(this)).length) {
          $('.control-group-buttons', $(this)).show();
        } else {
          $(this).prepend(input.button());
        }
      }
    }
  });

  $('#output').on(
    'click',
    '.control-focus a.btn.btn-warning[title="remove"]',
    function(e) {
      e.preventDefault();
      const $cgr = $(this).closest('.control-group-wrap');
      if ($('.control-group-wrap[data-status="editing"]').length) {
        modalAlert(
          'Finish editing first',
          'Please close all the opened edit area by clicking the "Done" button, and save the changes if needed.'
        );
        return;
      }
      $cgr.closest('.control-group-wrap').remove();
      updateSectionNumbers();
      refreshLivePreview();
    }
  );

  $('#output').on('click', '.control-focus a.btn[title="duplicate"]', function(
    e
  ) {
    e.preventDefault();
    const that = this;
    const $cgr = $(this).closest('.control-group-wrap');
    if ($('.control-group-wrap[data-status="editing"]').length) {
      modalAlert(
        'Finish editing first',
        'Please close all the opened edit area by clicking the "Done" button, and save the changes if needed.'
      );
      return;
    }
    const cloned = $cgr.clone();
    $('.control-group-buttons', $(cloned)).remove();
    $(cloned).removeClass('control-focus');
    // Each input needs its own name, except radio buttons, which share a name
    // within their group
    const renamedRadioGroups = {};
    $('input, textarea', $(cloned)).each(function() {
      const originalName = $(this).attr('name');
      if ($(this).attr('type') === 'radio' && originalName) {
        if (!renamedRadioGroups[originalName]) {
          renamedRadioGroups[originalName] = UID.generateShort();
        }
        $(this).attr('name', renamedRadioGroups[originalName]);
      } else {
        $(this).attr('name', UID.generateShort());
      }
      $(this).removeAttr('data-userkey');
    });
    $('legend', $(cloned)).attr('id', UID.generateShort());
    $(that)
      .closest('.control-group-wrap')
      .after(cloned);
    updateSectionNumbers();
    refreshLivePreview();
  });

  $('#output').on('click', '.control-focus a.btn[title="edit"]', function(e) {
    e.preventDefault();
    const $cgr = $(this).closest('.control-group-wrap');
    if (
      $('.control-group-wrap[data-status="editing"]').length &&
      $cgr.attr('data-status') !== 'editing'
    ) {
      modalAlert(
        'Finish editing first',
        'Please close all the opened edit area by clicking the "Done" button, and save the changes if needed.'
      );
      return;
    }
    if ($cgr.attr('data-status') === 'editing') {
      // close the edit well
      $cgr.siblings('.spec').remove();
      $cgr.find('.table-edit-ui').remove();
      $cgr.removeAttr('data-status');
      return;
    }
    const type = $('span.fe-type', $cgr).text();
    switch (type) {
      case 'rich':
        rich_edit($cgr);
        break;
      case 'checkbox':
        checkbox_edit($cgr);
        break;
      case 'checkbox-set':
        checkbox_set_edit($cgr);
        break;
      case 'radio':
        radio_edit($cgr);
        break;
      case 'figure':
        figure_edit($cgr);
        break;
      case 'text':
        text_edit($cgr);
        break;
      case 'textarea':
        textarea_edit($cgr);
        break;
      case 'number':
        number_edit($cgr);
        break;
      case 'file':
        file_edit($cgr);
        break;
      case 'section':
        section_edit($cgr);
        break;
      case 'other':
        other_edit($cgr);
        break;
      case 'table':
        table_edit($cgr);
        break;
      default:
        console.log(`input type ${type} not implemented.`);
    }

    // Bring the newly opened spec well into view; on a long form it can land
    // under the fixed top navbar or bottom button-footer otherwise.
    const $specWell = $('#output .well.spec');
    if ($specWell.length) {
      $specWell[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });

  $('#save').click(function(e) {
    e.preventDefault();
    if ($('#output .well.spec').length) {
      modalAlert(
        'Finish editing first',
        'Please close all the opened edit area by clicking the "Done" button, and save the changes if needed.'
      );
      return;
    }
    cleanBeforeSave();
    const html = $('#output').html();
    // var path = window.location.pathname;
    if (html !== initHtml) {
      sendRequest(
        {
          html,
        },
        function() {
          window.location.reload(true);
        }
      );
    }
  });

  $('#numbering').click(function(e) {
    e.preventDefault();
    if ($('#output .well.spec').length) {
      modalAlert(
        'Finish editing first',
        'Please close all the opened edit area by clicking the "Done" button, and then generate the numbering if needed.'
      );
      return;
    }
    cleanBeforeSave();
    addSectionNumbers();
    updateSectionNumbers();
  });

  $('#toggle-live-preview').click(function(e) {
    e.preventDefault();
    if ($('#live-preview-column').hasClass('hide')) {
      showLivePreviewPanel();
    } else {
      hideLivePreviewPanel();
    }
  });

  $('#fix-unique-names').click(function(e) {
    e.preventDefault();
    if ($('#output .well.spec').length) {
      modalAlert(
        'Finish editing first',
        'Please close all the opened edit area by clicking the "Done" button first.'
      );
      return;
    }
    const result = fixUniqueNames($('#output'));
    const missingOnlyCount = result.missingFixed - result.regeneratedCount;
    const parts = [];
    if (result.regeneratedCount > 0) {
      parts.push(
        `regenerated ${result.regeneratedCount} name(s) in the section just pasted from HTML`
      );
    }
    if (missingOnlyCount > 0) {
      parts.push(
        `assigned a name to ${missingOnlyCount} field(s) that were missing one`
      );
    }
    const message =
      parts.length > 0
        ? `${parts.join('; and ')}.`
        : 'No fields needed a name fixed.';
    $('#message').append(
      `<div class="alert alert-success"><button class="close" data-dismiss="alert">x</button>${message}</div>`
    );
    refreshLivePreview();
  });

  $('#paste-html').click(function(e) {
    e.preventDefault();
    if ($('#output .well.spec').length) {
      modalAlert(
        'Finish editing first',
        'Please close all the opened edit area by clicking the "Done" button first.'
      );
      return;
    }
    $('#modalLabel').html('Paste HTML');
    $('#modal .modal-body').empty();
    $('#modal .modal-body').append(
      '<div class="container-fluid"> <div class="row-fluid"> <div class="span6"> <textarea class="paste-html-input" rows="14" style="width:100%"></textarea> <div class="btn-group" style="margin-top:10px"> <button type="button" class="btn btn-primary paste-html-validate">Validate</button> </div> </div> <div class="span6"> <form class="well paste-html-preview"></form> <div class="paste-html-findings"></div> </div> </div> </div>'
    );
    $('#modal .modal-footer').html(
      '<button value="confirm" class="btn btn-primary" disabled="disabled">Insert</button><button data-dismiss="modal" aria-hidden="true" class="btn">Cancel</button>'
    );
    $('#modal').modal('show');

    let sanitizedHtml = null;

    $('#modal .paste-html-validate').click(function() {
      const html = $('#modal .paste-html-input').val();
      sanitizedHtml = null;
      $('#modal .modal-footer button[value="confirm"]').attr('disabled', true);
      $.ajax({
        url: `${window.location.pathname}paste-validate`,
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({ html, currentFormHtml: $('#output').html() }),
      }).done(function(result) {
        sanitizedHtml = result.sanitizedHtml;
        renderWithFindings(
          $('#modal .paste-html-preview'),
          result.sanitizedHtml,
          result.findings
        );
        const $findings = $('#modal .paste-html-findings').empty();
        result.findings.forEach(function(finding) {
          if (finding.selectorHint !== null) {
            return;
          }
          const alertClass =
            finding.classification === 'flagged'
              ? 'alert-error'
              : 'alert-success';
          $findings.append(
            `<div class="alert ${alertClass}">${finding.reason ||
              'Looks usable.'}</div>`
          );
        });
        $('#modal .modal-footer button[value="confirm"]').removeAttr(
          'disabled'
        );
      });
    });

    $('#modal button[value="confirm"]').click(function() {
      if (!sanitizedHtml) {
        return;
      }
      const $newNodes = $(sanitizedHtml);
      $('#output').append($newNodes);
      lastPastedNodes = $newNodes;
      updateSectionNumbers();
      refreshLivePreview();
    });
  });

  $('#import').click(function(e) {
    if ($('#output .well.spec').length) {
      e.preventDefault();
      modalAlert(
        'Save changes first',
        'The form has been changed. Please save it before this action.'
      );
      return;
    }
    cleanBeforeSave();
    $('#modalLabel').html('Form importer');
    $('#modal .modal-body').empty();
    $('#modal .modal-body').append(
      '<div class="container-fluid"> <div class="row-fluid"> <div class="span4 form-list"> <ul class="nav nav-tabs"> <li class="active"><a href="#my-forms" data-toggle="tab">My forms</a></li> <li><a href="#released-forms" data-toggle="tab">Released forms</a></li> </ul> <div class="tab-content"> <div id="my-forms" class="tab-pane active"> <table class="my-forms table table-bordered table-hover"></table> </div> <div id="released-forms" class="tab-pane"> <table class="released-forms table table-bordered table-hover"></table> </div> </div> </div> <div class="span8 form-preview"> </div> </div> </div>'
    );

    $('#modal .modal-footer').html(
      '<button value="confirm" class="btn btn-primary" data-dismiss="modal">Import</button><button data-dismiss="modal" aria-hidden="true" class="btn">Cancel</button>'
    );
    $('#modal').modal('show');
    FormExplorer.init('.released-forms', '.my-forms', '.form-preview');
    $('#modal button[value="confirm"]').click(function() {
      const html = FormExplorer.getHtml();
      if (html !== null) {
        $('#output').append(html);
        // generate unique name
        $('input, textarea').each(function() {
          $(this).attr('name', UID.generateShort());
        });

        // assign id to legent, id is used for side nav
        $('legend').each(function() {
          $(this).attr('id', UID.generateShort());
        });

        updateSectionNumbers();
      }
    });
  });

  $('#saveas').click(function(e) {
    e.preventDefault();
    if ($('#output .well.spec').length) {
      modalAlert();
      return;
    }
    cleanBeforeSave();
    const html = $('#output').html();
    $('#modalLabel').html('Save the form as (a new one)');
    $('#modal .modal-body').empty();
    $('#modal .modal-body').append(
      '<form class="form-horizontal" id="modalform"><div class="control-group"><label class="control-label">Form title</label><div class="controls"><input id="new-title" type="text" class="input"></div></div></form>'
    );
    $('#modal .modal-footer').html(
      '<button value="confirm" class="btn btn-primary" data-dismiss="modal">Confirm</button><button data-dismiss="modal" aria-hidden="true" class="btn">Cancel</button>'
    );
    $('#modal').modal('show');
    $('#modal button[value="confirm"]').click(function() {
      const title = $('#new-title').val();
      sendRequest(
        {
          html,
          title,
          formType,
        },
        null,
        'saveas'
      );
    });
  });

  $('#submit').click(function(e) {
    e.preventDefault();
    if ($('#output .well.spec').length) {
      modalAlert(
        'Finish editing first',
        'Please close all the opened edit area by clicking the "Done" button, and save the changes if needed.'
      );
      return;
    }
    cleanBeforeSave();
    const html = $('#output').html();
    // var path = window.location.pathname;
    if (html !== initHtml) {
      modalAlert(
        'Save before submit',
        'There are unsaved changes. Please save the changes if needed before submit for review.'
      );
      return;
    }

    sendRequest(
      {
        status: 0.5,
        version: Number($('#version').text()),
      },
      function() {
        window.location.reload(true);
      },
      'status'
    );
  });

  $('#release').click(function() {
    $('#release').attr('disabled', true);
    $('#modal .modal-body').empty();
    const defaultTitle = $('#formtitle').text();
    $('#modal .modal-body').append(
      `<form class="form-horizontal" id="modalform"> <div class="control-group"> <label class="control-label">Form title</label> <div class="controls"><input id="release-title" type="text" value="${defaultTitle}" class="input"> </div> </div> <div class="control-group"> <label class="control-label">Subsystem</label> <div class="controls"><input id="release-subsystem" type="text" class="input"> </div> </div> <div class="control-group"> <label class="control-label">Device</label> <div class="controls"><input id="release-device" type="text" class="input"> </div> </div> <div class="control-group"> <label class="control-label">Activity</label> <div class="controls"><input id="release-activity" type="text" class="input"> </div> </div> </form>`
    );

    let priorVersionsTable = null;
    let discrepancyTable;
    if (released_form_version_mgmt) {
      $('#modalLabel').html('Form Release');
      $('#modal .modal-body').append(
        '<h4>Choose prior version(s) of this form to archive</h4> <table id="prior_versions" class="table table-bordered table-hover"> </table>'
      );
      const priorVersionsColumns = [
        selectColumn,
        titleColumn,
        releasedOnColumn,
        releasedByColumn,
        releasedFormVersionColumn,
        releasedFormLinkColumn,
      ];
      priorVersionsTable = $('#prior_versions').dataTable({
        sAjaxSource: `/forms/${id}/released/json`,
        sAjaxDataProp: '',
        bProcessing: true,
        oLanguage: {
          sLoadingRecords: 'Please wait - loading data from the server ...',
        },
        aoColumns: priorVersionsColumns,
        iDisplayLength: 2,
        sDom: sDomPage,
        fnDrawCallback() {
          Holder.run({
            images: 'img.user',
          });
        },
        fnInitComplete() {
          fnSelectAll(priorVersionsTable, 'row-selected', 'select-row', true);
        },
      });
      selectMultiEvent('#prior_versions');
      filterEvent();
    }

    if (formType === 'normal') {
      $('#modal .modal-body').append(
        '<h4>Choose a discrepancy to attach</h4> <table id="discrepancy" class="table table-bordered table-hover"> </table>'
      );
      const discrepancyColumns = [
        selectColumn,
        titleColumn,
        versionColumn,
        releasedOnColumn,
        releasedByColumn,
        releasedFormLinkColumn,
      ];
      fnAddFilterFoot('#discrepancy', discrepancyColumns);
      discrepancyTable = $('#discrepancy').dataTable({
        sAjaxSource: '/released-forms/discrepancy/json',
        sAjaxDataProp: '',
        bProcessing: true,
        fnDrawCallback() {
          Holder.run({
            images: 'img.user',
          });
        },
        oLanguage: {
          sLoadingRecords: 'Please wait - loading data from the server ...',
        },
        aoColumns: discrepancyColumns,
        iDisplayLength: 5,
        aaSorting: [[3, 'desc']],
        sDom: sDomPage,
      });
      selectOneEvent('#discrepancy');
      filterEvent();
    }
    $('#modal .modal-footer').html(
      '<button value="confirm" class="btn btn-primary" data-dismiss="modal">Confirm</button><button data-dismiss="modal" aria-hidden="true" class="btn">Cancel</button>'
    );
    $('#modal').modal('show');
    $('#modal button[value="confirm"]').click(function() {
      if (priorVersionsTable) {
        // get all selected forms
        const selected = fnGetSelectedInPage(
          priorVersionsTable,
          'row-selected',
          false
        );
        const target = {};
        $(selected).each(function(s) {
          const data = priorVersionsTable.fnGetData(s);
          target[data._id] = { version: data.ver, status: 2 };
        });
        archive_prior_released_forms(target);
      }

      const title = $('#release-title').val();
      const json = {
        title,
        subsystem: $('#release-subsystem').val(),
        device: $('#release-device').val(),
        activity: $('#release-activity').val(),
      };
      if (discrepancyTable) {
        // get only current page after filtered
        const selected = fnGetSelectedInPage(
          discrepancyTable,
          'row-selected',
          true
        );
        if (selected.length === 1) {
          const data = discrepancyTable.fnGetData(selected[0]);
          json.discrepancyFormId = data._id;
        }
      }

      sendRequest(json, null, 'release');
    });
  });

  $('#submit-review').on('click', function(e) {
    e.preventDefault();
    sendRequest(
      {
        result: $('input[name="result"]:checked').val(),
        comment: $('#comment').val(),
        v: $('#version').text(),
      },
      function() {
        window.location.reload(true);
      },
      'review'
    );
  });

  $('#obsolete, #archive').click(function() {
    sendRequest(
      {
        status: 2,
        version: Number($('#version').text()),
      },
      function() {
        window.location.reload(true);
      },
      'status'
    );
  });
}

$(function() {
  updateAjaxURL(prefix);
  ajax401(prefix);
  disableAjaxCache();

  init();
  if (formStatus === 0) {
    working();
  }
  binding_events();
  // checkbox set specific events
  binding_checkbox_set_events();
  // table specific events
  binding_table_events();
  // initial render of the live preview panel, if present (status 0 + canEdit)
  refreshLivePreview();
});
