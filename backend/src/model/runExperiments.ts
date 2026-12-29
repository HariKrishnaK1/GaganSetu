import { performance } from 'node:perf_hooks'
import { runExperimentMatrix, runLateClosureExperiment, type ExperimentMode } from './experiments'

const modes: ExperimentMode[] = ['combined', 'schedule-only']
const results = modes.map(mode => {
  const startedAt = performance.now()
  const matrix = runExperimentMatrix(mode)
  return {
    mode,
    executionMilliseconds: Number((performance.now() - startedAt).toFixed(2)),
    ...matrix,
  }
})

console.log(JSON.stringify({
  nodeVersion: process.version, platform: process.platform, results, lateClosure: runLateClosureExperiment(),
}, null, 2))
