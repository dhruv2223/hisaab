// Records a narrated walkthrough of Hisaab as a video, using the seeded demo data.
//
//   npm run seed && npm run dev      # then, in another terminal:
//   npm run demo-video               # writes docs/demo/hisaab-demo.mp4 (or .webm without ffmpeg)
//
// Voice-over (optional): set PIPER to a Piper text-to-speech executable and
// PIPER_VOICE to a voice model (.onnx), e.g. en_US-lessac-medium. Piper runs
// locally (https://github.com/OHF-Voice/piper1-gpl). Without them the video is silent.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const OUT = new URL('../docs/demo/', import.meta.url).pathname;
const executablePath = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium'].find(
  (p) => p && existsSync(p),
);
const SIZE = { width: 1280, height: 800 };
mkdirSync(OUT, { recursive: true });

// What the narrator says while each caption is on screen. Names are respelled
// (and "Hisaab" written as phonemes, hi-SAAB) so the English voice says them right.
const HISAAB = '[[ hɪsˈɑːb ]]';
const NARRATION = {
  'Hisaab: split shared expenses with flatmates and friends, then settle up': `This is ${HISAAB}, an app for splitting shared expenses with flatmates and friends, and settling up.`,
  'Logging in as Priya, one of the demo users': "Let's log in as Preeya, one of the demo users.",
  'The dashboard: what Priya is owed and owes across all her groups': 'The dashboard shows what Preeya is owed, and what she owes, across all of her groups.',
  'Her balance in each group, in words as well as colour': 'Here is her balance in each group. She gets money back from the Goa trip, and owes money in flat four oh two.',
  'Her own share of spending per month. Hover a month for the breakdown': 'This chart shows her own share of spending each month. Hovering over a month breaks it down by category.',
  'Recent expenses across groups, and spending by category': 'Below are her recent expenses, and her spending by category.',
  'Opening the Flat 402 group': "Let's open the flat four oh two group.",
  "Every expense, who paid, how it was split, and Priya's share": "Every expense is listed with who paid, how it was split, and Preeya's share.",
  'Balances, and the fewest payments that settle everyone up': `On the right are everyone's balances, and the payments ${HISAAB} suggests to settle the group.`,
  'Expenses can be filtered by category': 'Expenses can also be filtered by category.',
  'Adding an expense, split by percentage': "Now let's add a weekend dinner, split by percentage.",
  'The percents only add up to 90%, so the form stops it before saving': 'The percentages only add up to ninety percent, so the form stops it before anything is saved.',
  "Fixing Neha's share to 20%": "Let's fix Nayha's share to twenty percent, and save.",
  'Saved: the expense is listed and every balance has updated': 'The expense is saved, and every balance has updated.',
  'An equal split, leaving Neha out': 'Next, movie tickets, split equally, leaving Nayha out.',
  'The preview shows the split before saving: the odd paisa goes to the first person': 'The preview shows each share before saving. The odd paisa goes to the first person.',
  'Priya pays Aarav back. "Record" opens a prefilled payment': 'Preeya pays Aarav back. The record button opens a payment that is already filled in.',
  'Priya is now settled up in Flat 402': 'And now Preeya is settled up in flat four oh two.',
  'The dashboard reflects every change': 'Back on the dashboard, every total reflects the change.',
  'Creating a new group and adding people by email': "Finally, let's create a new group, and add people by email.",
  'Anyone without an account is named, so nothing is created by mistake': "Sam doesn't have an account yet, so the form names that email, and nothing is created by mistake.",
  'The group is ready for its first expense': 'With that fixed, the group is created, and ready for its first expense.',
  'Hisaab: built with the MERN stack (MongoDB, Express, React, Node.js)': `That's ${HISAAB}, built on the MERN stack: Mongo D B, Express, React, and Node.`,
};

