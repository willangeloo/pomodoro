import { defineConfig } from 'vitest/config';

export default defineConfig({
  clearScreen: false,
  esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: { target: 'es2022' },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    coverage: { provider: 'v8', include: ['src/core/**'], reporter: ['text', 'html', 'lcov'] },
  },
});
