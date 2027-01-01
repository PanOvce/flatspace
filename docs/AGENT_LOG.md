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

## Where we stopped (2027-01-01)

**Still planning: don't write code until the owner says to start Wave 0.** No code is written. The work has moved to a new machine, which is ready.

Before starting Wave 0:

- [x] New machine: Node 24, pnpm and git access work. Measurements are under *Environment*.
- [x] Existing app copied to the new machine, outside this repository.
- [x] Owner's answer: agents may commit, push and open pull requests. Only the owner merges to `main`.
- [x] Owner's answer: Wave 0 is a tiny working app, see PLAN.md 5.1.
- [ ] Owner's answer: could this ever be commercial, and is English the right first language? See PLAN.md 8. Neither blocks Wave 0.
- [ ] Owner merges the plan to `main`.
- [ ] Owner says to start.

## Shared knowledge

Facts that affect more than one package. Format: fact, why it matters, source, date.

### Tools and versions

- **Node 22 or newer is required; we use 24.** Vitest 5 and pdfjs-dist 6 don't support Node 20. On Windows, winget's `OpenJS.NodeJS.LTS` now installs 26, so ask for version 24. (npm and winget, 2027-01-01)
- **Keep three.js at 0.188.** `postprocessing` 6.39.7 accepts only versions below 0.189, so upgrade both together. (npm, 2027-01-01)
- **Use Biome, not ESLint.** `typescript-eslint` 8.79 supports TypeScript only below 6.1, and we use 7.1. (npm, 2027-01-01)
- **Stay on React Three Fiber 9.** Version 10 is still in beta. (npm, 2027-01-01)
- **Keep React below 19.4.** React Three Fiber 9.8.2 doesn't accept 19.4 or later. (npm, 2027-01-01)
- **OpenCV.js needs an early test.** The current `@techstark/opencv-js` is 5.0.0-release.1, the start of a new major version. Package F decides between it and an older version. (npm, 2027-01-01)
- **The planned packages install together** with pnpm 12.31. Nothing was built or run with them, and the trial install was removed. (2027-01-01)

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

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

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
