import { cpSync, existsSync, mkdirSync } from "node:fs"
import { join } from "node:path"

const standaloneDirectory = join(".next", "standalone")

if (!existsSync(standaloneDirectory)) {
  throw new Error("Next.js standalone output is missing")
}

const standaloneNextDirectory = join(standaloneDirectory, ".next")
mkdirSync(standaloneNextDirectory, { recursive: true })
cpSync(join(".next", "static"), join(standaloneNextDirectory, "static"), {
  recursive: true,
  force: true,
})
cpSync("public", join(standaloneDirectory, "public"), {
  recursive: true,
  force: true,
})
