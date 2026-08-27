import { fileURLToPath } from "node:url"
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

const resolveOptions = {
  alias: {
    "@": fileURLToPath(new URL("./src", import.meta.url)).replaceAll("\\", "/"),
  },
}

export default defineConfig({
  resolve: resolveOptions,
  test: {
    projects: [
      {
        resolve: resolveOptions,
        test: {
          ...deterministicTestOptions,
          name: "node",
          environment: "node",
          // PostgreSQL integration files share one disposable database and must not truncate
          // each other's fixtures while the full node project is running.
          fileParallelism: false,
          include: [
            "tests/unit/**/*.test.ts",
            "tests/contract/**/*.test.ts",
            "tests/integration/**/*.test.ts",
            "tests/performance/**/*.test.ts",
          ],
        },
      },
      {
        resolve: resolveOptions,
        test: {
          ...deterministicTestOptions,
          name: "jsdom",
          environment: "jsdom",
          setupFiles: ["./tests/setup-jsdom.ts"],
          include: [
            "tests/components/**/*.test.ts",
            "tests/components/**/*.test.tsx",
            "tests/unit/**/*.test.tsx",
          ],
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
