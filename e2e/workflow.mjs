// End-to-end check of Hisaab's main workflow in a real browser.
//
//   npm run dev            # in one terminal (API on :4000, client on :5173)
//   npm run test:e2e       # in another
//
// Uses an installed Chrome or Chromium (set CHROME_PATH if it isn't found) and
// BASE_URL (default http://localhost:5173). It creates fresh users with unique
// emails each run, so it can run against the development database.

import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean);
const executablePath = CHROME_CANDIDATES.find((p) => existsSync(p));
if (!executablePath) {
  console.error('No Chrome found. Set CHROME_PATH to a Chrome or Chromium executable.');
  process.exit(1);
}

const results = [];
function check(name, ok, detail = '') {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}

const run = Date.now();
const people = ['Asha', 'Ben', 'Chen', 'Dev'].map((name) => ({
  name: `${name} Test`,
  email: `${name.toLowerCase()}.${run}@e2e.hisaab.test`,
  password: 'Password123!',
}));
const [asha, ben, chen, dev] = people;

// Ben, Chen and Dev sign up through the API; Asha uses the UI.
for (const person of [ben, chen, dev]) {
  const res = await fetch(`${BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(person),
  });
  if (res.status !== 201) throw new Error(`Could not register ${person.email}: ${res.status}`);
}

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('dialog', (dialog) => dialog.accept()); // the "are you sure?" confirms

/** True once the locator is visible, false if it isn't within 5 seconds. */
const visible = (locator) =>
  locator
    .first()
    .waitFor({ state: 'visible', timeout: 5000 })
    .then(() => true, () => false);

const balancesCard = () => page.locator('section', { has: page.getByRole('heading', { name: 'Balances' }) });
const balancesText = async () => (await balancesCard().innerText()).replace(/\s+/g, ' ');

/** Waits until the Balances card's text (whitespace collapsed) matches `pattern`. */
async function waitForBalances(pattern) {
  for (let i = 0; i < 50; i += 1) {
    if (pattern.test(await balancesText())) return;
    await page.waitForTimeout(100);
  }
}

async function addExpense(fill) {
  await page.getByRole('link', { name: 'Add expense' }).click();
  await page.getByLabel('What was it for?').waitFor();
  await fill();
  await page.getByRole('button', { name: /Add expense|Save changes/ }).click();
  await page.getByRole('heading', { name: 'Expenses' }).waitFor();
}

try {
  // 1. Sign up and land on an empty dashboard.
  await page.goto(`${BASE}/register`);
  await page.getByLabel('Name').fill(asha.name);
  await page.getByLabel('Email').fill(asha.email);
  await page.getByLabel('Password').fill(asha.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByRole('heading', { name: 'Start your first group' }).waitFor();
  check('a new user sees the "start your first group" dashboard', true);

  // 2. Create a group: an unknown email is rejected by name, then it works.
  await page.getByRole('link', { name: 'Create a group' }).click();
  await page.getByLabel('Group name').fill('E2E Flat');
  await page.getByLabel(/Add people by email/).fill(`${ben.email}, nobody.${run}@e2e.hisaab.test`);
  await page.getByRole('button', { name: 'Create group' }).click();
  check(
    'an email without an account is named under the field',
    await visible(page.getByText(`No account uses nobody.${run}@e2e.hisaab.test`, { exact: false })),
  );
  await page.getByLabel(/Add people by email/).fill(`${ben.email}\n${chen.email}`);
  await page.getByRole('button', { name: 'Create group' }).click();
  await page.getByRole('heading', { name: 'E2E Flat' }).waitFor();
  check('the group is created with three members', await visible(page.getByText('Members (3)')));
  const groupUrl = page.url();

  // 3. Two equal expenses: Asha pays ₹900 for all three; Ben pays ₹300 for all three.
  await addExpense(async () => {
    await page.getByLabel('What was it for?').fill('Groceries');
    await page.getByLabel('Amount (₹)').fill('900');
  });
  await addExpense(async () => {
    await page.getByLabel('What was it for?').fill('Snacks');
    await page.getByLabel('Amount (₹)').fill('300');
    await page.getByLabel('Paid by').selectOption({ label: ben.name });
  });
  await waitForBalances(/Chen Test owes ₹400\.00/);
  let text = await balancesText();
  check(
    'balances: Asha +₹500, Ben −₹100, Chen −₹400',
    /you get back ₹500\.00/.test(text) && /Ben Test owes ₹100\.00/.test(text) && /Chen Test owes ₹400\.00/.test(text),
    text.slice(0, 160),
  );
  check(
    'settle-up suggests Chen pays ₹400 and Ben pays ₹100',
    /Chen pays You ₹400\.00/.test(text) && /Ben pays You ₹100\.00/.test(text),
  );

  // 4. A percentage split that doesn't add to 100 is caught before sending.
  await page.getByRole('link', { name: 'Add expense' }).click();
  await page.getByLabel('What was it for?').fill('Dinner');
  await page.getByLabel('Amount (₹)').fill('1000');
  await page.getByText('Percentages').click();
  await page.getByLabel(`${asha.name} (you)`).fill('50');
  await page.getByLabel(ben.name).fill('40');
  await page.getByRole('button', { name: 'Add expense' }).click();
  check(
    'a percentage split adding to 90% is rejected on the form',
    await visible(page.getByText('The percents add up to 90%, not 100%')),
  );
  await page.getByRole('button', { name: 'Cancel' }).click();

  // 5. Record Chen's suggested payment from the prefilled form.
  await balancesCard().getByRole('link', { name: /Record Chen Test paying/ }).click();
  check('the payment form is prefilled', (await page.getByLabel('Amount (₹)').inputValue()) === '400.00');
  await page.getByLabel('Note (optional)').fill('UPI');
  await page.getByRole('button', { name: 'Record payment' }).click();
  await page.getByRole('heading', { name: 'Payments' }).waitFor();
  await waitForBalances(/Chen Test settled up/);
  text = await balancesText();
  check('after the payment Chen is settled up', /Chen Test settled up/.test(text), text.slice(0, 160));

  // 6. Edit Ben's expense from ₹300 to ₹600 (₹200 each). Worked out:
  //    before: Asha +100, Ben -100, Chen 0 (Chen has paid back ₹400)
  //    Snacks moves Asha -100, Ben +200, Chen -100
  //    after:  Asha 0, Ben +100, Chen -100
  await page.getByRole('link', { name: 'Edit Snacks' }).click();
  await page.getByLabel('Amount (₹)').fill('600');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('heading', { name: 'Expenses' }).waitFor();
  await waitForBalances(/Ben Test gets back/);
  text = await balancesText();
  check(
    'editing an expense recalculates the balances',
    /You settled up/.test(text) && /Ben Test gets back ₹100\.00/.test(text) && /Chen Test owes ₹100\.00/.test(text),
    text.slice(0, 160),
  );

  // 7. Delete an expense.
  await page.getByRole('button', { name: 'Delete Snacks' }).click();
  await page.waitForFunction(() => !document.body.innerText.includes('Snacks'));
  check('deleting an expense removes it', (await page.getByText('Snacks').count()) === 0);

  // 8. Someone outside the group can't open it.
  const devContext = await browser.newContext();
  const devPage = await devContext.newPage();
  await devPage.goto(`${BASE}/login`);
  await devPage.getByLabel('Email').fill(dev.email);
  await devPage.getByLabel('Password').fill(dev.password);
  await devPage.getByRole('button', { name: 'Log in' }).click();
  await devPage.waitForURL(`${BASE}/`);
  await devPage.goto(groupUrl);
  check('a non-member gets "Group not found"', await visible(devPage.getByRole('alert').getByText('Group not found')));
  await devContext.close();

  // 9. The dashboard adds it up.
  await page.goto(`${BASE}/`);
  await page.getByRole('heading', { name: 'Your groups' }).waitFor();
  check('the dashboard lists the group', await visible(page.getByRole('link', { name: /E2E Flat/ })));

  // 10. Narrow phone width: no sideways scrolling on the main screens.
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ['/', new URL(groupUrl).pathname, `${new URL(groupUrl).pathname}/expenses/new`]) {
    await page.goto(`${BASE}${path}`);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`${path} fits a 360px screen`, overflow <= 0, `overflow ${overflow}px`);
  }

  check('no uncaught errors in the page', pageErrors.length === 0, pageErrors.join(' | '));
} catch (err) {
  check(`workflow ran to the end`, false, err.message.split('\n')[0]);
  const shot = join(tmpdir(), `hisaab-e2e-failure-${run}.png`);
  await page.screenshot({ path: shot, fullPage: true }).catch(() => {});
  console.log(`Screenshot of the page when it failed: ${shot}`);
} finally {
  await browser.close();
}

const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
