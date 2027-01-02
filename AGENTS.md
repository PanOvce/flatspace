# Working on Flatspace

A website where people recreate their flat and furnish it in 3D. Static files only, no backend.

Read these before you start:

1. [docs/PLAN.md](docs/PLAN.md): what we build, the packages, and the rules in 5.6.
2. [docs/AGENT_LOG.md](docs/AGENT_LOG.md): *Shared knowledge*, and the sections of the packages you depend on.
3. [src/contracts/conventions.ts](src/contracts/conventions.ts): units, axes, which side of a wall is left. Most bugs start here.

## Current work

All v1 features and the checks of Wave 3a are merged. So are the steps of the [user experience plan](docs/PLAN.md#54a-user-experience-first). Next is [what is left before the release](docs/PLAN.md#54b-left-before-the-release). Reuse the existing panels and services described in the agent log.

## Rules

- One package, one branch, one checkout, one pull request. Only the owner merges to `main`.
- Change only your own folders. `contracts/`, `core/`, `app/`, `fixtures/`, `package.json` and the config files belong to the coordinator: ask for changes.
- Import other modules only through `@/contracts` and `@/core`, plus `@/ui/controls` for shared controls. A test checks this.
- Follow the [interface design](docs/DESIGN.md): a grey interface, sage only for what is active, no colours of your own. A test checks the colours.
- The repository is public: no personal data, private floor plans or branded models.
- Nothing may assume a particular flat. Every module must work on all sample flats in `fixtures/`.
- Fill in your section of the agent log before opening the pull request.

## Commands

Node 24 and pnpm 12.

| Command | What it does |
|---|---|
| `pnpm install` | Install. Don't add packages yourself |
| `pnpm dev` | Run the app. `?sample=awkward` opens a sample flat |
| `pnpm check` | Lint, types and unit tests, a few seconds |
| `pnpm format` | Fix formatting. Don't run it at the same time as the tests |
| `pnpm exec vitest run src/<module>` | Only your tests |
| `pnpm build` | Build the static site |
| `pnpm exec playwright test -c src/models/browser.config.ts` | Separate Chromium tests for model import |
| `pnpm e2e` | Browser tests. First time: `pnpm exec playwright install chromium`. Add a file name to run only that one |
| `pnpm exec playwright test -c browser-tests/browsers.config.ts --project=firefox` | The same tests in `firefox`, `webkit` or `edge` |

## How modules plug in

A folder in `src/` or `src/features/` with a `module.ts` is part of the app; nothing has to be listed anywhere. `src/features/room-list/` is a small example to copy.

- `module.ts` exports `defineModule({ name, setup })`. In `setup`, only add to registries and provide services.
- Texts are in `locales/en.json` and used as `t('<last folder name>:<key>')`.
- A panel needs a `place`: Build, Furnish, the selection, the 3D bar or the project menu. See [DESIGN.md](docs/DESIGN.md#layout).
- **Registries** hold tools, plan layers, 3D layers, views, panels, overlays, ways to start, actions, item types, materials and normalizers. See `src/contracts/registries.ts`.
- **Services** are what modules offer each other: `service('geometry')`. See `src/contracts/services.ts`.
- Coordinate changes to existing modules with the coordinator.

## Changing the project

- Every change goes through `projectStore.edit(label, recipe)`, or `beginGesture` for a drag. Both are undoable.
- Just delete a wall or item; what depended on it is cleaned up automatically.
- Use `activeLevel(project)`, not `levels[0]`.
- Selection, camera and tool are editor state: `editorStore`, not the project.
