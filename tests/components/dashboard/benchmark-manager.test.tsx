import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { BenchmarkManager } from "@/components/dashboard/benchmark-manager"
import { ApiError } from "@/lib/api/client"

const spy = {
  id: "benchmark-spy",
  symbol: "SPY",
  displayName: "S&P 500",
  sortOrder: 0,
  methodologyVersion: "pure-adjusted-close" as const,
}
const qqq = {
  id: "benchmark-qqq",
  symbol: "QQQ",
  displayName: "Nasdaq 100",
  sortOrder: 1,
  methodologyVersion: "pure-adjusted-close" as const,
}

const hook = vi.hoisted(() => ({
  query: {
    data: { benchmarks: [] as Array<typeof spy> },
    isLoading: false,
    isError: false,
    error: null as Error | null,
  },
  add: vi.fn(),
  remove: vi.fn(),
  reorder: vi.fn(),
  adding: false,
  removingId: undefined as string | undefined,
  reordering: false,
}))

vi.mock("@/hooks/use-benchmark-definitions", () => ({
  useBenchmarkDefinitions: () => hook,
}))

function renderManager() {
  return render(<BenchmarkManager onOpenChange={() => undefined} open />)
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe("BenchmarkManager", () => {
  beforeEach(() => {
    hook.query.data = { benchmarks: [spy, qqq] }
    hook.query.isLoading = false
    hook.query.isError = false
    hook.query.error = null
    hook.add.mockReset().mockResolvedValue(undefined)
    hook.remove.mockReset().mockResolvedValue(undefined)
    hook.reorder.mockReset().mockResolvedValue(undefined)
    hook.adding = false
    hook.removingId = undefined
    hook.reordering = false
  })

  it("normalizes the visible symbol and submits the normalized value", async () => {
    const user = userEvent.setup()
    renderManager()

    const input = screen.getByLabelText("Benchmark sembolü")
    await user.type(input, "qqq")
    expect(input).toHaveValue("QQQ")
    await user.click(screen.getByRole("button", { name: "Ekle" }))

    expect(hook.add).toHaveBeenCalledWith("QQQ")
  })

  it("keeps expected server errors local and actionable", async () => {
    hook.add.mockRejectedValue(new ApiError("QQQ zaten benchmark listenizde.", 409, {
      error: {
        code: "BENCHMARK_CONFLICT",
        message: "QQQ zaten benchmark listenizde.",
        retryable: false,
      },
    }))
    const user = userEvent.setup()
    renderManager()

    await user.type(screen.getByLabelText("Benchmark sembolü"), "qqq")
    await user.click(screen.getByRole("button", { name: "Ekle" }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "QQQ zaten benchmark listenizde.",
    )
    expect(screen.getByRole("dialog", { name: "Benchmarkları Yönet" })).toBeVisible()
  })

  it("explains cache retention before removing a definition", async () => {
    const user = userEvent.setup()
    renderManager()

    await user.click(screen.getByRole("button", { name: "SPY kaldır" }))
    expect(await screen.findByText(
      /Önceden indirilen fiyatlar daha sonra yeniden kullanılabilir\./,
    )).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /^Kaldır$/ }))

    await waitFor(() => expect(hook.remove).toHaveBeenCalledWith(spy.id))
  })

  it("states that an empty benchmark comparison is optional", () => {
    hook.query.data = { benchmarks: [] }
    renderManager()

    expect(screen.getByText("Benchmark karşılaştırması isteğe bağlıdır."))
      .toBeInTheDocument()
  })

  it("offers named drag and move controls and sends the complete reordered ID list", async () => {
    const user = userEvent.setup()
    renderManager()

    expect(screen.getByRole("button", { name: "SPY sürükle" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "SPY yukarı taşı" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "QQQ aşağı taşı" })).toBeDisabled()
    await user.click(screen.getByRole("button", { name: "SPY aşağı taşı" }))

    expect(hook.reorder).toHaveBeenCalledWith([qqq.id, spy.id])
  })

  it("disables only the mutation currently in flight", () => {
    hook.adding = true
    renderManager()

    expect(screen.getByRole("button", { name: "Ekle" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "SPY kaldır" })).toBeEnabled()
    expect(screen.getByRole("button", { name: "SPY aşağı taşı" })).toBeEnabled()
  })

  it("synchronously blocks duplicate add submissions before pending state renders", async () => {
    const pending = deferred()
    hook.add.mockReturnValue(pending.promise)
    const user = userEvent.setup()
    renderManager()

    await user.type(screen.getByLabelText("Benchmark sembolü"), "qqq")
    const add = screen.getByRole("button", { name: "Ekle" })
    await user.click(add)
    await user.click(add)

    expect(hook.add).toHaveBeenCalledOnce()
    pending.resolve()
    await waitFor(() => expect(screen.getByLabelText("Benchmark sembolü")).toHaveValue(""))
  })

  it("synchronously blocks duplicate remove confirmations before pending state renders", async () => {
    const pending = deferred()
    hook.remove.mockReturnValue(pending.promise)
    const user = userEvent.setup()
    renderManager()

    await user.click(screen.getByRole("button", { name: "SPY kaldır" }))
    const remove = await screen.findByRole("button", { name: /^Kaldır$/ })
    await user.click(remove)
    await user.click(remove)

    expect(hook.remove).toHaveBeenCalledOnce()
    pending.resolve()
    await waitFor(() => expect(remove).not.toBeInTheDocument())
  })

  it("synchronously blocks duplicate reorder actions before pending state renders", async () => {
    const pending = deferred()
    hook.reorder.mockReturnValue(pending.promise)
    const user = userEvent.setup()
    renderManager()

    const moveDown = screen.getByRole("button", { name: "SPY aşağı taşı" })
    await user.click(moveDown)
    await user.click(moveDown)

    expect(hook.reorder).toHaveBeenCalledOnce()
    pending.resolve()
  })
})
