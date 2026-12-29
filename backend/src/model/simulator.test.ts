import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CONFIG,
  advanceSimulation,
  alternatives,
  changePadStatus,
  createSimulation,
  hasActiveFlights,
  runToCompletion,
  startSimulation,
} from './simulator'

describe('GaganSetu simulation invariants', () => {
  it('requests a fresh report for a stale target without putting off a feasible diversion', () => {
    const config = { ...DEFAULT_CONFIG, scenario: 'normal' as const,
      updateSchedule: 'deadline-aware' as const, deadlineSeconds: 900, notificationDelay: 15 }
    const state = advanceSimulation(startSimulation(createSimulation(config)), 100)
    state.observations[config.destination] = { status: 'closed', observedAt: 0, receivedAt: 15 }
    const replanned = advanceSimulation(state, 0)
    expect(replanned.target).not.toBe(config.destination)
    expect(replanned.pending).toContainEqual({
      pad: config.destination, status: 'open', observedAt: 100, deliverAt: 115,
    })
  })
  it('blocks departure from a closed origin before take-off energy is spent', () => {
    const initial = createSimulation(DEFAULT_CONFIG)
    const closed = changePadStatus(initial, DEFAULT_CONFIG.origin, 'closed')
    const result = startSimulation(closed)

    expect(result.status).toBe('blocked')
    expect(result.distance).toBe(0)
    expect(result.energy).toBe(initial.energy)
    expect(result.failure).toContain('Departure pad')
  })

  it('produces the same default closure outcome across playback step sizes', () => {
    const outcomes = [0.1, 1, 10, 3600].map((step) => {
      let state = startSimulation(createSimulation(DEFAULT_CONFIG))
      while (hasActiveFlights(state) && state.time < 3600) {
        state = advanceSimulation(state, step)
      }
      return {
        status: state.status,
        target: state.target,
        time: state.time,
        distance: state.distance,
        energy: state.energy,
      }
    })

    for (const outcome of outcomes.slice(1)) {
      expect(outcome.status).toBe(outcomes[0].status)
      expect(outcome.target).toBe(outcomes[0].target)
      expect(outcome.time).toBeCloseTo(outcomes[0].time, 4)
      expect(outcome.distance).toBeCloseTo(outcomes[0].distance, 4)
      expect(outcome.energy).toBeCloseTo(outcomes[0].energy, 4)
    }
  })

  it('lands with the required reserve on an available pad', () => {
    const result = runToCompletion({ ...DEFAULT_CONFIG, scenario: 'normal' })

    expect(result.status).toBe('landed')
    expect(result.actual[result.target]).toBe('open')
    expect(result.energy).toBeGreaterThanOrEqual(DEFAULT_CONFIG.reserveKwh)
    expect(result.failure).toBeNull()
  })

  it('delays a closure observation instead of exposing the actual state immediately', () => {
    const configured = { ...DEFAULT_CONFIG, notificationDelay: 30 }
    let state = startSimulation(createSimulation(configured))
    state = advanceSimulation(state, configured.closureAt)

    expect(state.actual[configured.destination]).toBe('closed')
    expect(state.observations[configured.destination].status).toBe('open')
    expect(state.pending.some((message) => message.pad === configured.destination)).toBe(true)
  })

  it('does not display a pad as feasible when another fleet vehicle reserved it', () => {
    const configured = { ...DEFAULT_CONFIG, fleetMode: true }
    const state = startSimulation(createSimulation(configured))
    const reservedByOther = Object.entries(state.padReservations).find(([, ids]) => ids.some((id) => id !== 'GS-01'))

    expect(reservedByOther).toBeDefined()
    const [pad] = reservedByOther!
    const option = alternatives(state, true).find((candidate) => candidate.id === pad)

    expect(option?.feasible).toBe(false)
  })
})
