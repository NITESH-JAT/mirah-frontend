import { test, expect, state, signIn, api, adminToken, apiLogin, seedProjects } from './support/fixtures.js';

// Customers see each manufacturer's delivery time plus Arviah's buffer; the manufacturer still sees their own days.
test.describe('Delivery timeline buffer', () => {
  test('bids page shows manufacturer days + buffer; manufacturer sees their own days', async ({ page }, info) => {
    const { customer, vendor } = state();
    const buffer = Number(
      (await api('GET', '/api/admin/projects/vendor-facing-timeline-buffer', { token: await adminToken() })).body.data
        .vendorFacingTimelineBufferDays,
    );
    expect(Number.isFinite(buffer)).toBe(true);
    const [projectId] = seedProjects({ customerId: customer.id, active: 1, titlePrefix: `E2E Buffer ${info.project.name}` }).active;

    const vendorToken = (await apiLogin(vendor)).token;
    const bid = await api('POST', `/api/user/projects/${projectId}/bid`, { token: vendorToken, body: { price: 52000, daysToComplete: 15 } });
    expect(bid.status, bid.body?.message).toBeLessThan(300);

    // Customer: the Delivery column.
    await signIn(page, customer);
    await page.goto(`/customer/projects/${projectId}/bids`);
    await expect(page.locator(`:text("${15 + buffer} days"):visible`).first()).toBeVisible({ timeout: 20000 });
    await expect(page.locator(':text-is("15 days"):visible')).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`customer-bids-${info.project.name}.png`), fullPage: true });

    // Manufacturer: their own bid still says 15 days.
    const vendorPage = await page.context().browser().newPage({ viewport: page.viewportSize() });
    await signIn(vendorPage, vendor);
    await vendorPage.goto(`/vendor/bids/${projectId}`);
    await expect(vendorPage.locator(':text("15 days"):visible').first()).toBeVisible({ timeout: 20000 });
    await expect(vendorPage.locator(`:text("${15 + buffer} days"):visible`)).toHaveCount(0);
    await vendorPage.screenshot({ path: info.outputPath(`vendor-bid-${info.project.name}.png`), fullPage: true });
    await vendorPage.close();
  });
});
