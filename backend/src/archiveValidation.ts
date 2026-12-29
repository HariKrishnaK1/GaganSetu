import { PADS } from './model/network'

const padIds = new Set(PADS.map((pad) => pad.id))
const finiteNonNegative = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const coordinate = (value: unknown, limit: number) => typeof value === 'number' && Math.abs(value) <= limit
const isPoint = (value: unknown) => isRecord(value) && coordinate(value.lat, 90) && coordinate(value.lng, 180)

export function validateMissionArchivePayload(payload: unknown): string | null {
  if (!isRecord(payload)) return 'Expected a mission archive object.'
  const config = payload.config
  const outcome = payload.outcome
  if (!isRecord(config) || !isRecord(outcome)) return 'Missing required config or outcome fields.'
  if (payload.title !== undefined && (typeof payload.title !== 'string' || payload.title.length > 200)) return 'Title must be a string of at most 200 characters.'
  if (typeof config.origin !== 'string' || !padIds.has(config.origin)) return 'Invalid departure pad.'
  if (typeof config.destination !== 'string' || !padIds.has(config.destination)) return 'Invalid destination pad.'
  if (config.origin === config.destination) return 'Departure and destination pads must differ.'
  if (config.scenario !== 'normal' && config.scenario !== 'closure') return 'Invalid scenario.'
  if (typeof config.fleetMode !== 'boolean') return 'Invalid fleet mode.'
  const numericConfig = ['initialBattery', 'capacityKwh', 'speedKmh', 'cruiseKwhPerKm', 'takeoffKwh', 'landingKwh', 'reserveKwh', 'windSpeedKmh', 'windDirectionDeg', 'notificationDelay', 'closureAt', 'deadlineSeconds']
  if (config.updateSchedule !== undefined &&
      !['reactive', 'periodic', 'oldest-information-first', 'deadline-aware'].some(schedule => schedule === config.updateSchedule))
    return 'Invalid status update schedule.'
  if (numericConfig.some((key) => !finiteNonNegative(config[key]))) return 'Configuration contains an invalid numeric value.'
  if ((config.initialBattery as number) > 100 || config.capacityKwh === 0 || config.speedKmh === 0 || config.cruiseKwhPerKm === 0) return 'Configuration contains an unsupported aircraft value.'
  if ((config.windDirectionDeg as number) > 360) return 'Wind direction must be between 0 and 360 degrees.'
  if (typeof outcome.status !== 'string' || !['ready', 'flying', 'landed', 'blocked', 'infeasible'].includes(outcome.status)) return 'Invalid outcome status.'
  if (typeof outcome.target !== 'string' || !padIds.has(outcome.target)) return 'Invalid outcome target pad.'
  for (const key of ['durationSeconds', 'distanceKm', 'energyLeftKwh']) if (!finiteNonNegative(outcome[key])) return 'Outcome contains an invalid numeric value.'
  if (typeof outcome.diverted !== 'boolean') return 'Invalid diversion outcome.'
  if (outcome.failure !== null && typeof outcome.failure !== 'string') return 'Invalid failure description.'
  if (payload.events !== undefined && (!Array.isArray(payload.events) || payload.events.length > 5000)) return 'Events must be an array of at most 5000 items.'
  if (payload.history !== undefined && (!Array.isArray(payload.history) || payload.history.length > 10000)) return 'History must be an array of at most 10000 points.'
  if (payload.fleet !== undefined && (!Array.isArray(payload.fleet) || payload.fleet.length > 100)) return 'Fleet must be an array of at most 100 vehicles.'
  if (Array.isArray(payload.events) && payload.events.some(event => !isRecord(event) ||
    !Number.isSafeInteger(event.id) || !finiteNonNegative(event.id) || !finiteNonNegative(event.time) ||
    !['info', 'warning', 'success', 'error'].some(type => type === event.type) || typeof event.message !== 'string'))
    return 'Invalid mission event.'
  if (Array.isArray(payload.history) && payload.history.some(point => !isPoint(point)))
    return 'Invalid mission history point.'
  const pnr = payload.pnr
  if (pnr != null && (!isRecord(pnr) || !finiteNonNegative(pnr.distanceKm) || !isPoint(pnr.position) ||
    typeof pnr.isPast !== 'boolean' || !Number.isFinite(pnr.marginAtPnr)))
    return 'Invalid point of no return.'
  if (Array.isArray(payload.fleet) && payload.fleet.some(vehicle => !isRecord(vehicle) ||
    typeof vehicle.id !== 'string' || typeof vehicle.callsign !== 'string' ||
    !['ready', 'flying', 'landed', 'blocked', 'infeasible'].some(status => status === vehicle.status) ||
    typeof vehicle.target !== 'string' || !padIds.has(vehicle.target) || typeof vehicle.diverted !== 'boolean' ||
    !['energy', 'distance', 'altitudeMeters'].every(key => finiteNonNegative(vehicle[key]))))
    return 'Invalid fleet vehicle.'
  return null
}
