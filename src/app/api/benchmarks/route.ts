import { NextRequest, NextResponse } from "next/server"

import {
  benchmarkDefinitionSchema,
  benchmarkListSchema,
  createBenchmarkResponseSchema,
  createBenchmarkSchema,
} from "@/lib/api/portfolio-contract"
import { getUserFromRequest } from "@/lib/auth"
import { db } from "@/lib/db"
import { ensureObservations } from "@/services/market-data/ensure-observations"
import {
  marketHistoryProvider,
  observationRefreshStore,
} from "@/services/market-data/runtime"
import {
  BenchmarkConflictError,
  createBenchmarkDefinition,
} from "@/services/portfolio/benchmark-definition-commands"
import {
  BenchmarkProviderError,
  BenchmarkUnavailableError,
  validateBenchmarkMarketData,
} from "@/services/portfolio/benchmark-market-validation"
import { createPrismaPortfolioRepositories } from "@/services/portfolio/prisma-repositories"

function errorResponse(
  status: number,
  code: string,
  message: string,
  retryable = false,
) {
  return NextResponse.json({
    error: { code, message, retryable },
  }, { status })
}

function definitionDto(definition: {
  id: string
  symbol: string
  displayName: string
  sortOrder: number
  methodologyVersion: "pure-adjusted-close"
}) {
  return benchmarkDefinitionSchema.parse({
    id: definition.id,
    symbol: definition.symbol,
    displayName: definition.displayName,
    sortOrder: definition.sortOrder,
    methodologyVersion: definition.methodologyVersion,
  })
}

export async function GET(request: NextRequest) {
  const user = await getUserFromRequest(request)
  if (!user) {
    return errorResponse(401, "UNAUTHORIZED", "Oturum açmanız gerekiyor.")
  }

  const definitions = await createPrismaPortfolioRepositories(db)
    .benchmarks.listForUser(user.userId)
  const payload = benchmarkListSchema.parse({
    benchmarks: definitions.map(definitionDto),
  })
  return NextResponse.json(payload, {
    headers: { "Cache-Control": "private, no-store" },
  })
}

export async function POST(request: NextRequest) {
  const user = await getUserFromRequest(request)
  if (!user) {
    return errorResponse(401, "UNAUTHORIZED", "Oturum açmanız gerekiyor.")
  }

  const parsed = createBenchmarkSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return errorResponse(422, "BENCHMARK_REQUEST_INVALID", "Geçersiz benchmark isteği.")
  }

  const repositories = createPrismaPortfolioRepositories(db)
  const asOf = new Date().toISOString().slice(0, 10)
  try {
    const created = await createBenchmarkDefinition({
      client: db,
      userId: user.userId,
      symbol: parsed.data.symbol,
      validate: (symbol) => validateBenchmarkMarketData({
        userId: user.userId,
        symbol,
        asOf,
        repositories,
        refresh: ({ symbols, fromDate, asOf: validationAsOf }) => ensureObservations({
          provider: marketHistoryProvider,
          store: observationRefreshStore,
          symbols,
          fromDate,
          asOf: validationAsOf,
        }),
      }),
    })
    return NextResponse.json(createBenchmarkResponseSchema.parse({
      benchmark: definitionDto(created),
    }), { status: 201 })
  } catch (error) {
    if (error instanceof BenchmarkConflictError) {
      return errorResponse(409, "BENCHMARK_CONFLICT", error.message)
    }
    if (error instanceof BenchmarkProviderError) {
      return errorResponse(503, "MARKET_PROVIDER_UNAVAILABLE", error.message, true)
    }
    if (error instanceof BenchmarkUnavailableError) {
      return errorResponse(422, "BENCHMARK_UNAVAILABLE", error.message)
    }
    if (error instanceof RangeError) {
      return errorResponse(422, "BENCHMARK_SYMBOL_INVALID", error.message)
    }
    console.error("[benchmarks] POST error:", error)
    return errorResponse(500, "BENCHMARK_CREATE_FAILED", "Benchmark eklenemedi.")
  }
}
