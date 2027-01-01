# Flatspace: product and technical plan

Status: draft for review, 2027-01-01. Nothing is built yet.

## 1. What we are building

A website where you recreate your flat and try out how it would look with new furniture, colours and materials.

1. **Create the flat**, either by drawing walls with exact dimensions or by importing a plan file.
2. **See it in 3D**, generated live from the plan.
3. **Furnish and decorate it**: furniture, kitchen, accessories, your own `.glb` models, colours and materials.
4. **Move through it**: walk at eye level, fly freely, or look at the plan from above.

Principles:

- **Works for any flat.** Nothing in the code may assume a particular flat: no fixed rooms, windows, sizes or positions. The owner's existing app is a source of parts and a visual reference, not the product.
- **No backend.** The site is static files. Plans, models and photos never leave the user's computer.
- **Real dimensions everywhere.** Everything has a true size, because "does it fit?" matters as much as "does it look good?".
- **The 2D plan and 3D view are the same flat.** A change in one appears in the other immediately.
- **Nothing is lost.** Autosave, undo/redo, and a project file the user can back up.

## 2. Features

Priority: **v1** = first complete release, **later** = after v1, designed for but not built.

### 2.1 Drawing the flat

| Feature                                                                               | Priority                                       |
| ------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Draw walls as a chain of clicks, typing an exact length while drawing                 | v1                                             |
| Snapping to grid, corners, wall lines, and 45°/90° angles                             | v1                                             |
| Edit length, thickness and height per wall, with flat-wide defaults                   | v1                                             |
| Drag corners and walls; connected walls follow                                        | v1                                             |
| Rooms detected automatically from closed walls, with name and floor area              | v1                                             |
| Doors, windows and plain openings with width, height, sill height and swing direction | v1                                             |
| Live dimension lines; measuring tape tool                                             | v1                                             |
| Ceiling height per room                                                               | v1                                             |
| Starter templates: empty rectangle, studio, two-room flat                             | v1                                             |
| Columns, niches, half-height walls                                                    | v1                                             |
| Curved walls, sloped attic ceilings, beams                                            | later                                          |
| Several floors with stairs                                                            | later (the data format allows it from day one) |

### 2.2 Importing a plan

| Input          | How it works                                          | Priority |
| -------------- | ----------------------------------------------------- | -------- |
| PNG, JPG, WebP | Shown under the drawing, then traced or auto-detected | v1       |
| PDF            | Pick a page, then treated as an image                 | v1       |

CAD files (DXF, DWG) are not supported. Exporting them to PDF or an image first works.

The import flow:

1. Load the file, then crop and straighten it.
2. **Set the scale**: click two points and type the real distance between them.
3. Press **Detect walls** for a suggested set of walls, or trace by hand with snapping.
4. Review: suggested walls are highlighted, and the user accepts, fixes or deletes them.
5. Place doors and windows, and set heights, which a plan usually doesn't contain.

**Expectation to set now:** auto-detection from an image will not be perfect. It should do well on clean plans with solid dark walls and poorly on photos, hand sketches and decorated brochures. Step 4 is therefore a core part of the feature, and manual tracing must be good on its own.

### 2.3 3D view and movement

| Feature                                                                                      | Priority |
| -------------------------------------------------------------------------------------------- | -------- |
| **Walk**: first person, WASD + mouse, adjustable eye height, collision with walls            | v1       |
| **Fly**: free movement through everything                                                    | v1       |
| **Plan**: the 2D editor, one key away from 3D                                                | v1       |
| Full-screen view with floating toolbars, room menu and mini-map, as in the existing app      | v1       |
| Doors open and close on click                                                                | v1       |
| Orbiting the whole flat like a dollhouse; saved viewpoints                                   | later    |
| Sun by time of day and flat orientation; daylight through windows; lamps that light the room | v1       |
| Two quality levels: standard, and low for weak computers                                     | v1       |
| VR headset mode                                                                              | later    |

