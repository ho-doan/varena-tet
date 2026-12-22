import type { Page } from 'playwright-core';

export const testKey = process.env.PUBLIC_INVITE_KEY || 'TET2026';

export async function unlock(page: Page) {
  await page.getByRole('button', { name: 'Chạm để mở lì xì' }).click();
  await page.getByLabel('Nhập key lì xì').fill(testKey);
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
}

export async function enterLobby(page: Page, url: string, name = 'An') {
  await page.goto(url);
  await page.locator('.welcome[data-stage="splash"]').waitFor({ state: 'detached' });
  if (await page.locator('#lobby-view').count()) return;
  await unlock(page);
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();
  await page.getByLabel('Tên tài khoản').fill(name);
  await page.getByLabel('Mật khẩu').fill(crypto.randomUUID());
  await page.getByRole('radio', { name: 'Hoàng Long' }).check();
  await page.getByRole('button', { name: 'Đăng ký và vào sảnh' }).click();
  await page.locator('#lobby-view').waitFor();
}
