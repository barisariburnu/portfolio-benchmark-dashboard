import { notFound } from "next/navigation"

import { getEnvironment } from "@/lib/env"

export const dynamic = "force-dynamic"

export default function RegisterLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  if (!getEnvironment().allowRegistration) notFound()
  return children
}