**Visual target** (from a reference screenshot chosen by the owner): a clean, believable real-time room, not a photorealistic one.

- Simple shapes with good wood, fabric, carpet and paint textures.
- Warm sunlight with soft shadows falling across floor and furniture.
- Soft darkening in corners and under furniture, so objects look grounded.
- Plain painted walls and skirting boards.

Not needed: path tracing, mirror-accurate reflections, simulated bounced light, or heavy camera effects.

### 2.4 Furniture, kitchen and accessories

| Feature                                                                                                                                           | Priority |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Simple item list with the starter set and My models; drag into 2D or 3D                                                                           | v1       |
| Move, rotate, duplicate, group, lock, align; exact position and size fields                                                                       | v1       |
| Smart placement: floor items snap to walls, wall items hang on walls, small items stand on tables and shelves, lamps attach to ceilings           | v1       |
| Overlap warning, and distance to the nearest wall and furniture while dragging                                                                    | v1       |
| **Small starter set**, see below                                                                                                                  | v1       |
| More built-in furniture, search and categories                                                                                                    | later    |
| **Size placeholder**: a labelled box, for checking that a product from a shop fits                                                                | v1       |
| **Kitchen builder**: straight and L-shaped, with base, wall and tall units, automatic worktop and plinth, and a simple sink, hob, oven and fridge | v1       |
| Kitchen islands, splashbacks, handle styles                                                                                                       | later    |
| Bathroom fixtures                                                                                                                                 | later    |
| Compare two variants of the same flat                                                                                                             | later    |

**Starter set.** Deliberately small: enough to furnish a flat roughly and to test every feature. Everything else comes from the user's own `.glb` files or a size placeholder.

- **7 simple adjustable items** we generate: table, bed, sofa, wardrobe, chest of drawers, shelf, rug.
- **4 free ready-made models** from Poly Haven: chair, armchair, ceiling lamp, desk lamp.
- **11 small accessories** carried over from the existing app, where they are already generated by code: 3 plants, 3 prints, 2 storage boxes, 3 pantry jars.

### 2.5 Importing `.glb` models

1. Drop one or more `.glb` files onto the window.
2. The app checks each file, shows a preview, and displays its real-world size.
3. Wrong units are common, so the app flags implausible sizes and lets the user fix them by typing one known dimension.
4. The user sets which way is the front, where it is placed (floor, wall, ceiling, surface), its name and its category.
5. It is stored in **My models** and reused across all projects.

Draco, Meshopt and KTX2 compressed models are supported. Oversized textures are scaled down on import. Very heavy models trigger a warning with their triangle count.

### 2.6 Colours and materials

| Feature                                                                                                            | Priority |
| ------------------------------------------------------------------------------------------------------------------ | -------- |
| Colour picker: visual picker, hex input, recent colours, project palette, eyedropper where the browser supports it | v1       |
| Recolour each part of an item separately, such as sofa fabric and legs                                             | v1       |
| Works on imported `.glb` models, per material in the file, with reset to original                                  | v1       |
| Material library: paint, wood, parquet, tile, stone, concrete, brick, wallpaper, carpet, metal, fabric, glass      | v1       |
| Apply to a floor, ceiling, one wall side, or all walls in a room                                                   | v1       |
| Real-world tile size, rotation, offset, tint and glossiness                                                        | v1       |
| Upload a photo as a custom texture                                                                                 | v1       |
| Zones on a wall, such as tiles up to 1.2 m with paint above                                                        | v1       |
| Extra maps for custom textures (normal, roughness)                                                                 | later    |

Limitation: a `.glb` whose whole surface is one material and one texture can only be tinted as a whole. We will offer two modes, _tint_ (keeps the texture) and _replace_ (flat colour or library material).

### 2.7 Saving, sharing and export

