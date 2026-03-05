# Weather MFE -- Angular 21 + Native Federation + .NET API

A micro-frontend application built with **Angular 21**, **@angular-architects/native-federation**, and a **.NET Minimal API** backend that serves weather forecast data over HTTPS.

## Architecture

```
weather-mfe/
├── projects/
│   ├── shell/                    # HOST app (port 4200)
│   │   ├── federation.config.js  # Native Federation host config
│   │   ├── public/
│   │   │   └── federation.manifest.json  # Maps remote names to URLs
│   │   └── src/
│   │       ├── main.ts           # Initializes federation, then loads bootstrap.ts
│   │       ├── bootstrap.ts      # Standard Angular bootstrapApplication()
│   │       └── app/
│   │           ├── app.config.ts       # provideRouter, provideHttpClient
│   │           ├── app.routes.ts       # loadRemoteModule for the remote MFE
│   │           ├── models/             # WeatherForecast interface
│   │           ├── services/           # WeatherService (calls .NET API)
│   │           └── components/home/    # Dashboard with forecast cards
│   │
│   └── weather-remote/           # REMOTE MFE (port 4201)
│       ├── federation.config.js  # Exposes WeatherDetailComponent
│       └── src/
│           ├── main.ts           # initFederation() then bootstrap.ts
│           ├── bootstrap.ts
│           └── app/
│               └── components/weather-detail/  # Exposed to the shell
│
├── api/
│   └── WeatherApi/               # .NET Minimal API (HTTPS port 7250)
│       ├── Program.cs            # CORS + /api/weather endpoint
│       └── Properties/
│           └── launchSettings.json  # HTTPS Kestrel config
│
├── angular.json                  # Workspace config with NF builders
└── package.json                  # Workspace scripts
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

## How to Run

Open **three terminals** from the workspace root (`weather-mfe/`):

```bash
# Terminal 1 -- .NET API (HTTPS on port 7250)
npm run start:api

# Terminal 2 -- Weather Remote MFE (port 4201)
npm run start:remote

# Terminal 3 -- Shell Host (port 4200)
npm run start:shell
```

Then open **http://localhost:4200** in your browser.

> If your browser shows an HTTPS certificate warning for the .NET API, run `dotnet dev-certs https --trust` once.

---

## How Native Federation Works

### The Problem It Solves

Angular 21 uses **esbuild** as its build tool. Traditional Module Federation is a Webpack plugin and does not work with esbuild. Native Federation replaces it by using **browser-native ESM (ECMAScript Modules)** and **import maps** -- no Webpack required.

### The Two-Phase Bootstrap

Native Federation splits `main.ts` into two steps to ensure import maps are registered before any Angular code is loaded.

**Phase 1 -- Federation Initialization (`main.ts`):**

```typescript
import { initFederation } from '@angular-architects/native-federation';

initFederation('federation.manifest.json')
  .catch((err) => console.error(err))
  .then((_) => import('./bootstrap'))
  .catch((err) => console.error(err));
```

This does the following:
1. Fetches `federation.manifest.json` to discover all remote entry points
2. Downloads each remote's `remoteEntry.json` to learn what modules it exposes
3. Builds a browser import map that maps shared dependencies to a single copy
4. Only after all of this completes does it dynamically `import('./bootstrap')`

**Phase 2 -- Angular Bootstrap (`bootstrap.ts`):**

```typescript
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(App, appConfig).catch((err) => console.error(err));
```

This is the standard Angular 21 standalone bootstrap. The split is necessary because import maps **must** be registered before any Angular code is imported, otherwise shared singletons (like `@angular/core`) would be loaded twice.

---

## Host Configuration (Shell)

### `federation.manifest.json` -- Remote Discovery

```json
{
  "weather-remote": "http://localhost:4201/remoteEntry.json"
}
```

A JSON map of `remoteName` to `remoteEntryURL`. The shell fetches this at startup. The `dynamic-host` type means these URLs can be changed at runtime without rebuilding. In production, update these to your deployed CDN/server URLs.

### `federation.config.js` -- Sharing Rules

```javascript
const { withNativeFederation, shareAll } = require('@angular-architects/native-federation/config');

module.exports = withNativeFederation({
  name: 'shell',

  shared: {
    ...shareAll({ singleton: true, strictVersion: true, requiredVersion: 'auto' }),
  },

  skip: [
    'rxjs/ajax',
    'rxjs/fetch',
    'rxjs/testing',
    'rxjs/webSocket',
  ],

  features: {
    ignoreUnusedDeps: true,
  },
});
```

| Setting | Purpose |
|---------|---------|
| `shareAll` | Shares every dependency from `package.json` with remotes at runtime. Both host and remote use a single copy of `@angular/core`, `@angular/router`, `rxjs`, etc. |
| `singleton: true` | Ensures only one instance of each shared package exists, preventing "multiple Angular" errors |
| `strictVersion: true` | Enforces version compatibility between host and remotes |
| `requiredVersion: 'auto'` | Reads the required version from `package.json` automatically |
| `skip` | Excludes packages not needed at runtime (Node-only RxJS modules) |
| `ignoreUnusedDeps` | Skips dependencies not actually imported, improving build performance |

### `angular.json` -- Build Pipeline

The `ng add` schematic rewires `angular.json` to use Native Federation builders:

```json
"build": {
  "builder": "@angular-architects/native-federation:build",
  "configurations": {
    "production": { "target": "shell:esbuild:production" },
    "development": { "target": "shell:esbuild:development", "dev": true }
  }
},
"serve": {
  "builder": "@angular-architects/native-federation:build",
  "options": {
    "target": "shell:serve-original:development",
    "rebuildDelay": 500,
    "dev": true
  }
}
```

The NF builder wraps around the standard `@angular/build:application` (esbuild) builder. It runs the esbuild build first (via `target`) and then post-processes the output to:
1. Generate `remoteEntry.json`
2. Create shared dependency chunks
3. Write the import map metadata

---

## Remote Configuration (Weather Remote)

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

The `exposes` block declares which modules the remote makes available. The key `'./Component'` is the public name, and the value is the file path. The host references this exact key when loading.

### How the Host Loads the Remote

In the shell's `app.routes.ts`:

```typescript
import { loadRemoteModule } from '@angular-architects/native-federation';

