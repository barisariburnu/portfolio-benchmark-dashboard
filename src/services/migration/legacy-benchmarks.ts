export interface LegacyBenchmarkSetting {
  id: string
  userId: string
  key: string
  value: string
  updatedAtIso: string
}

export interface ProjectedLegacyBenchmark {
  id: string
  userId: string
  symbol: string
  displayName: string
  sortOrder: number
  methodologyVersion: "pure-adjusted-close"
  createdAtIso: string
  updatedAtIso: string
}

function canonicalKey(value: string): string {
  const key = value.trim()
  const lower = key.toLocaleLowerCase("en-US")
  if (lower.startsWith("benchmark_name_") && lower !== "benchmark_name") {
    const symbol = key.slice("benchmark_name_".length).trim().toLocaleUpperCase("en-US")
    return `benchmark_name_${symbol}`
  }
  return lower
}

function symbols(value: string): string[] {
  const distinct = new Set<string>()
  for (const item of value.split(",")) {
    const symbol = item.trim().toLocaleUpperCase("en-US")
    if (symbol) distinct.add(symbol)
  }
  return [...distinct]
}

function normalizedInstant(value: string, settingId: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    throw new TypeError(`Legacy setting ${settingId} has an invalid timestamp`)
  }
  return date.toISOString()
}

export function projectLegacyBenchmarks(
  settings: readonly LegacyBenchmarkSetting[],
): ProjectedLegacyBenchmark[] {
  const byUser = new Map<string, Map<string, LegacyBenchmarkSetting>>()

  for (const setting of settings) {
    const userId = setting.userId.trim()
    if (!userId) throw new TypeError(`Legacy setting ${setting.id} has no owner`)
    const key = canonicalKey(setting.key)
    if (!key) throw new TypeError(`Legacy setting ${setting.id} has an empty key`)
    normalizedInstant(setting.updatedAtIso, setting.id)

    const userSettings = byUser.get(userId) ?? new Map<string, LegacyBenchmarkSetting>()
    if (userSettings.has(key)) {
      throw new TypeError(`Duplicate legacy setting key for owner ${userId}: ${key}`)
    }
    userSettings.set(key, { ...setting, userId, key })
    byUser.set(userId, userSettings)
  }

  const definitions: ProjectedLegacyBenchmark[] = []
  for (const userId of [...byUser.keys()].sort()) {
    const userSettings = byUser.get(userId)!
    const ordered = userSettings.get("benchmark_symbols")
    const originalOrdered = userSettings.get("benchmarks")
    const single = userSettings.get("benchmark_symbol")
    const orderedSymbols = ordered ? symbols(ordered.value) : []
    const originalSymbols = originalOrdered ? symbols(originalOrdered.value) : []
    const singleSymbols = single ? symbols(single.value).slice(0, 1) : []
    const projectedSymbols = orderedSymbols.length > 0
      ? orderedSymbols
      : originalSymbols.length > 0
        ? originalSymbols
        : singleSymbols
    const sourceSetting = orderedSymbols.length > 0
      ? ordered!
      : originalSymbols.length > 0
        ? originalOrdered!
        : single
    if (!sourceSetting || projectedSymbols.length === 0) continue

    const timestamp = normalizedInstant(sourceSetting.updatedAtIso, sourceSetting.id)
    projectedSymbols.forEach((symbol, sortOrder) => {
      const savedName = userSettings.get(`benchmark_name_${symbol}`)?.value.trim()
      const genericName = projectedSymbols.length === 1
        ? userSettings.get("benchmark_name")?.value.trim()
        : undefined
      definitions.push({
        id: `legacy-benchmark:${userId}:${symbol}`,
        userId,
        symbol,
        displayName: savedName || genericName || symbol,
        sortOrder,
        methodologyVersion: "pure-adjusted-close",
        createdAtIso: timestamp,
        updatedAtIso: timestamp,
      })
    })
  }

  return definitions
}
