import { db } from "@/lib/db"
import {
  hashPassword,
  verifyPasswordRecord,
  type PasswordRecord,
} from "@/services/auth/password"
import {
  getCookieName,
  signToken,
  verifyToken,
} from "@/services/auth/session"

export { hashPassword, verifyPasswordRecord }
export type { PasswordRecord }
export {
  expiredSessionCookieOptions,
  getCookieName,
  sessionCookieOptions,
  signToken,
  verifyToken,
} from "@/services/auth/session"

function cookieValue(request: Request, name: string): string | null {
  const header = request.headers.get("cookie")
  if (!header) return null
  for (const part of header.split(";")) {
    const separator = part.indexOf("=")
    if (separator < 0) continue
    if (part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim()
  }
  return null
}

export async function getUserFromRequest(
  request: Request,
): Promise<{ userId: string; username: string } | null> {
  const token = cookieValue(request, getCookieName())
  if (!token) return null

  const payload = await verifyToken(token)
  if (!payload) return null

  const user = await db.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, username: true, sessionVersion: true },
  })
  if (!user || user.sessionVersion !== payload.sessionVersion) return null
  return { userId: user.id, username: user.username }
}