// Speak every line up front, so recording never stalls waiting for speech.
const speech = new Map(); // caption -> { file, ms }
const narrate = Boolean(process.env.PIPER && process.env.PIPER_VOICE);
const audioDir = narrate ? mkdtempSync(join(tmpdir(), 'hisaab-voice-')) : null;
if (narrate) {
  for (const [i, [captionText, spoken]] of Object.entries(NARRATION).entries()) {
    const file = join(audioDir, `line-${i}.wav`);
    execFileSync(process.env.PIPER, ['-m', process.env.PIPER_VOICE, '-f', file], { input: `${spoken}\n` });
    const seconds = Number(
      execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]),
    );
    speech.set(captionText, { file, ms: Math.round(seconds * 1000) });
  }
  console.log(`Narration: ${speech.size} lines generated`);
}

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({ viewport: SIZE, recordVideo: { dir: OUT, size: SIZE } });

// A visible cursor and a caption bar, re-created on every page load.
await context.addInitScript(() => {
  const install = () => {
    if (document.getElementById('demo-cursor')) return;
    const cursor = document.createElement('div');
    cursor.id = 'demo-cursor';
    Object.assign(cursor.style, {
      position: 'fixed',
      width: '20px',
      height: '20px',
      borderRadius: '50%',
      background: 'rgba(4, 120, 87, 0.3)',
      border: '2px solid #047857',
      pointerEvents: 'none',
      zIndex: '2147483647',
      transform: 'translate(-50%, -50%)',
      transition: 'transform 0.1s',
      left: sessionStorage.getItem('demo-x') ?? '640px',
      top: sessionStorage.getItem('demo-y') ?? '400px',
    });
    document.body.appendChild(cursor);
    document.addEventListener(
      'mousemove',
      (e) => {
        cursor.style.left = `${e.clientX}px`;
        cursor.style.top = `${e.clientY}px`;
        sessionStorage.setItem('demo-x', cursor.style.left);
        sessionStorage.setItem('demo-y', cursor.style.top);
      },
      true,
    );
    document.addEventListener('mousedown', () => (cursor.style.transform = 'translate(-50%, -50%) scale(0.6)'), true);
    document.addEventListener('mouseup', () => (cursor.style.transform = 'translate(-50%, -50%)'), true);

    const caption = document.createElement('div');
    caption.id = 'demo-caption';
    Object.assign(caption.style, {
      position: 'fixed',
      left: '50%',
      bottom: '28px',
      transform: 'translateX(-50%)',
      maxWidth: '80%',
      padding: '10px 18px',
      borderRadius: '10px',
      background: 'rgba(15, 23, 42, 0.88)',
      color: '#fff',
      font: '500 17px/1.4 system-ui, sans-serif',
      textAlign: 'center',
      pointerEvents: 'none',
      zIndex: '2147483646',
      display: 'none',
    });
    document.body.appendChild(caption);
    const saved = sessionStorage.getItem('demo-caption');
    if (saved) {
      caption.textContent = saved;
      caption.style.display = 'block';
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
});

const page = await context.newPage();
const videoStart = Date.now(); // the recording starts with the page
const pause = (ms) => page.waitForTimeout(ms);

const cues = []; // { file, atMs }: when each spoken line starts in the video
let speakingUntil = 0;

async function caption(text, hold = 0) {
  // Let the previous line finish before the next caption (and line) starts.
  const wait = speakingUntil - Date.now();
  if (wait > 0) await pause(wait + 300);
  await page.evaluate((t) => {
    sessionStorage.setItem('demo-caption', t);
    const el = document.getElementById('demo-caption');
    if (el) {
      el.textContent = t;
      el.style.display = t ? 'block' : 'none';
    }
  }, text);
  const line = speech.get(text);
  if (line) {
    cues.push({ file: line.file, atMs: Date.now() - videoStart });
    speakingUntil = Date.now() + line.ms;
  }
  if (hold) await pause(hold);
}

/** Glides the mouse to the middle of `locator`. */
async function moveTo(locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 25 });
  await pause(150);
}

async function click(locator) {
  await moveTo(locator);
  await locator.click();
}

async function type(locator, text) {
  await click(locator);
  await locator.fill('');
  await locator.pressSequentially(text, { delay: 55 });
}

