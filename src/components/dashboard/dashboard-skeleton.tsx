import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

export function DashboardSkeleton() {
  return (
    <main aria-label="Portföy verileri hazırlanıyor" className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8" role="status">
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-2"><Skeleton className="h-8 w-48" /><Skeleton className="h-4 w-64" /></div>
        <Skeleton className="h-9 w-40" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Card key={index}>
            <CardHeader><Skeleton className="h-5 w-32" /><Skeleton className="h-4 w-24" /></CardHeader>
            <CardContent className="flex flex-col gap-3"><Skeleton className="h-9 w-36" /><Skeleton className="h-4 w-44" /></CardContent>
          </Card>
        ))}
      </div>
      <Card><CardHeader><Skeleton className="h-6 w-72" /></CardHeader><CardContent><Skeleton className="h-72 w-full" /></CardContent></Card>
    </main>
  )
}
