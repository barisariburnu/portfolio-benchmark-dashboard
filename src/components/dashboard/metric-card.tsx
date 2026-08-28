import { ArrowRightIcon, CircleAlertIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"

export type MetricState = "fresh" | "stale" | "partial" | "unavailable"

export function MetricCard({
  title,
  description,
  value,
  secondary,
  state,
  asOf,
  detailLabel,
  onDetail,
  retryLabel,
  onRetry,
  retrying = false,
  trend = "neutral",
}: {
  title: string
  description?: string
  value?: string
  secondary?: React.ReactNode
  state: MetricState
  asOf: string
  detailLabel?: string
  onDetail?: () => void
  retryLabel?: string
  onRetry?: () => void
  retrying?: boolean
  trend?: "positive" | "negative" | "neutral"
}) {
  return (
    <Card className="min-w-0 gap-4 py-5">
      <CardHeader className="gap-2 px-5">
        <div className="flex items-start justify-between gap-3">
          <CardTitle><h2>{title}</h2></CardTitle>
          {state === "stale" ? <Badge variant="secondary">Eski veri</Badge>
            : state === "partial" ? <Badge variant="outline">Kısmi</Badge>
              : state === "unavailable" ? <Badge variant="destructive">Eksik</Badge> : null}
        </div>
        <CardDescription>{description ?? `${asOf} itibarıyla`}</CardDescription>
      </CardHeader>
      <CardContent className="flex min-h-16 flex-col gap-2 px-5">
        {value ? (
          <p className="font-mono text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
        ) : (
          <div className="flex items-center gap-2 text-sm text-muted-foreground"><CircleAlertIcon className="size-4" />Kullanılamıyor</div>
        )}
        {secondary ? (
          <div className={cn("text-sm tabular-nums", trend === "positive" ? "text-success" : trend === "negative" ? "text-destructive" : "text-muted-foreground")}>
            {secondary}
          </div>
        ) : null}
      </CardContent>
      <CardFooter className="min-h-8 justify-between gap-3 px-5 text-xs text-muted-foreground">
        <span>{state === "fresh" ? "Güncel" : state === "unavailable" ? "Kaynak veri eksik" : "Kontrol gerekli"} · {asOf}</span>
        <span className="flex items-center gap-1">
          {retryLabel && onRetry ? (
            <Button
              aria-busy={retrying || undefined}
              aria-label={retryLabel}
              disabled={retrying}
              onClick={onRetry}
              size="sm"
              variant="ghost"
            >
              {retrying ? "Yeniden deneniyor..." : "Yeniden Dene"}
            </Button>
          ) : null}
          {detailLabel && onDetail ? (
            <Button aria-label={detailLabel} onClick={onDetail} size="sm" variant="ghost">
              {detailLabel}<ArrowRightIcon data-icon="inline-end" />
            </Button>
          ) : null}
        </span>
      </CardFooter>
    </Card>
  )
}
