import { test, expect, state, signIn, api, adminToken, apiLogin, seedProjects, setProjectStatus, visibleText } from './support/fixtures.js';

// What the customer sees: Pay shows the proforma (never the basic invoice), the receipt voucher appears once paid,
// and the tax / export invoice once production and QC are done.
const FINISHED = { grossWeightG: 4.21, netWeightG: 3.9, stoneCt: 0.52, stonePcs: 24 };

test.describe('Customer documents: proforma → receipt → invoice', () => {
  let savedCompany = null;
  let savedPricing = null;

  test.beforeAll(async () => {
    const token = await adminToken();
    savedCompany = (await api('GET', '/api/admin/settings/company', { token })).body.data.settings;
    const pricing = (await api('GET', '/api/admin/projects/pricing-config', { token })).body.data;
    savedPricing = pricing?.config ?? pricing;
    await api('PATCH', '/api/admin/projects/pricing-config', { token, body: { ...savedPricing, deliveryTiming: 'full_upfront' } });
    const res = await api('PUT', '/api/admin/settings/company', {
      token,
      body: { documentsEnabled: true, chargeGstOnDomesticAdvance: true, lutArn: 'AA2711260578515', lutValidUntil: '2099-03-31' },
    });
    if (res.status !== 200) throw new Error(`company settings: ${res.status} ${res.body?.message}`);
  });

  test.afterAll(async () => {
    const token = await adminToken();
    if (savedCompany) await api('PUT', '/api/admin/settings/company', { token, body: savedCompany });
    if (savedPricing) await api('PATCH', '/api/admin/projects/pricing-config', { token, body: savedPricing });
  });

  test('Pay shows the proforma; then the receipt; then the invoice after QC', async ({ page, isPhone }, info) => {
    const { customer, vendor } = state();
    const [projectId] = seedProjects({ customerId: customer.id, vendorId: vendor.id, awaitingPayment: 1, titlePrefix: `E2E Docs ${info.project.name}` })
      .awaitingPayment;
    await signIn(page, customer);

    // 1. Pay → checkout shows the proforma.
    await page.goto(`/customer/projects/${projectId}`);
    await expect(page.getByRole('button', { name: /^Pay( Advance)?$/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download Invoice' })).toHaveCount(0);
    await page.getByRole('button', { name: /^Pay( Advance)?$/ }).click();
    await expect(page).toHaveURL(new RegExp(`/customer/projects/${projectId}/checkout`));
    const preview = page.getByTestId('proforma-preview');
    await expect(preview).toBeVisible();
    await expect(page.getByTestId('proforma-preview-number')).toHaveText(/^PF\/\d{2}-\d{2}\/\d{4,}$/);
    const pfNumber = await page.getByTestId('proforma-preview-number').innerText();
    if (isPhone) {
      await expect(preview.getByRole('button', { name: 'View proforma' })).toBeVisible();
    } else {
      await expect(page.getByTestId('proforma-preview-frame')).toBeVisible();
    }
    await expect(page.getByRole('button', { name: 'Download Invoice' })).toHaveCount(0);
    expect(await visibleText(page)).not.toMatch(/ARVIAH-PROJ-/);
    await page.screenshot({ path: info.outputPath(`1-checkout-${info.project.name}.png`), fullPage: true });

    // "View proforma" / "Open full size" opens the PDF.
    const [popup] = await Promise.all([
      page.waitForEvent('popup'),
      preview.getByRole('button', { name: /View proforma|Open full size/ }).click(),
    ]);
    await expect.poll(() => popup.url(), { timeout: 15000 }).toMatch(/^blob:/);
    await popup.close();

    // 2. Paid → the receipt voucher is listed with the proforma.
    const token = await adminToken();
    const customerToken = (await apiLogin(customer)).token;
    const checkout = await api('GET', `/api/user/projects/${projectId}/payments/checkout?type=advance`, { token: customerToken });
    expect(checkout.body.data.proforma.number).toBe(pfNumber);
    const paid = await api('POST', '/api/admin/projects/offline-payment', {
      token,
      body: { projectId, type: 'advance', amount: Number(checkout.body.data.amountInr) },
    });
    expect(paid.status, paid.body?.message).toBe(200);
    const docsList = page.getByTestId('project-documents');
    await expect
      .poll(async () => {
        await page.goto(`/customer/projects/${projectId}`);
        await docsList.waitFor({ timeout: 15000 }).catch(() => {});
        return docsList.innerText().catch(() => '');
      }, { timeout: 60000, intervals: [1500] })
      .toMatch(/Receipt voucher[\s\S]*RV\/\d{2}-\d{2}\/\d{4,}/);
    await expect(page.getByRole('button', { name: 'Download Invoice' })).toHaveCount(0);

    // 3. Production done: QC passes → the invoice appears by itself.
    setProjectStatus(projectId, 'qc'); // the piece arrived at the hub for QC
    const qc = await api('POST', `/api/admin/projects/qc/${projectId}/pass`, { token, body: { finishedDetails: FINISHED } });
    expect(qc.status, qc.body?.message).toBe(200);
    await expect
      .poll(async () => {
        await page.goto(`/customer/projects/${projectId}`);
        await docsList.waitFor({ timeout: 15000 }).catch(() => {});
        return docsList.innerText().catch(() => '');
      }, { timeout: 60000, intervals: [1500] })
      .toMatch(/Tax invoice[\s\S]*TAX\/\d{2}-\d{2}\/\d{4,}/);
    await page.screenshot({ path: info.outputPath(`2-documents-${info.project.name}.png`), fullPage: true });

    // Each document opens from the list.
    const row = docsList.locator('li', { hasText: 'Tax invoice' });
    const [invPopup] = await Promise.all([page.waitForEvent('popup'), row.getByRole('button', { name: 'View' }).click()]);
    await expect.poll(() => invPopup.url(), { timeout: 15000 }).toMatch(/^blob:/);
  });
});
