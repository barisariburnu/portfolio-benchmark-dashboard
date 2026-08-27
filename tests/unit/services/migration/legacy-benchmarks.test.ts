import { describe, expect, it } from "vitest"

import { projectLegacyBenchmarks } from "@/services/migration/legacy-benchmarks"

const UPDATED_AT = "2026-08-26T10:00:00.000Z"

function setting(userId: string, key: string, value: string, id = `${userId}:${key}`) {
  return { id, userId, key, value, updatedAtIso: UPDATED_AT }
}

describe("legacy benchmark projection", () => {
  it("preserves ordered symbols while trimming, uppercasing, removing blanks and later duplicates", () => {
    const definitions = projectLegacyBenchmarks([
      setting("user-1", "benchmark_symbols", " vti, QQQ, ,vti,GC=F, qqq "),
      setting("user-1", "benchmark_symbol", "SPY"),
    ])

    expect(definitions).toEqual([
      {
        id: "legacy-benchmark:user-1:VTI",
        userId: "user-1",
        symbol: "VTI",
        displayName: "VTI",
        sortOrder: 0,
        methodologyVersion: "pure-adjusted-close",
        createdAtIso: UPDATED_AT,
        updatedAtIso: UPDATED_AT,
      },
      expect.objectContaining({ symbol: "QQQ", displayName: "QQQ", sortOrder: 1 }),
      expect.objectContaining({ symbol: "GC=F", displayName: "GC=F", sortOrder: 2 }),
    ])
  })

  it("uses symbol-specific saved names and falls back to the normalized symbol", () => {
    const definitions = projectLegacyBenchmarks([
      setting("user-1", "benchmark_symbols", "vti,qqq,gc=f"),
      setting("user-1", "benchmark_name_VTI", " Total US Market "),
      setting("user-1", "benchmark_name_qqq", "Nasdaq 100"),
      setting("user-1", "benchmark_name_GC=F", "   "),
    ])

    expect(definitions.map(({ symbol, displayName }) => ({ symbol, displayName }))).toEqual([
      { symbol: "VTI", displayName: "Total US Market" },
      { symbol: "QQQ", displayName: "Nasdaq 100" },
      { symbol: "GC=F", displayName: "GC=F" },
    ])
  })

  it("restores the single-symbol fallback and its generic saved name", () => {
    const definitions = projectLegacyBenchmarks([
      setting("user-1", "benchmark_symbols", " , "),
      setting("user-1", "benchmark_symbol", " spy "),
      setting("user-1", "benchmark_name", "S&P 500"),
    ])

    expect(definitions).toEqual([
      expect.objectContaining({
        id: "legacy-benchmark:user-1:SPY",
        symbol: "SPY",
        displayName: "S&P 500",
        sortOrder: 0,
      }),
    ])
  })

  it("supports the original benchmarks key when the newer ordered key is absent", () => {
    const definitions = projectLegacyBenchmarks([
      setting("user-1", "benchmarks", "schd, JEPI"),
    ])

    expect(definitions.map(({ symbol }) => symbol)).toEqual(["SCHD", "JEPI"])
  })

  it("keeps users isolated and emits no definition for blank or unrelated settings", () => {
    const definitions = projectLegacyBenchmarks([
      setting("user-2", "benchmark_symbols", "QQQ,VTI"),
      setting("user-1", "benchmark_symbol", "SPY"),
      setting("user-3", "benchmark_symbols", "  "),
      setting("user-3", "currency", "USD"),
    ])

    expect(definitions.map(({ userId, symbol, sortOrder }) => ({ userId, symbol, sortOrder })))
      .toEqual([
        { userId: "user-1", symbol: "SPY", sortOrder: 0 },
        { userId: "user-2", symbol: "QQQ", sortOrder: 0 },
        { userId: "user-2", symbol: "VTI", sortOrder: 1 },
      ])
  })

  it("rejects ownerless settings and duplicate keys rather than projecting ambiguously", () => {
    expect(() => projectLegacyBenchmarks([{
      id: "orphan", userId: "", key: "benchmark_symbol", value: "SPY", updatedAtIso: UPDATED_AT,
    }])).toThrow(/owner/i)

    expect(() => projectLegacyBenchmarks([
      setting("user-1", "benchmark_symbol", "SPY", "setting-1"),
      setting("user-1", "benchmark_symbol", "VTI", "setting-2"),
    ])).toThrow(/duplicate/i)
  })
})
