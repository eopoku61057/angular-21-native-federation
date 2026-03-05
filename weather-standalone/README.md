# Weather Standalone -- Angular 21 + Native Federation

A standalone Angular 21 application configured as a **Native Federation dynamic-host**. It lives inside the monorepo alongside the multi-project workspace (`projects/shell` + `projects/weather-remote`) and the .NET API, but has its own `package.json`, `angular.json`, and `node_modules`.

## Project Structure

```
weather-standalone/
├── federation.config.js          # Native Federation host config
├── public/
│   └── federation.manifest.json  # Maps remote names to URLs
├── src/
│   ├── main.ts                   # Phase 1: initFederation() then bootstrap
│   ├── bootstrap.ts              # Phase 2: bootstrapApplication()
│   └── app/
│       ├── app.ts                # Root component with nav + router-outlet
│       ├── app.config.ts         # provideRouter, provideHttpClient
│       ├── app.routes.ts         # loadRemoteModule for remote MFE
│       ├── models/               # WeatherForecast interface
│       ├── services/             # WeatherService (calls .NET API)
│       └── components/
│           └── dashboard/        # Weather card grid
├── angular.json                  # NF builder wrapping esbuild
└── package.json
```

## How to Run

This app runs on **port 4300** and expects:
- The **.NET Weather API** on `https://localhost:7250` (from the monorepo root)
- The **weather-remote** MFE on `http://localhost:4201` (from the monorepo root)

From the **monorepo root** (`weather-mfe/`):

```bash
# Terminal 1 -- .NET API
npm run start:api

# Terminal 2 -- Weather Remote MFE
npm run start:remote

# Terminal 3 -- This standalone app
cd weather-standalone
npm install   # first time only
npm start
```

Open **http://localhost:4300**.

## Why a Standalone App in the Same Monorepo?

This demonstrates two different ways to set up Native Federation hosts:

| Aspect | Shell (multi-project workspace) | Weather Standalone |
|--------|--------------------------------|--------------------|
| Structure | Sub-project under `projects/shell` | Independent app at `weather-standalone/` |
| `angular.json` root | `"root": "projects/shell"` | `"root": ""` |
| `federation.config.js` | `projects/shell/federation.config.js` | `weather-standalone/federation.config.js` |
| `federation.manifest.json` | `projects/shell/public/` | `weather-standalone/public/` |
| Port | 4200 | 4300 |
| `node_modules` | Shared from monorepo root | Own `node_modules` inside `weather-standalone/` |

Both hosts point at the **same remote** (`weather-remote` on port 4201). The remote has no knowledge of which host is loading it. This proves that Native Federation remotes are truly host-agnostic.

## Native Federation Configuration

### `main.ts` -- Two-Phase Bootstrap

```typescript
import { initFederation } from '@angular-architects/native-federation';

initFederation('federation.manifest.json')
  .catch((err) => console.error(err))
  .then((_) => import('./bootstrap'))
  .catch((err) => console.error(err));
```

`initFederation` must complete before Angular boots so the browser import map is registered. This ensures shared dependencies like `@angular/core` are loaded exactly once.

### `federation.config.js` -- Sharing Rules

```javascript
const { withNativeFederation, shareAll } = require('@angular-architects/native-federation/config');

module.exports = withNativeFederation({
  name: 'weather-standalone',
  shared: {
    ...shareAll({ singleton: true, strictVersion: true, requiredVersion: 'auto' }),
  },
  skip: ['rxjs/ajax', 'rxjs/fetch', 'rxjs/testing', 'rxjs/webSocket'],
  features: { ignoreUnusedDeps: true },
});
```

### `federation.manifest.json` -- Remote Discovery

```json
{
  "weather-remote": "http://localhost:4201/remoteEntry.json"
}
```

### `app.routes.ts` -- Dynamic Remote Loading

```typescript
{
  path: 'weather-detail',
  loadComponent: () =>
    loadRemoteModule('weather-remote', './Component').then(
      (m) => m.WeatherDetailComponent
    ),
}
```

### `angular.json` -- Build Pipeline

The NF builder wraps the standard esbuild builder:

- `build` uses `@angular-architects/native-federation:build`, delegating to `weather-standalone:esbuild`
- `serve` does the same for the dev server, delegating to `weather-standalone:serve-original`
- The `esbuild` target uses `@angular/build:application` (Angular 21's default builder)
- `es-module-shims` is added as a polyfill for import map support in all browsers
