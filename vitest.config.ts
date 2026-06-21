import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['server/**/*.ts'],
      exclude: ['server/index.ts'],
    },
    testTimeout: 10000,
  },
});
