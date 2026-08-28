import { Prisma, type PrismaClient } from "@prisma/client"

import type { BenchmarkDefinition } from "../../domain/portfolio/types"

export class BenchmarkConflictError extends Error {}
export class BenchmarkNotFoundError extends Error {}
export class BenchmarkOrderConflictError extends Error {}

async function lockBenchmarkOwner(
  transaction: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  await transaction.$queryRaw`
    select pg_advisory_xact_lock(hashtextextended(${userId}, 0))::text as locked
  `
}

export function normalizeBenchmarkSymbol(value: string): string {
  const symbol = value.trim().toUpperCase()
  if (!/^[A-Z0-9.^=-]{1,20}$/.test(symbol)) {
    throw new RangeError("Sembol Yahoo Finance biçiminde olmalıdır.")
  }
  return symbol
}

function benchmarkDefinition(row: {
  id: string
  userId: string
  symbol: string
  displayName: string
  sortOrder: number
  methodologyVersion: string
}): BenchmarkDefinition {
  if (row.methodologyVersion !== "pure-adjusted-close") {
    throw new Error(`Unsupported benchmark methodology: ${row.methodologyVersion}`)
  }
  return {
    id: row.id,
    userId: row.userId,
    symbol: row.symbol.trim().toUpperCase(),
    displayName: row.displayName,
    sortOrder: row.sortOrder,
    methodologyVersion: "pure-adjusted-close",
  }
}

export async function createBenchmarkDefinition(input: {
  client: PrismaClient
  userId: string
  symbol: string
  validate: (symbol: string) => Promise<void>
}): Promise<BenchmarkDefinition> {
  const symbol = normalizeBenchmarkSymbol(input.symbol)
  await input.validate(symbol)

  try {
    const created = await input.client.$transaction(async (transaction) => {
      await lockBenchmarkOwner(transaction, input.userId)
      const aggregate = await transaction.benchmarkDefinition.aggregate({
        where: { userId: input.userId },
        _max: { sortOrder: true },
      })
      return transaction.benchmarkDefinition.create({
        data: {
          userId: input.userId,
          symbol,
          displayName: symbol,
          sortOrder: (aggregate._max.sortOrder ?? -1) + 1,
          methodologyVersion: "pure-adjusted-close",
        },
      })
    })
    return benchmarkDefinition(created)
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new BenchmarkConflictError(`${symbol} zaten benchmark listenizde.`)
    }
    throw error
  }
}

export async function deleteBenchmarkDefinition(input: {
  client: PrismaClient
  userId: string
  id: string
}): Promise<void> {
  await input.client.$transaction(async (transaction) => {
    await lockBenchmarkOwner(transaction, input.userId)
    const existing = await transaction.benchmarkDefinition.findFirst({
      where: { id: input.id, userId: input.userId },
      select: { id: true },
    })
    if (!existing) {
      throw new BenchmarkNotFoundError("Benchmark bulunamadı.")
    }
    await transaction.benchmarkDefinition.delete({ where: { id: existing.id } })
    const remaining = await transaction.benchmarkDefinition.findMany({
      where: { userId: input.userId },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true, sortOrder: true },
    })
    await Promise.all(remaining.map((row, sortOrder) => (
      row.sortOrder === sortOrder
        ? Promise.resolve()
        : transaction.benchmarkDefinition.update({
          where: { id: row.id },
          data: { sortOrder },
        })
    )))
  })
}

export async function reorderBenchmarkDefinitions(input: {
  client: PrismaClient
  userId: string
  orderedIds: readonly string[]
}): Promise<readonly BenchmarkDefinition[]> {
  try {
    return await input.client.$transaction(async (transaction) => {
      await lockBenchmarkOwner(transaction, input.userId)
      const existing = await transaction.benchmarkDefinition.findMany({
        where: { userId: input.userId },
      })
      const existingIds = new Set(existing.map((row) => row.id))
      const requestedIds = new Set(input.orderedIds)
      const exactSet = requestedIds.size === input.orderedIds.length
        && requestedIds.size === existingIds.size
        && [...requestedIds].every((id) => existingIds.has(id))
      if (!exactSet) {
        throw new BenchmarkOrderConflictError("Benchmark sırası güncel listeyle eşleşmiyor.")
      }

      const rows = await Promise.all(input.orderedIds.map((id, sortOrder) => (
        transaction.benchmarkDefinition.update({
          where: { id },
          data: { sortOrder },
        })
      )))
      return rows.map(benchmarkDefinition)
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      throw new BenchmarkOrderConflictError("Benchmark sırası güncel listeyle eşleşmiyor.")
    }
    throw error
  }
}
