# Implementation Plan: SIWB Monorepo

## Overview

Merge `../siwb-ui` into this repository as a Yarn 1 workspaces monorepo (`apps/api`, `apps/ui`, `infra`). All work happens on a dedicated branch. `../siwb-ui` is never modified. Correctness is checked by running the existing tests, lints, and builds, so the plan has no new property tests.

## Tasks

- [x] 1. Prepare the migration branch
  - [x] 1.1 Create branch `chore/monorepo` from `main` and confirm the working tree is clean
    - Confirm `git -C ../siwb-ui status` is clean and note its HEAD commit and `git rev-list --count main` for later history checks
    - _Requirements: 13.1, 13.3_
  - [x] 1.2 Record a baseline of the current API checks
    - Run `yarn lint`, `yarn test`, `yarn build` at the current root and note any pre-existing failures
    - _Requirements: 4.1, 4.6, 13.4_

- [x] 2. Move the API into `apps/api`
  - [x] 2.1 Move API files with `git mv` in a single commit
    - Move `src`, `test`, `sample`, `package.json`, `tsconfig.json`, `jest.config.js`, `eslint.config.mjs`, `.prettierrc.js` into `apps/api`
    - Keep `infra`, `.github`, `.kiro`, `Dockerfile`, `.dockerignore`, `LICENSE`, `README.md`, `AGENTS.md`, `.yarn`, `.yarnrc.yml`, and `yarn.lock` at the root
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 13.2_
  - [x] 2.2 Update API config for the new location
    - In `apps/api/package.json`: rename to `simple-image-watermarking-web-api`, add `repository.directory`, remove `packageManager`
    - In `apps/api/tsconfig.json`: drop `infra` from `exclude`
    - In `apps/api/jest.config.js`: drop the `<rootDir>/infra/` ignore
    - _Requirements: 3.6, 4.5, 7.2_

- [x] 3. Create the workspace root
  - [x] 3.1 Write the root `package.json`
    - `private: true`, `workspaces: ["apps/api", "apps/ui"]`, `packageManager: yarn@1.22.19`
    - Scripts: `dev`, `dev:api`, `dev:ui`, `build`, `build:api`, `build:ui`, `lint`, `test`
    - Because the UI dev script is `serve`, run both dev servers through a small runner (a `dev` alias in the UI package or `concurrently`), and add the dependency only if needed
    - _Requirements: 3.1, 3.4, 3.5, 3.8_
  - [x] 3.2 Check the root Yarn setup
    - Confirm how the root `.yarnrc.yml` and `.yarn/releases` are used by Yarn 1, and keep one setup at the root
    - _Requirements: 7.4_

- [x] 4. Import the UI with history
  - [x] 4.1 Run `git subtree add --prefix=apps/ui ../siwb-ui main` without `--squash`
    - _Requirements: 2.1, 2.2, 13.3_
  - [x] 4.2 Verify history was preserved
    - Compare `git log --oneline -- apps/ui` count with the baseline from 1.1 and spot-check one commit's author, date, and message
    - _Requirements: 2.1, 2.2_
  - [x] 4.3 Clean up `apps/ui`
    - Delete `apps/ui/yarn.lock`, `.yarnrc`, `.yarn/`, `.github/`, and `.mergify.yml` after their content is merged elsewhere (tasks 5 and 8)
    - Remove `packageManager` from `apps/ui/package.json`
    - Keep the workspace name `siwb-ui` and do not edit `src/services/index.ts`
    - _Requirements: 2.3, 2.4, 3.2, 3.7, 5.6, 7.4, 12.4_

- [x] 5. Merge ignore and repository config files
  - [x] 5.1 Merge UI `.gitignore` and `.gitattributes` rules into the root files
    - Add Vite output (`dist`) and Cypress artifact patterns, and keep all existing root rules
    - _Requirements: 1.6, 7.1, 7.5_
  - [x] 5.2 Decide on `.gitpod.yml`
    - Ask the user whether to keep it. If kept, move it to the root with `yarn install --frozen-lockfile && yarn build`. If not, delete it
    - _Requirements: 7.1_

- [x] 6. Install and verify the workspaces
  - [x] 6.1 Regenerate `yarn.lock` with `yarn install` at the root
    - Review the diff for unexpected version churn and remove any per-app lockfile
    - _Requirements: 3.2, 3.3, 3.9_
  - [x] 6.2 Verify the API workspace
    - Run `yarn workspace simple-image-watermarking-web-api lint`, `test`, `build` and confirm output in `apps/api/dist`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_
  - [x] 6.3 Verify the UI workspace
    - Run `yarn workspace siwb-ui lint`, `build`, `test:unit`, and `test:e2e`
    - Fix only breakage caused by the move (paths, hoisting), and report pre-existing lint errors instead of fixing them
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 7.3_
  - [x] 6.4 Verify the root scripts
    - Run `yarn lint`, `yarn test`, `yarn build`, and confirm `dev:api` and `dev:ui` start
    - _Requirements: 3.4, 3.5, 5.5, 13.4_

