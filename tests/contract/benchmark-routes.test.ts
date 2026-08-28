import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  list: vi.fn(),
  create: vi.fn(),
  remove: vi.fn(),
  reorder: vi.fn(),
  validate: vi.fn(),
  ensure: vi.fn(),
}))

vi.mock("@/lib/auth", () => ({ getUserFromRequest: mocks.getUser }))
vi.mock("@/lib/db", () => ({ db: {} }))
vi.mock("@/services/portfolio/prisma-repositories", () => ({
  createPrismaPortfolioRepositories: () => ({
    sourceEvents: {}, marketData: {}, benchmarks: { listForUser: mocks.list },
  }),
}))
vi.mock("@/services/portfolio/benchmark-definition-commands", () => ({
  createBenchmarkDefinition: mocks.create,
  deleteBenchmarkDefinition: mocks.remove,
  reorderBenchmarkDefinitions: mocks.reorder,
  BenchmarkConflictError: class BenchmarkConflictError extends Error {},
  BenchmarkNotFoundError: class BenchmarkNotFoundError extends Error {},
  BenchmarkOrderConflictError: class BenchmarkOrderConflictError extends Error {},
}))
vi.mock("@/services/portfolio/benchmark-market-validation", () => ({
  validateBenchmarkMarketData: mocks.validate,
  BenchmarkProviderError: class BenchmarkProviderError extends Error {},
  BenchmarkUnavailableError: class BenchmarkUnavailableError extends Error {},
}))
vi.mock("@/services/market-data/ensure-observations", () => ({
  ensureObservations: mocks.ensure,
}))
vi.mock("@/services/market-data/runtime", () => ({
  marketHistoryProvider: {}, observationRefreshStore: {},
}))

import { DELETE } from "@/app/api/benchmarks/[id]/route"
import { GET, POST } from "@/app/api/benchmarks/route"
import { PUT } from "@/app/api/benchmarks/order/route"
import {
  BenchmarkConflictError,
  BenchmarkNotFoundError,
  BenchmarkOrderConflictError,
} from "@/services/portfolio/benchmark-definition-commands"
import {
  BenchmarkProviderError,
  BenchmarkUnavailableError,
} from "@/services/portfolio/benchmark-market-validation"

const stored = {
  id: "benchmark-1",
  userId: "user-1",
  symbol: "VTI",
  displayName: "Total US Market",
  sortOrder: 0,
  methodologyVersion: "pure-adjusted-close" as const,
}

