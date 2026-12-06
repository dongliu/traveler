const cheerio = require('cheerio');
const reqUtils = require('./req-utils');

/**
 * form-content-validator.js
 *
 * Shared validator backing the form builder's paste-and-validate (US1) and
 * live preview (US3) features. See specs/009-paste-html-validate/ for the
 * feature spec, plan, research decisions, and data model this module
 * implements.
 */

const REASON_CODES = {
  UNSAFE_CONTENT_REMOVED: 'unsafe-content-removed',
  UNRECOGNIZED_STRUCTURE: 'unrecognized-structure',
  DUPLICATE_NAME: 'duplicate-name',
  DUPLICATE_USERKEY: 'duplicate-userkey',
  INCONSISTENT_RADIO_GROUP: 'inconsistent-radio-group',
};

const REASON_TEXT = {
  [REASON_CODES.UNSAFE_CONTENT_REMOVED]:
    'This part could run code in the browser, so it was removed and will not be inserted.',
  [REASON_CODES.UNRECOGNIZED_STRUCTURE]:
    "This looks like a plain input field, but it isn't wrapped the way the builder's controls need to be, so it won't display or save traveler data correctly.",
  [REASON_CODES.DUPLICATE_NAME]:
    "This field's name is already used by another field in the form, so the server will reject saving until one of them is renamed.",
  [REASON_CODES.DUPLICATE_USERKEY]:
    "This field's key is already used by another field in the form (even though their names are different), so the server will reject saving until one of them is given a different key.",
  [REASON_CODES.INCONSISTENT_RADIO_GROUP]:
    'These radio buttons share a name but disagree on their key, so the server will reject saving until they are made consistent.',
};

let findingCounter = 0;
function nextFindingId() {
  findingCounter += 1;
  return `f${findingCounter}`;
}

function truncate(html, max = 160) {
  const trimmed = (html || '').trim();
  if (trimmed.length <= max) {
    return trimmed;
  }
  return `${trimmed.slice(0, max)}…`;
}

function makeFinding(classification, reasonCode, excerpt, selectorHint) {
  return {
    id: nextFindingId(),
    classification,
    reasonCode: reasonCode || null,
    reason: reasonCode ? REASON_TEXT[reasonCode] : null,
    excerpt: truncate(excerpt),
    selectorHint: selectorHint === undefined ? null : selectorHint,
  };
}

/**
 * Check whether an input/textarea sits inside the ancestor structure the
 * compiled templates in public/builder/input.js actually produce: some
 * `.control-group` ancestor, and some `.controls` ancestor. Standalone
 * controls (text, number, checkbox, textarea, upload, other) additionally
 * carry their own `.control-label > span.model-label`; checkbox-set members
 * and individual radio buttons within a radio group do not — their label
 * lives on the set/group container instead — so the label check is only
 * required when the element is not a recognized group member.
 *
 * Table cells (public/javascripts/lib/table-builder.js's text/checkbox/
 * radio/file cell types) are a second, structurally different exception:
 * each cell's input sits directly in a `<td>`/`<th>` with no `.controls` or
 * `.control-label` of its own at all — the whole table shares one
 * `.control-group.table-group` instead — so that case is checked first.
 */
function hasRecognizedStructure($, el) {
  const $el = $(el);
  if ($el.closest('table').closest('.control-group.table-group').length > 0) {
    return true;
  }
  const $controlGroup = $el.closest('.control-group');
  if ($controlGroup.length === 0) {
    return false;
  }
  if ($el.closest('.controls').length === 0) {
    return false;
  }
  const isGroupMember =
    $controlGroup.hasClass('radio-group') ||
    $el.closest('.checkbox-set-controls').length > 0 ||
    $el.closest('label.checkbox, label.radio').length > 0;
  if (isGroupMember) {
    return true;
  }
  return (
    $controlGroup.children('.control-label').find('span.model-label').length > 0
  );
}

/**
 * Walk every input/textarea under `$root`, returning one record per element:
 * { el, name, userkey, type, structurallyValid, radioGroupEl }.
 * `radioGroupEl` is the DOM node of the radio's containing `.radios` (or
 * `.control-group.radio-group`) element for `type="radio"` records; inside
 * a table-cell radio group (table-builder.js's radio cell type, which has
 * no `.radios`/`.control-group.radio-group` of its own — see
 * `hasRecognizedStructure`), it is the containing `<td>`/`<th>` instead.
 * `null` for anything else, including a radio with no identifiable group
 * container at all.
 */
