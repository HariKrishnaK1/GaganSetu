import { describe, expect, it } from 'vitest'
import { decideDeadlineAction } from './deadlinePolicy'

const base = {
  nowSeconds: 100, deadlineSeconds: 300, currentTarget: 'P07',
  currentTargetEtaSeconds: 150, currentTargetMarginKwh: 4,
  candidates: [{ id: 'P07', reportedStatus: 'open' as const, observationAgeSeconds: 10, etaSeconds: 150, energyMarginKwh: 4, feasible: true }],
}

describe('deadline-aware planner policy', () => {
  it('continues when the current target is feasible before the deadline', () => {
    expect(decideDeadlineAction(base).action).toBe('continue')
  })
  it('diverts to the fastest feasible candidate when the current target misses', () => {
    const result = decideDeadlineAction({ ...base, currentTargetEtaSeconds: 250, candidates: [
      { ...base.candidates[0], etaSeconds: 250 },
      { id: 'P04', reportedStatus: 'open', observationAgeSeconds: 5, etaSeconds: 120, energyMarginKwh: 3, feasible: true },
    ] })
    expect(result).toMatchObject({ action: 'divert', target: 'P04' })
  })
  it('requests a refresh for stale information while time remains', () => {
    const result = decideDeadlineAction({ ...base, currentTargetEtaSeconds: 250, candidates: [{ ...base.candidates[0], observationAgeSeconds: 90 }] })
    expect(result.action).toBe('refresh')
  })
  it('aborts when no candidate can meet the deadline and buffer', () => {
    const result = decideDeadlineAction({ ...base, currentTargetEtaSeconds: 250, candidates: [{ ...base.candidates[0], etaSeconds: 250, energyMarginKwh: 0 }] })
    expect(result.action).toBe('abort')
  })
})