| Feature                                                                                | Priority |
| -------------------------------------------------------------------------------------- | -------- |
| Multiple projects with thumbnails; autosave in the browser                             | v1       |
| Undo/redo for every edit                                                               | v1       |
| Export and import a `.flatspace` file containing everything, including imported models | v1       |
| Export PNG screenshots                                                                 | v1       |
| Export the whole flat as `.glb`                                                        | later    |
| Works offline after the first visit                                                    | later    |

What having no backend costs: no accounts, no sync between devices, no live collaboration, and no share links. Sharing means sending the `.flatspace` file.

### 2.8 What we reuse from the existing app

The owner has a working viewer for one flat modelled in Blender (plain JavaScript, three.js r160). It is kept outside this public repository, in `flatspace-reference/flat` in the owner's home folder. We port the useful parts to TypeScript instead of extending it, because it has no wall editing and much of it is written for that one flat.

| Part                                                                               | Plan                                                                                                                                             |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Walk, fly, collision, doors, mini-map, toolbar layout                              | Port                                                                                                                                             |
| Placing items on walls and surfaces; things on a shelf move with the shelf         | Port                                                                                                                                             |
| Ambient occlusion, soft shadows, and a picture that sharpens once the camera stops | Port                                                                                                                                             |
| Sunlight and window light                                                          | **Rework.** Window, sun-patch and lamp positions are written into the shader for that flat; they must come from the user's own windows and lamps |
| Plants, prints, boxes and jars                                                     | Port                                                                                                                                             |
| Wood, linen, wool and plaster textures (Poly Haven, CC0)                           | Reuse, resized                                                                                                                                   |
| Furniture from the Blender model                                                   | Not bundled: it copies real branded products. The owner can export pieces from Blender as `.glb` for their own use                               |

That flat has about 2 million triangles, which makes it a good upper limit for speed tests.

## 3. Tech stack

Versions checked against npm on 2027-01-01.

| Area            | Choice                                           | Why                                                                                           |
| --------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Language        | TypeScript 7.1, strict                           | The geometry and file-format code need it                                                     |
| Build           | Vite 8.4                                         | Plain static output; no server framework needed                                               |
| Packages        | pnpm                                             | Parallel checkouts share one package store, saving disk and install time                      |
| UI              | React 19.3                                       | Best ecosystem for 3D editors through React Three Fiber. Stay below 19.4, see 3.1             |
| 3D              | three.js 0.188, React Three Fiber 9.8, drei 10.7 | Native GLB support, mature controls and helpers                                               |
| Effects         | postprocessing 6.39 and its React wrapper        | Selection outlines and edge smoothing; the existing app's ambient occlusion is ported into it |
| 2D editor       | Plain SVG rendered by React                      | See 3.1                                                                                       |
| State           | Zustand 5 + Immer 11                             | Small; Immer patches provide undo/redo                                                        |
| Validation      | Zod 4                                            | Checks project files and drives format upgrades                                               |
| Storage         | IndexedDB through Dexie 4                        | Holds large binary models and textures                                                        |
| Project file    | ZIP through fflate                               | Small and fast                                                                                |
| Styling         | Tailwind CSS 4 + Radix UI                        | Accessible menus and dialogs without a fixed look                                             |
| Translations    | i18next                                          | English first, other languages added as text files                                            |
| Colour picker   | react-colorful                                   | Tiny and accessible                                                                           |
| PDF reading     | pdfjs-dist 6                                     | Loaded only when importing                                                                    |
| Wall detection  | OpenCV.js in a Web Worker                        | Loaded only on **Detect walls** (about 15 MB unpacked). Version to be chosen, see 3.1         |
| Tests           | Vitest 5, Playwright                             | Geometry unit tests; real-browser flows                                                       |
| Lint and format | Biome 2                                          | See 3.1                                                                                       |
| Hosting         | GitHub Pages                                     | Free for this public repository; no extra account                                             |

### 3.1 Choices worth explaining

