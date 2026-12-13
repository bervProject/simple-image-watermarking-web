# Requirements Document

## Introduction

SIWB is currently split across two repositories: this repository (`simple-image-watermarking-web`, an Express 5 + TypeScript API using Jest and Yarn 1) and `siwb-ui` (`bervProject/siwb-ui`, a Vue 3 + Vite front end using Vitest, Cypress, and Yarn 1). This feature merges both into one monorepo so that one repository, one clone, and one set of workflows cover the API, the UI, and the infrastructure.

Decisions already made:

- Layout: Yarn workspaces with `apps/api`, `apps/ui`, and `infra` at the repository root.
- The UI's Git history is preserved when it is imported.
- CI covers lint, test, and build for the UI. UI deployment is unchanged and out of scope.
- `infra` remains a separate npm-based CDK project, outside the Yarn workspaces.

## Glossary

- **Monorepo**: The `simple-image-watermarking-web` repository after the merge, containing the API, the UI, and the infra project.
- **API_App**: The Express 5 + TypeScript service, located at `apps/api` after the merge.
- **UI_App**: The Vue 3 + Vite front end previously in `siwb-ui`, located at `apps/ui` after the merge.
- **Infra_Project**: The AWS CDK project in `infra/`, which has its own `package.json` and uses npm.
- **Workspace_Root**: The top-level `package.json` that declares the Yarn workspaces and delegates scripts.
- **UI_Repository**: The original `bervProject/siwb-ui` Git repository.
- **CI_Workflow**: The GitHub Actions workflow `.github/workflows/node.js.yml`.
- **Deploy_Workflow**: The GitHub Actions workflow `.github/workflows/deploy.yml`.
- **API_Image**: The Docker image built from the API_App and pushed to the registries.
- **Lockfile**: The single `yarn.lock` at the Workspace_Root.

## Requirements

### Requirement 1: Repository layout

**User story:** As a maintainer, I want the API, UI, and infra in one predictable structure, so that I can find and change any part of SIWB in one place.

#### Acceptance Criteria

1. THE Monorepo SHALL contain the API_App at `apps/api`.
2. THE Monorepo SHALL contain the UI_App at `apps/ui`.
3. THE Monorepo SHALL contain the Infra_Project at `infra`.
4. THE Monorepo SHALL keep `.kiro/`, `.github/`, `AGENTS.md`, and `README.md` at the repository root.
5. THE API_App SHALL retain its `src/`, `test/`, and `sample/` directories with the same relative structure it has today.
6. THE Monorepo SHALL exclude `dist/`, `coverage/`, `uploads/`, `node_modules/`, and `cdk.out/` from version control for every project.

### Requirement 2: UI import with history

**User story:** As a maintainer, I want the UI's commit history kept, so that blame and log remain useful after the merge.

#### Acceptance Criteria

1. WHEN the UI_App is imported, THE Monorepo SHALL include every commit of the UI_Repository `main` branch, rewritten so that its files live under `apps/ui`.
2. WHEN the UI_App is imported, THE Monorepo SHALL preserve the author, date, and message of each imported commit.
3. THE Monorepo SHALL contain no files from the UI_Repository root outside `apps/ui`, except those deliberately merged into root configuration under Requirement 3 and Requirement 7.
4. THE Monorepo SHALL NOT import the UI_Repository `.git` directory, `node_modules/`, or build output as files.
5. WHEN the import is complete, THE Monorepo documentation SHALL state the UI_Repository URL as the origin of `apps/ui` history.

### Requirement 3: Yarn workspaces

**User story:** As a developer, I want to install and run everything from the repository root, so that I handle the project as a single unit.

#### Acceptance Criteria

1. THE Workspace_Root SHALL declare `apps/api` and `apps/ui` as Yarn workspaces and SHALL be marked `private`.
2. THE Monorepo SHALL contain one Lockfile at the Workspace_Root and SHALL NOT contain a `yarn.lock` inside `apps/api` or `apps/ui`.
3. WHEN `yarn install --frozen-lockfile` runs at the Workspace_Root, THE Monorepo SHALL install the dependencies of both the API_App and the UI_App.
4. THE Workspace_Root SHALL provide `dev`, `build`, `lint`, and `test` scripts that run the corresponding script in each workspace.
5. THE Workspace_Root SHALL provide scripts to run a single workspace, including `dev:api`, `dev:ui`, `build:api`, and `build:ui`.
6. THE API_App SHALL keep its existing script names (`dev`, `build`, `start`, `start-linux`, `lint`, `fix-lint`, `test`) so they run inside `apps/api` with unchanged behavior.
7. THE UI_App SHALL keep its existing script names (`serve`, `build`, `preview`, `test:unit`, `test:e2e`, `lint`) so they run inside `apps/ui` with unchanged behavior.
8. THE Monorepo SHALL pin one Yarn version through `packageManager` at the Workspace_Root.
9. WHERE the API_App and the UI_App both declare the same dev tool (for example TypeScript, ESLint, or Prettier), THE Monorepo SHALL keep each workspace's working version unless the tools are explicitly consolidated.

