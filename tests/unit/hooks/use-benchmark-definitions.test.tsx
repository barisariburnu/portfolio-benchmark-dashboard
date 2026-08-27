import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { useBenchmarkDefinitions } from "@/hooks/use-benchmark-definitions"
import { dashboardQueryKeys } from "@/lib/api/client"
import type { BenchmarkListDto } from "@/lib/api/portfolio-contract"

const definition = {
  id: "benchmark-spy",
  symbol: "SPY",
  displayName: "S&P 500",
  sortOrder: 0,
  methodologyVersion: "pure-adjusted-close" as const,
}
const secondDefinition = {
  id: "benchmark-qqq",
  symbol: "QQQ",
  displayName: "QQQ",
  sortOrder: 1,
  methodologyVersion: "pure-adjusted-close" as const,
}
const confirmed: BenchmarkListDto = {
  benchmarks: [definition, secondDefinition],
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

function testHook(client = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
    mutations: { retry: false },
  },
})) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return { client, ...renderHook(() => useBenchmarkDefinitions(), { wrapper }) }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("useBenchmarkDefinitions", () => {
  it("loads the persisted list through the benchmark-definition cache identity", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
      benchmarks: [definition],
    }))
    vi.stubGlobal("fetch", fetchMock)

    const { client, result } = testHook()

    await waitFor(() => expect(result.current.query.isSuccess).toBe(true))
    expect(dashboardQueryKeys.benchmarks).toEqual(["benchmark-definitions"])
    expect(client.getQueryData(dashboardQueryKeys.benchmarks)).toEqual({
      benchmarks: [definition],
    })
    expect(fetchMock).toHaveBeenCalledWith("/api/benchmarks", expect.objectContaining({
      credentials: "same-origin",
    }))
  })

  it("optimistically reorders only benchmark definitions and restores the confirmed list on error", async () => {
    let finishRequest!: (response: Response) => void
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === "/api/benchmarks") return Promise.resolve(jsonResponse(confirmed))
      return new Promise<Response>((resolve) => {
        finishRequest = resolve
      })
    })
    vi.stubGlobal("fetch", fetchMock)
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
        mutations: { retry: false },
      },
    })
    client.setQueryData(dashboardQueryKeys.benchmarks, confirmed)
    client.setQueryData(dashboardQueryKeys.portfolioRoot, { stable: "portfolio" })
    client.setQueryData(dashboardQueryKeys.timeseriesRoot, { stable: "timeseries" })
    const { result } = testHook(client)

    let request!: Promise<unknown>
    act(() => {
      request = result.current.reorder([secondDefinition.id, definition.id])
    })

    await waitFor(() => {
      expect(client.getQueryData<BenchmarkListDto>(dashboardQueryKeys.benchmarks)?.benchmarks)
        .toEqual([
          { ...secondDefinition, sortOrder: 0 },
          { ...definition, sortOrder: 1 },
        ])
    })
    expect(client.getQueryData(dashboardQueryKeys.portfolioRoot)).toEqual({ stable: "portfolio" })
    expect(client.getQueryData(dashboardQueryKeys.timeseriesRoot)).toEqual({ stable: "timeseries" })

    finishRequest(jsonResponse({
      error: { code: "BENCHMARK_ORDER_FAILED", message: "Order failed." },
    }, 500))
    await act(async () => {
      await expect(request).rejects.toThrow("Order failed.")
    })
    expect(client.getQueryData(dashboardQueryKeys.benchmarks)).toEqual(confirmed)
  })

  it("sends the complete order and invalidates every dependent root after success", async () => {
    const reordered: BenchmarkListDto = {
      benchmarks: [
        { ...secondDefinition, sortOrder: 0 },
        { ...definition, sortOrder: 1 },
      ],
    }
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(reordered))
    vi.stubGlobal("fetch", fetchMock)
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
        mutations: { retry: false },
      },
    })
    client.setQueryData(dashboardQueryKeys.benchmarks, confirmed)
    const invalidateQueries = vi.spyOn(client, "invalidateQueries")
      .mockResolvedValue(undefined)
    const { result } = testHook(client)

    await act(async () => {
      await result.current.reorder([secondDefinition.id, definition.id])
    })

    expect(fetchMock).toHaveBeenCalledWith("/api/benchmarks/order", expect.objectContaining({
      method: "PUT",
      body: JSON.stringify({ orderedIds: [secondDefinition.id, definition.id] }),
    }))
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: dashboardQueryKeys.benchmarks })
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: dashboardQueryKeys.portfolioRoot })
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: dashboardQueryKeys.timeseriesRoot })
  })

  it("adds a symbol and removes a definition through the shared API client", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ benchmark: secondDefinition }, 201))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    vi.stubGlobal("fetch", fetchMock)
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
        mutations: { retry: false },
      },
    })
    client.setQueryData(dashboardQueryKeys.benchmarks, confirmed)
    vi.spyOn(client, "invalidateQueries").mockResolvedValue(undefined)
    const { result } = testHook(client)

    await act(async () => {
      await result.current.add("QQQ")
      await result.current.remove(definition.id)
    })

    expect(fetchMock).toHaveBeenNthCalledWith(1, "/api/benchmarks", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ symbol: "QQQ" }),
    }))
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      `/api/benchmarks/${definition.id}`,
      expect.objectContaining({ method: "DELETE" }),
    )
  })
})