- [x] 7. Update the Docker build
  - [x] 7.1 Rewrite the `Dockerfile` for the workspace layout
    - Build stage: copy root `package.json`, `yarn.lock`, both workspace manifests, install with `--frozen-lockfile`, copy `apps/api`, build it
    - Runtime stage: copy the root manifests, `apps/api/package.json`, `apps/api/dist`, and a stripped `apps/ui/package.json`, install production dependencies, run as non-root user, `CMD` starts the API workspace with `start-linux`
    - If `--frozen-lockfile` rejects the stripped manifest, fall back to a documented alternative and note it in the Dockerfile
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_
  - [x] 7.2 Update `.dockerignore`
    - Add `apps/ui`, `infra`, `**/node_modules`, `**/dist`, `**/coverage`, `**/uploads`, `.git`
    - _Requirements: 6.6_
  - [x] 7.3 Build and run the image
    - Run `docker build .`, start a container with `PORT=8888`, and check `GET /` responds. Confirm the runtime image has no UI dependencies
    - _Requirements: 6.3, 6.5, 13.5_

- [x] 8. Update workflows and automation
  - [x] 8.1 Update `.github/workflows/node.js.yml`
    - Add `api` and `ui` jobs on a Node 24.x and 26.x matrix, with `setup-node` `cache: yarn` and `yarn --frozen-lockfile` at the root
    - `api`: lint, test, build, Codecov upload from `apps/api/coverage`
    - `ui`: lint, build, `test:unit`, `test:e2e`
    - Keep `test-infra`, `docker-build` (hadolint and build), and `docker-push` with the root context. Add no UI deployment step
    - Path filters are optional and may be skipped in this task
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.10, 8.11_
  - [x] 8.2 Check `.github/workflows/deploy.yml`
    - Confirm the Docker context and `infra` working directory still match, and update paths only if needed
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_
  - [x] 8.3 Update the CodeQL workflow
    - Confirm it scans `apps/api` and `apps/ui` with no restrictive `paths`, and keep the weekly schedule
    - _Requirements: 10.1_
  - [x] 8.4 Update `.github/dependabot.yml`
    - Entries: `npm` at `/`, `npm` at `/infra`, `github-actions` at `/`, `docker` at `/`. Do not copy the UI Docker entry
    - _Requirements: 10.2, 10.3, 10.5_
  - [x] 8.5 Update `.mergify.yml`
    - Merge the UI Dependabot auto-merge rule only if the root file lacks an equivalent, and update required check names
    - _Requirements: 7.1, 10.4_

- [x] 9. Update documentation
  - [x] 9.1 Rewrite `README.md`
    - Cover layout, install, run, test, and build per workspace, environment variables (`ALLOWED_CORS`, `PORT`, `VITE_BACKEND`), the origin of `apps/ui` history, the hardcoded UI fallback URL warning, and the external UI host settings (root `apps/ui`, `yarn install --frozen-lockfile` at root, `yarn workspace siwb-ui build`, output `apps/ui/dist`)
    - _Requirements: 5.7, 11.1, 11.3, 11.4, 12.1, 12.2, 2.5_
  - [x] 9.2 Update `AGENTS.md`
    - Replace the Layout and Commands sections with the monorepo versions
    - _Requirements: 11.2_

- [~] 10. Final verification
  - [x] 10.1 Run the full verification matrix from `design.md`
    - `yarn install --frozen-lockfile`, `yarn lint`, `yarn test`, `yarn build` at the root, `docker build .`, and the `infra` build and tests from inside `infra`
    - Confirm `git ls-files` has no `node_modules`, `dist`, `coverage`, `uploads`, or `cdk.out`, and `git -C ../siwb-ui status` is unchanged
    - _Requirements: 1.6, 2.4, 13.3, 13.4, 13.5, 13.6_
  - [ ] 10.2 Open a pull request and list manual follow-ups for the maintainer
    - Update branch protection and required check names, repoint the external UI host to `apps/ui`, set `VITE_BACKEND` there, and archive the `siwb-ui` repository
    - _Requirements: 10.4, 12.1, 12.2, 11.4_

## Notes

- All tasks run on the `chore/monorepo` branch. `../siwb-ui` is read-only.
- The git operations in tasks 1 to 4 change the same working tree and must run one at a time.
- Task 5.2 needs a decision from the user about `.gitpod.yml`.
- Task 8.1 renames CI jobs. Branch protection and Mergify check names must be updated by the maintainer after merge (task 10.2).
- The UI fallback URL in `apps/ui/src/services/index.ts` is intentionally left unchanged.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2.1"] },
    { "id": 3, "tasks": ["2.2"] },
    { "id": 4, "tasks": ["3.1", "3.2"] },
    { "id": 5, "tasks": ["4.1"] },
    { "id": 6, "tasks": ["4.2", "4.3"] },
    { "id": 7, "tasks": ["5.1", "5.2"] },
    { "id": 8, "tasks": ["6.1"] },
    { "id": 9, "tasks": ["6.2", "6.3"] },
    { "id": 10, "tasks": ["6.4"] },
    { "id": 11, "tasks": ["7.1", "7.2", "8.1", "8.3", "8.4", "8.5"] },
    { "id": 12, "tasks": ["7.3", "8.2"] },
    { "id": 13, "tasks": ["9.1", "9.2"] },
    { "id": 14, "tasks": ["10.1"] },
    { "id": 15, "tasks": ["10.2"] }
  ]
}
```