### Requirement 4: API behavior preserved

**User story:** As an API consumer, I want the API to behave exactly as before the move, so that the restructuring is invisible to me.

#### Acceptance Criteria

1. WHEN `yarn test` runs in `apps/api`, THE API_App SHALL pass all existing Jest tests, including `test/e2e`.
2. THE API_App SHALL expose `GET /`, `POST /api/embed`, and `POST /api/extract` with unchanged request and response behavior.
3. THE API_App SHALL keep the 8 MB upload limit and the rate limiter on the upload routes.
4. THE API_App SHALL keep the `ALLOWED_CORS` and `PORT` environment variable behavior.
5. WHEN `yarn build` runs in `apps/api`, THE API_App SHALL write its compiled output to `apps/api/dist`.
6. WHEN `yarn lint` runs in `apps/api`, THE API_App SHALL lint `src` and `test` with the existing ESLint and Prettier configuration and report no new errors.

### Requirement 5: UI behavior preserved

**User story:** As a UI developer, I want the UI to build and test as it did in its own repository, so that the move does not break my workflow.

#### Acceptance Criteria

1. WHEN `yarn build` runs in `apps/ui`, THE UI_App SHALL produce a Vite production build.
2. WHEN `yarn test:unit` runs in `apps/ui`, THE UI_App SHALL pass all existing Vitest tests.
3. WHEN `yarn lint` runs in `apps/ui`, THE UI_App SHALL report no new lint errors.
4. WHEN `yarn test:e2e` runs in `apps/ui`, THE UI_App SHALL run the existing Cypress tests against the dev server.
5. WHEN the UI_App runs in development mode, THE UI_App SHALL be able to reach the API_App running from `apps/api`.
6. THE UI_App SHALL keep reading the API base URL from `VITE_BACKEND`, and the merge SHALL NOT change the fallback URL in `apps/ui/src/services/index.ts`.
7. THE README SHALL flag that the UI fallback URL is a hardcoded AWS App Runner address, so the maintainer can decide separately whether it is still valid.

### Requirement 6: Docker image for the API

**User story:** As a maintainer, I want the API image to be built from the monorepo exactly as before, so that the ECS deployment keeps working.

#### Acceptance Criteria

1. THE Monorepo SHALL provide a Dockerfile that builds the API_App into the API_Image.
2. WHEN the API_Image is built, THE Dockerfile SHALL install dependencies using the Lockfile and `--frozen-lockfile`.
3. WHEN the API_Image is built, THE Dockerfile SHALL build only the API_App and its workspace dependencies, and SHALL NOT include UI_App sources or UI dependencies in the runtime stage.
4. THE API_Image SHALL run as a non-root user.
5. WHEN a container starts from the API_Image, THE API_Image SHALL start the API_App with `NODE_ENV=production` on the configured `PORT`.
6. THE `.dockerignore` file SHALL exclude `node_modules`, `dist`, `coverage`, `uploads`, `infra`, and `apps/ui` from the Docker build context.

### Requirement 7: Shared tooling and ignore files

**User story:** As a developer, I want one set of editor and ignore configuration at the root, so that tooling behaves consistently.

#### Acceptance Criteria

1. THE Monorepo SHALL merge the UI_Repository `.gitignore`, `.gitattributes`, and `.mergify.yml` rules into the root equivalents, without removing existing root rules.
2. THE Monorepo SHALL keep `.prettierrc.js` and `eslint.config.mjs` scoped to `apps/api`, and SHALL keep the UI ESLint configuration scoped to `apps/ui`.
3. WHEN ESLint runs in one workspace, THE Monorepo SHALL NOT apply the other workspace's configuration to it.
4. THE Monorepo SHALL keep `.yarn/releases` and `.yarnrc.yml` valid for the Workspace_Root and SHALL NOT retain a conflicting `.yarnrc` inside `apps/ui`.
5. THE `.dockerignore` and `.gitignore` files SHALL ignore the UI_App's Vite build output and Cypress artifacts.

### Requirement 8: CI workflow

**User story:** As a maintainer, I want CI to check both apps on every pull request, so that regressions in either are caught before merge.

#### Acceptance Criteria

