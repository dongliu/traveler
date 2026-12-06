// User Story 2: "Fix unique names" backfills a missing unique name on any
// data-capturing element, and force-regenerates names within whatever was
// most recently pasted from HTML, since a paste can carry over names
// copied from elsewhere in the form.
// Persona: primary (form owner/author). "Fix unique names" (like Paste
// HTML and the live preview toggle) is only shown to admin users — relies
// on `primary` already holding the admin role in the e2e environment, as
// the rest of this suite's existing grantRole('primary', ...) calls already do.
const { test, expect } = require('@playwright/test');
const { runId } = require('./fixtures/run-id');
const { createForm } = require('./fixtures/forms');
const { useScenarioHooks } = require('./fixtures/scenario');

useScenarioHooks(test);

const UNNAMED_INPUT =
  '<div class="control-group output-control-group"><div class="control-label"><span class="model-label">No name yet</span></div><div class="controls"><input type="text"/></div></div>';
const UNNAMED_RADIO_GROUP =
  '<div class="control-group radio-group"><div class="control-label"><span class="model-label">Pick one</span></div><div class="controls"><div class="radios"><label class="radio"><input type="radio" value="a"/><span>a</span></label><label class="radio"><input type="radio" value="b"/><span>b</span></label></div></div></div>';

function controlWithName(name, label) {
  return `<div class="control-group output-control-group"><div class="control-label"><span class="model-label">${label}</span></div><div class="controls"><input type="text" name="${name}"/></div></div>`;
}

test.describe('User Story 2 - fix unique field names', () => {
  test('AS1 backfills a missing name, then reports nothing to fix on a second run', async ({
    page,
  }) => {
    const form = await createForm('primary', {
      title: `e2e names ${runId()}`,
    });
    await page.goto(`/forms/${form.id}/`);

    await page.click('#paste-html');
    await page.fill('.paste-html-input', UNNAMED_INPUT);
    await page.click('.paste-html-validate');
    await page.click('#modal button[value="confirm"]');

    await page.click('#fix-unique-names');
    await expect(page.locator('#message')).toContainText(
      'assigned a name to 1 field'
    );
    const name = await page
      .locator('#output input[type="text"]')
      .last()
      .getAttribute('name');
    expect(name).toBeTruthy();

    await page.click('#fix-unique-names');
    await expect(page.locator('#message').last()).toContainText(
      'No fields needed a name fixed'
    );
    const nameAfter = await page
      .locator('#output input[type="text"]')
      .last()
      .getAttribute('name');
    expect(nameAfter).toBe(name);
  });

  test('AS2 an entirely unnamed radio group receives one shared name, not one per button', async ({
    page,
  }) => {
    const form = await createForm('primary', {
      title: `e2e radio names ${runId()}`,
    });
    await page.goto(`/forms/${form.id}/`);

    await page.click('#paste-html');
    await page.fill('.paste-html-input', UNNAMED_RADIO_GROUP);
    await page.click('.paste-html-validate');
    await page.click('#modal button[value="confirm"]');

    await page.click('#fix-unique-names');

    const names = await page
      .locator('#output input[type="radio"]')
      .evaluateAll(inputs => inputs.map(el => el.getAttribute('name')));
    expect(names).toHaveLength(2);
    expect(names[0]).toBeTruthy();
    expect(names[0]).toBe(names[1]);
  });

  test('AS3 a pasted field whose name duplicates an existing one is regenerated, not left alone', async ({
    page,
  }) => {
    const form = await createForm('primary', {
      title: `e2e regenerate pasted names ${runId()}`,
      html: controlWithName('taken', 'Existing field'),
    });
    await page.goto(`/forms/${form.id}/`);

    // Paste a field that duplicates the existing field's name — flagging
    // is advisory, not blocking, so this can still be accepted.
    await page.click('#paste-html');
    await page.fill(
      '.paste-html-input',
      controlWithName('taken', 'Pasted duplicate')
    );
    await page.click('.paste-html-validate');
    await expect(
      page.locator('.paste-html-preview .validation.text-error')
    ).toHaveText(/name is already used by another field/);
    await page.click('#modal button[value="confirm"]');

    await page.click('#fix-unique-names');
    await expect(page.locator('#message')).toContainText(
      'regenerated 1 name(s) in the section just pasted from HTML'
    );

    const names = await page
      .locator('#output input[type="text"]')
      .evaluateAll(inputs => inputs.map(el => el.getAttribute('name')));
    // The existing field's name is untouched; the pasted duplicate got a
    // fresh, different name; no duplicates remain.
    expect(names).toContain('taken');
    expect(new Set(names).size).toBe(names.length);
  });
});
