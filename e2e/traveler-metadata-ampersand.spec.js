// Regression: traveler metadata (subsystem, device, activity, machine area,
// sector, Windchill ID, description) is run through an HTML sanitizer on
// save, which already HTML-encodes characters like "&" into "&amp;" so the
// stored value is a safe fragment meant to be inserted into the page as-is.
// views/traveler.jade used to render these fields with Jade's escaping
// interpolation (#{}), which encoded the already-encoded value a second
// time, so a saved "&" showed up on the traveler page as the literal text
// "&amp;" instead of "&".
// Persona: primary (traveler owner).
const { test, expect } = require('@playwright/test');
const { runId } = require('./fixtures/run-id');
const { call } = require('./fixtures/api-client');
const { useScenarioHooks } = require('./fixtures/scenario');
const { createReleasedForm } = require('./fixtures/forms');
const { createTravelerFromReleasedForm } = require('./fixtures/travelers');

useScenarioHooks(test);

test('traveler metadata containing "&" displays as "&", not "&amp;"', async ({
  page,
}) => {
  const tag = runId();
  const released = await createReleasedForm('primary', 'secondary', {
    title: `e2e metadata ampersand ${tag}`,
    html: '<p>e2e metadata form</p>',
  });
  const traveler = await createTravelerFromReleasedForm(
    'primary',
    released.releasedId
  );

  const metadata = {
    subsystem: `Vacuum & Cryo ${tag}`,
    device: `RF & LLRF ${tag}`,
    activity: `Install & Test ${tag}`,
    machineArea: `Linac & Booster ${tag}`,
    sector: `Sector 1 & 2 ${tag}`,
    windchillId: `WID-1 & 2 ${tag}`,
    description: `Needs & review ${tag}`,
  };
  await call('primary', 'PUT', `/travelers/${traveler.id}/config`, metadata);

  await page.goto(`/travelers/${traveler.id}/`);

  await expect(page.locator('h4', { hasText: 'Subsystem:' })).toHaveText(
    `Subsystem: ${metadata.subsystem}`
  );
  await expect(page.locator('h4', { hasText: 'Device:' })).toHaveText(
    `Device: ${metadata.device}`
  );
  await expect(page.locator('h4', { hasText: 'Activity:' })).toHaveText(
    `Activity: ${metadata.activity}`
  );
  await expect(page.locator('#machine-area-value')).toHaveText(
    metadata.machineArea
  );
  await expect(page.locator('#sector-value')).toHaveText(metadata.sector);
  await expect(page.locator('#windchill-id-value')).toHaveText(
    metadata.windchillId
  );

  await page.click('button:has-text("Details")');
  await expect(page.locator('h4', { hasText: 'Description:' })).toHaveText(
    `Description: ${metadata.description}`
  );
});
