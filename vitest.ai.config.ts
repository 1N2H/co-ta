import { defineConfig } from 'vitest/config';

// Slow AI strength match between levels: npm run test:ai
export default defineConfig({ test: { include: ['scripts/*.slowtest.ts'], testTimeout: 900_000 } });
