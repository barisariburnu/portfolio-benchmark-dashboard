"use client"

import { useRef, useState, type FormEvent } from "react"
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  GripVerticalIcon,
  LoaderCircleIcon,
  Trash2Icon,
} from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useBenchmarkDefinitions } from "@/hooks/use-benchmark-definitions"
import { useIsMobile } from "@/hooks/use-mobile"
import { apiErrorDescription } from "@/lib/api/client"
import type { BenchmarkDefinitionDto } from "@/lib/api/portfolio-contract"

interface SortableBenchmarkRowProps {
  definition: BenchmarkDefinitionDto
  index: number
  total: number
  removing: boolean
  reordering: boolean
  onMove: (from: number, to: number) => void
  onRemove: (definition: BenchmarkDefinitionDto) => void
}

function SortableBenchmarkRow({
  definition,
  index,
  total,
  removing,
  reordering,
  onMove,
  onRemove,
}: SortableBenchmarkRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: definition.id, disabled: reordering })

  return (
    <li
      ref={setNodeRef}
      className="flex min-w-0 items-center gap-2 rounded-lg border bg-card p-2.5"
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <Button
        aria-label={`${definition.symbol} sürükle`}
        disabled={reordering}
        size="icon"
        type="button"
        variant="ghost"
        {...attributes}
        {...listeners}
      >
        <GripVerticalIcon />
      </Button>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-sm font-semibold">{definition.symbol}</p>
        <p className="truncate text-xs text-muted-foreground">{definition.displayName}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          aria-label={`${definition.symbol} yukarı taşı`}
          disabled={reordering || index === 0}
          onClick={() => onMove(index, index - 1)}
          size="icon"
          type="button"
          variant="outline"
        >
          <ArrowUpIcon />
        </Button>
        <Button
          aria-label={`${definition.symbol} aşağı taşı`}
          disabled={reordering || index === total - 1}
          onClick={() => onMove(index, index + 1)}
          size="icon"
          type="button"
          variant="outline"
        >
          <ArrowDownIcon />
        </Button>
        <Button
          aria-label={`${definition.symbol} kaldır`}
          disabled={removing}
          onClick={() => onRemove(definition)}
          size="icon"
          type="button"
          variant="ghost"
        >
          {removing ? <LoaderCircleIcon className="animate-spin" /> : <Trash2Icon />}
        </Button>
      </div>
    </li>
  )
}

