import { defineConfig } from "vitest/config"

const deterministicTestOptions = {
  sequence: {
    concurrent: false,
    shuffle: false,
  },
  restoreMocks: true,
  clearMocks: true,
  unstubEnvs: true,
  unstubGlobals: true,
} as const

export default defineConfig({
  resolve: {
    alias: {
      "@": new URL("./src", import.meta.url).pathname,
    },
  },
  test: {
    projects: [
      {
        test: {
          ...deterministicTestOptions,
          name: "node",
          environment: "node",
          include: [
            "tests/unit/**/*.test.ts",
            "tests/contract/**/*.test.ts",
            "tests/integration/**/*.test.ts",
            "tests/performance/**/*.test.ts",
          ],
        },
      },
      {
        test: {
          ...deterministicTestOptions,
          name: "jsdom",
          environment: "jsdom",
          include: ["tests/components/**/*.test.ts", "tests/components/**/*.test.tsx"],
        },
      },
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      reportsDirectory: "coverage",
    },
  },
})
