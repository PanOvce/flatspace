# Agent log: what we did and what we know

Shared memory for everyone working on Flatspace, people and agents. The plan is in [PLAN.md](PLAN.md); this file records what actually happened.

## How to use it

**Before starting:** get the latest `main`, then read *Shared knowledge* and the sections of the packages you depend on.

**While working:** if you find something that affects other agents, tell the coordinator straight away. Don't wait until you finish.

**Before opening your pull request:** fill in your own section. The package is not done without it.

Rules:

- Edit **only your own section**. That is what lets agents write here at the same time without conflicts.
- Only the coordinator edits *Shared knowledge*, by pull request. Urgent findings also go straight to the running agents, because only the owner merges to `main`.
- Write what the code doesn't show: why, what failed, what surprised you. Don't list changed files.
- Say what was **not** tested or finished. Mark guesses as guesses.
- Correct outdated notes instead of adding a contradicting one.
- Keep a section under about 40 lines. Longer material goes in `docs/notes/<package>.md`, linked from the section.
- The repository is public: no passwords, keys, personal data or private floor plans.

## Where we stopped (2027-01-02)

**Wave 0 is merged and published at <https://panovce.github.io/flatspace/>.** Wave 1 runs with 6 agents. First group: A, B, C, C2, I, J. Next: D, E, F, G, H, K, L.

- [x] New machine: Node 24, pnpm and git access work. Measurements are under *Environment*.
- [x] Existing app copied to the new machine, outside this repository.
- [x] Owner's answer: agents may commit, push and open pull requests. Only the owner merges to `main`.
- [x] Owner's answer: Wave 0 is a tiny working app, see PLAN.md 5.1.
- [x] Owner merged the plan and said to start Wave 0.
- [x] Owner merged Wave 0 and turned on GitHub Pages.
- [ ] Owner's answer: could this ever be commercial, and is English the right first language? See PLAN.md 8. The first matters before package F starts.
- [x] Owner said to start Wave 1 with 6 agents.

## Shared knowledge

Facts that affect more than one package. Format: fact, why it matters, source, date.

### Tools and versions

- **Node 22 or newer is required; we use 24.** Vitest 5 and pdfjs-dist 6 don't support Node 20. On Windows, winget's `OpenJS.NodeJS.LTS` now installs 26, so ask for version 24. (npm and winget, 2027-01-01)
- **Keep three.js at 0.188.** `postprocessing` 6.39.7 accepts only versions below 0.189, so upgrade both together. (npm, 2027-01-01)
- **Use Biome, not ESLint.** `typescript-eslint` 8.79 supports TypeScript only below 6.1, and we use 7.1. (npm, 2027-01-01)
- **Stay on React Three Fiber 9.** Version 10 is still in beta. (npm, 2027-01-01)
- **Keep React below 19.4.** React Three Fiber 9.8.2 doesn't accept 19.4 or later. (npm, 2027-01-01)
- **OpenCV.js needs an early test.** The current `@techstark/opencv-js` is 5.0.0-release.1, the start of a new major version. Package F decides between it and an older version. (npm, 2027-01-01)
- **All planned packages are installed.** Not used yet, so not tried either: drei, postprocessing and its React wrapper, Radix UI, fflate, pdfjs-dist, OpenCV.js. (2027-01-02)
- **pnpm holds back versions published very recently.** If it adds `minimumReleaseAgeExclude` to `pnpm-workspace.yaml`, take the previous version instead. That is why `react-i18next` is 18.0.5. (2027-01-02)
- **Only files that define a module may be called `module.ts`.** The app loads every `src/*/module.ts`. (2027-01-02)
- **Don't run `pnpm format` together with tests or a build.** They read half-written files and fail in confusing ways. (2027-01-02)
- **Biome treats functions named `fit`, `fdescribe` and similar as focused tests**, also outside tests. It formats Markdown too, so Markdown is excluded. (2027-01-02)

### Licences

- **Don't use CubiCasa5K or Raster2Seq for wall detection.** Both are licensed CC BY-NC 4.0, which is non-commercial. (their licence files, 2027-01-01)
- **Poly Haven, ambientCG and Kenney's Furniture Kit are CC0**, so they can be bundled. We don't plan to use Kenney. (web search, 2027-01-01)

### Environment

- **The machine runs Windows 11 with 8 cores and 32 GB of memory, about 14 GB of it free.** Plan for 6 agents at once. (measured 2027-01-01)
- **A program started before git, Node or pnpm was installed doesn't find them**, because it keeps its old PATH. Restart it. (2027-01-01)

### Existing app

Read from its source, not run. (2027-01-01)

- **Location:** `flatspace-reference/flat` in the owner's home folder, outside this repository. Never copy its model data (`model.js`, `occlusion.js`) here: it is a real home with branded furniture.
- **Worth porting:** walk and collision (`app.js`), surface placement and item support (`assets.js`), ambient occlusion and refining at rest (`render.js`).
- **Written for one flat, don't copy as is:** window, sun-patch and bulb positions inside the shader in `surface()`; room limits in `room()` and `clearAt()`; door hinges.
- **It needs three.js r160 globals.** Our version is 0.188 with modules, so check colour output after porting shaders.
- **Its furniture has no texture coordinates.** They are dropped on export, and the shader projects textures instead. A `.glb` exported from Blender is a better source.