1. WHEN a pull request targets `main`, THE CI_Workflow SHALL run lint, test, and build for the API_App.
2. WHEN a pull request targets `main`, THE CI_Workflow SHALL run lint, build, unit test (`test:unit`), and Cypress e2e test (`test:e2e`) for the UI_App.
3. WHEN a push to `main` occurs, THE CI_Workflow SHALL run the same API_App and UI_App jobs.
4. THE CI_Workflow SHALL install dependencies once per job using `yarn --frozen-lockfile` at the Workspace_Root.
5. THE CI_Workflow SHALL run both the API_App job and the UI_App job on a Node.js matrix of 24.x and 26.x.
6. THE CI_Workflow SHALL cache Yarn dependencies through `actions/setup-node` with `cache: yarn` and SHALL NOT use the deprecated `::set-output` command.
7. THE CI_Workflow SHALL upload API_App coverage from `apps/api/coverage` to Codecov.
8. WHEN a pull request targets `main`, THE CI_Workflow SHALL keep the Infra_Project build job and the Dockerfile lint and build job, using the updated paths.
9. WHERE a change touches only one app or `infra`, THE CI_Workflow SHALL be permitted to skip jobs for the unaffected apps through path filters, provided every required check still reports a status.
10. THE CI_Workflow SHALL NOT include a UI deployment step.
11. THE CI_Workflow SHALL keep pushing the API_Image to Docker Hub and GHCR on pushes, with the build context at the Workspace_Root.

### Requirement 9: Deployment workflow unchanged in outcome

**User story:** As a maintainer, I want the AWS deployment to keep working after the merge, so that releases are not interrupted.

#### Acceptance Criteria

1. WHEN a push to `main` occurs, THE Deploy_Workflow SHALL build and push the API_Image to ECR with the existing tag scheme.
2. WHEN the API_Image is pushed, THE Deploy_Workflow SHALL deploy `SiwbEcsStack` from `infra` with the `imageTag` parameter set to the commit SHA tag.
3. THE Deploy_Workflow SHALL keep using `infra` as the working directory and npm for the Infra_Project.
4. THE Deploy_Workflow SHALL NOT deploy the UI_App.
5. IF the Dockerfile build context or path changes, THEN THE Deploy_Workflow SHALL reference the updated paths.

### Requirement 10: Other workflows and automation

**User story:** As a maintainer, I want security scanning and dependency automation to cover the whole monorepo, so that the UI is not left unscanned.

#### Acceptance Criteria

1. THE CodeQL workflow SHALL analyze both `apps/api` and `apps/ui` sources.
2. THE Dependabot configuration SHALL declare update entries for the Workspace_Root Yarn workspaces, the Infra_Project npm project, GitHub Actions, and the root Dockerfile.
5. THE Dependabot configuration SHALL NOT carry over the UI_Repository Docker entry, because the UI_Repository has no Dockerfile.
3. THE Dependabot configuration SHALL group or schedule updates so that the Lockfile is updated by a single entry for the Yarn workspaces.
4. THE Mergify configuration SHALL reference the required status check names produced by the updated CI_Workflow.

### Requirement 11: Documentation

**User story:** As a new contributor, I want clear instructions for the monorepo, so that I can run everything without guessing.

#### Acceptance Criteria

1. THE `README.md` SHALL describe the monorepo layout and how to install, run, test, and build each workspace from the Workspace_Root.
2. THE `AGENTS.md` SHALL describe the updated layout, commands, and conventions, including `apps/api`, `apps/ui`, and `infra`.
3. THE `README.md` SHALL document how the UI_App is configured to reach the API_App in development and in production.
4. THE Monorepo documentation SHALL state that the UI_Repository is archived or superseded after the merge, if the maintainer archives it.

### Requirement 12: External UI hosting

**User story:** As a maintainer, I want to know what to change in the UI's hosting after the merge, so that the UI keeps deploying.

#### Acceptance Criteria

1. THE README SHALL document the settings an external UI host needs after the merge: root directory `apps/ui`, install command `yarn install --frozen-lockfile` from the Workspace_Root, build command `yarn workspace siwb-ui build`, and output directory `apps/ui/dist`.
2. THE README SHALL document that `VITE_BACKEND` is set in the UI host's environment settings.
3. THE migration SHALL NOT add UI deployment steps to any workflow.
4. THE UI_App workspace name SHALL remain `siwb-ui`.

### Requirement 13: Safe migration

**User story:** As a maintainer, I want the migration to be reversible and verifiable, so that I can recover if something breaks.

#### Acceptance Criteria

1. THE migration SHALL be performed on a dedicated branch and SHALL NOT modify `main` directly.
2. THE migration SHALL move API files using `git mv` or an equivalent that preserves file history.
3. THE migration SHALL NOT modify the UI_Repository at `../siwb-ui`.
4. WHEN the migration is complete, THE Monorepo SHALL pass `yarn install --frozen-lockfile`, `yarn lint`, `yarn test`, and `yarn build` at the Workspace_Root.
5. WHEN the migration is complete, THE API_Image SHALL build successfully with `docker build`.
6. WHEN the migration is complete, THE Infra_Project SHALL pass its existing build and tests from inside `infra`.
