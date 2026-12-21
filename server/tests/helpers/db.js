import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach } from 'vitest';

const DEFAULT_TEST_URI = 'mongodb://127.0.0.1:27017/hisaab_test';

// The database name is the path segment after the host list, before any query string.
function databaseName(uri) {
  const afterScheme = uri.replace(/^mongodb(\+srv)?:\/\//, '');
  const slash = afterScheme.indexOf('/');
  return slash === -1 ? '' : afterScheme.slice(slash + 1).split('?')[0];
}

export async function connectTestDB() {
  const uri = process.env.MONGODB_URI_TEST ?? DEFAULT_TEST_URI;
  const dbName = databaseName(uri);
  // closeTestDB drops the whole database, so never let it near a real one:
  // "test" must be a whole word of the name (hisaab_test, test-db; not latest).
  if (!/(^|[_-])test([_-]|$)/.test(dbName)) {
    throw new Error(
      `Refusing to run tests against database "${dbName || '(none)'}": "test" must be a word in its name.`,
    );
  }
  if (uri === process.env.MONGODB_URI) {
    throw new Error('Refusing to run tests: the test database URI is the same as MONGODB_URI.');
  }

  // Fail inside Vitest's 10s hook timeout instead of Mongoose's 30s default.
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  // Build indexes (e.g. the unique User.email) before any test relies on them.
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}

export async function clearTestDB() {
  await Promise.all(
    Object.values(mongoose.connection.collections).map((collection) => collection.deleteMany({})),
  );
}

export async function closeTestDB() {
  // If connecting failed, dropDatabase would only wait on the buffer and time out.
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
}

/** Connect before the file's tests, empty every collection before each test, drop and disconnect after. */
export function useTestDB() {
  beforeAll(connectTestDB);
  beforeEach(clearTestDB);
  afterAll(closeTestDB);
}
