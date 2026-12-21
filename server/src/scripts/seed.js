// Resets the development database with demo data. Run with `npm run seed`.
// Must be the first import: env.js reads process.env when it is evaluated.
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import env from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import User from '../models/User.js';
import Group from '../models/Group.js';
import Expense from '../models/Expense.js';
import Settlement from '../models/Settlement.js';

const DEMO_PASSWORD = 'Password123!';
const BCRYPT_COST = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

const daysAgo = (n) => new Date(Date.now() - n * DAY_MS);

// Split helpers. Integer paise only: any remainder goes 1 paisa at a time to
// the first users, so 1000 among 3 becomes 334, 333, 333.

function distributeRemainder(amountPaise, splits) {
  let remainder = amountPaise - splits.reduce((sum, s) => sum + s.sharePaise, 0);
  for (let i = 0; remainder > 0; i = (i + 1) % splits.length, remainder -= 1) {
    splits[i].sharePaise += 1;
  }
  return splits;
}

function equalSplit(amountPaise, users) {
  const base = Math.floor(amountPaise / users.length);
  return distributeRemainder(
    amountPaise,
    users.map((u) => ({ user: u._id, sharePaise: base })),
  );
}

// entries: [[user, wholePercent], ...], percentages adding up to 100.
function percentageSplit(amountPaise, entries) {
  const total = entries.reduce((sum, [, pct]) => sum + pct, 0);
  if (total !== 100) throw new Error(`percentages add up to ${total}, not 100`);
  return distributeRemainder(
    amountPaise,
    entries.map(([u, pct]) => ({ user: u._id, sharePaise: Math.floor((amountPaise * pct) / 100) })),
  );
}

// entries: [[user, sharePaise], ...]
function exactSplit(entries) {
  return entries.map(([u, sharePaise]) => ({ user: u._id, sharePaise }));
}

