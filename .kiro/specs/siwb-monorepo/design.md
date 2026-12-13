# Design Document

## Overview

This design merges `siwb-ui` into `simple-image-watermarking-web` as a Yarn 1 workspaces monorepo. The API moves to `apps/api`, the UI is imported with history into `apps/ui`, and `infra/` stays at the root as a separate npm project. Workflows, Dockerfile, Dependabot, CodeQL, Mergify, and docs are updated to match.

Findings from the current repositories that shape the design:

- Both packages use Yarn 1 (`packageManager: yarn@1.22.19`) and TypeScript 6, so a hoisted single lockfile is feasible.
- The root has `.yarnrc.yml` and `.yarn/`. The UI has a `.yarnrc` with `yarn-path ".yarn/releases/yarn-1.22.22.cjs"` and its own `.yarn/`. Only one Yarn setup can live at the root.
- The UI reads its API URL from `VITE_BACKEND`, with a hardcoded App Runner fallback in `src/services/index.ts`.
- The UI repo CI runs build, `test:unit`, and Cypress `test:e2e` on Node 24.x and 25.x. It does not lint and does not deploy.
- `git filter-repo` is not installed on this machine. `git subtree add` is available with Git itself and keeps history.

## Architecture

### Target layout

```
/
├─ apps/
│  ├─ api/          # was repo root: src/, test/, sample/, package.json, tsconfig.json,
│  │                #   jest.config.js, eslint.config.mjs, .prettierrc.js
│  └─ ui/           # was siwb-ui (history preserved): src/, public/, cypress/, tests/, ...
├─ infra/           # unchanged, npm, not a workspace
├─ .github/         # workflows, dependabot.yml
├─ .kiro/
├─ .yarn/, .yarnrc.yml
├─ Dockerfile, .dockerignore, .gitignore, .gitattributes, .mergify.yml
├─ package.json     # private workspace root
├─ yarn.lock
├─ README.md, AGENTS.md, LICENSE
```

### Tooling decisions

| Decision | Choice | Reason |
| --- | --- | --- |
| Workspace manager | Yarn 1 workspaces | Both projects already use Yarn 1. No migration to Yarn Berry or pnpm. |
| History import | `git subtree add --prefix=apps/ui <siwb-ui path> main` (no `--squash`) | Keeps every commit, needs no extra tool. Commit hashes are rewritten and commit paths are prefixed. |
| API move | `git mv` of root files into `apps/api` in its own commit | Git detects renames, so `git log --follow` keeps working. |
| Dependency hoisting | Default Yarn 1 hoisting | Conflicts such as `eslint` 10.7 vs 10.16 install nested copies. No forced consolidation. |
| `infra` | Excluded from workspaces | It uses npm and `package-lock.json`, and CDK deploys it separately. |
| Per-app lint/format configs | Stay inside each app | Satisfies Requirement 7.2 and 7.3. |

### Root `package.json`

```json
{
  "name": "simple-image-watermarking-web",
  "private": true,
  "workspaces": ["apps/api", "apps/ui"],
  "scripts": {
    "dev": "yarn workspaces run dev",
    "dev:api": "yarn workspace simple-image-watermarking-web-api dev",
    "dev:ui": "yarn workspace siwb-ui serve",
    "build": "yarn workspaces run build",
    "build:api": "yarn workspace simple-image-watermarking-web-api build",
    "build:ui": "yarn workspace siwb-ui build",
    "lint": "yarn workspaces run lint",
    "test": "yarn workspace simple-image-watermarking-web-api test && yarn workspace siwb-ui test:unit"
  },
  "packageManager": "yarn@1.22.19"
}
```

Notes:

- `yarn workspaces run dev` fails for the UI because its script is `serve`. The root `dev` script therefore runs both servers through a small runner. Task 6 resolves this by choosing between adding a `dev` alias to the UI package or using `npm-run-all`/`concurrently`, and adds the dependency only if needed.
- The API workspace is renamed to `simple-image-watermarking-web-api`, because the root now takes the old name. This is internal and not published.
- The UI workspace keeps the name `siwb-ui` (Requirement 12.4).

### API workspace changes (`apps/api`)

- `package.json`: moved unchanged apart from `name`, `repository.directory`, and removing `packageManager` (set at the root).
- `tsconfig.json`: remove the `infra` entry from `exclude`, since `infra` is no longer a sibling directory of `src`. Paths `./src` and `./dist` are relative to the file, so they keep working.
- `jest.config.js`: remove the `<rootDir>/infra/` ignore.
- `eslint.config.mjs`, `.prettierrc.js`: moved unchanged.
- `build` script uses `shx rm -rf dist/ && tsc`, which works from the workspace directory.

