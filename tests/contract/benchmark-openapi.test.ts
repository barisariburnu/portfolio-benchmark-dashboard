import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const specification = readFileSync(join(
  process.cwd(),
  "specs/005-usd-only-benchmark-management/contracts/benchmarks.openapi.yaml",
), "utf8")

function responseReferences(path: string, method: string) {
  const lines = specification.split(/\r?\n/)
  const pathIndex = lines.findIndex((line) => line === `  ${path}:`)
  const methodIndex = lines.findIndex(
    (line, index) => index > pathIndex && line === `    ${method}:`,
  )
  const responsesIndex = lines.findIndex(
    (line, index) => index > methodIndex && line === "      responses:",
  )
  const references = new Map<string, string>()

  for (let index = responsesIndex + 1; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.length > 0 && !line.startsWith("        ")) {
      break
    }
    const status = line.match(/^        "(\d{3})":$/)?.[1]
    if (status) {
      const reference = lines[index + 1]?.match(/^          \$ref: "([^"]+)"$/)?.[1]
      if (reference) {
        references.set(status, reference)
      }
    }
  }

  return references
}

function schemaBlock(name: string) {
  const lines = specification.split(/\r?\n/)
  const start = lines.findIndex((line) => line === `    ${name}:`)
  const end = lines.findIndex((line, index) => (
    index > start && /^    [A-Za-z]/.test(line)
  ))
  return lines.slice(start, end === -1 ? undefined : end).join("\n")
}

describe("benchmark OpenAPI response contract", () => {
  it("documents invalid create input and unavailable history together as HTTP 422", () => {
    const responses = responseReferences("/api/benchmarks", "post")

    expect(responses.get("400")).toBeUndefined()
    expect(responses.get("422"))
      .toBe("#/components/responses/InvalidOrUnsupportedSymbol")
  })

  it("documents invalid reorder input as HTTP 422", () => {
    const responses = responseReferences("/api/benchmarks/order", "put")

    expect(responses.get("400")).toBeUndefined()
    expect(responses.get("422")).toBe("#/components/responses/InvalidOrder")
    expect(schemaBlock("ReorderBenchmarksRequest")).toContain("uniqueItems: true")
  })
})
