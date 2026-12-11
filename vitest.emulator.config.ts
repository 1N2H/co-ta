import { defineConfig } from 'vitest/config';

// Integration tests against the Firebase emulators:
//   npx firebase-tools emulators:exec --project demo-cota "npx vitest run -c vitest.emulator.config.ts"
export default defineConfig({
  test: { include: ['scripts/*.itest.ts'], testTimeout: 60_000, hookTimeout: 60_000 },
});