function walkControls($, $root) {
  const records = [];
  $root.find('input, textarea').each((i, el) => {
    const $el = $(el);
    const name = ($el.attr('name') || '').trim();
    const userkey = ($el.attr('data-userkey') || '').trim();
    const type =
      $el.attr('type') || (el.tagName === 'textarea' ? 'textarea' : '');
    let radioGroupEl = null;
    if (type === 'radio') {
      const $standardGroup = $el.closest('.radios, .control-group.radio-group');
      if ($standardGroup.length) {
        radioGroupEl = $standardGroup[0];
      } else {
        const $cell = $el.closest('td, th');
        if (
          $cell.length &&
          $cell.closest('table').closest('.control-group.table-group').length
        ) {
          radioGroupEl = $cell[0];
        }
      }
    }
    records.push({
      el,
      name,
      userkey,
      type,
      structurallyValid: hasRecognizedStructure($, el),
      radioGroupEl,
    });
  });
  return records;
}

/**
 * Given a flat list of control records (mirroring model/form.js's pre-save
 * duplicate check — see research.md Decision 3), return a Map from record
 * to a reasonCode (`duplicate-name` or `inconsistent-radio-group`) for any
 * record that duplicates another, treating a shared name across `radio`
 * inputs as one valid group rather than a violation only when they are all
 * confirmed, by DOM containment, to be the *same* radio group — not merely
 * all of type `radio` with matching userkeys. Two otherwise-legitimate but
 * separate radio groups that happen to share a `name` (even with matching
 * userkeys) are a real `duplicate-name` problem: the browser would treat
 * them as one mutually-exclusive set, breaking both groups' independence.
 */
function detectDuplicates(records) {
  const byName = new Map();
  records.forEach(record => {
    if (!record.name) {
      return;
    }
    if (!byName.has(record.name)) {
      byName.set(record.name, []);
    }
    byName.get(record.name).push(record);
  });

  const problems = new Map();
  byName.forEach(group => {
    if (group.length < 2) {
      return;
    }
    const allRadio = group.every(r => r.type === 'radio');
    if (!allRadio) {
      group.forEach(r => problems.set(r, REASON_CODES.DUPLICATE_NAME));
      return;
    }
    const groupContainers = new Set(group.map(r => r.radioGroupEl));
    if (groupContainers.size > 1 || groupContainers.has(null)) {
      // Either genuinely different radio-group containers, or at least one
      // radio has no identifiable container at all — can't be proven to be
      // one legitimate group, so the shared name itself is the problem.
      group.forEach(r => problems.set(r, REASON_CODES.DUPLICATE_NAME));
      return;
    }
    const userkeys = new Set(group.map(r => r.userkey));
    if (userkeys.size > 1) {
      group.forEach(r =>
        problems.set(r, REASON_CODES.INCONSISTENT_RADIO_GROUP)
      );
    }
  });

  // Separately guard duplicate data-userkey across different names: a
  // "Fix unique names" run only ever regenerates `name`, never
  // `data-userkey` (by design — the key is author-meaningful), so two
  // records that originally duplicated both can end up with unique names
  // but a still-duplicated key. That is a distinct, real problem
  // (model/form.js's pre-save hook rejects it on its own, regardless of
  // name), so it gets its own reasonCode rather than being reported as
  // "duplicate-name" once the names themselves are no longer the issue.
  const byUserkey = new Map();
  records.forEach(record => {
    if (!record.userkey) {
      return;
    }
    if (!byUserkey.has(record.userkey)) {
      byUserkey.set(record.userkey, []);
    }
    byUserkey.get(record.userkey).push(record);
  });
  byUserkey.forEach(group => {
    const distinctNames = new Set(group.map(r => r.name));
    if (distinctNames.size > 1) {
      group.forEach(r => {
        if (!problems.has(r)) {
          problems.set(r, REASON_CODES.DUPLICATE_USERKEY);
        }
      });
    }
  });

  return problems;
}

/**
 * Index of the top-level child of `$root` that contains `el`, or -1 if
 * `el` is not a descendant of any top-level child (shouldn't happen for
 * elements found via `$root.find(...)`).
 */
function topLevelIndexOf($, $root, el) {
  const topNodes = $root.children().toArray();
  for (let i = 0; i < topNodes.length; i += 1) {
    if (topNodes[i] === el || $(topNodes[i]).find(el).length > 0) {
      return i;
    }
  }
  return -1;
}

/**
 * Classify every top-level child of `$root` as usable or flagged, given the
 * (already duplicate-checked) control records found within it. One finding
 * per top-level node; when a node contains more than one problem, the first
 * found wins in the order: unrecognized-structure, then
 * duplicate-name/inconsistent-radio-group.
 */