export const routes: Routes = [
  { path: '', component: HomeComponent, pathMatch: 'full' },
  {
    path: 'weather-detail',
    loadComponent: () =>
      loadRemoteModule('weather-remote', './Component').then(
        (m) => m.WeatherDetailComponent
      ),
  },
  { path: '**', redirectTo: '' },
];
```

When a user navigates to `/weather-detail`:
1. Angular's router calls `loadComponent`
2. `loadRemoteModule('weather-remote', './Component')` looks up the import map
3. It fetches the chunk from `http://localhost:4201/...` and resolves the `WeatherDetailComponent` export
4. Angular renders the component inside the shell's `<router-outlet>`

---

## .NET API -- HTTPS and CORS Configuration

### `Program.cs` -- CORS Setup

```csharp
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAngularApps", policy =>
    {
        policy.WithOrigins(
                "http://localhost:4200",   // Shell (host) dev server
                "http://localhost:4201"    // Weather-remote (MFE) dev server
            )
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

// ...
app.UseHttpsRedirection();
app.UseCors("AllowAngularApps");
```

CORS is mandatory because the Angular apps run on ports 4200/4201 while the .NET API runs on port 7250. Without CORS, the browser blocks cross-origin requests.

| Setting | Purpose |
|---------|---------|
| `WithOrigins(...)` | Explicitly lists allowed origins. Never use `AllowAnyOrigin()` in production. |
| `AllowAnyHeader()` | Permits `Content-Type`, `Authorization`, and custom headers |
| `AllowAnyMethod()` | Permits GET, POST, PUT, DELETE, etc. |
| Middleware order | `UseCors()` must come after `UseHttpsRedirection()` and before endpoint mapping |

### `launchSettings.json` -- HTTPS Kestrel Config

```json
{
  "profiles": {
    "https": {
      "commandName": "Project",
      "applicationUrl": "https://localhost:7250;http://localhost:5250",
      "environmentVariables": {
        "ASPNETCORE_ENVIRONMENT": "Development"
      }
    }
  }
}
```

When you run `dotnet run --launch-profile https`, Kestrel binds to:
- **`https://localhost:7250`** -- what the Angular apps call
- **`http://localhost:5250`** -- HTTP fallback, automatically redirected to HTTPS by `UseHttpsRedirection()`

The .NET SDK generates a self-signed dev certificate automatically. Trust it with:

```bash
dotnet dev-certs https --trust
```

### Weather API Endpoint

The endpoint at `GET /api/weather` returns 7 days of randomly generated forecasts:

```json
[
  {
    "date": "2026-03-06",
    "temperatureC": 22,
    "temperatureF": 71,
    "summary": "Warm",
    "icon": "☀️"
  }
]
```

---

## NPM Scripts

| Script | Command |
|--------|---------|
| `npm run start:shell` | `ng serve shell` (port 4200) |
| `npm run start:remote` | `ng serve weather-remote` (port 4201) |
| `npm run start:api` | `dotnet run --project api/WeatherApi --launch-profile https` (port 7250) |
| `npm run build:shell` | `ng build shell` |
| `npm run build:remote` | `ng build weather-remote` |

---

## Key Concepts Summary

| Concept | File | Purpose |
|---------|------|---------|
| Federation init | `main.ts` | Registers import maps before Angular boots |
| Remote discovery | `federation.manifest.json` | Maps remote names to their `remoteEntry.json` URLs |
| Sharing config | `federation.config.js` | `shareAll` ensures one copy of Angular, RxJS, etc. |
| Module exposure | Remote `federation.config.js` | `exposes` declares what the remote publishes |
| Remote loading | Host `app.routes.ts` | `loadRemoteModule()` + Angular `loadComponent` |
| CORS | .NET `Program.cs` | `WithOrigins(...)` allows Angular origins |
| HTTPS | `launchSettings.json` | Kestrel serves on `https://localhost:7250` |
| Build pipeline | `angular.json` | NF builder wraps esbuild, generates federation artifacts |

Native Federation is **build-tool agnostic** -- it does not patch Webpack like traditional Module Federation. Instead, it outputs standard ESM chunks and an import map, which the browser resolves natively. This is why it works seamlessly with Angular 21's esbuild-based builder.
