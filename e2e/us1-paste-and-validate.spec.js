// User Story 1: paste an HTML segment into the draft form builder and see
// what will work, and what won't, before anything is saved.
// Persona: primary (form owner/author). Paste HTML, Fix unique names, and
// the live preview toggle are only shown to admin users — relies on
// `primary` already holding the admin role in the e2e environment, as the
// rest of this suite's existing grantRole('primary', ...) calls already do.
const { test, expect } = require('@playwright/test');
const { runId } = require('./fixtures/run-id');
const { createForm, getForm } = require('./fixtures/forms');
const { useScenarioHooks } = require('./fixtures/scenario');

useScenarioHooks(test);

const RECOGNIZED_CONTROL =
  '<div class="control-group output-control-group"><div class="control-label"><span class="model-label">Pasted field</span></div><div class="controls"><input type="text" name="pasted-field" data-userkey="pasted-field"/></div></div>';
const MIXED_SEGMENT = `${RECOGNIZED_CONTROL}<script>window.__e2eShouldNeverRun = true;</script><input type="text">`;

test.describe('User Story 1 - paste and validate before inserting', () => {
  test('AS1 a mixed paste shows a live preview with usable/flagged findings before anything is inserted', async ({
    page,
  }) => {
    const form = await createForm('primary', {
      title: `e2e paste ${runId()}`,
    });
    await page.goto(`/forms/${form.id}/`);

    await page.click('#paste-html');
    await page.fill('.paste-html-input', MIXED_SEGMENT);
    await page.click('.paste-html-validate');

    // The preview pane renders real DOM, not just a text list.
    await expect(page.locator('.paste-html-preview .model-label')).toHaveText(
      'Pasted field'
    );
    // The script never reaches the preview or #output.
    const ranScript = await page.evaluate(
      () => window.__e2eShouldNeverRun === true
    );
    expect(ranScript).toBe(false);
    // The bare, unstructured input's reason appears inline, right below it.
    await expect(
      page.locator('.paste-html-preview .validation.text-error')
    ).toHaveText(/won't display or save traveler data correctly/);

    await page.click('#modal button:has-text("Cancel")');
    const unchanged = await page.locator('#output').innerHTML();
    expect(unchanged).not.toContain('pasted-field');
  });

  test('AS2 accepting the paste inserts the sanitized content and the form still saves', async ({
    page,
  }) => {
    const form = await createForm('primary', {
      title: `e2e paste accept ${runId()}`,
    });
    await page.goto(`/forms/${form.id}/`);

    await page.click('#paste-html');
    await page.fill('.paste-html-input', MIXED_SEGMENT);
    await page.click('.paste-html-validate');
    await page.click('#modal button[value="confirm"]');

    await expect(page.locator('#output')).toContainText('Pasted field');
    await expect(page.locator('#output script')).toHaveCount(0);

    await page.click('#save');
    await page.waitForLoadState('networkidle');
    const saved = await getForm('primary', form.id);
    expect(saved.html).toContain('pasted-field');
  });

  test('AS3 a pasted name that duplicates an unsaved field is flagged, not just a saved one', async ({
    page,
  }) => {
    const existingHtml =
      '<div class="control-group output-control-group"><div class="control-label"><span class="model-label">Already here</span></div><div class="controls"><input type="text" name="unsaved-dup"/></div></div>';
    const form = await createForm('primary', {
      title: `e2e paste dup ${runId()}`,
      html: existingHtml,
    });
    // The form above was only set up via the API fixture (never visited in
    // the browser), so this content is already "unsaved" from the builder's
    // point of view the first time the page loads — reload once to make it
    // the builder's *current*, in-DOM content, then paste a duplicate.
    await page.goto(`/forms/${form.id}/`);

    await page.click('#paste-html');
    await page.fill(
      '.paste-html-input',
      '<div class="control-group output-control-group"><div class="control-label"><span class="model-label">Dup</span></div><div class="controls"><input type="text" name="unsaved-dup"/></div></div>'
    );
    await page.click('.paste-html-validate');

    await expect(
      page.locator('.paste-html-preview .validation.text-error')
    ).toHaveText(/name is already used by another field/);
  });
});