export function BenchmarkManager({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const {
    query,
    add,
    remove,
    reorder,
    adding,
    removingId,
    reordering,
  } = useBenchmarkDefinitions()
  const isMobile = useIsMobile()
  const [symbol, setSymbol] = useState("")
  const [error, setError] = useState<string>()
  const [selected, setSelected] = useState<BenchmarkDefinitionDto>()
  const addInFlight = useRef(false)
  const removeInFlightId = useRef<string | undefined>(undefined)
  const reorderInFlight = useRef(false)
  const definitions = query.data?.benchmarks ?? []
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (addInFlight.current) return
    addInFlight.current = true
    const normalized = symbol.trim().toUpperCase()
    setSymbol(normalized)
    setError(undefined)
    try {
      await add(normalized)
      setSymbol("")
    } catch (caught) {
      setError(apiErrorDescription(caught) ?? "Benchmark eklenemedi.")
    } finally {
      addInFlight.current = false
    }
  }

  async function applyOrder(ordered: readonly BenchmarkDefinitionDto[]) {
    if (reorderInFlight.current) return
    reorderInFlight.current = true
    setError(undefined)
    try {
      await reorder(ordered.map((definition) => definition.id))
    } catch (caught) {
      setError(apiErrorDescription(caught) ?? "Benchmark sırası güncellenemedi.")
    } finally {
      reorderInFlight.current = false
    }
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= definitions.length || from === to) return
    void applyOrder(arrayMove(definitions, from, to))
  }

  function dragEnd(event: DragEndEvent) {
    if (!event.over || event.active.id === event.over.id) return
    const from = definitions.findIndex((definition) => definition.id === event.active.id)
    const to = definitions.findIndex((definition) => definition.id === event.over?.id)
    if (from >= 0 && to >= 0) void applyOrder(arrayMove(definitions, from, to))
  }

  async function confirmRemove() {
    if (!selected || removeInFlightId.current === selected.id) return
    const selectedId = selected.id
    removeInFlightId.current = selectedId
    setError(undefined)
    try {
      await remove(selectedId)
    } catch (caught) {
      setError(apiErrorDescription(caught) ?? "Benchmark kaldırılamadı.")
    } finally {
      removeInFlightId.current = undefined
      setSelected(undefined)
    }
  }

  const body = (
    <div className="flex min-h-0 flex-col gap-5">
      <form className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end" onSubmit={submit}>
        <div className="grid min-w-0 gap-2">
          <Label htmlFor="benchmark-symbol">Benchmark sembolü</Label>
          <Input
            autoComplete="off"
            id="benchmark-symbol"
            maxLength={64}
            onChange={(event) => {
              setSymbol(event.target.value.toUpperCase())
              setError(undefined)
            }}
            placeholder="Örn. QQQ"
            required
            value={symbol}
          />
        </div>
        <Button disabled={adding || !symbol.trim()} type="submit">
          {adding ? <LoaderCircleIcon className="animate-spin" /> : null}
          Ekle
        </Button>
      </form>
      {error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      {query.isError ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
          {apiErrorDescription(query.error) ?? "Benchmark listesi yüklenemedi."}
        </p>
      ) : null}
      {query.isLoading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <LoaderCircleIcon className="animate-spin" /> Benchmarklar yükleniyor.
        </div>
      ) : definitions.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon"><GripVerticalIcon /></EmptyMedia>
            <EmptyTitle>Benchmark yok</EmptyTitle>
            <EmptyDescription>Benchmark karşılaştırması isteğe bağlıdır.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <DndContext
          collisionDetection={closestCenter}
          onDragEnd={dragEnd}
          sensors={sensors}
        >
          <SortableContext
            items={definitions.map((definition) => definition.id)}
            strategy={verticalListSortingStrategy}
          >
            <ol aria-label="Benchmark sırası" className="grid gap-2">
              {definitions.map((definition, index) => (
                <SortableBenchmarkRow
                  definition={definition}
                  index={index}
                  key={definition.id}
                  onMove={move}
                  onRemove={setSelected}
                  removing={removingId === definition.id}
                  reordering={reordering}
                  total={definitions.length}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
      <AlertDialog
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setSelected(undefined)
        }}
        open={Boolean(selected)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{selected?.symbol} benchmarkını kaldır?</AlertDialogTitle>
            <AlertDialogDescription>
              Karşılaştırma tanımı kaldırılır. Önceden indirilen fiyatlar daha sonra yeniden kullanılabilir.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction
              disabled={removingId === selected?.id}
              onClick={(event) => {
                event.preventDefault()
                void confirmRemove()
              }}
            >
              Kaldır
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )

  if (isMobile) {
    return (
      <Drawer onOpenChange={onOpenChange} open={open}>
        <DrawerContent className="max-h-[calc(100dvh-1rem)]">
          <DrawerHeader>
            <DrawerTitle>Benchmarkları Yönet</DrawerTitle>
            <DrawerDescription>Karşılaştırmaları ekleyin, kaldırın veya sıralayın.</DrawerDescription>
          </DrawerHeader>
          <div className="min-h-0 overflow-y-auto px-4 pb-6">{body}</div>
        </DrawerContent>
      </Drawer>
    )
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Benchmarkları Yönet</DialogTitle>
          <DialogDescription>Karşılaştırmaları ekleyin, kaldırın veya sıralayın.</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto px-1 pb-1">{body}</div>
      </DialogContent>
    </Dialog>
  )
}
