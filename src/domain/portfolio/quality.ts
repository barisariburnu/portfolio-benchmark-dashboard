export type ObservationFreshness = "FRESH" | "STALE"
export type ObservationSelectionMode = "EVENT" | "VALUATION"
export type ObservationRelation = "EXACT" | "NEXT_TRADING_DAY" | "PRIOR_VALUATION_DATE"

export type QualityIssueCode =
  | "STALE"
  | "FALLBACK_DATE"
  | "MISSING_PRICE"
  | "MISSING_FX"
  | "UNSUPPORTED_TOTAL_RETURN"

export interface QualityIssue {
  code: QualityIssueCode
  message: string
  requestedDate: string
  effectiveDate?: string
  symbol?: string
  pair?: "USDTRY"
}

export interface DatedObservation {
  marketDate: string
  freshness: ObservationFreshness
}

export interface SelectObservationInput<Observation extends DatedObservation> {
  mode: ObservationSelectionMode
  requestedDate: string
  observations: readonly Observation[]
  missingCode: Extract<QualityIssueCode, "MISSING_PRICE" | "MISSING_FX" | "UNSUPPORTED_TOTAL_RETURN">
  symbol?: string
  pair?: "USDTRY"
  maxDistanceDays?: number
}

export type ObservationSelection<Observation extends DatedObservation> =
  | {
    status: "available"
    requestedDate: string
    effectiveDate: string
    relation: ObservationRelation
    observation: Observation
    qualityIssues: QualityIssue[]
  }
  | {
    status: "unavailable"
    requestedDate: string
    qualityIssues: QualityIssue[]
  }

function marketDateToDayNumber(marketDate: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(marketDate)
  if (!match) {
    throw new TypeError(`Invalid market date: ${marketDate}`)
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const milliseconds = Date.UTC(year, month - 1, day)
  const parsed = new Date(milliseconds)

  if (
    parsed.getUTCFullYear() !== year
    || parsed.getUTCMonth() !== month - 1
    || parsed.getUTCDate() !== day
  ) {
    throw new TypeError(`Invalid market date: ${marketDate}`)
  }

  return Math.floor(milliseconds / 86_400_000)
}

function missingIssue(
  requestedDate: string,
  code: SelectObservationInput<DatedObservation>["missingCode"],
  symbol?: string,
  pair?: "USDTRY",
): QualityIssue {
  const subjectValue = symbol ?? pair
  const subject = subjectValue ? ` for ${subjectValue}` : ""
  return {
    code,
    message: `No permitted observation is available${subject} on ${requestedDate}`,
    requestedDate,
    ...(symbol ? { symbol } : {}),
    ...(pair ? { pair } : {}),
  }
}

export function selectObservation<Observation extends DatedObservation>(
  input: SelectObservationInput<Observation>,
): ObservationSelection<Observation> {
  const requestedDay = marketDateToDayNumber(input.requestedDate)
  const maxDistanceDays = input.maxDistanceDays ?? 10

  if (!Number.isInteger(maxDistanceDays) || maxDistanceDays < 0) {
    throw new RangeError("maxDistanceDays must be a non-negative integer")
  }

  const candidates = input.observations
    .map((observation) => ({ observation, day: marketDateToDayNumber(observation.marketDate) }))
    .filter(({ day }) => {
      const distance = input.mode === "EVENT" ? day - requestedDay : requestedDay - day
      return distance >= 0 && distance <= maxDistanceDays
    })
    .sort((left, right) => {
      if (input.mode === "EVENT") return left.day - right.day
      return right.day - left.day
    })

  const selected = candidates[0]
  if (!selected) {
    return {
      status: "unavailable",
      requestedDate: input.requestedDate,
      qualityIssues: [missingIssue(input.requestedDate, input.missingCode, input.symbol, input.pair)],
    }
  }

  const exact = selected.day === requestedDay
  const relation: ObservationRelation = exact
    ? "EXACT"
    : input.mode === "EVENT"
      ? "NEXT_TRADING_DAY"
      : "PRIOR_VALUATION_DATE"
  const qualityIssues: QualityIssue[] = []

  if (!exact) {
    qualityIssues.push({
      code: "FALLBACK_DATE",
      message: `Used ${selected.observation.marketDate} for requested date ${input.requestedDate}`,
      requestedDate: input.requestedDate,
      effectiveDate: selected.observation.marketDate,
      ...(input.symbol ? { symbol: input.symbol } : {}),
      ...(input.pair ? { pair: input.pair } : {}),
    })
  }

  if (selected.observation.freshness === "STALE") {
    qualityIssues.push({
      code: "STALE",
      message: `Observation dated ${selected.observation.marketDate} is stale`,
      requestedDate: input.requestedDate,
      effectiveDate: selected.observation.marketDate,
      ...(input.symbol ? { symbol: input.symbol } : {}),
      ...(input.pair ? { pair: input.pair } : {}),
    })
  }

  return {
    status: "available",
    requestedDate: input.requestedDate,
    effectiveDate: selected.observation.marketDate,
    relation,
    observation: selected.observation,
    qualityIssues,
  }
}