function request(path: string, method = "GET", body?: unknown) {
  return new NextRequest(`https://portfolio.example${path}`, {
    method,
    ...(body === undefined ? {} : {
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  })
}

describe("benchmark Route Handler contracts", () => {
  beforeEach(() => {
    mocks.getUser.mockReset().mockResolvedValue({ userId: "user-1", username: "owner" })
    mocks.list.mockReset().mockResolvedValue([stored])
    mocks.create.mockReset().mockResolvedValue(stored)
    mocks.remove.mockReset().mockResolvedValue(undefined)
    mocks.reorder.mockReset().mockResolvedValue([stored])
    mocks.validate.mockReset().mockResolvedValue(undefined)
    mocks.ensure.mockReset().mockResolvedValue({
      refreshedSymbols: [], skippedSymbols: ["VTI"], failures: [],
    })
  })

  it("requires authentication for list, create, delete, and reorder", async () => {
    mocks.getUser.mockResolvedValue(null)
    const responses = await Promise.all([
      GET(request("/api/benchmarks")),
      POST(request("/api/benchmarks", "POST", { symbol: "SPY" })),
      DELETE(request("/api/benchmarks/benchmark-1", "DELETE"), {
        params: Promise.resolve({ id: "benchmark-1" }),
      }),
      PUT(request("/api/benchmarks/order", "PUT", { orderedIds: [] })),
    ])
    expect(responses.map((response) => response.status)).toEqual([401, 401, 401, 401])
  })

  it("lists exactly the owner's stored order without exposing userId or caching", async () => {
    const response = await GET(request("/api/benchmarks"))
    expect(response.status).toBe(200)
    expect(response.headers.get("cache-control")).toContain("no-store")
    expect(await response.json()).toEqual({
      benchmarks: [{
        id: "benchmark-1", symbol: "VTI", displayName: "Total US Market",
        sortOrder: 0, methodologyVersion: "pure-adjusted-close",
      }],
    })
    expect(mocks.list).toHaveBeenCalledWith("user-1")
  })

  it("returns an empty stored owner list without defaults", async () => {
    mocks.list.mockResolvedValue([])
    const response = await GET(request("/api/benchmarks"))
    expect(await response.json()).toEqual({ benchmarks: [] })
  })

  it("rejects userId and other unknown create properties at the strict boundary", async () => {
    const response = await POST(request("/api/benchmarks", "POST", {
      symbol: "SPY", userId: "user-2",
    }))
    expect(response.status).toBe(422)
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it("creates for the authenticated owner and validates market data before persistence", async () => {
    mocks.create.mockImplementation(async (input) => {
      await input.validate("SPY")
      return { ...stored, symbol: "SPY", displayName: "SPY" }
    })
    const response = await POST(request("/api/benchmarks", "POST", { symbol: " spy " }))
    expect(response.status).toBe(201)
    expect(await response.json()).toEqual({
      benchmark: {
        id: "benchmark-1", symbol: "SPY", displayName: "SPY",
        sortOrder: 0, methodologyVersion: "pure-adjusted-close",
      },
    })
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({
      userId: "user-1", symbol: " spy ", validate: expect.any(Function),
    }))
    expect(mocks.validate).toHaveBeenCalledWith(expect.objectContaining({
      userId: "user-1", symbol: "SPY", refresh: expect.any(Function),
    }))
  })

  it("maps invalid or unavailable symbols to 422", async () => {
    mocks.create.mockRejectedValueOnce(new RangeError("invalid"))
    expect((await POST(request("/api/benchmarks", "POST", { symbol: "bad symbol" }))).status)
      .toBe(422)
    mocks.create.mockRejectedValueOnce(new BenchmarkUnavailableError("unavailable"))
    expect((await POST(request("/api/benchmarks", "POST", { symbol: "VOID" }))).status)
      .toBe(422)
  })

  it("maps duplicate creates and stale reorder sets to 409", async () => {
    mocks.create.mockRejectedValue(new BenchmarkConflictError("duplicate"))
    expect((await POST(request("/api/benchmarks", "POST", { symbol: "VTI" }))).status)
      .toBe(409)
    mocks.reorder.mockRejectedValue(new BenchmarkOrderConflictError("stale"))
    expect((await PUT(request("/api/benchmarks/order", "PUT", {
      orderedIds: ["benchmark-1"],
    }))).status).toBe(409)
  })

  it("rejects duplicate reorder IDs with 422 before calling the command service", async () => {
    const response = await PUT(request("/api/benchmarks/order", "PUT", {
      orderedIds: ["benchmark-1", "benchmark-1"],
    }))

    expect(response.status).toBe(422)
    expect(mocks.reorder).not.toHaveBeenCalled()
  })

  it("maps provider failures to 503", async () => {
    mocks.create.mockRejectedValue(new BenchmarkProviderError("provider"))
    const response = await POST(request("/api/benchmarks", "POST", { symbol: "SPY" }))
    expect(response.status).toBe(503)
  })

  it("maps absent or foreign deletes to 404 and awaits route params", async () => {
    mocks.remove.mockRejectedValue(new BenchmarkNotFoundError("missing"))
    const response = await DELETE(request("/api/benchmarks/foreign", "DELETE"), {
      params: Promise.resolve({ id: "foreign" }),
    })
    expect(response.status).toBe(404)
    expect(mocks.remove).toHaveBeenCalledWith(expect.objectContaining({
      userId: "user-1", id: "foreign",
    }))
  })

  it("deletes with 204 and reorders with a strict dense list response", async () => {
    const deleted = await DELETE(request("/api/benchmarks/benchmark-1", "DELETE"), {
      params: Promise.resolve({ id: "benchmark-1" }),
    })
    expect(deleted.status).toBe(204)

    const response = await PUT(request("/api/benchmarks/order", "PUT", {
      orderedIds: ["benchmark-1"],
    }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      benchmarks: [{
        id: "benchmark-1", symbol: "VTI", displayName: "Total US Market",
        sortOrder: 0, methodologyVersion: "pure-adjusted-close",
      }],
    })
  })
})