- **SVG for 2D, not a canvas library.** A flat has dozens of walls, not thousands. SVG gives crisp zoom, simple click handling and easy testing.
- **WebGL now, WebGPU later.** The WebGPU-first React Three Fiber 10 is still in beta, and the effects stack we want is built for WebGL.
- **No boolean geometry engine.** Each wall is split at its openings and built from simple blocks. That is faster and more reliable than cutting holes in meshes. Arched openings would be the reason to add one.
- **No physics engine.** Walking only needs a circle against wall lines in 2D.
- **Biome instead of ESLint.** `typescript-eslint` currently supports TypeScript only below 6.1.
- **Node 24 for development.** Vitest 5 and pdfjs 6 need Node 22 or newer.
- **three.js pinned to 0.188.** The current `postprocessing` release does not accept 0.189 or later, so the two must be upgraded together.
- **React kept below 19.4.** React Three Fiber 9.8 does not accept 19.4 or later.
- **OpenCV.js version still open.** The current `@techstark/opencv-js` is 5.0.0-release.1, the start of a new major version. Package F tries it first and falls back to an older version if it is unreliable.

### 3.2 Bundled models and textures

All bundled content will be CC0, which allows redistribution:

- **Materials and lighting:** ambientCG and Poly Haven.
- **Furniture:** only the starter set in 2.4. Poly Haven has few modern pieces and, by name, no wardrobes, kitchen appliances or bathroom fixtures (checked 2027-01-01), so it can't fill a catalogue anyway.

We will not bundle models of branded products. Users can import their own, or use a size placeholder.

## 4. Architecture

```
            ┌────────── Project document (single source of truth) ──────────┐
            │  nodes · walls · openings · room settings · items · materials │
            └───────┬───────────────────────┬───────────────────────┬───────┘
                    │ derived               │                       │
             rooms, wall shapes             │                       │
                    │                       │                       │
              2D editor (SVG)       3D view (three.js)     autosave / project file
                    └──── commands ─────────┘
                       (every edit, undoable)
```

- **Document and editor state are separate.** Selection, camera and active tool are not saved in the project or in undo history.
- **Every edit is a command.** A whole drag is one undo step.
- **Geometry is pure functions**, independent of React and three.js, so it can be tested heavily.
- **3D renders only when something changes**, to save battery.

### 4.1 Core data

Lengths are in millimetres, converted to metres only for 3D.

```ts
type Project = {
  formatVersion: number
  id: string
  name: string
  northAngle: number
  defaults: { wallHeight: number; wallThickness: number }
  levels: Level[] // v1 always has exactly one
  sun: { elevation: number; direction: number; strength: number }
  customMaterials: Material[]
  palette: string[]
}

type Level = {
  nodes: Record<Id, { x: number; y: number }> // wall corners, shared by walls
  walls: Record<
    Id,
    {
      from: Id
      to: Id
      thickness: number
      height?: number // only for half-height walls
      left: SurfaceFinish
      right: SurfaceFinish // each side painted separately
    }
  >
  openings: Record<
    Id,
    {
      wallId: Id
      kind: 'door' | 'window' | 'opening'
      offset: number
      width: number
      height: number
      sill: number
      swing?: 'left-in' | 'left-out' | 'right-in' | 'right-out'
      parts: Record<string, PartFinish> // frame, leaf
    }
  >
  rooms: Record<
    Id,
    {
      wallSides: { wallId: Id; side: 'left' | 'right' }[] // outline is derived from these
      name: string
      ceilingHeight: number
      floor: SurfaceFinish
      ceiling: SurfaceFinish
    }
  >
  columns: Record<Id, { position: Point; size: Vec3; rotation: number; finish: SurfaceFinish }>
  items: Record<
    Id,
    {
      source: CatalogueRef | ModelRef | ParametricSpec
      position: Vec3
      rotationY: number
      size: Vec3
      attachedTo?: Attachment // wall side, ceiling or item, plus position on it
      groupId?: Id
      locked?: boolean
      parts: Record<string, PartFinish> // colour or material per part
    }
  >
  underlay?: { assetId: Id; mmPerPixel: number; rotation: number; offset: Point }
}

type SurfaceFinish = {
  base: MaterialUse // material, tint, tile size, rotation, offset
  zones: { from: Point; to: Point; use: MaterialUse }[] // such as tiles up to 1.2 m
}
```