/** A group's row in the dashboard's "Your groups" card. */
const groupLink = (name) =>
  page
    .locator('section', { has: page.getByRole('heading', { name: 'Your groups' }) })
    .getByRole('link', { name: new RegExp(name) });

async function scrollBy(dy) {
  await page.evaluate((y) => window.scrollBy({ top: y, behavior: 'smooth' }), dy);
  await pause(900);
}

// 1. Log in
await page.goto(`${BASE}/login`);
await page.getByRole('button', { name: 'Log in' }).waitFor();
await caption('Hisaab: split shared expenses with flatmates and friends, then settle up', 2500);
await caption('Logging in as Priya, one of the demo users');
await type(page.getByLabel('Email'), 'priya@hisaab.test');
await type(page.getByLabel('Password'), 'Password123!');
await click(page.getByRole('button', { name: 'Log in' }));
await page.getByRole('heading', { name: 'Your groups' }).waitFor();
await page.waitForLoadState('networkidle');

// 2. Dashboard
await caption('The dashboard: what Priya is owed and owes across all her groups', 3000);
await moveTo(page.getByText('Overall, you owe'));
await caption('Her balance in each group, in words as well as colour', 1500);
await moveTo(groupLink('Goa Trip'));
await pause(1200);
await moveTo(groupLink('Flat 402'));
await pause(1200);
await caption('Her own share of spending per month. Hover a month for the breakdown');
const bars = page.locator('svg rect[tabindex="0"]');
for (const i of [1, 3, 4]) {
  await moveTo(bars.nth(i));
  await pause(1300);
}
await page.mouse.move(640, 700, { steps: 15 });
await caption('Recent expenses across groups, and spending by category');
await scrollBy(560);
await pause(2200);
await scrollBy(-1000);

// 3. A group
await caption('Opening the Flat 402 group');
await click(groupLink('Flat 402'));
await page.getByRole('heading', { name: 'Balances' }).waitFor();
await page.waitForLoadState('networkidle');
await caption('Every expense, who paid, how it was split, and Priya\'s share', 2500);
await moveTo(page.getByRole('heading', { name: 'Balances' }));
await caption('Balances, and the fewest payments that settle everyone up', 3000);
await caption('Expenses can be filtered by category');
await moveTo(page.getByLabel('Filter by category'));
await page.getByLabel('Filter by category').selectOption('rent');
await pause(1800);
await page.getByLabel('Filter by category').selectOption('');
await pause(800);

// 4. Add a percentage expense, with a mistake caught first
await caption('Adding an expense, split by percentage');
await click(page.getByRole('link', { name: 'Add expense' }));
await page.getByLabel('What was it for?').waitFor();
await type(page.getByLabel('What was it for?'), 'Weekend dinner');
await type(page.getByLabel('Amount (₹)'), '2,450');
await moveTo(page.getByLabel('Category'));
await page.getByLabel('Category').selectOption('food');
await click(page.getByText('Percentages'));
await type(page.getByLabel('Aarav Shah'), '40');
await type(page.getByLabel('Priya Nair (you)'), '20');
await type(page.getByLabel('Rohan Mehta'), '20');
await type(page.getByLabel('Neha Iyer'), '10');
await click(page.getByRole('button', { name: 'Add expense' }));
await caption('The percents only add up to 90%, so the form stops it before saving', 3000);
await caption('Fixing Neha\'s share to 20%');
await type(page.getByLabel('Neha Iyer'), '20');
await pause(1200);
await click(page.getByRole('button', { name: 'Add expense' }));
await page.getByRole('heading', { name: 'Expenses' }).waitFor();
await page.waitForLoadState('networkidle');
await caption('Saved: the expense is listed and every balance has updated', 3000);

