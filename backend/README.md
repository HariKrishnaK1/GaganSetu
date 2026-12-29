# Simulation and routing logic

This folder holds GaganSetu's non-UI logic:

- `src/model/network.ts`: hypothetical pads, permitted corridors, geographic calculations, and route finding.
- `src/model/simulator.ts`: configuration, flight state, status updates, energy calculations, diversions, and scenario evaluation.

Despite the folder name, this is not a running backend server. These TypeScript modules are bundled into the frontend and execute in the browser. Do not place credentials or private server-only data here.

Run development, build and lint commands from the project root. The shared TypeScript configuration includes this folder. Frontend imports use the `@backend/` alias; model modules use relative imports internally.

Set `ARCHIVE_TOKEN` on the server to a random secret of at least 32 characters. Team members enter it under Scenario results → MongoDB Atlas Archive. The browser keeps it in memory until reload. All team members using the shared token can access all archived runs.

For a single Node deployment, run `npm ci`, `npm run build`, then `npm run server`. The Node process serves both the frontend and API. Configure `PORT`, `MONGODB_URI`, and `ARCHIVE_TOKEN` on the host and use HTTPS for the public endpoint. For a separately hosted frontend, set its build-time `VITE_API_BASE_URL` to the API origin and include the frontend origin in the server's `ALLOWED_ORIGINS`. Keep the archive token out of Vite variables.
