// User Story 3: a live, side-by-side preview and validation panel that
// reflects the builder's current, possibly-unsaved content — and, above
// all, refreshes with exactly what caused it when a Save attempt is
// rejected, since a rejected save was never persisted.
// Persona: primary (form owner/author). The toggle button, the two-column
// layout, and the panel are only shown to admin users — relies on
// `primary` already holding the admin role in the e2e environment, as
// the rest of this suite's existing grantRole('primary', ...) calls already do.
const { test, expect } = require('@playwright/test');
const { runId } = require('./fixtures/run-id');
const { createForm, getForm, submitForReview } = require('./fixtures/forms');
const { useScenarioHooks } = require('./fixtures/scenario');

useScenarioHooks(test);

function controlWithName(name, label) {
  return `<div class="control-group output-control-group"><div class="control-label"><span class="model-label">${label}</span></div><div class="controls"><input type="text" name="${name}"/></div></div>`;
}

test.describe('User Story 3 - live side-by-side preview and validation', () => {
  test('AS1 the panel is hidden by default and the toggle button shows/hides it', async ({
    page,
  }) => {
    const form = await createForm('primary', {
      title: `e2e live preview ${runId()}`,
      html: controlWithName('clean-field', 'Clean field'),
    });
    await page.goto(`/forms/${form.id}/`);

    // By default the builder has the whole row to itself.
    await expect(page.locator('#output')).toBeVisible();
    await expect(page.locator('#output-column')).toHaveClass(/span12/);
    await expect(page.locator('#live-preview-column')).toBeHidden();
    await expect(page.locator('#toggle-live-preview')).toHaveText(
      'Show preview and validation'
    );

    await page.click('#toggle-live-preview');
    // Clicking the button makes the page side by side: the builder shrinks
    // to make room for the preview column.
    await expect(page.locator('#output-column')).toHaveClass(/span6/);
    await expect(page.locator('#live-preview-column')).toBeVisible();
    await expect(page.locator('#live-preview-column h4')).toHaveText(
      'Preview and Validate'
    );
    await expect(page.locator('#live-preview')).toContainText('Clean field');
    await expect(
      page.locator('#live-preview-findings .alert-error')
    ).toHaveCount(0);
    await expect(page.locator('#toggle-live-preview')).toHaveText(
      'Hide preview and validation'
    );

    await page.click('#toggle-live-preview');
    // Hide returns the page to its default, builder-only layout.
    await expect(page.locator('#live-preview-column')).toBeHidden();
    await expect(page.locator('#output-column')).toHaveClass(/span12/);
  });

  test('AS2 a rejected Save refreshes the panel with exactly the content that failed, without navigating away', async ({
    page,
  }) => {
    const form = await createForm('primary', {
      title: `e2e rejected save ${runId()}`,
    });
    await page.goto(`/forms/${form.id}/`);

    // Insert two fields sharing the same name via paste (flagging is
    // advisory, not blocking — the author can still accept it).
    await page.click('#paste-html');
    await page.fill('.paste-html-input', controlWithName('dup', 'First'));
    await page.click('.paste-html-validate');
    await page.click('#modal button[value="confirm"]');

    await page.click('#paste-html');
    await page.fill('.paste-html-input', controlWithName('dup', 'Second'));
    await page.click('.paste-html-validate');
    await expect(
      page.locator('.paste-html-preview .validation.text-error')
    ).toHaveText(/name is already used by another field/);
    await page.click('#modal button[value="confirm"]');

    // The panel starts hidden, and is never opened by hand in this test.
    await expect(page.locator('#live-preview-column')).toBeHidden();

    const urlBeforeSave = page.url();
    await page.click('#save');
    await page.waitForTimeout(500); // let the rejected ajax call settle

    // The save did not succeed: no navigation, and the server-side copy is
    // unchanged.
    expect(page.url()).toBe(urlBeforeSave);
    const unsaved = await getForm('primary', form.id);
    expect(unsaved.html || '').not.toContain('name="dup"');

    // The rejection reveals the panel on its own — the author never had to
    // remember to open it — and it reflects exactly what was just rejected.
    await expect(page.locator('#live-preview-column')).toBeVisible();
    await expect(
      page.locator('#live-preview .validation.text-error')
    ).toHaveText(/name is already used by another field/);
  });

  test('AS3 an edit with no save attempt updates the panel on its own', async ({
    page,
  }) => {
    const form = await createForm('primary', {
      title: `e2e live update ${runId()}`,
    });
    await page.goto(`/forms/${form.id}/`);
    await page.click('#toggle-live-preview');
    await expect(page.locator('#live-preview')).not.toContainText('Added live');

    await page.click('#paste-html');
    await page.fill(
      '.paste-html-input',
      controlWithName('added', 'Added live')
    );
    await page.click('.paste-html-validate');
    await page.click('#modal button[value="confirm"]');

    await expect(page.locator('#live-preview')).toContainText('Added live');
  });

  test('AS4 a form that has left draft status shows the existing read-only view with no panel', async ({
    page,
  }) => {
    const form = await createForm('primary', {
      title: `e2e non-draft ${runId()}`,
      html: controlWithName('field', 'Field'),
    });
    await submitForReview('primary', form.id);

    await page.goto(`/forms/${form.id}/`);
    await expect(page.locator('#output')).toContainText('Field');
    await expect(page.locator('#output-column')).toHaveCount(0);
    await expect(page.locator('#live-preview')).toHaveCount(0);
    await expect(page.locator('#toggle-live-preview')).toHaveCount(0);
    await expect(page.locator('#paste-html')).toHaveCount(0);
  });
});