function classifyTopLevelNodes($, $root, records, duplicateProblems) {
  const topNodes = $root.children().toArray();
  const recordsByTopIndex = new Map();
  records.forEach(record => {
    const idx = topLevelIndexOf($, $root, record.el);
    if (idx === -1) {
      return;
    }
    if (!recordsByTopIndex.has(idx)) {
      recordsByTopIndex.set(idx, []);
    }
    recordsByTopIndex.get(idx).push(record);
  });

  return topNodes.map((node, idx) => {
    const nodeRecords = recordsByTopIndex.get(idx) || [];
    const structural = nodeRecords.find(r => !r.structurallyValid);
    if (structural) {
      return makeFinding(
        'flagged',
        REASON_CODES.UNRECOGNIZED_STRUCTURE,
        $.html(node),
        String(idx)
      );
    }
    const duplicateRecord = nodeRecords.find(r => duplicateProblems.has(r));
    if (duplicateRecord) {
      return makeFinding(
        'flagged',
        duplicateProblems.get(duplicateRecord),
        $.html(node),
        String(idx)
      );
    }
    return makeFinding('usable', null, $.html(node), String(idx));
  });
}

/**
 * Validate a pasted HTML segment before it is inserted into a form,
 * checking it against `existingFormHtml` — the builder's *current*,
 * possibly-unsaved content (see research.md Decision 6), not a copy read
 * from storage. Returns `{ findings, sanitizedHtml }`; nothing is persisted.
 */
function validateFragment(html, existingFormHtml) {
  const safeHtml = typeof html === 'string' ? html : '';
  if (!safeHtml.trim()) {
    return { findings: [], sanitizedHtml: '' };
  }
  const safeExisting =
    typeof existingFormHtml === 'string' ? existingFormHtml : '';

  const $raw = cheerio.load(`<div id="validator-root">${safeHtml}</div>`, {
    decodeEntities: false,
  });
  const $rawRoot = $raw('#validator-root');
  const rawTopNodes = $rawRoot.children().toArray();

  const findings = [];
  const keptHtml = [];

  rawTopNodes.forEach(node => {
    const raw = $raw.html(node);
    const sanitized = reqUtils.sanitizeText(raw);
    if (!sanitized || !sanitized.trim()) {
      findings.push(
        makeFinding('flagged', REASON_CODES.UNSAFE_CONTENT_REMOVED, raw, null)
      );
      return;
    }
    // Compare both sides re-serialized through cheerio, since sanitize-html
    // normalizes formatting (e.g. self-closing tags) independently of
    // whether it actually stripped anything — a raw string compare would
    // false-positive on that formatting difference alone.
    const normalizedRaw = cheerio
      .load(`<div id="n">${raw}</div>`, { decodeEntities: false })('#n')
      .html();
    const normalizedSanitized = cheerio
      .load(`<div id="n">${sanitized}</div>`, { decodeEntities: false })('#n')
      .html();
    if (normalizedSanitized.trim() !== normalizedRaw.trim()) {
      findings.push(
        makeFinding('flagged', REASON_CODES.UNSAFE_CONTENT_REMOVED, raw, null)
      );
    }
    keptHtml.push(sanitized);
  });

  const sanitizedHtml = keptHtml.join('');

  const $existing = cheerio.load(
    `<div id="validator-root">${safeExisting}</div>`,
    { decodeEntities: false }
  );
  const existingRecords = walkControls($existing, $existing('#validator-root'));

  const $kept = cheerio.load(
    `<div id="validator-root">${sanitizedHtml}</div>`,
    {
      decodeEntities: false,
    }
  );
  const $keptRoot = $kept('#validator-root');
  const newRecords = walkControls($kept, $keptRoot);

  const duplicateProblems = detectDuplicates([
    ...existingRecords,
    ...newRecords,
  ]);

  const topLevelFindings = classifyTopLevelNodes(
    $kept,
    $keptRoot,
    newRecords,
    duplicateProblems
  );

  return {
    findings: [...topLevelFindings, ...findings],
    sanitizedHtml,
  };
}

/**
 * Validate a complete form document for internal consistency — structure
 * and duplicates within itself — without a sanitize-strip pass, since this
 * is always either already-saved content or live builder content the
 * author is actively editing, never an unmediated paste. Returns
 * `{ findings }`; nothing is persisted and nothing is removed.
 */
function validateFullForm(html) {
  const safeHtml = typeof html === 'string' ? html : '';
  if (!safeHtml.trim()) {
    return { findings: [] };
  }
  const $ = cheerio.load(`<div id="validator-root">${safeHtml}</div>`, {
    decodeEntities: false,
  });
  const $root = $('#validator-root');
  const records = walkControls($, $root);
  const duplicateProblems = detectDuplicates(records);
  const findings = classifyTopLevelNodes($, $root, records, duplicateProblems);
  return { findings };
}

module.exports = {
  REASON_CODES,
  validateFragment,
  validateFullForm,
};
