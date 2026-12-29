/**
 * Deadline-aware planner policy. It deliberately consumes planner-visible
 * information only; actual pad state must never be passed to this module.
 */
export type DeadlineCandidate = {
  id: string
  reportedStatus: 'open' | 'closed'
  observationAgeSeconds: number
  etaSeconds: number
  energyMarginKwh: number
  feasible: boolean
}

export type DeadlinePolicyInput = {
  nowSeconds: number
  deadlineSeconds: number
  currentTarget: string
  currentTargetEtaSeconds: number
  currentTargetMarginKwh: number
  candidates: DeadlineCandidate[]
  /** Maximum age tolerated while there is still time to request a refresh. */
  maxObservationAgeSeconds?: number
  /** Energy margin required to accept a deadline-critical landing. */
  reserveBufferKwh?: number
}

export type DeadlineDecision = {
  action: 'continue' | 'refresh' | 'divert' | 'abort'
  target: string | null
  reason: string
  slackSeconds: number
}

/**
 * Choose the safest deadline-feasible landing using stale-information
 * handling. A refresh is requested only when it can arrive before the
 * deadline; otherwise the best feasible, recently observed candidate wins.
 */
export function decideDeadlineAction(input: DeadlinePolicyInput): DeadlineDecision {
  const buffer = input.reserveBufferKwh ?? 0
  const slack = input.deadlineSeconds - input.nowSeconds - input.currentTargetEtaSeconds
  const target = input.candidates.find(c => c.id === input.currentTarget)
  const maxAge = input.maxObservationAgeSeconds ?? 60
  const currentUsable = !!target && target.reportedStatus === 'open' && target.feasible &&
    target.energyMarginKwh >= buffer
  if (currentUsable && slack >= 0) {
    return { action: 'continue', target: input.currentTarget, reason: 'Current target is feasible before the deadline.', slackSeconds: slack }
  }

  const feasible = input.candidates.filter(c => c.reportedStatus === 'open' && c.feasible &&
    c.energyMarginKwh >= buffer && input.nowSeconds + c.etaSeconds <= input.deadlineSeconds)
    .sort((a, b) => a.etaSeconds - b.etaSeconds || b.energyMarginKwh - a.energyMarginKwh)
  const stale = !target || target.observationAgeSeconds > maxAge
  if (stale && input.nowSeconds + Math.min(input.currentTargetEtaSeconds, ...input.candidates.map(c => c.etaSeconds), Infinity) < input.deadlineSeconds) {
    return { action: 'refresh', target: null, reason: 'Landing information is stale while a refresh can still meet the deadline.', slackSeconds: slack }
  }
  if (feasible.length) {
    const next = feasible[0]
    return { action: 'divert', target: next.id, reason: `Diverting to ${next.id} preserves the deadline and energy buffer.`, slackSeconds: input.deadlineSeconds - input.nowSeconds - next.etaSeconds }
  }
  return { action: 'abort', target: null, reason: 'No planner-observable landing option can meet the deadline with the required energy buffer.', slackSeconds: slack }
}
