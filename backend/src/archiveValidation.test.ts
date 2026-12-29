import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, createSimulation } from './model/simulator'
import { validateMissionArchivePayload } from './archiveValidation'

function validPayload() {
  const state = createSimulation(DEFAULT_CONFIG)
  return {
    config: state.config,
    outcome: {
      status: state.status,
      target: state.target,
      durationSeconds: state.time,
      distanceKm: state.distance,
      energyLeftKwh: state.energy,
      diverted: state.diverted,
      failure: state.failure,
    },
    events: state.events,
    history: state.history,
    pnr: state.pnr,
    fleet: [],
  }
}

describe('mission archive validation', () => {
  it('rejects malformed nested records and missing bodies', () => {
    expect(validateMissionArchivePayload(null)).toBe('Expected a mission archive object.')
    expect(validateMissionArchivePayload({ ...validPayload(), events: [null] })).toBe('Invalid mission event.')
    expect(validateMissionArchivePayload({ ...validPayload(), history: [{ lat: 91, lng: 78 }] })).toBe('Invalid mission history point.')
    expect(validateMissionArchivePayload({ ...validPayload(), pnr: { distanceKm: 2 } })).toBe('Invalid point of no return.')
    expect(validateMissionArchivePayload({ ...validPayload(), fleet: [{}] })).toBe('Invalid fleet vehicle.')
  })
  it('accepts a complete simulation payload', () => {
    expect(validateMissionArchivePayload(validPayload())).toBeNull()
  })

  it('rejects unknown pads and invalid numeric values', () => {
    const payload = validPayload()
    payload.config.origin = 'P99'
    expect(validateMissionArchivePayload(payload)).toBe('Invalid departure pad.')

    payload.config.origin = DEFAULT_CONFIG.origin
    payload.config.capacityKwh = Number.NaN
    expect(validateMissionArchivePayload(payload)).toBe('Configuration contains an invalid numeric value.')
  })

  it('rejects unsupported outcome data and oversized collections', () => {
    const payload = validPayload()
    ;(payload.outcome as { status: unknown }).status = 'unknown'
    expect(validateMissionArchivePayload(payload)).toBe('Invalid outcome status.')

    const valid = validPayload()
    valid.history = Array.from({ length: 10001 }, () => ({ lat: 17, lng: 78 }))
    expect(validateMissionArchivePayload(valid)).toBe('History must be an array of at most 10000 points.')
  })
})
