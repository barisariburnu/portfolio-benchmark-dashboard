"use client"

import { LogOutIcon, PlusIcon, RefreshCwIcon, UserIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { CurrencyToggle } from "./currency-toggle"
import { formatMarketDate, type DashboardCurrency } from "@/lib/format-financial"

export function DashboardHeader({
  asOf, currency, onCurrencyChange, onRefresh, refreshing, onAdd,
}: {
  asOf: string
  currency: DashboardCurrency
  onCurrencyChange: (value: DashboardCurrency) => void
  onRefresh: () => void
  refreshing: boolean
  onAdd: () => void
}) {
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })
    window.location.assign("/login")
  }
  return (
    <header className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Portföy Özeti</h1>
        <p className="text-sm text-muted-foreground">Kesin USD kayıtları, tarihli TRY karşılıkları ve saf alternatifler</p>
        <p className="text-xs text-muted-foreground">Veri tarihi: {formatMarketDate(asOf)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <CurrencyToggle onChange={onCurrencyChange} value={currency} />
        <Button aria-label="Verileri yenile" disabled={refreshing} onClick={onRefresh} size="icon" variant="outline">
          <RefreshCwIcon className={refreshing ? "animate-spin" : undefined} />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline"><UserIcon data-icon="inline-start" />Hesabım</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Portföy hesabı</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem onSelect={logout}><LogOutIcon />Çıkış yap</DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button onClick={onAdd}><PlusIcon data-icon="inline-start" />İşlem Ekle</Button>
      </div>
    </header>
  )
}
