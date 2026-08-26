import { AlertTriangleIcon } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import type { QualityIssueDto } from "@/lib/api/portfolio-contract"

export function QualityAlert({ issues }: { issues: readonly QualityIssueDto[] }) {
  if (issues.length === 0) return null
  return (
    <Alert>
      <AlertTriangleIcon />
      <AlertTitle>Veri kalitesi notu</AlertTitle>
      <AlertDescription>
        <ul className="flex list-disc flex-col gap-1 pl-4">
          {issues.map((issue, index) => (
            <li key={`${issue.code}-${issue.requestedDate}-${issue.symbol ?? "fx"}-${index}`}>
              {issue.symbol ? `${issue.symbol}: ` : ""}{issue.message}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  )
}
