import { useSyncExternalStore } from "react"

const MOBILE_BREAKPOINT = 768

export function useIsMobile() {
  return useSyncExternalStore((onChange) => {
    if (typeof window.matchMedia !== "function") return () => undefined
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    mql.addEventListener("change", onChange)
    return () => mql.removeEventListener("change", onChange)
  }, () => window.innerWidth < MOBILE_BREAKPOINT, () => false)
}