### UI workspace changes (`apps/ui`)

- Remove `.git*` leftovers from the import, the duplicate `yarn.lock`, `.yarnrc`, and `.yarn/` once the root Yarn setup covers it.
- Remove `packageManager` from `package.json`.
- Move `.github/` contents of the UI into the root `.github/` (see CI design) and delete `apps/ui/.github`.
- Merge `.gitignore`, `.gitattributes` rules into the root files, and delete `apps/ui/.mergify.yml` after merging into root `.mergify.yml`.
- `.gitpod.yml`: move to the root with `init: yarn install --frozen-lockfile && yarn build`, or delete it if the maintainer no longer uses Gitpod. This is flagged as an open question.
- `apps/ui/src/services/index.ts` is not modified (Requirement 5.6).

### Dockerfile (API image)

Build context stays at the repository root, because the Lockfile and workspace manifests are there.

```dockerfile
FROM node:lts-alpine AS build
WORKDIR /app
COPY package.json yarn.lock ./
COPY apps/api/package.json apps/api/package.json
COPY apps/ui/package.json apps/ui/package.json
RUN yarn install --frozen-lockfile --focus --ignore-scripts
...
```

Yarn 1 supports `yarn install --focus` only for workspaces that sit inside a package directory, and it needs the workspace's sibling dependencies to be copied. This makes `--focus` unreliable in a root context. The chosen approach:

1. Build stage: copy the root `package.json`, `yarn.lock`, `apps/api/package.json`, and a stub `apps/ui/package.json`. Install with `yarn install --frozen-lockfile`. This also installs UI dependencies in the build stage, which is acceptable because the build stage is discarded.
2. Copy `apps/api` sources, then run `yarn workspace simple-image-watermarking-web-api build`.
3. Runtime stage: copy the root `package.json`, `yarn.lock`, `apps/api/package.json`, and `apps/api/dist`. Run `yarn install --production --frozen-lockfile`, which installs production dependencies of all workspaces, so the runtime stage uses a stripped `apps/ui/package.json` with no dependencies to avoid pulling UI packages (Requirement 6.3).

   The stripped manifest is generated in the build step (for example `node -e` that writes `{"name":"siwb-ui","version":"0.0.0","private":true}`) so the lockfile checksum for the workspaces still matches, since Yarn 1 only records external packages in `yarn.lock`.
4. Keep `adduser -D siwb`, `USER siwb`, and `CMD ["yarn", "workspace", "simple-image-watermarking-web-api", "start-linux"]`. Task 7 verifies that `--frozen-lockfile` accepts the stripped manifest, and falls back to `yarn install --production` without the stripped manifest approach if it doesn't.

`.dockerignore` adds `apps/ui`, `infra`, `**/node_modules`, `**/dist`, `**/coverage`, `**/uploads`, and `.git`.

### CI workflow (`.github/workflows/node.js.yml`)

Jobs:

| Job | Runs on | Steps |
| --- | --- | --- |
| `api` | PR, push `main`, tags `v*`; matrix Node 24.x, 26.x | checkout, `setup-node` with `cache: yarn`, `yarn --frozen-lockfile`, `yarn workspace ...-api lint`, `test`, `build`, Codecov upload from `apps/api/coverage` |
| `ui` | PR, push `main`; matrix Node 24.x, 26.x | same install, `yarn workspace siwb-ui lint`, `build`, `test:unit`, `test:e2e` |
| `test-infra` | PR | unchanged, uses `./infra` |
| `docker-build` | PR | hadolint and `docker build .` |
| `docker-push` | push, `needs: [api]` | unchanged except context |

Path filters: a `changes` job using `dorny/paths-filter` can gate `api`, `ui`, and `infra` jobs. Skipped jobs report a "skipped" status, which GitHub treats as passing for required checks. This is optional (Requirement 8.9). The initial implementation runs all jobs on every change, which is simpler, and path filters can be added later.

The UI repo triggered CI on every push to any branch. The merged workflow follows the API repo trigger (`main` push and pull requests), which avoids duplicate runs on PR branches.

### Deploy workflow (`deploy.yml`)

No behavior change. `build-image` already uses `context: .`, which stays the root. `deploy` already uses `working-directory: infra`. Only verify the Dockerfile path is still `./Dockerfile`.

### CodeQL, Dependabot, Mergify

- **CodeQL**: the existing workflow scans the whole repository. Confirm it does not restrict `paths`, and merge the UI repo schedule only if it differs. Autobuild is replaced by `build-mode: none` for JavaScript/TypeScript, which does not need a build.
- **Dependabot** (`.github/dependabot.yml`):
  - `npm` at `/` (covers both workspaces and the single lockfile).
  - `npm` at `/infra`.
  - `github-actions` at `/`.
  - `docker` at `/`.
  - Keep the UI repo's schedule (monthly npm, weekly actions) in `Asia/Jakarta` only if the root file already uses the same schedule. Otherwise keep the root schedule.
