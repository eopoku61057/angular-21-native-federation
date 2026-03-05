# Angular 21 Native Federation Monorepo

A monorepo demonstrating **micro-frontend architecture** with **Angular 21**, **@angular-architects/native-federation**, and a **.NET Minimal API** backend -- all served over HTTPS.

It contains **two independent host applications** and **one shared remote**, proving that Native Federation remotes are host-agnostic.

---

## Monorepo Structure

```
weather-mfe/                          (repo root)
│
├── projects/                          # Angular multi-project workspace
│   ├── shell/                         # HOST 1 (port 4200)
│   │   ├── federation.config.js
│   │   ├── public/federation.manifest.json
│   │   └── src/
│   │       ├── main.ts / bootstrap.ts
│   │       └── app/
│   │           ├── app.routes.ts      # loadRemoteModule('weather-remote')
│   │           ├── services/          # WeatherService
│   │           └── components/home/   # Dashboard
│   │
│   └── weather-remote/                # REMOTE MFE (port 4201)
│       ├── federation.config.js       # exposes ./Component
│       └── src/
│           └── app/components/weather-detail/
│
├── weather-standalone/                # HOST 2 (port 4300) -- independent app
│   ├── federation.config.js
│   ├── public/federation.manifest.json
│   ├── angular.json                   # Own build config
│   ├── package.json                   # Own dependencies
│   └── src/
│       ├── main.ts / bootstrap.ts
│       └── app/
│           ├── app.routes.ts          # loadRemoteModule('weather-remote')
│           ├── services/              # WeatherService
│           └── components/dashboard/
│
├── api/
│   └── WeatherApi/                    # .NET Minimal API (HTTPS port 7250)
│       ├── Program.cs                 # CORS + /api/weather
│       └── Properties/launchSettings.json
│
├── angular.json                       # Workspace config (shell + remote)
├── package.json                       # Workspace dependencies + scripts
└── README.md                          # This file
```

---

## Prerequisites

| Tool | Version |
|------|---------|
| Node.js | 22.x |
| npm | 10.x |
| Angular CLI | 21.x |
| .NET SDK | 9.x or 10.x |

---

## Quick Start

Open **four terminals** from the repo root:

```bash
# Terminal 1 -- .NET API (HTTPS on port 7250)
npm run start:api

# Terminal 2 -- Weather Remote MFE (port 4201)
npm run start:remote

# Terminal 3 -- Shell Host (port 4200)
npm run start:shell

# Terminal 4 -- Standalone Host (port 4300)
cd weather-standalone
npm install   # first time only
npm start
```

| App | URL |
|-----|-----|
| Shell Host | http://localhost:4200 |
| Standalone Host | http://localhost:4300 |
| .NET API | https://localhost:7250/api/weather |

Both hosts load the **same** `WeatherDetailComponent` from the remote on port 4201.

> If your browser shows an HTTPS certificate warning, run `dotnet dev-certs https --trust` once.

---

## How Native Federation Works

### The Problem It Solves

Angular 21 uses **esbuild** (not Webpack). Traditional Module Federation is a Webpack plugin and doesn't work with esbuild. **Native Federation** replaces it using **browser-native ESM** and **import maps** -- no Webpack required.

### The Two-Phase Bootstrap

Native Federation splits `main.ts` into two steps so import maps are registered before any Angular code loads.

**Phase 1 -- `main.ts` (Federation Initialization):**

```typescript
import { initFederation } from '@angular-architects/native-federation';

initFederation('federation.manifest.json')
  .catch((err) => console.error(err))
  .then((_) => import('./bootstrap'))
  .catch((err) => console.error(err));
```

1. Fetches `federation.manifest.json` to discover remote entry points
2. Downloads each remote's `remoteEntry.json` for exposed module metadata
3. Builds a browser import map so shared dependencies resolve to a single copy
4. Only then dynamically `import('./bootstrap')`

**Phase 2 -- `bootstrap.ts` (Angular Bootstrap):**

```typescript
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(App, appConfig).catch((err) => console.error(err));
```

Standard Angular 21 standalone bootstrap. The split ensures `@angular/core` and friends are loaded once, not duplicated.

---

## Host Configuration

### `federation.manifest.json` -- Remote Discovery

```json
{
  "weather-remote": "http://localhost:4201/remoteEntry.json"
}
```

Both hosts use the same manifest content. The `dynamic-host` type means URLs can be changed at runtime without rebuilding.

### `federation.config.js` -- Sharing Rules

```javascript
const { withNativeFederation, shareAll } = require('@angular-architects/native-federation/config');

module.exports = withNativeFederation({
  name: 'shell',   // or 'weather-standalone'

  shared: {
    ...shareAll({ singleton: true, strictVersion: true, requiredVersion: 'auto' }),
  },

  skip: ['rxjs/ajax', 'rxjs/fetch', 'rxjs/testing', 'rxjs/webSocket'],

  features: { ignoreUnusedDeps: true },
});
```

| Setting | Purpose |
|---------|---------|
| `shareAll` | Shares all `package.json` dependencies with remotes at runtime |
| `singleton: true` | One instance per shared package -- prevents "multiple Angular" errors |
| `strictVersion: true` | Enforces version compatibility between host and remotes |
| `requiredVersion: 'auto'` | Reads versions from `package.json` automatically |
| `skip` | Excludes Node-only RxJS modules from bundling |
| `ignoreUnusedDeps` | Skips unused dependencies for faster builds |

