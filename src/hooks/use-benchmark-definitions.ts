"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { z } from "zod"

import { dashboardQueryKeys, fetchJson } from "@/lib/api/client"
import {
  benchmarkListSchema,
  createBenchmarkResponseSchema,
  type BenchmarkListDto,
} from "@/lib/api/portfolio-contract"

const emptyResponseSchema = z.undefined()

function reorderedList(
  current: BenchmarkListDto | undefined,
  orderedIds: readonly string[],
): BenchmarkListDto | undefined {
  if (!current || current.benchmarks.length !== orderedIds.length) return current
  const definitions = new Map(current.benchmarks.map((definition) => [
    definition.id,
    definition,
  ]))
  const benchmarks = orderedIds.flatMap((id, sortOrder) => {
    const definition = definitions.get(id)
    return definition ? [{ ...definition, sortOrder }] : []
  })
  return benchmarks.length === current.benchmarks.length ? { benchmarks } : current
}

export function useBenchmarkDefinitions() {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: dashboardQueryKeys.benchmarks,
    queryFn: () => fetchJson("/api/benchmarks", benchmarkListSchema),
  })

  const invalidateDependents = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.benchmarks }),
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.portfolioRoot }),
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.timeseriesRoot }),
    ])
  }

  const addMutation = useMutation({
    mutationFn: (symbol: string) => fetchJson(
      "/api/benchmarks",
      createBenchmarkResponseSchema,
      { method: "POST", body: JSON.stringify({ symbol }) },
    ),
    onSuccess: invalidateDependents,
  })
  const removeMutation = useMutation({
    mutationFn: (id: string) => fetchJson(
      `/api/benchmarks/${encodeURIComponent(id)}`,
      emptyResponseSchema,
      { method: "DELETE" },
    ),
    onSuccess: invalidateDependents,
  })
  const reorderMutation = useMutation({
    mutationFn: (orderedIds: readonly string[]) => fetchJson(
      "/api/benchmarks/order",
      benchmarkListSchema,
      { method: "PUT", body: JSON.stringify({ orderedIds }) },
    ),
    onMutate: async (orderedIds) => {
      await queryClient.cancelQueries({ queryKey: dashboardQueryKeys.benchmarks })
      const previous = queryClient.getQueryData<BenchmarkListDto>(
        dashboardQueryKeys.benchmarks,
      )
      queryClient.setQueryData(
        dashboardQueryKeys.benchmarks,
        reorderedList(previous, orderedIds),
      )
      return { previous }
    },
    onError: (_error, _orderedIds, context) => {
      if (context?.previous) {
        queryClient.setQueryData(dashboardQueryKeys.benchmarks, context.previous)
      }
    },
    onSuccess: (confirmed) => {
      queryClient.setQueryData(dashboardQueryKeys.benchmarks, confirmed)
    },
    onSettled: invalidateDependents,
  })

  return {
    query,
    add: addMutation.mutateAsync,
    remove: removeMutation.mutateAsync,
    reorder: reorderMutation.mutateAsync,
    adding: addMutation.isPending,
    removingId: removeMutation.isPending ? removeMutation.variables : undefined,
    reordering: reorderMutation.isPending,
  }
}
