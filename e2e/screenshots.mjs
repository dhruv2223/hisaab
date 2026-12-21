// Regenerates the README screenshots in docs/screenshots from the seeded demo data.
//
//   npm run seed && npm run dev     # then, in another terminal:
//   npm run screenshots

import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const OUT = new URL('../docs/screenshots/', import.meta.url).pathname;
const executablePath = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium'].find(
  (p) => p && existsSync(p),
);
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath, headless: true });

async function session(width, height) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  return { context, page };
}

// Logged out: the login page.
{
  const { context, page } = await session(1280, 800);
  await page.goto(`${BASE}/login`);
  await page.getByRole('button', { name: 'Log in' }).waitFor();
  await page.screenshot({ path: `${OUT}/login.png` });
  await context.close();
}

// Priya: owed money in one group, owes in the other.
const { context, page } = await session(1280, 900);
await page.goto(`${BASE}/login`);
await page.getByLabel('Email').fill('priya@hisaab.test');
await page.getByLabel('Password').fill('Password123!');
await page.getByRole('button', { name: 'Log in' }).click();
await page.getByRole('heading', { name: 'Your groups' }).waitFor();
await page.waitForLoadState('networkidle');
await page.locator('svg rect[tabindex="0"]').nth(3).hover(); // show a chart tooltip
await page.screenshot({ path: `${OUT}/dashboard.png`, fullPage: true });

await page.getByRole('link', { name: /Flat 402/ }).first().click();
await page.getByRole('heading', { name: 'Balances' }).waitFor();
await page.waitForLoadState('networkidle');
await page.screenshot({ path: `${OUT}/group.png`, fullPage: true });

await page.getByRole('link', { name: 'Add expense' }).click();
await page.getByLabel('What was it for?').fill('Weekend dinner');
await page.getByLabel('Amount (₹)').fill('2,450');
await page.getByLabel('Category').selectOption('food');
await page.getByText('Percentages').click();
await page.getByLabel('Aarav Shah').fill('40');
await page.getByLabel('Priya Nair (you)').fill('20');
await page.getByLabel('Rohan Mehta').fill('20');
await page.getByLabel('Neha Iyer').fill('10');
await page.getByRole('button', { name: 'Add expense' }).click(); // shows the 90% error
await page.screenshot({ path: `${OUT}/expense-form.png`, fullPage: true });

await page.goto(`${BASE}${new URL(page.url()).pathname.replace(/\/expenses\/new$/, '/settle')}`);
await page.getByRole('heading', { name: 'Record a payment' }).waitFor();
await page.waitForLoadState('networkidle');
await page.getByRole('button', { name: /^Priya → Aarav/ }).click();
await page.screenshot({ path: `${OUT}/settle-up.png`, fullPage: true });
await context.close();

// Phone width.
{
  const { context: phone, page: p } = await session(390, 844);
  await p.goto(`${BASE}/login`);
  await p.getByLabel('Email').fill('priya@hisaab.test');
  await p.getByLabel('Password').fill('Password123!');
  await p.getByRole('button', { name: 'Log in' }).click();
  await p.getByRole('heading', { name: 'Your groups' }).waitFor();
  await p.waitForLoadState('networkidle');
  await p.screenshot({ path: `${OUT}/dashboard-mobile.png` });
  await phone.close();
}

await browser.close();
console.log(`Screenshots written to ${OUT}`);
