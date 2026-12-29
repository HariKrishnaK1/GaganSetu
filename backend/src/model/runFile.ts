import { DEFAULT_CONFIG, validateConfig, type Config } from './simulator'

export const MAX_RUN_FILE_BYTES = 5 * 1024 * 1024

export function readRunConfig(text: string): Config {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new Error('Choose a valid GaganSetu JSON export.')
  }
  if (!value || typeof value !== 'object' || !('project' in value) || value.project !== 'GaganSetu' ||
      !('config' in value) || !value.config || typeof value.config !== 'object' || Array.isArray(value.config))
    throw new Error('This file does not contain GaganSetu mission settings.')
  if ('schemaVersion' in value && value.schemaVersion !== 1)
    throw new Error('This run file version is unsupported.')

  const raw = value.config as Record<string, unknown>
  const keys = [...Object.keys(DEFAULT_CONFIG), 'updateSchedule']
  const config = Object.fromEntries(keys.filter(key => Object.hasOwn(raw, key)).map(key => [key, raw[key]])) as Config
  // Early exports predate the configurable deadline.
  if (!Object.hasOwn(raw, 'deadlineSeconds')) config.deadlineSeconds = DEFAULT_CONFIG.deadlineSeconds
  validateConfig(config)
  return config
}
