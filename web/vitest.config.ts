import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: [
      // The D1 client is swapped for an in-memory SQLite stand-in in src/test/setup.ts.
      { find: '@', replacement: path.resolve(import.meta.dirname, 'src') },
    ],
  },
  test: {
    environment: 'node',
    // The app's tests, and those of any extension in web/extensions/.
    include: ['src/**/*.test.ts', 'extensions/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
    // Each file gets its own fresh database (see setup.ts), so files may run
    // in parallel but tests within a file share one connection.
    fileParallelism: true,
  },
});
