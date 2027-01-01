import { defineConfig } from 'vitest/config';

// Periods use the device's timezone, so pin one that has clock changes.
process.env.TZ = 'Europe/London';

// Only pure modules are tested here. The server has its own tests in server/.
export default defineConfig({
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
