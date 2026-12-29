import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, runToCompletion } from './simulator'
import { readRunConfig } from './runFile'

describe('run settings import', () => {
  it('reproduces the outcome of a configured closure mission', () => {
    const config = { ...DEFAULT_CONFIG, updateSchedule: 'deadline-aware' as const, notificationDelay: 15 }
    const original = runToCompletion(config)
    const imported = readRunConfig(JSON.stringify({ project: 'GaganSetu', schemaVersion: 1, config, outcome: { target: 'P99' } }))
    expect(imported).toEqual(config)
    expect(runToCompletion(imported)).toEqual(original)
  })

  it('rejects invalid schedules and future versions', () => {
    expect(() => readRunConfig(JSON.stringify({ project: 'GaganSetu', config: { ...DEFAULT_CONFIG, updateSchedule: 'other' } })))
      .toThrow('Unknown status update schedule')
    expect(() => readRunConfig(JSON.stringify({ project: 'GaganSetu', schemaVersion: 2, config: DEFAULT_CONFIG })))
      .toThrow('unsupported')
  })
})
