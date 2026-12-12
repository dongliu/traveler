// Regression: the public travelers dashboard renders title, subsystem,
// device, activity, machine area, sector, and Windchill ID through column
// renderers (public/javascripts/public-travelers.js) that HTML-escaped the
// value a second time on top of the encoding sanitize-html already applies
// on save, so a saved "&" showed up in the table as the literal text
// "&amp;" instead of "&". See also traveler-metadata-ampersand.spec.js for
// the same bug on the traveler detail page.
// Persona: primary (traveler owner).
const { test, expect } = require('@playwright/test');
const { runId } = require('./fixtures/run-id');
const { call } = require('./fixtures/api-client');
const { useScenarioHooks } = require('./fixtures/scenario');
const { createReleasedForm } = require('./fixtures/forms');
const { createTravelerFromReleasedForm } = require('./fixtures/travelers');

useScenarioHooks(test);

test('public travelers dashboard shows "&" in metadata, not "&amp;"', async ({
  page,
}) => {
  const tag = runId();
  const released = await createReleasedForm('primary', 'secondary', {
    title: `e2e public metadata ampersand ${tag}`,
    html: '<p>e2e public metadata form</p>',
  });
  const traveler = await createTravelerFromReleasedForm(
    'primary',
    released.releasedId
  );

  const metadata = {
    title: `Metadata & ampersand ${tag}`,
    subsystem: `Vacuum & Cryo ${tag}`,
    device: `RF & LLRF ${tag}`,
    activity: `Install & Test ${tag}`,
    machineArea: `Linac & Booster ${tag}`,
    sector: `Sector 1 & 2 ${tag}`,
    windchillId: `WID-1 & 2 ${tag}`,
  };
  await call('primary', 'PUT', `/travelers/${traveler.id}/config`, metadata);

  await page.goto('/publictravelers/');
  // The tag has no special characters, so it matches the stored (sanitized)
  // value regardless of this bug, letting the filter find the one row.
  await page.fill('#f-subsystem', tag);
  await page.click('#apply-filters');

  const row = page.locator('#public-travelers-table tbody tr', {
    hasText: tag,
  });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(metadata.title);
  await expect(row).toContainText(metadata.subsystem);
  await expect(row).toContainText(metadata.device);
  await expect(row).toContainText(metadata.activity);
  await expect(row).toContainText(metadata.machineArea);
  await expect(row).toContainText(metadata.sector);
  await expect(row).toContainText(metadata.windchillId);
});
