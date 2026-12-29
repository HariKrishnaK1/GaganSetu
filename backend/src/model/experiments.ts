import { DEFAULT_CONFIG, runToCompletion, type Config, type RunStatus } from './simulator'
import { padById } from './network'

export type BaselinePolicy = 'reactive' | 'periodic' | 'oldest-information-first' | 'deadline-aware'
export type ExperimentMetric = {
  scenario: Config['scenario']
  policy: BaselinePolicy
  seed: number
  status: RunStatus
  success: boolean
  destinationReached: boolean
  returnedToOrigin: boolean
  closureReceivedAt: number | null
  missedDeadline: boolean
  openDestinationDiversion: boolean
  diversionAvoidedByReactive: boolean
  energyRemainingKwh: number
  updates: number
  statusChecksRequested: number
  runtimeSeconds: number
  target: string
  decisionAction: 'continue' | 'refresh' | 'divert' | 'abort'
}

export type ExperimentMode = 'combined' | 'schedule-only'
export type ExperimentOptions = { seed?: number; deadlineSeconds?: number; config?: Partial<Config>; mode?: ExperimentMode }
export type ExperimentAggregate = { policy: BaselinePolicy; runs: number; successRate: number; destinationReachRate: number; originReturns: number; deadlineMissRate: number; openDestinationDiversions: number; diversionsAvoidedByReactive: number; meanEnergyRemainingKwh: number; meanUpdates: number; meanStatusChecksRequested: number; meanRuntimeSeconds: number }

export type PolicyObservation = { id: string; observedAt: number; etaSeconds: number; feasible: boolean }

/** Policy-specific ordering used by the experiment controller. */
export function orderObservations(policy: BaselinePolicy, items: PolicyObservation[]): PolicyObservation[] {
  return [...items].sort((a, b) => policy === 'oldest-information-first'
    ? a.observedAt - b.observedAt || a.etaSeconds - b.etaSeconds
    : policy === 'periodic'
      ? a.etaSeconds - b.etaSeconds
      : Number(b.feasible) - Number(a.feasible) || a.etaSeconds - b.etaSeconds)
}

/** Run a deterministic, small baseline matrix suitable for the report. */
export function runBaselineExperiment(options: ExperimentOptions = {}): ExperimentMetric[] {
  const seed = options.seed ?? 2026
  const deadline = options.deadlineSeconds ?? 600
  const policies: BaselinePolicy[] = ['reactive', 'periodic', 'oldest-information-first', 'deadline-aware']
  const rows = policies.map((policy): Omit<ExperimentMetric, 'diversionAvoidedByReactive'> => {
    const config = { ...DEFAULT_CONFIG, notificationDelay: 15, ...options.config, deadlineSeconds: deadline }
    const state = runToCompletion(config, policy, options.mode === 'schedule-only' ? false : undefined)
    return {
      scenario: state.config.scenario, policy, seed, status: state.status, success: state.status === 'landed',
      destinationReached: state.status === 'landed' && state.target === state.config.destination,
      returnedToOrigin: state.status === 'landed' && state.target === state.config.origin,
      closureReceivedAt: state.events.find(event =>
        event.message === `Planner received: ${padById(state.config.destination).name} closed.`)?.time ?? null,
      missedDeadline: state.status !== 'landed' || state.time > deadline,
      openDestinationDiversion: state.diverted && state.status === 'landed' && state.actual[state.config.destination] === 'open',
      energyRemainingKwh: Number(state.energy.toFixed(4)), updates: state.updates,
      statusChecksRequested: state.statusChecksRequested,
      runtimeSeconds: Number(state.time.toFixed(4)), target: state.target,
      decisionAction: state.status !== 'landed' ? 'abort' : state.diverted ? 'divert' : 'continue',
    }
  })
  const reactive = rows.find(row => row.policy === 'reactive')
  const reactiveReachedOnTime = reactive?.destinationReached === true && !reactive.missedDeadline
  return rows.map(row => ({
    ...row,
    diversionAvoidedByReactive: row.openDestinationDiversion && reactiveReachedOnTime,
  }))
}

export function runLateClosureExperiment(): ExperimentMetric[] {
  return runBaselineExperiment({
    mode: 'schedule-only',
    deadlineSeconds: 650,
    config: { scenario: 'closure', closureAt: 575, notificationDelay: 15 },
  })
}

/** Execute the same fixed scenarios and seeds for every policy. */
export function runExperimentMatrix(mode: ExperimentMode = 'combined'): { metrics: ExperimentMetric[]; aggregates: ExperimentAggregate[] } {
  const metrics = [2026, 2027, 2028].flatMap(seed =>
    (['normal', 'closure'] as const).flatMap(scenario =>
      runBaselineExperiment({ mode, seed, deadlineSeconds: 600 - 50 * (seed - 2026),
        config: { scenario, closureAt: 135 + 100 * (seed - 2026) } })))
  const policies: BaselinePolicy[] = ['reactive', 'periodic', 'oldest-information-first', 'deadline-aware']
  const aggregates = policies.map(policy => {
    const rows = metrics.filter(row => row.policy === policy)
    const mean = (field: 'energyRemainingKwh' | 'updates' | 'runtimeSeconds' | 'statusChecksRequested') => rows.reduce((sum, row) => sum + row[field], 0) / rows.length
    return { policy, runs: rows.length, successRate: rows.filter(row => row.success).length / rows.length,
      destinationReachRate: rows.filter(row => row.destinationReached).length / rows.length,
      originReturns: rows.filter(row => row.returnedToOrigin).length,
      openDestinationDiversions: rows.filter(row => row.openDestinationDiversion).length,
      diversionsAvoidedByReactive: rows.filter(row => row.diversionAvoidedByReactive).length,
      deadlineMissRate: rows.filter(row => row.missedDeadline).length / rows.length,
      meanEnergyRemainingKwh: Number(mean('energyRemainingKwh').toFixed(4)), meanUpdates: Number(mean('updates').toFixed(4)),
      meanStatusChecksRequested: Number(mean('statusChecksRequested').toFixed(4)),
      meanRuntimeSeconds: Number(mean('runtimeSeconds').toFixed(4)) }
  })
  return { metrics, aggregates }
}