// 5. An equal split, with one person left out
await caption('An equal split, leaving Neha out');
await click(page.getByRole('link', { name: 'Add expense' }));
await type(page.getByLabel('What was it for?'), 'Movie tickets');
await type(page.getByLabel('Amount (₹)'), '1000');
await moveTo(page.getByLabel('Category'));
await page.getByLabel('Category').selectOption('entertainment');
await click(page.getByLabel('Neha Iyer'));
await caption('The preview shows the split before saving: the odd paisa goes to the first person', 3000);
await click(page.getByRole('button', { name: 'Add expense' }));
await page.getByRole('heading', { name: 'Expenses' }).waitFor();
await page.waitForLoadState('networkidle');
await pause(1200);

// 6. Settle up
await caption('Priya pays Aarav back. "Record" opens a prefilled payment');
await click(page.getByRole('link', { name: /Record Priya Nair paying Aarav Shah/ }));
await page.getByRole('heading', { name: 'Record a payment' }).waitFor();
await page.waitForLoadState('networkidle');
await pause(1500);
await type(page.getByLabel('Note (optional)'), 'UPI');
await click(page.getByRole('button', { name: 'Record payment' }));
await page.getByRole('heading', { name: 'Payments' }).waitFor();
await page.waitForLoadState('networkidle');
await moveTo(page.getByRole('heading', { name: 'Balances' }));
await caption('Priya is now settled up in Flat 402', 3200);

// 7. Back to the dashboard
await caption('The dashboard reflects every change');
await click(page.getByRole('link', { name: '← All groups' }));
await page.getByRole('heading', { name: 'Your groups' }).waitFor();
await page.waitForLoadState('networkidle');
await pause(3000);

// 8. A new group
await caption('Creating a new group and adding people by email');
await click(page.getByRole('link', { name: 'New group' }));
await type(page.getByLabel('Group name'), 'Weekend trek');
await type(page.getByLabel(/Add people by email/), 'rohan@hisaab.test, sam@example.com');
await click(page.getByRole('button', { name: 'Create group' }));
await page.getByText(/No account uses sam@example.com/).waitFor();
await caption('Anyone without an account is named, so nothing is created by mistake', 3000);
await type(page.getByLabel(/Add people by email/), 'rohan@hisaab.test, neha@hisaab.test');
await click(page.getByRole('button', { name: 'Create group' }));
await page.getByRole('heading', { name: 'Weekend trek' }).waitFor();
await page.waitForLoadState('networkidle');
await caption('The group is ready for its first expense', 3000);
await caption('Hisaab: built with the MERN stack (MongoDB, Express, React, Node.js)', 3000);

// Let the last line finish, with a moment of quiet at the end.
await pause(Math.max(speakingUntil - Date.now(), 0) + 1200);

// Save the video.
const video = page.video();
await context.close();
await browser.close();
const webm = `${OUT}hisaab-demo.webm`;
rmSync(webm, { force: true });
renameSync(await video.path(), webm);
console.log(`Video: ${webm}`);

try {
  const mp4 = `${OUT}hisaab-demo.mp4`;
  const video = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '26', '-preset', 'slow', '-movflags', '+faststart'];
  if (cues.length) {
    // Each line is delayed to the moment its caption appeared, then all are mixed.
    const inputs = cues.flatMap((c) => ['-i', c.file]);
    const delayed = cues.map((c, i) => `[${i + 1}:a]adelay=${c.atMs}:all=1[a${i}]`);
    const mix = `${cues.map((_, i) => `[a${i}]`).join('')}amix=inputs=${cues.length}:normalize=0:duration=longest,volume=0.8[voice]`;
    const graph = join(audioDir, 'mix.txt');
    writeFileSync(graph, [...delayed, mix].join(';'));
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error', '-i', webm, ...inputs,
      '-filter_complex_script', graph, '-map', '0:v', '-map', '[voice]',
      ...video, '-c:a', 'aac', '-b:a', '96k', mp4,
    ]);
    rmSync(audioDir, { recursive: true, force: true });
  } else {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, ...video, mp4]);
  }
  rmSync(webm); // the MP4 is a fraction of the size and plays everywhere
  console.log(`Video: ${mp4}`);
} catch {
  console.log('ffmpeg not found: only the .webm was written.');
}
