import { describe, expect, it } from 'vitest'
import { orderObservations, runBaselineExperiment, runExperimentMatrix, runLateClosureExperiment } from './experiments'
import { DEFAULT_CONFIG, runToCompletion } from './simulator'

describe('reproducible baseline experiments', () => {
  it('records the first closure receipt and distinguishes late diversion from a blocked arrival', () => {
    const [reactive, periodic, oldest, deadlineAware] = runLateClosureExperiment()
    expect(reactive).toMatchObject({ status: 'landed', closureReceivedAt: 590, missedDeadline: true })
    expect(periodic).toMatchObject({ status: 'blocked', closureReceivedAt: null })
    expect(oldest).toMatchObject({ status: 'blocked', closureReceivedAt: null })
    expect(deadlineAware).toMatchObject({ status: 'landed', closureReceivedAt: 590, missedDeadline: true })
  }, 20000)
  it('uses a shared diversion rule across schedules in the controlled comparison', () => {
    const options = { config: { scenario: 'normal' as const }, deadlineSeconds: 550 }
    const rows = runBaselineExperiment({ ...options, mode: 'schedule-only' })
    expect(rows.every(row => row.destinationReached && row.missedDeadline && !row.returnedToOrigin)).toBe(true)
    expect(new Set(rows.map(row => row.runtimeSeconds)).size).toBe(1)
  })
  it('receives the same closure at different times under a shared transport delay', () => {
    const config = { ...DEFAULT_CONFIG, closureAt: 135, notificationDelay: 15 }
    const received = (schedule: 'reactive' | 'periodic') =>
      runToCompletion(config, schedule).events.find(e => e.message.startsWith('Planner received:'))?.time
    expect(received('reactive')).toBe(150)
    expect(received('periodic')).toBe(215)
    const reactive = runToCompletion(config, 'reactive')
    const periodic = runToCompletion(config, 'periodic')
    expect(reactive.statusChecksRequested).toBe(0)
    expect(reactive.updates).toBe(1)
    expect(periodic.statusChecksRequested).toBe(20)
  })
  it('returns all named policies with deterministic metrics', () => {
    const a = runBaselineExperiment({ seed: 7 })
    const b = runBaselineExperiment({ seed: 7 })
    expect(a).toEqual(b)
    expect(a.map(x => x.policy)).toEqual(['reactive', 'periodic', 'oldest-information-first', 'deadline-aware'])
    expect(a.every(x => Number.isFinite(x.energyRemainingKwh) && Number.isFinite(x.runtimeSeconds))).toBe(true)
    expect(a.every(x => ['continue', 'refresh', 'divert', 'abort'].includes(x.decisionAction))).toBe(true)
  })
  it('uses oldest observation order only for the oldest-information policy', () => {
    const items = [{ id: 'new', observedAt: 20, etaSeconds: 1, feasible: true }, { id: 'old', observedAt: 2, etaSeconds: 10, feasible: true }]
    expect(orderObservations('oldest-information-first', items).map(x => x.id)).toEqual(['old', 'new'])
    expect(orderObservations('periodic', items).map(x => x.id)).toEqual(['new', 'old'])
  })
  it('covers every policy over both scenarios and three fixed seeds', () => {
    const result = runExperimentMatrix()
    expect(result.metrics).toHaveLength(24)
    expect(result.aggregates.every(row => row.runs === 6 && row.successRate >= 0 && row.successRate <= 1)).toBe(true)
    const returnRun = result.metrics.find(row => row.policy === 'deadline-aware' &&
      row.scenario === 'normal' && row.seed === 2027)
    expect(returnRun).toMatchObject({ success: true, returnedToOrigin: true, destinationReached: false,
      openDestinationDiversion: true, diversionAvoidedByReactive: false })
  }, 20000)
})
