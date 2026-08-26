import type { NextRequest } from "next/server"
import { getEnvironment } from "@/lib/env"

export function isSameOriginBrowserRequest(request: NextRequest): boolean {
  const origin = request.headers.get("origin")
  const expectedOrigin = getEnvironment().appPublicOrigin ?? request.nextUrl.origin
  if (origin && origin !== expectedOrigin) return false

  const fetchSite = request.headers.get("sec-fetch-site")
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site" && fetchSite !== "none") {
    return false
  }
  return true
}

export function isSameOriginJsonRequest(request: NextRequest): boolean {
  const mediaType = request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase()
  return mediaType === "application/json" && isSameOriginBrowserRequest(request)
}
