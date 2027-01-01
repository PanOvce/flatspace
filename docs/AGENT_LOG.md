# Agent log: what we did and what we know

Shared memory for everyone working on Flatspace, people and agents. The plan is in [PLAN.md](PLAN.md); this file records what actually happened.

## How to use it

**Before starting:** get the latest `main`, then read *Shared knowledge* and the sections of the packages you depend on.

**While working:** if you find something that affects other agents, tell the coordinator straight away. Don't wait until you finish.

**Before opening your pull request:** fill in your own section. The package is not done without it.

Rules:

- Edit **only your own section**. That is what lets agents write here at the same time without conflicts.
- Only the coordinator edits *Shared knowledge*, and puts urgent findings on `main` immediately so that running agents can fetch them.
- Write what the code doesn't show: why, what failed, what surprised you. Don't list changed files.
- Say what was **not** tested or finished. Mark guesses as guesses.
- Correct outdated notes instead of adding a contradicting one.
- Keep a section under about 40 lines. Longer material goes in `docs/notes/<package>.md`, linked from the section.
- The repository is public: no passwords, keys, personal data or private floor plans.

## Where we stopped (2027-01-01)

The plan is reviewed and no code is written. The owner is moving the work to a different machine, because this one can't get more memory.

Before starting Wave 0:

- [ ] New machine: Node 24, pnpm, git access to the repository. About 4 GB of memory for one agent, 16 GB for six. Measure it there; the limits noted below are for the old machine.
- [ ] Copy the existing app (`flatspace-reference/`) to the new machine, outside this repository, and update its path in PLAN.md 2.8 and below.
- [ ] Owner's answer: may agents commit, push and open pull requests?
- [ ] Owner's answer: should Wave 0 be a tiny working app (draw one room, see it in 3D, add a box, colour it, save) instead of an empty one? Recommended, because it tests the contracts before 13 agents rely on them.

## Shared knowledge

Facts that affect more than one package. Format: fact, why it matters, source, date.

### Tools and versions

- **Node 22 or newer is required; we use 24.** Vitest 5 and pdfjs-dist 6 don't support Node 20, and this machine has 20.19. (npm, 2027-01-01)
- **Keep three.js at 0.188.** `postprocessing` 6.39.7 accepts only versions below 0.189, so upgrade both together. (npm, 2027-01-01)
- **Use Biome, not ESLint.** `typescript-eslint` 8.79 supports TypeScript only below 6.1, and we use 7.1. (npm, 2027-01-01)
- **Stay on React Three Fiber 9.** Version 10 is still in beta. (npm, 2027-01-01)

### Licences

- **Don't use CubiCasa5K or Raster2Seq for wall detection.** Both are licensed CC BY-NC 4.0, which is non-commercial. (their licence files, 2027-01-01)
- **Poly Haven, ambientCG and Kenney's Furniture Kit are CC0**, so they can be bundled. We don't plan to use Kenney. (web search, 2027-01-01)

### Environment

- **This machine has 2 cores and 768 MB of memory.** Don't run parallel builds or local browser tests on it. (measured 2027-01-01)

### Existing app

Read from its source, not run. (2027-01-01)

- **Location:** `/home/developer/flatspace-reference/flat`, outside this repository. Never copy its model data (`model.js`, `occlusion.js`) here: it is a real home with branded furniture.
- **Worth porting:** walk and collision (`app.js`), surface placement and item support (`assets.js`), ambient occlusion and refining at rest (`render.js`).
- **Written for one flat, don't copy as is:** window, sun-patch and bulb positions inside the shader in `surface()`; room limits in `room()` and `clearAt()`; door hinges.
- **It needs three.js r160 globals.** Our version is 0.188 with modules, so check colour output after porting shaders.
- **Its furniture has no texture coordinates.** They are dropped on export, and the shader projects textures instead. A `.glb` exported from Blender is a better source.

### Decisions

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
