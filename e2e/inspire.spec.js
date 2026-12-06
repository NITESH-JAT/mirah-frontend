import { test, expect, state, signIn, api, adminToken, createUser } from './support/fixtures.js';

// Inspire (Pinterest swipe feed) against the fake Pinterest in mira-backend/e2e/support/brevoMock.ts.
// The fake account's jewellery pins, in order: 9001 ring, 9003 untitled (bangles board), 9004 emerald necklace,
// 9005 sapphire bracelet. Sofa and cake pins must never show.

const pinterest = (body) =>
  fetch(`${state().brevoUrl}/__pinterest`, {
    method: body ? 'POST' : 'DELETE',
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

async function dragTopCard(page, dx, dy) {
  const card = page.getByTestId('inspire-card');
  const box = await card.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 3;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 10 });
  await page.mouse.up();
}

const navTab = (page, isPhone) =>
  isPhone ? page.locator('nav[aria-label="Primary"] button[aria-label="Inspire"]') : page.getByRole('button', { name: /^Inspire/ }).or(page.locator('a, button', { hasText: 'Swipe your Pinterest jewellery' }));

test.describe('Inspire (Pinterest)', () => {
  let saved = null;

  test.beforeAll(async () => {
    const token = await adminToken();
    saved = (await api('GET', '/api/admin/settings/explore', { token })).body.data?.settings ?? null;
    const on = await api('PUT', '/api/admin/settings/explore', {
      token,
      body: { enabled: true, keywords: ['rings', 'engagement rings', 'necklaces', 'bangles', 'bracelets'] },
    });
    if (on.status !== 200) throw new Error(`Inspire switch: ${on.status} ${on.body?.message}`);
    await pinterest();
  });

  test.afterAll(async () => {
    await pinterest();
    if (saved) await api('PUT', '/api/admin/settings/explore', { token: await adminToken(), body: { enabled: saved.enabled, keywords: saved.keywords } });
  });

  test('connect, swipe, image failure + retry, swipe up lands on a prefilled Create Project form', async ({ page, isPhone }, info) => {
    const customer = createUser('customer');
    await signIn(page, customer);
    await page.goto('/customer/projects?tab=list');
    await expect(navTab(page, isPhone).first()).toBeVisible({ timeout: 20000 });

    // Not connected yet: connect, or upload your own photo.
    await page.goto('/customer/inspire');
    await expect(page.getByTestId('inspire-connect')).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole('button', { name: 'Upload your own photo instead' })).toBeVisible();
    await page.getByRole('button', { name: /Connect Pinterest/ }).click();

    // Fake Pinterest login → our callback page → back to the deck.
    await expect(page).toHaveURL(/\/customer\/inspire$/, { timeout: 30000 });
    const card = page.getByTestId('inspire-card');
    await expect(card).toBeVisible({ timeout: 20000 });
    await expect(card).toHaveAttribute('data-pin-id', '9001');
    await expect(card.getByText('Oval solitaire rose gold engagement ring')).toBeVisible();
    await expect(card.getByRole('link', { name: /View on Pinterest/ })).toHaveAttribute('href', 'https://www.pinterest.com/pin/9001/');
    await expect(page.getByText(/sofa|cake/i)).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`1-deck-${info.project.name}.png`) });

    // Right = like, left = not for me (drag gestures).
    await dragTopCard(page, 220, 10);
    await expect(card).toHaveAttribute('data-pin-id', '9003', { timeout: 5000 });
    await expect(card.getByText('No title on Pinterest')).toBeVisible();
    await dragTopCard(page, -220, 0);
    await expect(card).toHaveAttribute('data-pin-id', '9004', { timeout: 5000 });

    // Swipe up while the image can't be fetched: error with Retry, no redirect.
    await pinterest({ failImage: true });
    await dragTopCard(page, 0, -240);
    await expect(page.getByTestId('inspire-failed')).toBeVisible({ timeout: 20000 });
    await expect(page).toHaveURL(/\/customer\/inspire$/);
    await page.screenshot({ path: info.outputPath(`2-failed-${info.project.name}.png`) });

    // Retry once Pinterest answers: lands on Create Project with only the title and the photo filled in.
    await pinterest({ failImage: false });
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page).toHaveURL(/\/customer\/projects\?tab=create/, { timeout: 30000 });
    const title = page.getByPlaceholder('Enter design title');
    await expect(title).toHaveValue('Pinterest - Emerald drop necklace with diamond halo', { timeout: 20000 });
    const note = page.locator('[data-testid="pinterest-source-note"]:visible').first();
    await expect(note).toBeVisible();
    await expect(note.getByRole('link', { name: /View original pin/ })).toHaveAttribute('href', 'https://www.pinterest.com/pin/9004/');
    await expect(page.locator('img[alt="Reference"]:visible').first()).toHaveAttribute('src', /\/local-uploads\/projects\/\d+\/attachments\/.+\.jpg$/);
    await page.screenshot({ path: info.outputPath(`3-form-${info.project.name}.png`), fullPage: true });

    // Logged swipes: like 9001, dislike 9003, up 9004 (with the draft).
    const token = await adminToken();
    const stats = (await api('GET', '/api/admin/settings/explore', { token })).body.data.activity;
    expect(stats.swipesUp).toBeGreaterThanOrEqual(1);
  });

  test('declining on Pinterest offers another try or your own photo', async ({ page }) => {
    const customer = createUser('customer');
    await signIn(page, customer);
    await pinterest({ denyLogin: true });
    try {
      await page.goto('/customer/inspire');
      await page.getByRole('button', { name: /Connect Pinterest/ }).click();
      await expect(page.getByTestId('inspire-callback')).toBeVisible({ timeout: 30000 });
      await expect(page.getByText('Pinterest wasn’t connected')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Upload your own photo instead' })).toBeVisible();
    } finally {
      await pinterest({ denyLogin: false });
    }
  });

  test('switched off in admin: no tab, and the page says it is unavailable', async ({ page, isPhone }) => {
    const token = await adminToken();
    await api('PUT', '/api/admin/settings/explore', { token, body: { enabled: false } });
    try {
      await signIn(page, createUser('customer'));
      await page.goto('/customer/inspire');
      await expect(page.getByText('This feature isn’t available right now')).toBeVisible({ timeout: 20000 });
      await expect(navTab(page, isPhone)).toHaveCount(0);
    } finally {
      await api('PUT', '/api/admin/settings/explore', { token, body: { enabled: true } });
    }
  });
});