- **Mergify**: keep the root rules. Fold in the UI rule (auto-approve and merge Dependabot PRs) only if the root file lacks an equivalent. Update required check names to match the new job names.

### Documentation

- `README.md`: layout, prerequisites, root commands, per-app commands, environment variables (`ALLOWED_CORS`, `PORT`, `VITE_BACKEND`), origin of `apps/ui` history, the hardcoded UI fallback URL warning, and external UI host settings (root `apps/ui`, install `yarn install --frozen-lockfile` at root, build `yarn workspace siwb-ui build`, output `apps/ui/dist`).
- `AGENTS.md`: replace the Layout and Commands sections with the monorepo versions.

## Migration plan

All steps run on a new branch (for example `chore/monorepo`) and never touch `../siwb-ui`.

1. Create the branch from `main`.
2. Commit 1: `git mv` API files into `apps/api` (`src`, `test`, `sample`, `package.json`, `tsconfig.json`, `jest.config.js`, `eslint.config.mjs`, `.prettierrc.js`). Leave `infra`, `.github`, `.kiro`, `Dockerfile`, `LICENSE`, `README.md`, `AGENTS.md`, `.yarn`, `.yarnrc.yml` at the root. Keep `yarn.lock` at the root.
3. Commit 2: add the root `package.json` with workspaces and update the API manifest and config files.
4. Commit 3: `git subtree add --prefix=apps/ui ../siwb-ui main` (history preserved).
5. Commit 4: clean up `apps/ui` (see UI changes), merge ignore files and `.gitattributes`.
6. Commit 5: regenerate `yarn.lock` with `yarn install`, and check for unexpected version churn.
7. Commit 6: update Dockerfile and `.dockerignore`, then verify with `docker build`.
8. Commit 7: update workflows, Dependabot, Mergify, CodeQL.
9. Commit 8: update `README.md` and `AGENTS.md`.
10. Run the verification matrix, open a PR, and merge after CI passes.

## Correctness verification

Because this is a refactor, correctness is verified by running the existing tests and builds rather than by new property tests.

| Check | Command | Covers |
| --- | --- | --- |
| Install | `yarn install --frozen-lockfile` at root | 3.2, 3.3, 13.4 |
| API tests | `yarn workspace simple-image-watermarking-web-api test` | 4.1 to 4.5 |
| API lint and build | `... lint`, `... build` | 4.5, 4.6 |
| UI lint, build, unit | `yarn workspace siwb-ui lint`, `build`, `test:unit` | 5.1 to 5.3 |
| UI e2e | `yarn workspace siwb-ui test:e2e` | 5.4 |
| Root scripts | `yarn lint`, `yarn test`, `yarn build` | 3.4, 3.5, 13.4 |
| History | `git log --oneline -- apps/ui` count equals `git -C ../siwb-ui rev-list --count main`, plus one spot-check of author and date | 2.1, 2.2 |
| Docker | `docker build .`, then run the container with `PORT=8888` and `curl /` | 6.1 to 6.6, 13.5 |
| Infra | `npm i && npm run build` inside `infra` | 13.6 |
| UI repo untouched | `git -C ../siwb-ui status` is clean and HEAD unchanged | 13.3 |
| Hygiene | `git ls-files` contains no `node_modules`, `dist`, `coverage`, `uploads`, `.git` of the UI | 1.6, 2.4 |

## Risks and open questions

- **Dockerfile with workspaces**: the Yarn 1 stripped-manifest approach is the least certain part. A fallback is to install all workspaces in the runtime stage and prune, which adds image size.
- **Dependency version conflicts**: both apps use TypeScript, ESLint, and Prettier at slightly different versions. Hoisting can pick a version that breaks one tool. Mitigation: verification matrix, plus nested installs by Yarn when ranges do not overlap.
- **Required status checks**: renaming CI jobs changes the check names that branch protection and Mergify depend on. The maintainer must update branch protection settings in GitHub after the merge.
- **`.gitpod.yml`**: keep and update, or delete?
- **Root Yarn setup**: confirm the root `.yarnrc.yml` and `.yarn/releases` are used by Yarn 1 as intended. If the root uses a `yarn-path` setting, apply it to the merged repo and drop the UI's `.yarnrc`.
- **Old UI repository**: archive it after the merge. This is a manual GitHub step.
- **UI fallback URL**: the hardcoded App Runner URL may be stale. It is out of scope but documented.