### `angular.json` -- Build Pipeline

The `ng add` schematic rewires `angular.json` to use NF builders:

```json
"build": {
  "builder": "@angular-architects/native-federation:build",
  "configurations": {
    "production": { "target": "shell:esbuild:production" },
    "development": { "target": "shell:esbuild:development", "dev": true }
  }
}
```

The NF builder wraps `@angular/build:application` (esbuild). It runs the standard build first, then post-processes output to generate `remoteEntry.json`, shared dependency chunks, and import map metadata.

---

## Remote Configuration

### `federation.config.js` -- Exposing Modules

```javascript
module.exports = withNativeFederation({
  name: 'weather-remote',

  exposes: {
    './Component':
      './projects/weather-remote/src/app/components/weather-detail/weather-detail.component.ts',
  },

  shared: {
    ...shareAll({ singleton: true, strictVersion: true, requiredVersion: 'auto' }),
  },
  // ...
});
```

`exposes` declares what the remote publishes. The key `'./Component'` is the public name referenced by hosts.

### How Hosts Load the Remote

In each host's `app.routes.ts`:

```typescript
import { loadRemoteModule } from '@angular-architects/native-federation';

{
  path: 'weather-detail',
  loadComponent: () =>
    loadRemoteModule('weather-remote', './Component').then(
      (m) => m.WeatherDetailComponent
    ),
}
```

When a user navigates to `/weather-detail`:
1. Angular's router calls `loadComponent`
2. `loadRemoteModule` looks up the import map for `weather-remote` + `./Component`
3. Fetches the chunk from `http://localhost:4201/...`
4. Resolves and renders `WeatherDetailComponent` inside `<router-outlet>`

---

## .NET API -- HTTPS and CORS

### `Program.cs` -- CORS Setup

```csharp
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAngularApps", policy =>
    {
        policy.WithOrigins(
                "http://localhost:4200",   // Shell host
                "http://localhost:4201",   // Remote MFE
                "http://localhost:4300"    // Standalone host
            )
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

app.UseHttpsRedirection();
app.UseCors("AllowAngularApps");
```

| Setting | Purpose |
|---------|---------|
| `WithOrigins(...)` | Explicitly lists allowed origins (never `AllowAnyOrigin` in production) |
| `AllowAnyHeader()` | Permits `Content-Type`, `Authorization`, and custom headers |
| `AllowAnyMethod()` | Permits GET, POST, PUT, DELETE |
| Middleware order | `UseCors()` after `UseHttpsRedirection()`, before endpoints |

### `launchSettings.json` -- HTTPS Kestrel Config

```json
{
  "profiles": {
    "https": {
      "applicationUrl": "https://localhost:7250;http://localhost:5250"
    }
  }
}
```

Trust the dev certificate: `dotnet dev-certs https --trust`

### Weather API Endpoint

`GET /api/weather` returns 7 days of random forecasts:

```json
[
  { "date": "2026-03-06", "temperatureC": 22, "temperatureF": 71, "summary": "Warm", "icon": "☀️" }
]
```

---

## Two Hosts, One Remote

| | Shell (workspace host) | Standalone host |
|---|---|---|
| Location | `projects/shell/` | `weather-standalone/` |
| Port | 4200 | 4300 |
| `angular.json` root | `projects/shell` | `""` (app root) |
| `federation.config.js` | `projects/shell/federation.config.js` | `weather-standalone/federation.config.js` |
| `node_modules` | Shared from repo root | Own `node_modules` |
| Same remote? | Yes -- `weather-remote` on 4201 | Yes -- `weather-remote` on 4201 |

This proves the core Native Federation principle: **remotes are host-agnostic**. Any NF host can load the same remote as long as the shared dependency versions are compatible and the `federation.manifest.json` points to the correct `remoteEntry.json` URL.

---

## NPM Scripts (repo root)

| Script | Command |
|--------|---------|
| `npm run start:shell` | `ng serve shell` (port 4200) |
| `npm run start:remote` | `ng serve weather-remote` (port 4201) |
| `npm run start:api` | `dotnet run --project api/WeatherApi --launch-profile https` (port 7250) |
| `npm run build:shell` | `ng build shell` |
| `npm run build:remote` | `ng build weather-remote` |

For the standalone app, run `npm start` from `weather-standalone/`.

---

## Key Concepts Summary

| Concept | File | Purpose |
|---------|------|---------|
| Federation init | `main.ts` | Registers import maps before Angular boots |
| Remote discovery | `federation.manifest.json` | Maps remote names to `remoteEntry.json` URLs |
| Sharing config | `federation.config.js` | `shareAll` ensures one copy of Angular, RxJS, etc. |
| Module exposure | Remote `federation.config.js` | `exposes` declares what the remote publishes |
| Remote loading | Host `app.routes.ts` | `loadRemoteModule()` + Angular `loadComponent` |
| CORS | .NET `Program.cs` | `WithOrigins(...)` allows Angular origins |
| HTTPS | `launchSettings.json` | Kestrel on `https://localhost:7250` |
| Build pipeline | `angular.json` | NF builder wraps esbuild, generates federation artifacts |

Native Federation is **build-tool agnostic** -- it outputs standard ESM chunks and an import map, which the browser resolves natively. This is why it works with Angular 21's esbuild-based builder without needing Webpack.
