import { defineConfig } from 'vitest/config'

// Changes the machine it runs on: only for a throwaway Ubuntu. See .github/workflows/ci.yml.
export default defineConfig({
  test: { include: ['tests/linux/**/*.test.ts'], environment: 'node', testTimeout: 60_000 }
})
