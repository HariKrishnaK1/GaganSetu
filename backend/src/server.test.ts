import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG } from './model/simulator'

it('serves health and validates authenticated archive requests before checking persistence', async () => {
  const token = 'local-test-token-for-archive-http-checks'
  vi.stubEnv('VERCEL', '1')
  vi.stubEnv('MONGODB_URI', '')
  vi.stubEnv('ARCHIVE_TOKEN', token)
  try {
    const { default: app } = await import('./server')
    const server = app.listen(0, '127.0.0.1')
    try {
      await once(server, 'listening')
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
      const health = await fetch(base + '/api/health')
      expect(health.status).toBe(200)
      expect(await health.json()).toMatchObject({ status: 'ok', database: { status: 'unconfigured' } })

      const request = (body: unknown, credential?: string) => fetch(base + '/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(credential ? { Authorization: `Bearer ${credential}` } : {}) },
        body: JSON.stringify(body),
      })
      expect((await request({})).status).toBe(401)
      const rejected = await request({ config: DEFAULT_CONFIG, outcome: {
        status: 'ready', target: DEFAULT_CONFIG.destination, durationSeconds: 0, distanceKm: 0,
        energyLeftKwh: 20, diverted: false, failure: null,
      }, history: [{ lat: 91, lng: 78 }] }, token)
      expect(rejected.status).toBe(400)
      expect(await rejected.json()).toMatchObject({ error: 'Invalid mission history point.' })
      const unknown = await fetch(base + '/api/unknown')
      expect(unknown.status).toBe(404)
      expect(await unknown.json()).toMatchObject({ ok: false })
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    }
  } finally {
    vi.unstubAllEnvs()
  }
}, 20000)