- Walls share corners, so moving one corner keeps the walls joined.
- A wall is split wherever another wall joins it, so each room gets its own colour. In the editor, pieces in one straight line still drag as one wall.
- Walls reach the ceiling unless marked half-height. Between rooms with different ceilings, the higher one applies.
- After every wall change, each room is matched to the new outline that shares most of its walls, then most of its area. That keeps its name and floor. If a room is split, the larger part keeps them and the other gets a copy of the floor.
- Attached items move with their wall, ceiling or parent item. Free-standing furniture stays put, with a warning if it now overlaps.
- Niches are drawn as ordinary short walls.
- Imported files are stored once, identified by their content hash, and shared across projects.
- Kitchens are saved as ordinary items that share a group, so moving and recolouring work on them unchanged.
- `formatVersion` lets newer versions of the app open older projects.

### 4.2 Folder layout

Each folder has one owner at a time (see section 5), which is what makes parallel work safe.

```
src/
  contracts/    shared types and module interfaces
  core/         document store, commands, undo, format upgrades
  app/          wires the modules together
  ui/           app layout, shared controls, dialogs, shortcuts
  geometry/     wall joints, room detection, snapping, collision
  editor2d/     SVG plan editor and tools
  viewer3d/     scene, walls and openings in 3D, walk and fly, mini-map
  lighting/     sun, window light, shadows, ambient occlusion, quality levels
  storage/      IndexedDB, autosave, project list, .flatspace files
  plan-import/  image and PDF loading, scale setting
  detect/       wall detection worker
  models/       .glb import and My models
  materials/    library, colour picker, surface finishes
  catalogue/    starter set: adjustable items, ready-made models, item list
  kitchen/      kitchen layout rules and units
  placement/    item snapping, attachment, overlap checks
  features/     one folder per Wave 2 feature
fixtures/       sample flats used by every module's tests
public/assets/  bundled CC0 models, textures, lighting
```

## 5. Build plan: parallel by default

Three waves. Only Wave 0 has to be done by a single agent; everything after it is split into packages that run at the same time.

```
Wave 0            Wave 1 (13 packages at once)          Wave 2 (6)            Wave 3 (6)
Foundation ──┬──► A..L, each in its own folder ──┬──► features that ──┬──► checks and
(1 agent)    │    built against shared contracts │    join modules    │    polish by area
             └─ contracts, stubs, sample flats   └─ merged one by one └─ release
```

### 5.1 Wave 0: foundation (one agent)

Wave 0 delivers a **tiny working app**, not an empty one: draw one room, see it in 3D, add a box, colour it, and find it still there after a reload. This tests the contracts before 13 packages rely on them.

It is what makes the rest parallel, so it gets extra care:

- Project setup with **every dependency already installed**, so packages don't fight over the lockfile.
- The document format, store, commands and undo.
- **Contracts**: a typed interface for every module in 4.2, including the conventions that usually cause bugs: units, axis directions, which side of a wall is "left", where an item's origin is.
- **A simple stand-in for every module**, so the app runs from the first day and no package waits for another. The ones the tiny app uses really work, in their simplest form; the rest do nothing yet. Wave 1 replaces them.
- **Registries** for tools, panels, 3D layers and item types. Modules add themselves through their own folder instead of editing shared files.
- **Sample flats** as test data: a rectangle, a two-room L-shape, a furnished flat, and a deliberately awkward one. Every module must work on all of them.
- An `AGENTS.md` file (also loaded by `CLAUDE.md`) that points every agent to the plan, the rules and the agent log.
- Checks on every push, automatic deployment, and a rule that modules import each other only through contracts.

