import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Test files share one MongoDB test database, so run them one at a time.
    fileParallelism: false,
    // Tests must not need a .env file.
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'test-jwt-secret-that-is-at-least-32-chars',
    },
  },
});
