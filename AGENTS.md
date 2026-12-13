# AGENTS.md

Simple Image Watermarking Web (SIWB): a Yarn 1 workspaces monorepo. It holds an Express 5 + TypeScript API that embeds and extracts hidden text watermarks in images using Jimp, a Vue 3 + Vite UI, and an AWS CDK infra project.

## Layout
- `apps/api` (package `simple-image-watermarking-web-api`): the API.
  - `src/index.ts`: Express app and routes (`GET /`, `POST /api/embed`, `POST /api/extract`). Exports the listening server for tests.
  - `src/embed.ts`, `src/decode.ts`: watermark embedding and extraction logic.
  - `src/middleware/rate-limit.ts`: rate limiting (`rate-limiter-flexible`).
  - `test/`: Jest tests (`embed.test.ts`, `decode.test.ts`, `e2e/`). `sample/` holds sample images.
  - `eslint.config.mjs`, `.prettierrc.js`, `jest.config.js`, `tsconfig.json`: API-only tooling config.
- `apps/ui` (package `siwb-ui`): Vue 3 + Vite front end, with Vitest unit tests and Cypress e2e tests. Its history was imported from `bervProject/siwb-ui`. `src/services/index.ts` reads `VITE_BACKEND` and has a hardcoded fallback URL. Do not change that fallback unless asked.
- `infra/`: separate AWS CDK project (ECS stack) with its own `package.json` and tests. It uses npm and is not a workspace. Install and run it from inside `infra/`.
- Root: `package.json` (private workspace root), single `yarn.lock`, `Dockerfile` (API image, build context is the root), `.dockerignore`, `README.md`.
- `.github/workflows/`: CI (`node.js.yml`), `deploy.yml`, CodeQL. No workflow deploys the UI.
- `.kiro/specs/`: specs, including `ecs-express-gateway-migration` and `siwb-monorepo`.
- `apps/*/dist`, `apps/api/coverage`, `apps/api/uploads`, `apps/*/node_modules`: generated or runtime output. Do not edit.

## Commands (Yarn, run from the repo root)
Root scripts:
- `yarn install --frozen-lockfile`: install all workspaces.
- `yarn dev`: run API and UI dev servers together (`concurrently`). `yarn dev:api` and `yarn dev:ui` run one each.
- `yarn build`: build both workspaces. `yarn build:api`, `yarn build:ui` build one.
- `yarn lint`: lint both workspaces.
- `yarn test`: API Jest tests, then UI unit tests. It does not run Cypress.

Per workspace (use `yarn workspace <name> <script>`):
- API (`simple-image-watermarking-web-api`):
  - `yarn workspace simple-image-watermarking-web-api dev`: ts-node-dev (default port 8888, or `PORT`).
  - `... build`: remove `dist/` and compile with `tsc`.
  - `... start`: run the compiled build in production mode (`start-linux` is the non-Windows variant used in Docker).
  - `... test`: Jest (ESM VM modules, coverage, 60s timeout).
  - `... lint` / `... fix-lint`: ESLint over `src` and `test`.
- UI (`siwb-ui`):
  - `yarn workspace siwb-ui serve`: Vite dev server (port 5173).
  - `yarn workspace siwb-ui build`: Vite production build to `apps/ui/dist`.
  - `yarn workspace siwb-ui preview`: serve the production build.
  - `yarn workspace siwb-ui test:unit`: Vitest (`vitest run`).
  - `yarn workspace siwb-ui test:e2e`: Cypress against the dev server (`test:e2e:open` for the interactive runner).
  - `yarn workspace siwb-ui lint`: ESLint.
- Infra: `cd infra`, then `npm install`, `npm run build`, `npm test`.

## Conventions
- API Prettier: semicolons, single quotes, trailing commas `all`, 2-space indent. API ESLint config is `apps/api/eslint.config.mjs`. The UI has its own ESLint config in `apps/ui`. Keep each config scoped to its workspace.
- Environment: `ALLOWED_CORS` sets the API CORS origin (default `https://siwb.berviantoleo.my.id`). `PORT` sets the API listen port. `VITE_BACKEND` sets the UI's API base URL at build time.
- Uploads use multer into `apps/api/uploads/` (relative to the API working directory) with an 8 MB limit. Keep that limit and the rate limiter when changing routes.
- Add or update tests for behavior changes: API tests in `apps/api/test/`, UI unit tests in `apps/ui/tests/unit/`.
- Keep one `yarn.lock` at the root. Do not add lockfiles inside `apps/*`.