async function seed() {
  for (const Model of [Settlement, Expense, Group, User]) {
    await Model.deleteMany({});
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, BCRYPT_COST);
  const [aarav, priya, rohan, neha] = await User.create(
    [
      { name: 'Aarav Shah', email: 'aarav@hisaab.test' },
      { name: 'Priya Nair', email: 'priya@hisaab.test' },
      { name: 'Rohan Mehta', email: 'rohan@hisaab.test' },
      { name: 'Neha Iyer', email: 'neha@hisaab.test' },
    ].map((u) => ({ ...u, passwordHash })),
  );
  const users = [aarav, priya, rohan, neha];

  const flatMembers = [aarav, priya, rohan, neha];
  const tripMembers = [aarav, priya, rohan];

  const [flat, trip] = await Group.create([
    {
      name: 'Flat 402',
      description: 'Rent, bills and groceries for the flat',
      createdBy: aarav._id,
      members: flatMembers.map((u) => u._id),
    },
    {
      name: 'Goa Trip',
      description: 'Four days in Goa',
      createdBy: priya._id,
      members: tripMembers.map((u) => u._id),
    },
  ]);

  const expense = (group, paidBy, daysBack, fields) => ({
    group: group._id,
    paidBy: paidBy._id,
    createdBy: paidBy._id,
    date: daysAgo(daysBack),
    ...fields,
  });

  await Expense.create([
    // Flat 402
    expense(flat, aarav, 55, {
      description: 'Rent for November',
      amountPaise: 4_800_000,
      category: 'rent',
      splitType: 'equal',
      splits: equalSplit(4_800_000, flatMembers),
    }),
    expense(flat, priya, 40, {
      description: 'Electricity bill',
      amountPaise: 285_050,
      category: 'utilities',
      splitType: 'equal',
      splits: equalSplit(285_050, flatMembers),
    }),
    expense(flat, rohan, 33, {
      description: 'Monthly groceries',
      amountPaise: 342_075,
      category: 'groceries',
      splitType: 'exact',
      splits: exactSplit([
        [aarav, 100_000],
        [priya, 90_000],
        [rohan, 82_075],
        [neha, 70_000],
      ]),
    }),
    expense(flat, neha, 25, {
      description: 'Wi-Fi',
      amountPaise: 99_900,
      category: 'utilities',
      splitType: 'equal',
      splits: equalSplit(99_900, flatMembers),
    }),
    expense(flat, aarav, 12, {
      description: 'Pizza night',
      amountPaise: 186_000,
      category: 'food',
      splitType: 'percentage',
      splits: percentageSplit(186_000, [
        [aarav, 40],
        [priya, 20],
        [rohan, 20],
        [neha, 20],
      ]),
    }),
    expense(flat, priya, 7, {
      description: 'Cleaning supplies',
      amountPaise: 45_630,
      category: 'other',
      splitType: 'exact',
      splits: exactSplit([
        [aarav, 15_000],
        [priya, 15_000],
        [rohan, 15_630],
      ]),
    }),
    expense(flat, rohan, 3, {
      description: 'Streaming subscription',
      amountPaise: 64_900,
      category: 'entertainment',
      splitType: 'equal',
      splits: equalSplit(64_900, flatMembers),
    }),
    // Goa Trip
    expense(trip, priya, 58, {
      description: 'Flights to Goa',
      amountPaise: 1_845_000,
      category: 'travel',
      splitType: 'exact',
      splits: exactSplit([
        [aarav, 650_000],
        [priya, 600_000],
        [rohan, 595_000],
      ]),
    }),
    expense(trip, aarav, 50, {
      description: 'Beach villa, 3 nights',
      amountPaise: 2_400_000,
      category: 'travel',
      splitType: 'percentage',
      splits: percentageSplit(2_400_000, [
        [aarav, 50],
        [priya, 25],
        [rohan, 25],
      ]),
    }),
    expense(trip, rohan, 49, {
      description: 'Seafood dinner',
      amountPaise: 432_050,
      category: 'food',
      splitType: 'equal',
      splits: equalSplit(432_050, tripMembers),
    }),
    expense(trip, aarav, 48, {
      description: 'Scooter rental',
      amountPaise: 210_000,
      category: 'travel',
      splitType: 'equal',
      splits: equalSplit(210_000, tripMembers),
    }),
    expense(trip, priya, 47, {
      description: 'Water sports',
      amountPaise: 375_000,
      category: 'entertainment',
      splitType: 'percentage',
      splits: percentageSplit(375_000, [
        [aarav, 40],
        [priya, 30],
        [rohan, 30],
      ]),
    }),
  ]);

  await Settlement.create([
    {
      group: flat._id,
      from: neha._id,
      to: aarav._id,
      amountPaise: 300_000,
      note: 'Part of my rent share',
      date: daysAgo(2),
      createdBy: neha._id,
    },
    {
      group: trip._id,
      from: rohan._id,
      to: priya._id,
      amountPaise: 500_000,
      note: 'Flights',
      date: daysAgo(20),
      createdBy: rohan._id,
    },
  ]);

  const [userCount, groupCount, expenseCount, settlementCount] = await Promise.all(
    [User, Group, Expense, Settlement].map((Model) => Model.countDocuments()),
  );
  console.log('Seeded the database:');
  console.log(`  users:       ${userCount}`);
  console.log(`  groups:      ${groupCount}`);
  console.log(`  expenses:    ${expenseCount}`);
  console.log(`  settlements: ${settlementCount}`);
  console.log(`Demo logins (password "${DEMO_PASSWORD}"):`);
  for (const u of users) console.log(`  ${u.email}`);
}

async function main() {
  if (env.NODE_ENV === 'production') {
    console.error('Refusing to seed: NODE_ENV is production.');
    process.exitCode = 1;
    return;
  }

  try {
    await connectDB();
    await seed();
  } catch (err) {
    console.error('Seeding failed:', err);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

main();
