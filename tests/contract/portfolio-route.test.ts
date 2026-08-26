import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  build: vi.fn(),
  repositories: { sourceEvents: {}, marketData: {}, benchmarks: {} },
}))

vi.mock("@/lib/auth", () => ({ getUserFromRequest: mocks.getUser }))
vi.mock("@/lib/db", () => ({ db: {} }))
vi.mock("@/services/portfolio/prisma-repositories", () => ({
  createPrismaPortfolioRepositories: () => mocks.repositories,
}))
vi.mock("@/services/portfolio/build-portfolio-analysis", () => ({
  buildPortfolioAnalysis: mocks.build,
}))

import { GET } from "@/app/api/portfolio/route"
import { money } from "@/domain/portfolio/money"

describe("GET /api/portfolio", () => {
  beforeEach(() => {
    mocks.getUser.mockReset()
    mocks.build.mockReset()
  })

  it("requires an authenticated database-backed session", async () => {
    mocks.getUser.mockResolvedValue(null)
    const response = await GET(new NextRequest("https://portfolio.example/api/portfolio"))
    expect(response.status).toBe(401)
    expect(mocks.build).not.toHaveBeenCalled()
  })

  it("returns exact decimals as JSON strings", async () => {
    mocks.getUser.mockResolvedValue({ userId: "user-1", username: "owner" })
    mocks.build.mockResolvedValue({
      asOf: "2025-12-31",
      methodVersion: "pure-alternative-v1",
      portfolio: { valueUSD: money("1234.567890"), netContributedUSD: money("1000") },
      benchmarks: [{ symbol: "VTI", valueUSD: money("1200.123456") }],
      dividends: { lifetimeNetUSD: money("42.500000") },
      qualityIssues: [],
    })

    const response = await GET(new NextRequest("https://portfolio.example/api/portfolio?asOf=2025-12-31"))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      asOf: "2025-12-31",
      portfolio: { valueUSD: "1234.56789", netContributedUSD: "1000" },
      benchmarks: [{ symbol: "VTI", valueUSD: "1200.123456" }],
      dividends: { lifetimeNetUSD: "42.5" },
    })
    expect(mocks.build).toHaveBeenCalledWith({
      userId: "user-1",
      asOf: "2025-12-31",
      repositories: mocks.repositories,
    })
  })

  it("rejects invalid calendar dates before running analysis", async () => {
    mocks.getUser.mockResolvedValue({ userId: "user-1", username: "owner" })
    const response = await GET(new NextRequest("https://portfolio.example/api/portfolio?asOf=2025-02-30"))
    expect(response.status).toBe(422)
    expect(mocks.build).not.toHaveBeenCalled()
  })
})