### Who draws what in 3D

- **Package C (`viewer3d`) owns the canvas, camera, walls, openings and their meshes**, and sets `castShadow` and `receiveShadow` on them. Window panes must not cast shadows, so that the sun comes in. (2027-01-02)
- **Package C2 (`lighting`) owns lights, tone mapping, shadow settings and effects.** It sets renderer properties from its own scene layer with `useThree`, not by editing `SceneView.tsx`. (2027-01-02)
- **If C2 draws through an effect composer, `capturePng` in package C must still show the same picture.** Whoever finds a problem tells the coordinator. (2027-01-02)

### Testing side by side

- **Browser tests use a port made from the checkout's path and two browsers.** Don't change that: with a shared port, agents tested each other's builds. (2027-01-02)
- **Keep `e2e/tiny-app.spec.ts` passing unchanged.** Put your own browser tests in `e2e/<package>.spec.ts`. (2027-01-02)

### Decisions

- **Agents may commit, push and open pull requests; only the owner merges to `main`, decided by the owner.** (2027-01-01)
- **Wave 0 is a tiny working app, decided by the owner.** Draw one room, see it in 3D, add a box, colour it, save. (2027-01-01)
- **v1 has straight walls, flat ceilings and one floor, decided by the owner.** Sloped ceilings, curved walls and more floors come later; don't make choices that block them. (2027-01-01)
- **The goal is a generic website that can design any flat, stated by the owner.** Never hard-code anything about one flat. (2027-01-01)
- **Out of scope, decided by the owner:** shopping list and prices, dimensioned PDF floor plan, snapping to lines inside PDFs, DXF import. Don't build or prepare for these. (2027-01-01)
- **Keep built-in furniture minimal, decided by the owner.** Build only the starter set in PLAN.md 2.4. Don't add items or spend time on fine detail. (2027-01-01)
- **Believable, not photorealistic, decided by the owner.** Follow *Visual target* in PLAN.md 2.3. No path tracing or similar. (2027-01-01)
- Assumed, not yet confirmed by the owner: possibly commercial, English interface. (2027-01-01)

## Foundation

### 0. Foundation

**Status:** merged (2027-01-02)

**What works now:** draw walls with snapping, rooms with names and areas, the same flat in 3D, walk with wall collision, fly, add and colour boxes, drag them in the plan, undo and redo, autosave. Every module has at least a stand-in. Checks, browser tests and deployment run in GitHub Actions.

**How to use it from other modules:** see [AGENTS.md](../AGENTS.md). Copy `src/features/room-list/` for a new feature; its commit touches no shared file.

**Decisions and why:**

- Undo keeps whole projects, not patches. Immer shares unchanged parts, so it costs about the same and can't be applied wrongly.
- Rooms are saved but follow the walls through a *normalizer*, which runs inside the same undo step as the edit. Use one for anything that must follow something else, such as items attached to a wall (package J).
- A gesture applies each update to the project as it was when the drag began. Tools calculate from the start of the drag, not from the last move.
- `WallShape.ends` exists because three walls meeting leave a small triangle between them that the two faces alone can't describe.
- `CatalogueRef` and `ParametricSpec` became one: a registered type with optional `params`.
- 3D draws a frame only when something changes. Animations must call `invalidate()`.
- The 3D view draws colours without tone mapping for now. Package C2 decides.

**Surprises and dead ends:** none beyond *Tools and versions* above.

**Not done or not tested:**

- Geometry: a room inside another one is not cut out of it (`hall` in the sample `awkward` has too much area), and crossing walls are not split where they cross.
- Plan: room labels can be hidden by furniture, joined walls show a hairline, and there are no typed lengths, dimensions, door swings, or dragging of walls and corners.
- 3D: no door leaves, window panes or columns, and the sun shines through walls.
- Two tabs with the same project overwrite each other. The last one to save wins (package D).
- Browser tests run only in Chromium. Nothing was tried on a phone or with a keyboard alone.
- Frame rate was not measured.

## Wave 1: independent modules

### A. geometry

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### B. editor2d

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### C. viewer3d

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### C2. lighting

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### D. storage

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### E. plan-import

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### F. detect

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### G. models

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### H. materials

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### I. catalogue

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### J. placement

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### K. kitchen

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### L. ui

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

## Wave 2: joined features

### M. Placing items in 2D and 3D

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### N. Plan import and review

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### O. Restyling surfaces and items

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### P. Lamps and furniture collision

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### Q. Kitchen builder interface

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### R. Templates, project screen, PNG export

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

## Wave 3: checks and polish

### S. Performance

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### T. Browser compatibility

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### U. Accessibility and keyboard use

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### V. Full user journeys

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### W. Awkward geometry

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### X. Help texts

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -
