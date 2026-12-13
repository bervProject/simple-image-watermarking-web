# simple-image-watermarking-web

Simple website to bring a hidden watermark into an image.

This repository is a Yarn 1 workspaces monorepo with the API, the UI, and the AWS infrastructure.

## Build Status

| Github Action | Coverage |
|:-------------:|:--------:|
| ![Node.js CI](https://github.com/bervProject/simple-image-watermarking-web/workflows/Node.js%20CI/badge.svg) | [![codecov](https://codecov.io/gh/bervProject/simple-image-watermarking-web/branch/master/graph/badge.svg)](https://codecov.io/gh/bervProject/simple-image-watermarking-web) |

## Layout

| Path | Package | Description |
| --- | --- | --- |
| `apps/api` | `simple-image-watermarking-web-api` | Express 5 + TypeScript API (Jimp, Jest). |
| `apps/ui` | `siwb-ui` | Vue 3 + Vite front end (Vitest, Cypress). |
| `infra` | (npm, not a workspace) | AWS CDK project for the ECS deployment. Install and run it from inside `infra/`. |

The root `package.json` is private and declares `apps/api` and `apps/ui` as workspaces. There is one `yarn.lock` at the root.

## Prerequisites

- Node.js (24.x or 26.x, as used in CI)
- Yarn 1 (`yarn@1.22.19`)

## Install

Run once from the repository root:

```sh
yarn install --frozen-lockfile
```

## Run, test, and build

All commands run from the repository root.

| Task | All workspaces | API | UI |
| --- | --- | --- | --- |
| Dev server | `yarn dev` (API and UI together) | `yarn dev:api` | `yarn dev:ui` |
| Build | `yarn build` | `yarn build:api` | `yarn build:ui` |
| Lint | `yarn lint` | `yarn workspace simple-image-watermarking-web-api lint` | `yarn workspace siwb-ui lint` |
| Test | `yarn test` (API Jest + UI unit tests) | `yarn workspace simple-image-watermarking-web-api test` | `yarn workspace siwb-ui test:unit` |

More per-workspace commands:

- API: `yarn workspace simple-image-watermarking-web-api start` runs the compiled build from `apps/api/dist`. `fix-lint` auto-fixes lint errors.
- UI: `yarn workspace siwb-ui preview` serves the production build. `yarn workspace siwb-ui test:e2e` runs Cypress against the dev server (`test:e2e:open` opens the Cypress UI).
- `yarn test` does not run the UI Cypress tests.

Build output goes to `apps/api/dist` and `apps/ui/dist`.

### Infra

```sh
cd infra
npm install
npm run build
```

### Docker (API image)

The `Dockerfile` at the root builds only the API. Use the repository root as the build context:

```sh
docker build -t siwb-api .
docker run --rm -p 8888:8888 siwb-api
```

## Environment variables

| Variable | Used by | Description |
| --- | --- | --- |
| `ALLOWED_CORS` | API | Allowed CORS origin. Default: `https://siwb.berviantoleo.my.id`. |
| `PORT` | API | Listen port. Default: `8888`. |
| `VITE_BACKEND` | UI | Base URL of the API. Read at build time by Vite. |

## How the UI reaches the API

The UI reads the API base URL from `VITE_BACKEND` (see `apps/ui/src/services/index.ts`). The Vite dev server has no proxy, so the browser calls the API directly.

**Development**

1. Start the API with the UI origin allowed. The Vite dev server listens on `http://localhost:5173`:

   ```sh
   ALLOWED_CORS=http://localhost:5173 yarn dev:api
   ```

   On PowerShell: `$env:ALLOWED_CORS="http://localhost:5173"; yarn dev:api`.
2. Start the UI with `VITE_BACKEND=http://localhost:8888` (for example in `apps/ui/.env.local`), then run `yarn dev:ui`.

Use the same two variables when running `yarn dev`.

**Production**

Set `VITE_BACKEND` to the public API URL when the UI is built, and set the API's `ALLOWED_CORS` to the UI's origin. Vite inlines `VITE_BACKEND` at build time, so changing it requires a rebuild.

> **Warning: stale fallback URL.** If `VITE_BACKEND` is not set, the UI falls back to a hardcoded AWS App Runner address, `https://rpwpe3dd5e.ap-southeast-1.awsapprunner.com`, in `apps/ui/src/services/index.ts`. This address may be stale or no longer served by this project. Always set `VITE_BACKEND` explicitly. The monorepo migration did not change this value.

## External UI hosting

The UI is not deployed by any workflow in this repository. If the UI is hosted on an external provider, use these settings:

| Setting | Value |
| --- | --- |
| Root directory | `apps/ui` |
| Install command | `yarn install --frozen-lockfile` (run from the workspace root, so the provider must be able to read the root `package.json` and `yarn.lock`) |
| Build command | `yarn workspace siwb-ui build` |
| Output directory | `apps/ui/dist` |
| Environment | Set `VITE_BACKEND` in the host's environment settings |

## History of `apps/ui`

`apps/ui` was imported with its full Git history from [bervProject/siwb-ui](https://github.com/bervProject/siwb-ui). That repository is superseded by this monorepo, and once the maintainer archives it, it is archived and no longer receives changes. Commit hashes were rewritten by the import, and file paths are prefixed with `apps/ui/`.

## Version History

### 2.0.0

* Migrate to Typescript (from js)
* Migrate to Express (from Restify)
* Migrate to Jimp (from OpenCV)

### 1.0.0

* Initial Publish
* Use Restify
* Use OpenCV

## Dependencies

1. Express (Server)
2. Jimp (Image Processing)
3. Vue 3 + Vite (UI)

## License

MIT
