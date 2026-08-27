import { NextRequest, NextResponse } from "next/server"

import {
  benchmarkDefinitionSchema,
  benchmarkListSchema,
  reorderBenchmarksSchema,
} from "@/lib/api/portfolio-contract"
import { getUserFromRequest } from "@/lib/auth"
import { db } from "@/lib/db"
import {
  BenchmarkOrderConflictError,
  reorderBenchmarkDefinitions,
} from "@/services/portfolio/benchmark-definition-commands"

function errorResponse(status: number, code: string, message: string) {
  return NextResponse.json({
    error: { code, message, retryable: false },
  }, { status })
}

export async function PUT(request: NextRequest) {
  const user = await getUserFromRequest(request)
  if (!user) {
    return errorResponse(401, "UNAUTHORIZED", "Oturum açmanız gerekiyor.")
  }
  const parsed = reorderBenchmarksSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return errorResponse(422, "BENCHMARK_ORDER_INVALID", "Geçersiz benchmark sırası.")
  }
  try {
    const reordered = await reorderBenchmarkDefinitions({
      client: db,
      userId: user.userId,
      orderedIds: parsed.data.orderedIds,
    })
    return NextResponse.json(benchmarkListSchema.parse({
      benchmarks: reordered.map((definition) => benchmarkDefinitionSchema.parse({
        id: definition.id,
        symbol: definition.symbol,
        displayName: definition.displayName,
        sortOrder: definition.sortOrder,
        methodologyVersion: definition.methodologyVersion,
      })),
    }))
  } catch (error) {
    if (error instanceof BenchmarkOrderConflictError) {
      return errorResponse(409, "BENCHMARK_ORDER_CONFLICT", error.message)
    }
    console.error("[benchmarks/order] PUT error:", error)
    return errorResponse(500, "BENCHMARK_ORDER_FAILED", "Benchmark sırası güncellenemedi.")
  }
}
