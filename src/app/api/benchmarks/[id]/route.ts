import { NextRequest, NextResponse } from "next/server"

import { getUserFromRequest } from "@/lib/auth"
import { db } from "@/lib/db"
import {
  BenchmarkNotFoundError,
  deleteBenchmarkDefinition,
} from "@/services/portfolio/benchmark-definition-commands"

type RouteContext = { params: Promise<{ id: string }> }

function errorResponse(status: number, code: string, message: string) {
  return NextResponse.json({
    error: { code, message, retryable: false },
  }, { status })
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const user = await getUserFromRequest(request)
  if (!user) {
    return errorResponse(401, "UNAUTHORIZED", "Oturum açmanız gerekiyor.")
  }
  const { id } = await context.params
  try {
    await deleteBenchmarkDefinition({ client: db, userId: user.userId, id })
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    if (error instanceof BenchmarkNotFoundError) {
      return errorResponse(404, "BENCHMARK_NOT_FOUND", error.message)
    }
    console.error("[benchmarks/:id] DELETE error:", error)
    return errorResponse(500, "BENCHMARK_DELETE_FAILED", "Benchmark silinemedi.")
  }
}