**Done when** a browser test completes the tiny app's steps from drawing to reload, checks pass, and a trial module can be added without touching a shared file.

### 5.2 Wave 1: independent modules (up to 13 agents)

No package here depends on another. Each is finished when it replaces its stand-in and passes its own tests on the sample flats.

|     | Package       | Delivers                                                                          | Size   |
| --- | ------------- | --------------------------------------------------------------------------------- | ------ |
| A   | `geometry`    | Wall joints, room detection, snapping, collision                                  | Large  |
| B   | `editor2d`    | Wall, opening and measuring tools; dimensions; selection                          | Large  |
| C   | `viewer3d`    | Flat in 3D, walk and fly, doors, mini-map                                         | Medium |
| C2  | `lighting`    | Sun and window light for any flat, shadows, ambient occlusion, two quality levels | Large  |
| D   | `storage`     | Autosave, project list, `.flatspace` files, backup reminders                      | Medium |
| E   | `plan-import` | Image and PDF loading, crop, straighten, scale                                    | Medium |
| F   | `detect`      | Image in, suggested walls out                                                     | Medium |
| G   | `models`      | `.glb` checking, size fixing, preview, My models                                  | Medium |
| H   | `materials`   | Library, picker, finishes, custom textures                                        | Medium |
| I   | `catalogue`   | Starter set, ported accessories, item list                                        | Small  |
| J   | `placement`   | Snapping, attachment and overlap rules, as pure functions                         | Medium |
| K   | `kitchen`     | Straight and L-shaped layout rules, units, worktop, appliances                    | Medium |
| L   | `ui`          | Layout, shortcuts, dialogs, shared controls                                       | Medium |

If agents are limited, start with **A, B, C, C2, I, J**. They are the largest, or Wave 2 waits on them. I is small, so its agent moves on to another package quickly.

### 5.3 Wave 2: features that join modules (up to 6 agents)

Each starts as soon as the packages it needs are merged, not when all of Wave 1 is done.

|     | Feature                                                              | Needs            |
| --- | -------------------------------------------------------------------- | ---------------- |
| M   | Place, move and rotate items in 2D and 3D, including imported `.glb` | A, B, C, G, I, J |
| N   | Import and review: detected walls over the plan, accept or fix       | A, B, E, F       |
| O   | Click any surface or item part to restyle it; wall zones             | C, G, H, I       |
| P   | Lamps that light the room; furniture collision when walking          | C, C2, I, J      |
| Q   | Kitchen builder interface                                            | K, M             |
| R   | Templates, project screen, PNG export, dropping `.glb` files         | C, D, G, L       |

### 5.4 Wave 3: checks and polish (up to 6 agents)

Split by concern: **S** performance, **T** browser compatibility, **U** accessibility and keyboard use, **V** full user journeys, **W** awkward geometry, **X** help texts. Fixes go to whoever owns the folder.

### 5.5 Longest chain

`Foundation → I or J (or B, C) → M → Q → Wave 3`

More agents cannot shorten this chain. To keep it moving, B, C, I and J start first, and M starts as soon as they merge.

### 5.6 Rules that keep agents out of each other's way

1. One package, one branch, one separate checkout, one pull request.
2. An agent edits only its own folders. Wave 2 agents work in `features/<name>/` and plug in through the registries; if an existing module needs changing, the coordinator makes that change or assigns it to one agent. `contracts/`, `core/`, `app/` and `package.json` belong to the **coordinator**.
3. Need a contract change or a new dependency? Ask the coordinator, who opens a small pull request for it that doesn't break others.
4. **Agents commit, push and open pull requests; only the owner merges to `main`.** Packages can be merged in any order once their checks pass. `main` always runs. Work that depends on an unmerged package waits for it, so the coordinator tells the owner which pull requests are holding others up.
5. The coordinator checks the combined app after every merge, since modules that pass alone can still fail together.
6. Every agent reads [AGENT_LOG.md](AGENT_LOG.md) before starting and fills in its own section before its pull request. Findings that affect others go to the coordinator immediately, who tells the running agents directly and adds them to _Shared knowledge_ by pull request.

