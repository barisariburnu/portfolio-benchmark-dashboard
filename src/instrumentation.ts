import { getEnvironment } from "@/lib/env"

export function register(): void {
  // Next.js invokes instrumentation before it begins serving requests. Calling the shared parser
  // here turns missing/known/short secrets and invalid PostgreSQL URLs into process-start errors.
  getEnvironment()
}
