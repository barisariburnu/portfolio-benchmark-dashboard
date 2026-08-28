import { AlertCircleIcon, CheckCircle2Icon, Clock3Icon, DatabaseIcon } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"

export type DataRegionStateKind = "loading" | "empty" | "fresh" | "stale" | "partial" | "error" | "mutation-success"

const copy: Record<Exclude<DataRegionStateKind, "loading" | "empty">, { title: string; description: string }> = {
  fresh: { title: "Veriler güncel", description: "Gösterilen değerler kayıtlı gözlemlerle hesaplandı." },
  stale: { title: "Bazı veriler eski", description: "Son gözlem güncel olmayabilir; değer tarihini kontrol edin." },
  partial: { title: "Bazı değerler kullanılamıyor", description: "Eksik veri olan alanlar sıfırla değiştirilmedi." },
  error: { title: "Veriler yüklenemedi", description: "Bağlantıyı kontrol edip yeniden deneyin." },
  "mutation-success": { title: "Kayıt güncellendi", description: "Etkilenen özetler yeniden yükleniyor." },
}

export function DataRegionState({
  state,
  description,
  onRetry,
  retrying = false,
}: {
  state: DataRegionStateKind
  description?: string
  onRetry?: () => void
  retrying?: boolean
}) {
  if (state === "loading") {
    return (
      <div aria-label="Veriler hazırlanıyor" className="flex flex-col gap-3" role="status">
        <span className="sr-only">Veriler hazırlanıyor</span>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-16 w-full" />
      </div>
    )
  }
  if (state === "empty") {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon"><DatabaseIcon /></EmptyMedia>
          <EmptyTitle>Henüz kayıt yok</EmptyTitle>
          <EmptyDescription>{description ?? "İlk USD yatırımınızı ekleyerek başlayın."}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  const item = copy[state]
  const Icon = state === "fresh" || state === "mutation-success" ? CheckCircle2Icon
    : state === "stale" ? Clock3Icon : AlertCircleIcon
  if (state === "fresh") {
    return <Badge variant="outline" role="status"><Icon />{item.title}</Badge>
  }
  return (
    <Alert variant={state === "error" ? "destructive" : "default"} role="status">
      <Icon />
      <AlertTitle>{item.title}</AlertTitle>
      <AlertDescription>
        <p>{description ?? item.description}</p>
        {state === "error" && description
          ? <p>Veri kaynağını kontrol edip yeniden deneyin.</p>
          : null}
        {(state === "error" || state === "partial") && onRetry
          ? <Button aria-busy={retrying || undefined} className="mt-3 w-fit" disabled={retrying} onClick={onRetry} size="sm" type="button" variant="outline">{retrying ? "Yeniden deneniyor..." : "Yeniden Dene"}</Button>
          : null}
      </AlertDescription>
    </Alert>
  )
}