### 5.7 Machine capacity

Agents are limited by memory more than by planning. The machine has **8 CPU cores and 32 GB of memory**, of which about 14 GB was free in normal use (measured 2027-01-01). **Plan for 6 agents at once**, and more only if other programs are closed.

Planning estimate, to be measured during Wave 0: about 2 GB per active agent. Agents spend much of their time waiting for the cloud model, so they can share cores; too few cores is slow, too little memory crashes.

| Free memory           | Agents at once | Wave 1                               |
| --------------------- | -------------- | ------------------------------------ |
| 6 GB                  | 3              | Five rounds                          |
| **About 14 GB (now)** | **6**          | **Three rounds, the last one short** |
| 26 GB or more         | 13             | One round                            |

To keep the load down, full browser tests run in GitHub Actions; agents run type checks and only their own module's tests locally.

### 5.8 Checkpoints for you

| When                      | What you can try                                                                  |
| ------------------------- | --------------------------------------------------------------------------------- |
| After Wave 0              | Tiny working app at a public URL: draw a room, see it in 3D, add and colour a box |
| A, B, C, D and L merged   | Draw your flat to exact dimensions, view it in 3D, reload without losing it       |
| M and R merged            | Walk through a furnished flat that includes your own `.glb` model                 |
| The rest of Wave 2 merged | Import a plan, restyle everything, build a kitchen: all v1 features               |
| After Wave 3              | v1 ready for other people                                                         |

## 6. Quality targets

- 60 fps on an ordinary laptop with integrated graphics, standard quality, 100 items.
- 2D edits appear in 3D without visible delay.
- First load under 1 MB of compressed code; models and textures load as needed.
- Current Chrome, Edge, Firefox and Safari. Editing is desktop-first; tablets and phones can view.
- Geometry tests cover awkward cases: T-junctions, sharp angles, rooms inside rooms, unclosed walls.

## 7. Main risks

| Risk                                                                                                  | Response                                                                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Wall detection disappoints**                                                                        | Strong manual tracing first; detection only suggests. The two trained models I checked (CubiCasa5K and Raster2Seq) are licensed non-commercial, so v1 uses classic image processing instead |
| **The browser deletes saved projects** (Safari can clear a site's data after a period without visits) | Request persistent storage, show backup status, and remind users to export                                                                                                                  |
| **Wall joints and room detection have many edge cases**                                               | Pure functions with heavy tests, started at the beginning of Wave 1                                                                                                                         |
| **Modules work alone but not together**                                                               | Shared contracts and sample flats, merging early, and a combined check after every merge                                                                                                    |
| **A mistake in the contracts hits every agent**                                                       | Wave 0 tests them with a trial module; only the coordinator changes them                                                                                                                    |
| **Heavy `.glb` files slow everything down**                                                           | Limits and warnings on import, smaller textures, reuse of identical items                                                                                                                   |
| **The existing lighting is hand-tuned for one flat**                                                  | Its own package (C2), started early and tested on all sample flats                                                                                                                          |
| **Many lamps are expensive to render**                                                                | Only the nearest few cast shadows; the limit depends on the quality level                                                                                                                   |
| **The starter set is small, by choice**                                                               | `.glb` import and size placeholders must be quick and easy to use; adding items later needs no changes elsewhere                                                                            |

## 8. Decisions needed

1. **Will this ever be commercial?** I assumed it might be, so everything bundled allows it. If it is strictly personal, trained wall-detection models become an option.
2. **Interface language?** I assumed English, with text kept in translation files so others can be added.

Decided (2027-01-01):

- v1 has straight walls, flat ceilings and one floor. Sloped ceilings, curved walls and several floors come later.
- Agents may commit, push and open pull requests. Only the owner merges to `main`.
- Wave 0 delivers a tiny working app, see 5.1.
