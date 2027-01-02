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

**All v1 features, the checks of Wave 3a and the six steps of the [user experience plan](PLAN.md#54a-user-experience-first) are merged** (up to #51). Furniture, kitchens, light and textures have their new look. Nothing is being built right now. [Open the app](https://panovce.github.io/flatspace/).

**Next:** the owner chooses between a short round on the accessories and a check of the whole app, as a new user would use it. Recommended: the whole-app check. After that: [what is left before the release](PLAN.md#54b-left-before-the-release).

`main` at `0ff4aa2` passed lint, types, 634 unit tests, and all browser tests and the deployment on GitHub. Two browser tests fail there now and then, see PLAN.md 5.4b. **Nothing since the new layout was tried in Firefox, WebKit, Edge, on real phones or with a screen reader.** Frame times were not measured again with the new furniture and textures. Labels can still crowd small plans.

- [x] New machine: Node 24, pnpm and git access work. Measurements are under *Environment*.
- [x] Existing app copied to the new machine, outside this repository.
- [x] Owner's answer: agents may commit, push and open pull requests. Only the owner merges to `main`.
- [x] Owner's answer: Wave 0 is a tiny working app, see PLAN.md 5.1.
- [x] Owner merged the plan and said to start Wave 0.
- [x] Owner merged Wave 0 and turned on GitHub Pages.
- [x] Owner's answer: wall detection uses classic image processing. Package F shipped in #17.
- [ ] Owner's answer: is English the right first language? See PLAN.md 8.
- [x] Owner said to start Wave 1 with 6 agents.
- [x] Owner said to start Y and Z with 2 agents (2027-01-02).
- [x] Owner's answer: the user experience comes before fixes, accessibility and release (2027-01-02).
- [x] Owner's answer: furniture should look realistic, and our own stays adjustable in size (2027-01-02).
- [ ] Owner's answer: accessories first, or the whole-app check?

## Shared knowledge

Facts that affect more than one package. Format: fact, why it matters, source, date.

### Tools and versions

- **Use Node 24 and pnpm 12 as specified in package.json.** Vitest 5 and pdfjs-dist 6 don't support Node 20. On Windows, winget's `OpenJS.NodeJS.LTS` now installs 26, so ask for version 24. (npm and winget, 2027-01-01)
- **Keep three.js at 0.188 unless you also check the lighting.** C2 uses its own render passes, which an upgrade can change without an error. `postprocessing`, the original reason for the limit, was removed. (2027-01-02)
- **Use Biome, not ESLint.** `typescript-eslint` 8.79 supports TypeScript only below 6.1, and we use 7.1. (npm, 2027-01-01)
- **Stay on React Three Fiber 9.** Version 10 is still in beta. (npm, 2027-01-01)
- **Keep React below 19.4.** React Three Fiber 9.8.2 doesn't accept 19.4 or later. (npm, 2027-01-01)
- **Detection runs in a dedicated TypeScript worker.** It does not use OpenCV.js, which was removed from package.json. See F for pixel coordinates and cancellation. (2027-01-02)
- **pnpm holds back versions published very recently.** If it adds `minimumReleaseAgeExclude` to `pnpm-workspace.yaml`, take the previous version instead. That is why `react-i18next` is 18.0.5. (2027-01-02)
- **Only files that define a module may be called `module.ts`.** The app discovers modules in `src/` and `src/features/`. (2027-01-02)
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

- Wall selections may include a zero-based `zone` within the selected side. Check it still exists after edits. Imported mesh picks use the original material slot even after replacing the finish. (Wave 2 O, 2027-01-02)

- **Package C (`viewer3d`) owns the canvas, camera, walls, openings and their meshes**, and sets `castShadow` and `receiveShadow` on them. Window panes must not cast shadows, so that the sun comes in. (2027-01-02)
- **Package C2 (`lighting`) owns lights, tone mapping, shadow settings and effects.** It sets renderer properties from its own scene layer with `useThree`, not by editing `SceneView.tsx`. (2027-01-02)
- **If C2 draws through an effect composer, `capturePng` in package C must still show the same picture.** Whoever finds a problem tells the coordinator. (2027-01-02)

### Testing side by side

- **Browser tests use a port made from the checkout's path and up to two local workers. CI uses one worker.** Don't change that: with a shared port, agents tested each other's builds. (2027-01-02)
- **On GitHub, browser tests run in the groups listed in `playwright.config.ts`.** New files run in `rest` by themselves. When one group takes much longer than the others, ask the coordinator to move a file. (2027-01-02)
- **A click at a fixed place in 3D depends on where the view opens**, and that depends on the room and its furniture. After a change to `first-view.ts`, or to a sample, check such tests first. (2027-01-02)
- **Keep `e2e/tiny-app.spec.ts` passing unchanged.** Put your own browser tests in `e2e/<package>.spec.ts`. (2027-01-02)

- **Model import has a separate Chromium suite.** Run `pnpm exec playwright test -c src/models/browser.config.ts` as well as the normal browser suite for model changes. CI runs both. (2027-01-02)

### Decisions

- Imported items can store their placement type in `source.mount`. A surface item on the floor has no attachment, and the original library may be unavailable after a project transfer. For older models without this field, infer the mount from the attachment or default to floor. (Wave 2 M, 2027-01-02)

- **Agents may commit, push and open pull requests; only the owner merges to `main`, decided by the owner.** (2027-01-01)
- **Wave 0 is a tiny working app, decided by the owner.** Draw one room, see it in 3D, add a box, colour it, save. (2027-01-01)
- **v1 has straight walls, flat ceilings and one floor, decided by the owner.** Sloped ceilings, curved walls and more floors come later; don't make choices that block them. (2027-01-01)
- **The goal is a generic website that can design any flat, stated by the owner.** Never hard-code anything about one flat. (2027-01-01)
- **Out of scope, decided by the owner:** shopping list and prices, dimensioned PDF floor plan, snapping to lines inside PDFs, DXF import. Don't build or prepare for these. (2027-01-01)
- **Keep built-in furniture minimal, decided by the owner.** Build only the starter set in PLAN.md 2.4 and don't add items. What is there should look realistic and stay freely adjustable in size (2027-01-02).
- **Believable, not photorealistic, decided by the owner.** Follow *Visual target* in PLAN.md 2.3. No path tracing or similar. (2027-01-01)
- **Wall detection uses classic image processing, decided by the owner.** No trained models. (2027-01-02)
- **The interface is grey, with sage only for what is active, decided by the owner.** One palette that can't be switched, and a plain plan background. See [DESIGN.md](DESIGN.md). (2027-01-02)
- **No performance work without a measured problem, and no change to the models before the trial in step 6, decided by the owner.** (2027-01-02)
- Assumed, not yet confirmed by the owner: possibly commercial, so everything bundled must allow it; English interface. (2027-01-01)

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

**Status:** merged in #5 (2027-01-02)

**What works now:** joints for any number of walls, splitting at junctions and crossings, rooms with holes, room matching, snapping and walking. Tested on all samples and on 100 random flats with fixed seeds (300 during development). Dragging a corner of a flat with 112 walls takes 6.6 ms (median, normalizer plus all shapes; worst 11.5 ms), measured in Vitest on the shared PC.

**How to use it from other modules:**

- Through `service('geometry')` only. Just add, move or delete walls; one normalizer, `geometry.walls-and-rooms` (order 10), does the rest. Normalizers that follow walls or rooms need a higher order.
- A shape that didn't change stays the same object, so memoise on it. Dragging furniture changes none.
- `holes` run clockwise, outlines counter-clockwise. `wallSides` lists only the outer walls of a room, not those of its holes.
- `snap`: kind `angle` means "on a guide line", so also wall extensions and alignment with corners. `radius: 0` turns snapping off. The grid is 1 to 100 mm, depending on `radius`.
- `walk` takes steps of any length; callers needn't cut them up.

**Decisions and why:**

- An opening across a split goes to the piece with more of it and slides clear of the joining wall. It gets narrower only if there is no room, and is removed below 100 mm.
- The first piece of a split wall keeps the id. Zones are clipped and shifted. Texture `offset` is not adjusted, so a pattern can jump at the split.
- Corners within 1 mm merge. An existing corner that didn't move wins over a moved or new one. Of duplicate walls, the older stays and takes over openings and items.
- A tip that ends inside the wall it crosses is removed.
- Rooms match by shared wall length, then size. Ceiling lamps move to the room they hang in after a split or merge.
- Less than 0.01 mÂ˛ of floor is not a room.
- Higher walls run past lower ones, otherwise they have a notch above a half-height wall.
- Openings are cut off inside a joint, because blocks there would turn inside out in 3D.
- Half-height walls block walking; I read the brief that way. Walls and sills up to 200 mm are stepped over, and openings that end below 1.5 m block.

**Surprises and dead ends:**

- Offsetting a room's outline inwards fails for overlapping walls, and can give a small room a false positive area. `region.ts` cuts the walls out of the room instead, when the quick way fails.
- A partition that ends at the face of a wall, not its centre line, doesn't divide the room. Snapping avoids this by catching the whole thickness of a wall. Detected walls (F, N) must reach the centre line within 1 mm.

**Not done or not tested:**

- A thick wall that pokes through a much shorter neighbour can leave a little floor under it (5 of 300 random flats, up to 1% of the room's area).
- A room almost cut in two gets one outline whose parts are joined by a line without width. Not looked at in 3D.
- Openings are not moved or shortened when their wall gets shorter; only their 3D blocks are cut off.
- Projects are cleaned on the first edit of a wall, not when loaded.
- Snapping and walking were tested with unit tests, not by hand. Speed was not measured in a browser.

### B. editor2d

**Status:** merged in #6 (2027-01-02)

**What works now:** tools for walls, half-height walls, doors, windows, openings, columns and measuring; selecting, dragging and deleting; properties panels; dimension lines; zoom and pan. Tested with the real geometry and placement packages, on all samples.

**How to use it from other modules:**

- Add tools and plan layers through the registries. Layers so far: grid 0, rooms 10, underlay 15, walls 20, openings 22, columns 24, items 30, dimensions 40, labels 50.
- A tool gets keys before the page's shortcuts. Return true from `onKey` only for keys it used. Delete and Backspace delete the selection if the tool doesn't use them.
- Text for a tool's hint: only for this module's own tools, `editor2d:hints.<name>`.
- Dragged items ignore the pointer, so `over` in a placement request is what lies below them.
- **Underlay:** `offset` is the plan position of the image's top left pixel. The image turns around that point, counter-clockwise. The contract doesn't say this, so package E must save it this way, or we change both.
- **Columns** turn counter-clockwise too, like `rotationY`. Package C should do the same.

**Decisions and why:**

- Dimension lines show the inside of a room, face to face, because that is what people measure. The panel shows the inside first, then the distance between wall centres.
- **A length typed while drawing is the inside size** (`chain.ts`, 2027-01-02). Inside is the side to which the walls turn first; closing the room decides it for good. What a corner takes away is known only when the next wall is there, so that step moves the corners before it by up to half a wall, in the same undo step. Walls keep their directions, and the first corner never moves. Corners that are clicked stay where they were clicked, on the centre lines, so a room clicked 4 m apart is still 388 cm inside.
- A wall without a room shows its shorter side, in the plan and in the panel.
- Setting a length or dragging a wall moves what crosses it as a whole line, so right angles stay. Corners slide along the neighbouring wall.
- Distances of openings count from the inner corner, not from the node.
- Openings stay in place in the flat when either end of their wall moves. Two normalizers do that (`keep-openings` 5, before walls are split; `fit-openings` 30), so it also holds for other modules' edits. Openings are made narrower, or removed below 100 mm, only when the wall is too short.
- New default height or thickness also changes walls and rooms that still have the old default.
- Alt switches snapping off. Where an item can't go, it stays at its last valid place.
- All walls are drawn as one shape, with invisible shapes on top for clicks. That removes the hairlines.

**Surprises and dead ends:**

- `tiny-app.spec.ts` finds buttons by part of their name, so no other visible button may contain "wall", "select", "walk" or "fly". That is why the tool is called "Half-height".
- Coordinator update (2027-01-02). Zoom to fit keeps the desktop margins and reduces padding on short screens to leave room for the toolbars and zoom buttons. Tested with the awkward sample at 360 × 240.

**Not done or not tested:**

- Not tried by hand or on real devices: trackpad pinch, Safari's pinch events and two fingers on a touch screen. Only the calculation for a wheel pinch has a test.
- No keyboard way to draw or move things. Only Chromium was tested.
- No rotating or exact position for items (package M). A group moves together, but only the grabbed item snaps.
- A selected wall is one piece of a longer line; thickness and height change only that piece.
- Dimension lines can cross furniture and each other in very small rooms. They can be hidden with a button.

### C. viewer3d

**Status:** merged in #8 (2027-01-02)

**What works now:** the flat in 3D with doors, windows, columns, skirting boards and surface zones; walking, flying and mouse look (F); doors that open on a click; mini-map, room menu, eye height and speed; selecting walls by side, floors, ceilings, openings, columns and items; `capturePng`.

**UX step 5 (2027-01-02):** `first-view.ts` picks where the view opens: a furnished room before an empty one, furniture and windows in the picture, nothing large close by. The room menu still uses `viewOfRoom`. `surface-looks.ts` changes only the picture, never the project: new floors are boards (`defaultFloorFinish`), and an untouched painted floor of an older project is shown as boards in the same colour, and paint on walls and ceilings gets the unevenness of a roller.

**How to use it from other modules:**

- Wall side coordinates: u is measured from the wall's **node**, not from the joined corner, as in the sample `furnished`. On the right side, u equals an opening's `offset`. A zone that reaches a wall's end also covers the extra bit of an outer corner.
- Later zones in the list cover earlier ones.
- Mark the meshes of an item with `userData={{ part: 'body' }}` so that a click finds the part. An item with one part needs no mark. Imported models use the material's name.
- An opening's parts are `frame` (also window sashes and the sill board) and `leaf`. Trim, handles and glass have fixed looks.
- Anything that animates in the scene calls `invalidate()` from `useThree`. Outside the canvas, for example after a texture has loaded, import `invalidate` from `@react-three/fiber`.
- `capturePng` draws a frame the way the screen does, so an effect composer is included, and leaves out the selection lines. Those are hidden by walls and furniture in front of them, and run 20 mm inside a room so that skirting boards don't cover them. It fails when the 3D view is not open.

**Decisions and why:**

- `flat.ts` describes the flat as plain data and keeps entries whose content didn't change. Meshes are memoised on them, so editing a wall rebuilds only what it touches.
- Doors and windows are built in the opening's own axes. Moving a wall moves them without rebuilding.
- Floors in doorways, and ceilings above half-height walls and full-height openings, belong to no room's outline. They are separate pieces (`gaps`).
- The insides of openings and the ends of walls take the finish of the side with a room, the left one if both have one.
- An invisible roof, 10 cm above the ceilings, only casts a shadow. Without it the sun draws a bright line along the ceiling, because the shadow bias skips the first centimetres.
- The left and right arrows turn instead of stepping sideways, so that the view works with the keyboard alone. A and D step sideways.
- A room's starting place is the free spot with the widest view, found on a grid. Changing from flying to walking moves the camera to the nearest free spot in the nearest room.
- Clicking a door leaf opens it and selects it; clicking the frame only selects.

**Surprises and dead ends:**

- three.js 0.188 warns that `PCFSoftShadowMap` was removed, and uses `PCFShadowMap`. React Three Fiber asks for the old one through `shadows`. C2 can set the type itself.
- Without a graphics card a frame can take a tenth of a second. Browser tests must read the mini-map marker (`[data-marker]`) instead of counting on time.
- The placement test `random.test.ts` can pass its 5 second limit when browser tests run at the same time. Alone it passes.

**Not done or not tested:**

- Imported models were only tried with the stand-in that fails, which shows the plain box. Loading, scaling and recolouring a real `.glb` is untested until package G.
- `capturePng`, mouse look and repeated edits without leaking geometry were checked once with a script, not by a permanent test. `capturePng` is untested with an effect composer.
- Thin bright lines remain in some corners and along skirting boards. They come from the stand-in sun's shadow bias (C2).
- Open door leaves don't block walking. Windows don't open.
- The first view can have a wardrobe at its edge.
- Frame rate was not measured. The flat was not looked at from above or outside, nor in another browser than Chromium.

### C2. lighting

**Status:** merged in #10 (2027-01-02)

**What works now:** sun through windows, open doors and openings only, with soft shadows; daylight that follows windows and doors; lamps; soft darkening in corners; a picture that refines at rest and then stops; standard and low quality; a *Light* panel for quality and sun.

**UX step 5 (2027-01-02):** less even light and more from windows, so that shapes and white doors show. Reflected light is slightly warm. Lamps count only 16% by day, and their colour is partly compensated, as eyes do. Corners darken in the colour of the surface, not in grey. The sky has a gradient and is dark blue at night. The brightness test limits are unchanged. Frame times were not measured again; no pass or sample was added.

**Brighter rooms (2027-01-02):** more light that is everywhere (`DAY_BASE` 0.35 to 0.5), and less on top of it for rooms with windows (`EVEN_LIMIT` 0.47 to 0.36). White walls in the samples by day, median of a picture, 0 to 255: rooms without windows 152 to 178, a room with one small window 187 to 207, rooms with large windows 216 to 226. Nights are unchanged. The brightness test limits are unchanged.

**How to use it from other modules:**

- A lamp is an item type with `light`, unless `lightOn` is false. 800 lumens light a normal room at night.
- Every mesh needs `receiveShadow`, otherwise the sun shines on it through walls, and `castShadow` if it has a body.
- Use `MeshStandardMaterial` or `MeshPhysicalMaterial`. Custom shaders don't get the calculated light.
- Don't draw to the canvas yourself or add another effect composer. `pipeline.ts` draws every frame.
- Brightness is in "paint units": 1 shows a surface in exactly its paint colour.

**Decisions and why:**

- Daylight is calculated on the processor from rooms and openings, and given to three.js as a grid of light probes. Any standard material uses it unchanged, and light doesn't leak through walls, because every cell belongs to the room on its side of the wall.
- three.js looks up calculated light half a layer off a surface, in the direction of its bumps. The grid therefore reaches a little past floor and ceiling (`SPARE` in `light-grid.ts`). Before that, bumpy walls had bright specks along the ceiling and skirting. (2027-01-02)
- Invisible casters (`casters.ts`) copy walls, ceilings and closed doors for shadows, so nothing depends on how package C draws.
- The nearest lamps cast shadows, 3 in standard and 1 in low. The others are part of the grid, behind walls too.
- Own render passes instead of `postprocessing`: averaging at rest needs control over every pass. That package has since been removed.
- A computer that needs more than 60 ms for a picture gets a simpler one while the camera moves, and the full one half a second after it stops. The frame times below were measured before this was added.
- Brightness up to 0.7 is not tone mapped (0.8 before UX step 5, and the numbers that follow are from then), so that paint keeps its colour. Measured on a wall 2.5 m away in `two-rooms`, four paints came out at 0.99 to 1.04 times their own brightness, with each channel's share within 0.05. Small channels of strong colours rise most, for example blue in `#a8472f`. Measured before a last change to the balance of sun and sky; the browser test checks looser limits.

**Frame times** at 1920 x 1080 while turning, median and 95th percentile, measured before that last change, which altered no work per frame:

| Renderer | Items | Standard | Low |
|---|---|---|---|
| RTX 4070 | 8 | 2.4 / 3.5 ms | 1.5 / 4.2 ms |
| RTX 4070 | 100, 5 of them lamps | 4.2 / 7.2 ms | 2.1 / 4.5 ms |
| Software (SwiftShader) | 8 | 1050 ms | 260 ms |
| Software (SwiftShader) | 100, 5 of them lamps | 3100 ms | 360 ms |

The software values come from 2 to 15 frames, so they are rough.

**Surprises and dead ends:**

- Half-size passes must read depth at pixel centres. Otherwise rounding draws stripes on walls.
- `capturePng` works with these passes. With a selection it redraws without the lines, so that picture isn't refined.
- Opening the 3D view resets steep camera angles. Tests must wait for the first picture before setting a pose.
- `e2e/lighting.spec.ts` starts its own Vite server, so that it can edit the project through `@/core`.

**Not done or not tested:**

- **60 fps on integrated graphics is unmeasured**: the development computer has none. Standard may be too slow there.
- Sunny floor patches look slightly peach since UX step 5, and lamp shadows have hard edges. Rooms with little sun were dull too, until they were brightened.
- Imported models were not looked at in the new light.
- The calculated light ignores furniture; only soft darkening and real shadows ground it.
- Seen from above, wall tops between rooms of different heights have jagged shading.
- Lamps can leave a very thin bright line where furniture meets the floor.
- Imported models and metal were not looked at. Only Chromium was tried.

### D. storage

**Status:** merged in #15 (2027-01-02)

**What works now:** autosave, several projects with a small drawing of each, `.flatspace` files, files stored once, backup status and a weekly reminder at most. **Projects** in the top bar opens the list; on screens narrower than 720 pixels it is the last panel. Projects stored by the first published version still open. Works on all samples.

**How to use it from other modules:**

- Through `service('storage')`. Just edit the project; nothing has to be saved by hand.
- Store a file with `putAsset` and keep the id anywhere in the project, also in item options. Exporting and cleaning up look for ids in every text of the document.
- Give pictures a type such as `image/png`. Only files with an `image/` type are ever cleaned up.
- `projectStore.load(project)` is safe at any time: unsaved changes of the previous project are stored first. A loaded project that isn't stored yet is stored at once.
- `saveProject` throws if another tab changed the project since this tab read it.
- For the project screen (packages L and R): `project-actions.ts` has create, open, rename, duplicate, delete, import and export without any interface. `ProjectsPanel.tsx` can be thrown away.

**Decisions and why:**

- **Two tabs:** every save checks that the stored project is still the one this tab knows. A tab without changes follows the other one, which clears its undo history. If both changed the project, the first save counts and the other tab goes on in its own copy. No locking, so a forgotten tab never blocks anyone.
- **Closing the page:** writing to the database may not finish then, so the last changes also go to `localStorage`, and the next start stores them.
- **A failed save** is shown, retried after 2 to 30 seconds and with the next change, and the browser asks before closing. Switching projects is refused until it is saved; exporting and deleting still work.
- **Cleaning up** runs 5 seconds after the start and after deleting a project, only if no other tab is open (Web Locks), and only for files older than a day that no project, undo step or rescued change mentions.
- **Imports always get a new id**, so they can't replace anything. The name stays the same, even if it exists twice.
- The drawings are made from the data when the list is shown, so they are never outdated and nothing extra is stored.
- The tables are still database version 1. New fields are optional, so no open tab is blocked by an upgrade.
- A sample is not saved. The panel offers to keep it, and leaving an edited sample for another project keeps a copy.

**Surprises and dead ends:**

- `parseProject` returns fields in another order than they were stored, so comparing projects as JSON text fails.
- Dexie doesn't open the database again after a failed attempt. `reopenIfFailed` does.
- **Another button in the top bar covers *Walk* and *Fly* on narrow screens**, and the lighting tests (360 pixels wide) then only report a timeout. Package L should make the bars fit.
- A Radix menu gives the focus back to its button when it closes, which closed the rename field. `onCloseAutoFocus` prevents it.

**Not done or not tested:**

- **Unused models are never deleted**, because "My models" (package G) may need them and the contract has no way to say so.
- There is no older document format yet. The test uses an invented one and replaces `parseProject`, so the upgrade steps in `core/format.ts` themselves are untested.
- Tried only in Chromium. Full storage and a blocked database were only simulated in unit tests. Firefox's question about persistent storage, private windows and phones were not tried.
- The check for other open tabs before cleaning up, the 10-second warning for a blocked save, and the question before closing have no test.
- The reminder after 150 saves is a guess. Saving very large projects and files near the 1 GB limit was not measured.

### E. plan-import

**Status:** merged in #14 (2027-01-02)

**Coordinator update (2027-01-02)** The picture panel saves optional `underlay.hidden` and `underlay.opacity` fields. Older projects show the picture at 60%. Hiding it stops move mode and excludes it from zoom to fit. Detection can still read the original asset.

**What works now:** the panel "Picture to trace" in plan mode imports a PNG, JPG, WebP or PDF: pick a page, crop, straighten, set the scale with two points, done. One undo step. Afterwards the picture can be moved, turned, scaled again, replaced and removed. Tested in the browser with a PNG, a turned 27-megapixel photo, a PDF with two pages, broken and encrypted files, and on all samples.

**How to use it from other modules:**

- **Detecting walls (F, N):** `level.underlay` already is the cropped, straightened picture. Get the file with `service('storage').getAsset(underlay.assetId)`, decode it with `createImageBitmap`, and draw it on a canvas for the `ImageData`. Don't scale it, or scale the results back.
- A pixel (x, y) lies on the plan at `offset + mmPerPixel * (x cos r + y sin r, -x sin r + y cos r)`, with r = `rotation`. `rotation` is 0 after an import and changes when the user turns the picture.
- Stored pictures are at most 4096 pixels on a side. Drawings and PDF pages are PNG; JPG and WebP files become JPG, so expect slight noise around lines. Corners that turning uncovers are white.
- `service('planImport').load(file, page)` stores a whole page without cropping or scale. It throws a `PlanFileError` whose `problem` says why.

**Decisions and why:**

- Crop, angle and scale points are kept in pixels of the loaded picture and applied once at the end. That is why going back loses nothing and quality isn't lost in steps.
- Turns in the interface count clockwise, like the slider; the document stays counter-clockwise.
- A new picture goes with its middle on the middle of the walls. An existing flat never moves.
- A file's type comes from its first bytes, and the size in an image's header is checked before decoding (100 MB, 120 megapixels).
- Scripts in PDFs can't run: pdf.js needs its separate sandbox file for that, and we don't ship it.
- pdf.js, its worker, fonts and character maps load only when a PDF needs them. They add about 200 small files and 5 MB to the published site, but nothing to the first load. Their licences are published with them.

**Surprises and dead ends:**

- pdf.js 6 takes file names, not addresses, from a custom `BinaryDataFactory`. That lets Vite name the files, so a subfolder works without changing the config. Checked with the build served under `/flatspace/`.
- The editor doesn't say when it has loaded a new picture. `show-whole-plan.ts` waits for it on the page to zoom to fit, which is a workaround.
- `tiny-app.spec.ts` and others click the button "Plan" by part of its name, so no visible button may contain "plan" either.

**Not done or not tested:**

- PDFs with a password are refused, not asked for one. HEIC photos and CAD files are refused.
- Not tested: PDFs with JPEG 2000 or JBIG2 pictures, Asian fonts without embedding, real scans and photos, perspective (not corrected), touch screens, and browsers other than Chromium. In the dialog, touch can zoom with the buttons but can't move the picture.
- While moving the picture in the plan, two fingers and Space don't move the view; the right mouse button and scrolling do.
- Removed or replaced pictures stay in storage, because undo may need them. Cleaning up is for package D.

### F. detect

**Status:** merged in #17 (2027-01-02)

**What works now:** Dark, solid horizontal and vertical walls, including corners, T joints, transparent backgrounds and doorway gaps. Synthetic tests include grey noise, labels, a scratch and thin dimension lines. One local Chromium run found all 16 strokes on a 4096 by 4096 grid in 162 ms including worker startup and copying. In-flight cancellation also passed.

**Whole walls with doors and windows (2027-01-02):** a wall goes on across its doors and windows, which come along as `openings`, so rooms close. First everything thinner than a fifth of the usual wall is removed (`thin-lines.ts`): letters, dimension lines, glass and door swings. Then `gaps.ts` joins the pieces and looks into the original picture to see what a gap is: a quarter circle means a door, with its hinge and direction, a line along the gap means a window, and nothing means an opening. Up to another wall without a piece of wall in between, a gap needs such a sign. Small groups of strokes away from the flat are dropped as bold letters. Checked on one made-up plan, also at 600, 800 (JPEG) and 4000 pixels, with furniture and hatching. The 4000 pixel one took 0.3 s.

**How to use it from other modules:** Pass the original straightened ImageData and optional AbortSignal to service('detect').detectWalls. The image stays usable. Ends and thickness are in image pixels, y down. Apply E's underlay transform to both ends and multiply thickness by mmPerPixel. Confidence ranks suggestions from 0 to 1 and is not a probability. Review and project edits belong to N.

**Decisions and why:** A dedicated worker scans dark runs in both directions and joins adjacent runs into strips. This needs only a byte mask and a small worker (1.56 kB built), so we skipped the OpenCV.js download. Terminating the worker cancels even a long scan.

**Surprises and dead ends:** A partition ending at a wall face leaves rooms open. Ends touching perpendicular walls snap to their centres. Single-pixel gaps are treated as scratches.

**Not done or not tested:** Expect misses on diagonals, pale or outlined walls, strokes under two pixels, and partitions thinner than about a fifth of the outer walls. Double doors and doors drawn without an arc become openings or windows. Large dark furniture can look like a wall. More than 2000 candidate strips gives an empty result. No accuracy measurements on real scans or photos, or tests in Firefox or Safari.

### G. models

**Status:** merged in #20 (2027-01-02)

**What works now:** Drop or select multiple GLBs, review one at a time, correct scale and front, choose placement, category and name. My models follows the browser across projects. Click a saved model to place it.

**How to use it from other modules:**

- Use service('models').inspect(file), then add(file, info) with the same Blob. Pass the final dimensions in mm after turning the front. load(assetId) returns a shared object. Clone before editing it.
- M can use list() for mount, size and name. R should avoid a second window drop handler for GLBs.
- Removing a library entry keeps the underlying asset for existing items, project exports and undo.

**Decisions and why:**

- The library index uses Dexie. Size and front travel in GLB asset extras so exported items work without that index. Saving identical content with the same transform updates its library entry.
- Reject files over 256 MiB and linked resources. Warn above 100,000 triangles or if the longest edge falls outside 50?10,000 mm. Cap textures at 2048 pixels. Resized PNGs replace texture references while original binary offsets stay intact, so stored files may grow.
- Draco, Meshopt and Basis decoders come from three.js. Basis uses RGBA so resizing works across GPUs.

**Surprises and dead ends:** Use the app's i18n instance through react-i18next. The default instance has no translations.

**Not done or not tested:** Synthetic GLBs in unit tests and Chromium (pnpm exec playwright test -c src/models/browser.config.ts). No end-to-end compressed samples, HDR textures or other browsers tested. Automatic placement tries room centres, wall midpoints and furniture. Drag placement belongs to M.

**Automatic placement (2027-01-02):** clicking a saved model uses the same search as the catalogue, through `service('catalogue').addItem(item)`. This replaces the room centres and wall midpoints mentioned above.

- Nobody says what a model is, so its size decides (`find-spot.ts`): at least 120 cm high, or at least 120 cm long and either 80 cm high or at most 50 cm deep, goes to a wall. Lower than 80 cm can carry small things. At most 3 cm high counts as a rug. A wrong guess only means a less good place.
- Importing or dropping a file still only saves it in My models. Dragging a saved model into the flat still puts it where the pointer is.
- On touch screens the hints of the wall review and the picture import name no keys or mouse buttons any more.

### H. materials

**Status:** merged in #18 (2027-01-02)

**What works now:** 33 finishes across 12 categories, visual and hex colour input, recent colours, project palette, browser eyedropper where available, tint and replacement modes, glossiness, repeat width, rotation, offsets and project photo uploads.

**UX step 5 (2027-01-02):** new oak, boards and cloth patterns with more pixels (`pixels` in `library.ts`) and sharp textures at low angles. Boards now repeat every 3600 mm, linen 320, canvas 400 and loop carpet 600; a repeat width saved in a project is kept, so its pieces look smaller. `materials.wallPaint` can be used in `forSurface` but is not in the list. The most common textures are calculated while the page is idle. Each takes roughly 0.1 to 0.2 s, otherwise at first use.

**Stronger textures (2027-01-02):** holes, joints and grain are sharp now, up to 1024 pixels across one repeat. `maps.ts` makes a 256 pixel version at once (up to about 50 ms) and `worker.ts` the sharp one (0.1 to 0.7 s), which replaces the picture inside the same texture objects. Soft room light hardly shows a normal map, so a pattern must also be darker where it is deep. `dull` in a pattern makes joints and holes less shiny through a roughness map: `material.roughness` is then `DULL` (4) times the real value, so don't read it back. Memory on the graphics card: up to 14 MB for each pattern in use. There are no separate quality settings for textures, because the worker keeps the page free.

**Material pictures (2027-01-02):** the list is now a grid of pictures. `suitable.ts` reads the selection to decide which categories come first, and the rest is under "More materials". `picture.ts` draws a piece of the real pattern in a second worker, once per session, so opening the panel waits for nothing and the 3D textures are not delayed. A value of `undefined` means the part keeps its own look: the editor then says "Own colours" and no longer claims white. A caller that knows the colour passes a replacement with an empty `materialId` and that colour as `tint`; this is never saved.

**How to use it from other modules:** Use `service('materials').FinishEditor` with a part finish and a continuous change callback. Key it by target and merge consecutive edits. For a surface, wrap its use in a replacement and translate a tint into the current use's tint. O owns target selection, zones and removing overrides to restore the original. Supply UVs in metres to `forSurface`. Pass the original material to `forPart` for multiplicative tint. Leave shared materials untouched.

**Decisions and why:** Original procedural colour and normal maps are generated on demand. No external assets. Repeat width covers the entire pattern. Photos retain their proportions and are stored as JPEG up to 2048 pixels on the longest edge, with transparency flattened onto white. Recent colours last for the session. Saved palette colours belong to the project.

**Surprises and dead ends:** Photo loads invalidate the on-demand canvas. A missing photo falls back to the finish colour.

**Not done or not tested:** Wave 2 O integration and manual eyedropper testing. Checked the full unit suite and the materials and tiny-app Chromium tests.

### I. catalogue

**Status:** merged in #9 (2027-01-02)

**What works now:** the starter set (7 adjustable items, 4 models, 11 accessories, size placeholder), the item list, and a properties panel for the selected item. Every type can be added in all four samples.

**UX step 5 (2027-01-02):** a part of our own furniture can have a `finish` (`finishes.ts`): oak, pine, linen, canvas, carpet, metal or lacquer. `createItem` saves it with the starting colour. Older projects that still have plain paint in exactly the starting colour are shown with the new finish; anything chosen differently stays. Their restyling panel still says paint.

**Model trial, UX step 6 (2027-01-02):** the sofa, the wardrobe and the chest of drawers are made with `detail.ts`: stuffed cushions with seams, boards with slightly round edges, framed doors and real handles. Lengths follow the size, details don't, and a wider sofa gets more cushions.

- `assemble` also works out how much light reaches every point between the pieces and saves it as a `color` attribute. Without that, gaps between drawers or cushions hardly show in our soft light. `withShade` in the materials service gives the matching material.
- Mark thin things such as handles and cords `thin`, because shade treats every piece as a box.
- A sofa has about 15,000 triangles instead of about 2,300 and takes about 15 ms to build, 40 the first time. That happens at every step while it is resized.
- The table, bed and shelf followed: glued planks and tapered legs, a duvet with soft creases that is turned back, and shade inside the shelf. `cutPanel` is a board with extra points, because shade is only known at the points. `creases` also darkens its own valleys, which room light would hardly show. Only the rug has its old shape.

**How to use it from other modules:**

- `service('catalogue').createItem(typeId)` gives an item with its starting colours. A part missing from `item.parts` still has its own look (leaves, all parts of the 4 models).
- Every registered item type appears in the list. An unknown `category` is shown as it is.
- Meshes carry `userData.part`, except shapes that can't be coloured (soil, glass, pictures).
- `light.position` is for the default size. The glowing globe and bulb cast no shadow, so a light inside them gets out. `lightOn` only changes the glow so far; lighting the room is feature P.
- Textures run along the longest side of every board (`u`), for wood grain. If library woods have their grain along `v`, turn them by 90 degrees.
- After changing how an item looks, run `node src/catalogue/thumbnails/render.ts`.

**Decisions and why:**

- Thumbnails are stored pictures (100 kB together), so the plan needs neither WebGL nor the models.
- Shapes are made for the exact size and shared by items with equal size and options; the last user disposes them. Loaded models keep their data in memory and free only the graphics card.
- The bed's size includes the headboard, so a low bed has none showing. No extra option needed.
- A model part keeps the file's texture coordinates until its material is replaced; then it gets new ones in metres.
- **Where a new item goes** (`find-spot.ts`, 2027-01-02): in 3D the room of the camera, with places in view first; in the plan the selected room, the room of the selected item, the room in the middle when zoomed in, or the largest one. Every place gets a sum of `PROBLEM`s and the lowest wins: overlaps, doorways with 80 cm or the door leaf on both sides, covered windows, out of view, not at a wall. Wardrobes, chests, shelves, beds, sofas, plants and kitchen pieces belong at a wall. In a full room the item is added anyway, with a notice. Nothing is added only when there is no wall to hang it on or no room for a lamp.
- The plan tells which part of it is on the screen with `planArea` in the editor state.
- The parlour palm and rubber tree are floor items, because they are over a metre high.
- Numbers are taken on Enter or when leaving the field, because half-typed sizes would move neighbours about.

**Surprises and dead ends:**

- Clicking another item removes the properties panel before its field loses the focus, which would lose the number. `NumberField` therefore listens for the click itself.
- Poly Haven has no plain modern dining chair that is light enough, so the chair is a school chair. The desk lamp is an industrial one that stands by itself; the others need a clamp.

**Not done or not tested:**

- Options such as shelf count can only be edited for our own types: `ItemType` has no field for them.
- Accessories and models stretch as a whole when resized. Only the 7 furniture items and the kitchen pieces keep their details.
- Things can't stand on the boards inside a shelf, see package J.
- Names, sizes and so on are edited for one item at a time.
- The fallback for a model that can't be loaded (a plain box) was not tried. Frame rate with 100 items was not measured. Most generated types have under 8,000 triangles each, but a sofa now has about 15,000; models have up to 8,900.

### J. placement

**Status:** merged in #4 (2027-01-02)

**What works now:** `place` for floor, wall, ceiling and surface items, overlaps, clearances, and a normalizer (`placement.follow`, order 30) that keeps attached items in place. Tested on all four samples, also with random edits. The sample `furnished` is consistent and stays unchanged.

**How to use it from other modules:**

- Pass the level as it is, also a draft inside an edit, and store `position`, `rotationY` and `attachedTo` (delete the old one if there is none). Show `valid: false` and `overlaps`; don't refuse overlaps.
- `point` is where the item's middle should be. A `y` of exactly 0 means "from the plan": wall items then keep their height, and new ones get their middle at 1500 mm.
- In 3D, pass `over`. Without it a vase goes to the highest surface, such as a shelf above the table pointed at.
- **Move only what was dragged.** What stands on it follows by itself. Moving both by the same distance is fine too.
- For numbers typed by the user, just set `position`, `rotationY` or `size`; the attachment adapts.
- `clearances` come in the order front, right, back, left. Directions with nothing in them are left out, so don't rely on the index.

**Decisions and why:**

- A floor item snaps when the gap behind it is below 200 mm, and to neighbours below 80 mm (40 in the open). All distances are in `RULES` in `place.ts`.
- `valid` is also false when something would be inside a wall or column, or higher than the room, because `overlaps` can only name items. Before that, items are pushed out of walls.
- Overlap is a warning, and an item never overlaps what carries it or what it carries.
- Anything on the floor up to 30 mm high counts as a rug, because a request can't say that a new item isn't solid.
- Pictures may cross the seam where a wall behind theirs joins. They are attached to the wall behind their middle.
- When a wall is deleted, a picture drops to the surface below. A lamp stays when its room opens, and is attached again when the room is closed (not for imported models: their mount isn't known here).
- On a resized table things keep their relative place. Lowering a lamp by hand detaches it, because the attachment has no distance from the ceiling.

**Measured:** `place` among 200 items in `awkward`, median: floor 0.9 ms, surface 0.9 ms, wall 0.3 ms, ceiling 0.2 ms. A whole drag update with all normalizers: 2.3 ms. Run `speed.test.ts` with `SHOW_SPEED=1` and `--reporter=verbose` to repeat it.

**Surprises and dead ends:**

- **Kitchens** (`kitchens.ts`): a group with kitchen pieces moves with its wall as one piece. Its walls are found by looking what the pieces have their backs to before the edit, so nothing extra is saved and older projects work. An L stays at its corner. A straight one slides away from a wall at its end, if there is room. `kitchenFit` says when it no longer suits the walls; the kitchen builder shows that.
- Core removes `attachedTo` before normalizers run, so "its table was deleted" is only visible by comparing with `before`.
- Measuring from the item's middle made deep, narrow items in a corner turn round when picked up again. The random tests found it.

**Not done or not tested:**

- Only tops carry things. Items don't say where the boards inside a shelf are.
- `place` always snaps; there is no way to ask for free placement, and groups are placed one item at a time.
- Furniture may block doors and windows without a warning.
- Grouped items that overlap on purpose, such as a sink in a worktop, are reported as overlaps.
- Changing only the flat's default wall height doesn't move pictures on walls without a room.
- Tested with the stand-in geometry, not yet with package A. Wall, ceiling and surface items were not tried in the app, because it only has a box for the floor so far.

### K. kitchen

**Status:** merged in #19 (2027-01-02)

**What works now:** Straight and right-angle L layouts, automatic worktop and recessed plinth segments, base and wall cabinets, tall fridge, oven, sink and hob. Registered catalogue types include a separate tall pantry. All have editable finishes and plan symbols.

**Realistic look (2027-01-02):** the pieces are generated types in `src/catalogue/kitchen.ts` now, built from the same blocks as the other furniture, with thumbnails. This package only decides where they stand. Cabinets wider than 620 mm have two doors. The setting *Drawers* turns doors into drawers; `layout` gives them to every second cabinet without an appliance. Basin, tap and hob reach beyond the size of their worktop piece on purpose, so that the worktop stays level. Base cabinets are open at the top, where the worktop lies. Saved kitchens in the old starting colours get the new materials by themselves, and keep doors. Not done: framed fronts, a cooker hood, and worktop seams in patterns with large veins.

**How to use it from other modules:** Call `service('kitchen').layout(request)` with increasing wall-side u spans in mm. Either run order works. Extend both spans to the shared node or the adjoining wall face. Translate each returned problem key with `t`. On success assign each item a fresh ID in one project edit. Keep the supplied group ID and wall attachments.

**Decisions and why:** Reserve a 600 mm blind corner once, then allow at least 300 mm per leg. Appliances need 600 mm each, with the oven under the hob when both are requested. The fridge goes at a free end. Small remainders become fillers. The request has no pantry count, so a separate pantry is available through the catalogue.

**Surprises and dead ends:** Left-side opening offsets must be mirrored. The blind corner needs opening checks on both walls.

**Not done or not tested:** Q owns the builder UI. Layout checks supporting walls, heights and openings. Existing furniture, columns, unrelated walls and door swings still need placement review. An opening conflict returns a problem without retrying appliance orders.

### L. ui

**Status:** merged in #22 (2027-01-02)

**What works now:** The layout in [DESIGN.md](DESIGN.md#layout): what can be added on the left, settings of the selected thing on the right, view settings in a bar in 3D. The question mark opens keyboard help, or on touch screens how to move with fingers.

**How to use it from other modules:** Import Button, Dialog, Input, Select and Icon from `@/ui/controls`, see [DESIGN.md](DESIGN.md). `useTouch` from there says whether somebody uses fingers: a hint must then not mention keys. Dialog takes a translated title, one trigger element that forwards props and a ref, optional description, and children. Supply open and onOpenChange together for controlled use. Add shortcuts through the tool and action registries so help stays current.

**Decisions and why:** The plan fills the page below the panels, and editor2d always leaves 306 px on the left and 330 px on the right when it fits the flat (from 960 px wide), which is about 48 px beside each panel, so nothing moves when the right panel opens. Left panels stay mounted when they are hidden, to preserve edits and imports. A dialog inside one must be portalled to the body, or it is hidden with it. What has to show without a selection, such as the gap during a drag, is an `overlay`. Keyboard handlers run after the plan tool's capture listener and skip editing fields and dialogs.

**Surprises and dead ends:** Running software-rendered browser tests alongside unit tests pushed the geometry timing check over its limit. Run them separately. The loading screen is written in `index.html`, with its texts, because it must be there before the app and its translations; `src/app/loading.ts` takes it away. It also shows when the start failed, but not yet when only the 3D view can't be loaded.

**Not done or not tested:** Chromium viewport checks only, no physical phone or screen reader. At 360 by 240 the plan's fixed top margin and minimum fitted height can put walls under zoom controls. Reported to the coordinator. Dimension text can crowd on the awkward sample at phone width.

## Wave 2: joined features

### M. Placing items in 2D and 3D

**Status:** merged in #28 (2027-01-02)

**What works now:** Drag from Items or My models into the plan or 3D. Click a tile for automatic placement. Drag an item to move it; in 3D it has to be selected first. Use the plan handle or Shift-drag in 3D to turn it in 15° steps (Alt for 1°). R turns right. The panel also has both directions. Escape cancels a pointer drag and undo reverses one gesture.

**How to use it from other modules:** Use the placement service for snaps, clearance and attachment rules. Keep the saved mount on imported items even when they are standing on the floor. The viewer identifies an item by the outer group's userData.itemId, leaving mesh material names to the finish picker.

**Decisions and why:** The 3D drag projects onto the height grabbed so tall floor items stay under the pointer. Movement starts after four pixels so a click still selects a part. Wall pieces follow the angle of the wall. A group follows the grabbed item, which is the one tested for snaps.

**Surprises and dead ends:** A camera test started its turn on a box and moved it. Start above the furniture and leave space for large upward drags. File drops bubble to model import. Only internal tile drags start placement previews.

**Not done or not tested:** Chromium with a mouse. Touch dragging and other browsers remain unverified.

### N. Plan import and review

**Status:** merged in #25 (2027-01-02)

**What works now:** Detect walls on a calibrated picture or PDF page. Pick a line or step through suggestions, drag ends, change thickness, reject, accept one or accept all remaining lines in one undo step. Cancel or press Escape to discard pending suggestions. The Wall tool still traces manually.

**Doors and windows (2027-01-02):** suggestions show their gaps, and accepting a wall adds its doors, windows and openings at the usual heights. Gaps under 30 cm are left out.

**How to use it from other modules:** The panel follows Picture to trace. Plan layer 80 draws suggestions. Only accepted walls enter the project, with default finishes and the usual geometry normalizer.

**Decisions and why:** Read the original stored bitmap at full resolution. Apply scale, rotation and offset once. A change to calibration or asset, leaving the panel or switching tools cancels the session so stale results cannot be accepted.

**Surprises and dead ends:** Dragged ends snap to other suggestions within 10 screen pixels. Hold Alt to disable snapping. The worker already joins perpendicular strokes at their centre lines.

**Not done or not tested:** Synthetic PNGs on all four samples and a synthetic PDF in Chromium. No real scans, touch devices or other browsers tested. Detection has F's limits. Local check passed 480 tests, build passed and 36 Chromium tests passed across wall review, plan import, editor2d and tiny app.

### O. Restyling surfaces and items

**Status:** merged in #27, with picking fixes in #26 (2027-01-02)

**What works now:** Select one surface or part, change its finish and reset it. Wall sides have separate bases and editable rectangular zones. Applying a finish to the room changes inward wall bases and preserves zones.

**How to use it from other modules:** Select a wall with side and optional zero-based zone, a room with floor or ceiling, a column, or an item or opening with a part. Direct zone picking and stable imported part identity depend on #26.

**Real colours (2027-01-02):** ready-made furniture saves no finish, so the panel used to fall back to white paint. `ItemType.parts` now has an optional `color` (contract change, agreed with the coordinator): the colour of a part without a saved finish. The catalogue fills it from its own parts. For imported models `coloursOf` averages the pixels that the model uses. Nothing is saved by looking. A tint can only darken, so the panel shows the nearest colour that is possible. Doors and window frames don't tell their starting colour, so the panel says "Own colours".

**Decisions and why:** In the panel of an item, colours come right after its name; size and position are in *Properties* below, with the exact position folded. The panel reuses FinishEditor and replaces the temporary colour panel. Manual side and zone choices also work from the plan.

**Surprises and dead ends:** A catalogue canvas timed out in a parallel run. All three catalogue and both restyling Chromium tests passed serially.

**Not done or not tested:** Lint, types and 480 unit tests passed. Combined picking with #26, physical touch devices and other browsers remain unverified.

### P. Lamps and furniture collision

**Status:** merged in #29 (2027-01-02). Lint, types, 489 unit tests and 14 Chromium tests passed, including lighting, doors, viewer and lamp controls.

**What works now:** Walk slides along solid furniture, imported models and columns. Fly stays unrestricted. The Light panel switches all catalogue lamps in one undoable edit.

**How to use it from other modules:** Use the item type solid flag and light metadata. The existing renderer reads lightOn.

**Decisions and why:** Walking and room entry share rotated footprints and height filtering. Cache outlines by level and eye height to avoid rebuilding them every frame.

**Surprises and dead ends:** Geometry already handles sliding and escaping an obstacle after edits. The viewer had omitted its obstacles argument.

**Not done or not tested:** Imported models use rectangular bounds. Complex mesh interiors and touch were not tested.

### Q. Kitchen builder interface

**Status:** merged in #30 (2027-01-02). Lint, types, 488 unit tests and four Chromium tests passed, including straight and L layouts, invalid spans, undo and item placement.

**What works now:** Choose a room, click a numbered wall in the small picture or in the plan, set spans in centimetres, toggle upper units and appliances, then place the whole kitchen in one undoable edit. The plan shows the design at its real place while the panel is open. It starts at the first wall where a kitchen fits, and an L picks the neighbouring wall that fits.

**A kitchen that stands there (2027-01-02):** selecting a piece shows the panel *Kitchen*: change it in the builder, give one part of all pieces a colour, or delete it. Nothing new is saved in the project: `recognise` reads walls, spans and appliances back from the plinths, so older kitchens work too. `exchange` keeps pieces that don't move with their ids and settings, and gives the others the old colours. A kitchen that was taken apart or moved off its walls gets a message instead. Number of drawers is lost for pieces that change place. There is no duplicate button for a whole kitchen, because a copy would need another wall.

**How to use it from other modules:** The kitchen service supplies grouped items, wall attachments and localized problems. The builder assigns IDs only when placing.

**Decisions and why:** The preview uses actual returned footprints. The placement service checks each piece against existing objects and warns about overlaps.

**When walls move (2027-01-02):** the kitchen follows, cabinets never change size, and a notice and a panel say when it stands in a wall, covers an opening or has no wall behind a part of it. Single units from the catalogue, such as the tall pantry, stay behind unless they are grouped with the kitchen.

**Surprises and dead ends:** Kitchen symbols have no fill, so the plan only caught clicks on their lines until the outline got a transparent fill. `pointerEvents` would break dragging, which switches it off. The end of the first span and start of the second must reach the shared corner. Wall coordinates run from the left as seen facing the wall.

**Not done or not tested:** Check door swings and clearances manually. Touch and other browsers remain untested.

### R. Templates, project screen, PNG export

**Status:** merged in #31 (2027-01-02). Lint, types, 491 unit tests, 15 Chromium tests for storage, templates and plan import, and both standalone model tests passed.

**What works now:** Create an empty rectangle, studio or two-room flat from Projects, or draw one into the open, empty project from the start card. Search and sort saved projects. Export the current Walk or Fly view as PNG. Dropped GLBs go to model review.

**How to use it from other modules:** `draw` in `templates.ts` puts a template on an empty level. Creating one from Projects uses the same save and switch path as New. PNG export uses the viewer capture service.

**Decisions and why:** For Projects, build templates in a separate project store so normalizers resolve rooms before saving and the open project keeps its own history.

**Surprises and dead ends:** Search appears with multiple projects. Keep it visible while filtering even when only one project remains. The plan picker also listens for window drops and must ignore GLBs.

**Not done or not tested:** PNG capture covers the 3D view only. Other browsers and touch remain untested.

## Wave 2b: last v1 features

### Y. Group and align

**Status:** merged in #35 (2027-01-02)

**What works now:** Shift-click items in the plan. Group with Ctrl/Cmd+G, ungroup with Ctrl/Cmd+Shift+G. Picking one member lets you pick the whole group or ungroup it, including a kitchen. Align edges or centres along either plan axis. Undo reverses each change in one step.

**How to use it from other modules:** Give items the same groupId. A lone remaining member behaves like an ordinary item. Existing plan dragging and turning already follow groupId.

**Decisions and why:** Measure rotated footprints together for each group. Locked groups supply the reference bounds. Wall pieces are excluded from the bounds and keep their groups fixed. A locked vase also holds its table still, because placement.follow would move it.

**Surprises and dead ends:** place can snap away from an obstruction. A temporary project store runs the normalizers at the exact intended positions. Check those footprints against solid wall blocks and columns before editing the live store. Furniture overlaps only raise a warning, except between parts of one group. Saved positions are rounded, so items flush with an angled wall reach slightly into it; the check allows 0.5 mm.

**Not done or not tested:** Group and undo tests cover all four samples. The browser flow uses Chromium and a mouse on rectangle. Touch, other browsers and a full kitchen builder session were not tried.

### Z. Sun and orientation

**Status:** merged in #34 (2027-01-02)

**What works now:** The Light panel turns north with a compass, sets the sun by season and solar time, and keeps the manual controls. Each drag is one undo step. *Day and night* below changed the time slider. Quality follows the browser across projects and reloads.

**How to use it from other modules:** Keep using sunVector(project.sun, project.northAngle). Only elevation and direction change with time. Strength stays independent.

**Decisions and why:** At 50 degrees north, the two saved angles give the declination and hour angle. This keeps older projects readable without extra fields.

**Surprises and dead ends:** A manual position can coincide with a season. Positions within 0.01 degrees of its declination count as a match to allow rounding. Software rendering picks low only without an explicit choice and never saves it.

**Not done or not tested:** No location, date or civil time conversion. Blocked storage tested with mocks. No touch or non-Chromium browser testing.

### New furniture and better ready-made flats

**Status:** pull request open (2027-01-02). The owner approved these eight pieces on top of the starter set.

**What works now:** toilet, washbasin, bath, shower, desk, TV, floor lamp and curtains, all made by code and adjustable in size. The studio and the two-room flat are furnished, have real doors and, in the two-room flat, a bathroom. The box is last in the list.

**How to use it from other modules:**

- `smooth.ts` has the round shapes: `skin` puts a surface over outlines above each other (bowls, tubs, lamp shades), `mixer` is a tap, and `fitted` corrects the last millimetres so that the pieces fill the size.
- A lamp made by code names its shining parts in `glow`. They keep the colour or cloth that was chosen, and cast no shadow.
- `template-kit.ts` draws a flat by the names of its corners: `against` a wall, `hang` on one, `on` another item. Rooms are made there too, so that floors, tiles and ceiling lamps belong to them from the start.

**Decisions and why:**

- **The TV hangs on a wall.** On furniture, it would stand on the floor whenever there is no table or chest.
- **Curtains stand on the floor against the wall.** The placement rules push everything that hangs on a wall away from windows. New ones go to a free window of the room, also when it isn't in view, otherwise to a wall. The option *Closed* covers the window.
- Heights of washbasin and bath include the tap, and the shower's its pipe.
- Our steel looks dark in indoor light, so taps are glossy light grey paint.
- North is at the bottom of the furnished flats, so that the sun comes in through the large windows.

**Surprises and dead ends:** Cloth close to the wall let the window sill and skirting board through. There are 45 mm free behind it now. The Vite server needs its file watcher, otherwise screenshots show old code.

**Not done or not tested:**

- Curtains keep their width, whatever the window. Dragging furniture to a window with curtains gives an overlap warning, and nobody can walk through curtains in front of a balcony door.
- Closed curtains block the sun, but the calculated daylight ignores them, like all furniture.
- A very wide washbasin has one basin, not two.
- Firefox, WebKit and real phones were not tried. Frame times were not measured.

### Day and night

**Status:** ready for review (2027-01-02)

**What works now:** Morning, Day, Evening and Night buttons at the top of the Light panel, and a time slider from 00:00 to 23:59 that needs no season. North, season and the sun's details are under *More*. The evening has an orange sky, the night a dark blue one, and a flat without lamps stays readable.

**How to use it from other modules:** nothing new. `sunAt`, `dayTimeOf` and `solarTime` in `solar.ts` turn times into the saved `sun` and back. In browser tests, `showSunDetails` opens *More*.

**Decisions and why:**

- **No change to the saved format.** Night is a sun below the horizon. Sliders never went below it before, so the new evening and night looks exist only there, and every older project looks as it did. A unit test keeps the old numbers.
- That is why *Evening* is just after sunset, not just before. Its last warm light comes in slightly from above, although the sun is 2.5° below the horizon. Real light wouldn't, but otherwise the evening would have no light from the west.
- Morning and Evening are sun heights, not clock times, so they look alike in every season. Choosing another season keeps them.
- A button also sets sunlight to 100 %, so it works whatever was set by hand. It is marked only if the sun is exactly what it would set.
- The plain background of the scene darkens with the sky. Smoothed edges mix with it, and at night everything had a white outline.
- A sun set by hand belongs to no season. Buttons and slider then use spring / autumn. Choosing a season keeps the time shown; before, it jumped to noon.

**Not done or not tested:**

- With a low sun a thin bright line can appear where a wall ends, for example in the sample `awkward`. It was there before, with a low sun set by hand.
- In a flat whose windows face away from the sun, morning and day differ only in brightness and sky.
- Lamps that are switched off stay off when Night is chosen.
- Only Chromium, and no real phone. Frame times were not measured; no pass or light was added.

## Wave 3: checks and polish

### S. Performance

**Status:** merged in #41 (2027-01-02)

**What works now:** moving the camera, editing and dragging in 3D take much less work, most of all in large flats and with imported models. Closed 3D views are freed. `scripts/performance` measures all of this. Numbers, conditions and how to measure on a laptop: [notes/performance.md](notes/performance.md).

**How to use it from other modules:**

- `node scripts/performance/measure.ts --compare origin/main --rounds 3` compares a checkout with main. Without options it takes about a minute and a half.
- `e2e/performance-limits.spec.ts` counts draw calls, light calculations and GPU buffers instead of timing. If it fails, something draws or calculates more often than it has to.
- The 3D view frees what its scene used when it closes. Textures and geometries shared by modules are sent to the GPU again when it opens.
- `capturePng` always draws the full picture, also on slow computers.

**Decisions and why:**

- Refining waits 100 ms after the last change. Before, the scene and all shadows were drawn a second time between any two movements of the mouse. This was the largest cost.
- Daylight is calculated again only if rooms, openings, lamps or sun change, not for paint or furniture. Switching the nearest lamps rewrites only the rooms they touch. Slow light follows one picture after the edit.
- Parts of an imported model with the same material are joined when it is loaded. Transparent, animated and mirrored parts stay separate.
- Without a graphics card, movement is drawn simply from the first picture.

**Surprises and dead ends:**

- three.js adds `dispose` listeners to shared materials, geometries and textures. Each one kept the whole renderer of a closed view alive.
- Picture comparisons are wrong if they are taken before refining has ended. Count quiet looks, not time.
- PNG sizes don't show whether a picture was drawn with fewer pixels, because noise is added at full size.

**Not done or not tested:**

- **60 fps on integrated graphics is not verified.** No such computer was available.
- Opening 3D didn't get faster, about 0.4 to 0.6 s with a fast graphics card. Preparing shaders takes most of the first opening.
- Moving an item in the plan or a corner redraws all shadows: 2452 draw calls with 100 items, 13,552 in the large flat.
- Without a graphics card the first picture still blocks the page for up to a second.
- Dragging in the plan takes 23 to 32 ms per step in the large flat. That is in `editor2d` and was not examined.
- Only Chromium was measured. `low` was compared in pictures, but timed only without a graphics card.

### T. Browser compatibility

**Status:** merged in #40 (2027-01-02), before the new layout. Tested in Chromium, Edge 159, and Playwright's Firefox and WebKit 27.2 on Windows. **Real Safari, iPhones, iPads and Android phones are not tested.**

**What works now:** drawing, files, PDF import, detection, storage and 3D in all four. On touch screens one finger moves the plan or looks around, two fingers zoom, and a round pad moves through the 3D view. The page itself doesn't scroll or zoom at phone and tablet sizes, both ways up.

**How to use it from other modules:**

- Run `pnpm exec playwright test -c browser-tests/browsers.config.ts --project=webkit` (or `firefox`, `edge`). It reuses the specs in `e2e/` unchanged: `fixture.ts` takes the place of `@playwright/test` and gives WebKit a profile on disk.
- The controls are a scene layer that puts ordinary page elements into `main`. Something that lies inside the canvas's own parent would count as a click in the scene.

**Decisions and why:**

- A finger moves only what was tapped before, in the plan and in 3D. Otherwise every look around rearranged the flat. The corners of a tapped wall count too, also where the neighbour lies on top of them.
- The pad sends the keys W, A, S, D, Q and E, so speed, walls and furniture count without repeating the viewer. A `move` in the viewer service would be cleaner.
- Two fingers zoom like a lens in 3D. The camera stays, so nobody gets through a wall.
- The plan fits itself again after the window changes size, unless somebody moved the view.

**Surprises and dead ends:**

- WebKit keeps thinking the button is held after a native drag, so the first press afterwards arrives as a `pointermove`. And a second quick press starts dragging selected text. `src/ui/native-drag.ts` repairs both.
- iPhones send `gesturechange` as well as pointer events for two fingers, which would zoom the plan twice. Written from documentation and tested only with imitated events.
- **WebKit can't store a Blob in IndexedDB in a private window** ("Error preparing Blob/File data"). Pictures, photos and models can't be imported there. For package D: store the bytes and the type instead.
- Firefox opens PNG files that are cut off, so a damaged picture gives no message (E).

**Not done or not tested:**

- Left out in Firefox: one test that fails because of the cut-off PNG, and one that measures shapes without their outline. Left out in WebKit: three that need OffscreenCanvas or a second, private window, one that gives the picture 1.5 s to refine (it takes 3), mouse look (needs a focused window), and gestures with several fingers (need Chromium). `e2e/lighting.spec.ts` needs OffscreenCanvas too. The list is in `browsers.config.ts`.
- WebKit reports the page as loaded before the app has drawn anything, so specs that count items at once count none. The fixture waits for the plan. Browsers also ignore a tap right after a flick.
- Speed on a phone, screen readers on a phone, a touch screen with Windows, and the picture import dialog with fingers.

### U. Accessibility and keyboard use

**Status:** not started

**What works now:** -

**How to use it from other modules:** -

**Decisions and why:** -

**Surprises and dead ends:** -

**Not done or not tested:** -

### V. Full user journeys

**Status:** merged in #38 (2027-01-02)

**What works now:** Chromium tests of whole journeys. `journey-flat` makes one flat from a picture to an exported file and PNG. `journey-samples` furnishes every sample, undoes everything back to the sample, redoes it, and moves it to an empty browser. `journey-interrupted` covers reloads, switching projects, half-finished tools and damaged files. They compare the stored project data.

**How to use it from other modules:**

- The tests in `journey-flat` share one page and run in order. If one fails, the ones after it don't run. Run the whole file, not a single test.
- Detected walls join the walls that are already drawn, and lines that are drawn already are not suggested. See `wall-review/fit.ts`.

**Decisions and why:**

- Tracing snaps to the grid, so a traced wall lies some centimetres beside the picture. An accepted partition then ended short of it and the room stayed undivided, and *Accept all* doubled every traced wall. Ends now move to the centre line of a wall they touch, or to its corner.
- A kitchen run starts where the face of the next wall leaves a whole cabinet free, at any angle. Before, only exact right angles counted, and cabinets went into slanted walls.
- The kitchen builder tells the two sides of a wall apart. A wall that stands free in a room is listed twice.
- Pending suggestions and moving the picture end when another project opens, also if that is a copy with the same picture.

**Surprises and dead ends:**

- Naming a room selects it, and new items go into the selected room.
- Playwright calls horizontal and vertical SVG lines hidden. Wait for their number instead.
- "Saved" isn't shown after a reload, so the tests make a change and undo it before they read the data.
- Without a graphics card, opening Walk on the furnished flat held up the page, and so autosave, for about 5 seconds. Nothing was lost.
- The turn handle of a selected item can cover the item behind it.

**Open questions:**

- A wall that is traced only partly is still suggested as a whole, and accepting it overlaps the traced part.
- Uploading a photo takes two undo steps: one for the finish, one for the photo in the project.

**Not done or not tested:** Chromium with a mouse only. Cropping and straightening, PDFs, L-shaped kitchens and placing by dragging are left to the tests of their own packages. The picture is synthetic. No real scans.

### W. Awkward geometry

**Status:** merged in #37 (2027-01-02)

**What works now:** Thick walls at short ones, rooms whose floor is in several parts, and openings beside changed joints. The four samples give exactly the same walls, rooms and saved data as before, also after moving any of their corners by 7 mm.

**How to use it from other modules:**

- Openings keep clear of the joints when walls change: normalizer `geometry.fit-openings` (order 35, after `editor2d.fit-openings`). Nothing to call.
- A room's `outline` can run along a line in both directions. Such a line joins two parts of its floor and normally lies inside a wall.
- `floorPlan` now remembers results for each pair of `walls` and `nodes`. While a corner is dragged, the flat before and after share `walls`.

**Decisions and why:**

- A corner's tip may not be longer than the shorter wall plus half the other's thickness. Before, a 175 mm stub in a 400 mm wall got a 430 mm spike. Ordinary sharp corners keep theirs.
- A wall can cover floor of a room it doesn't belong to, such as a thick wall right behind a thin one. That floor is no longer counted.
- Openings slide out of a joint, get narrower only without room and are removed below 100 mm, like at a split. This happens only when the edit changed the joint. Older projects stay as saved, and a drag back restores the opening.
- Walls are never moved to fix a drawing.

**Surprises and dead ends:**

- In random edits, 12% of the openings were partly hidden in a joint: drawn in the plan, cut off in 3D. Splitting only looked at openings across the new wall's centre line, not its thickness.
- Deciding for each edge whether floor lies beside it left outlines open where edges almost touch. `region.ts` now asks once for each space, so an outline always closes.
- Joining parts of a floor at their nearest corners could run the line across the floor and break the 3D triangles. It now uses the nearest places on the edges.

**Measured:** a drag step with all geometry and opening normalizers, old and new code in turn on a busy computer, median: 112 walls 6.4 and 6.3 ms, with 112 windows 7.7 and 7.4 ms, `awkward` 1.6 ms for both.

**Not done or not tested:**

- A partition that ends at a wall's face instead of its centre line still leaves one room with one name, although its floor is in two parts. Two rooms would need the wall split there, because a wall side belongs to one room.
- A line between two parts of a floor could in theory cross another room, if that is the shortest way. None of 5,422 random floors had one.
- Openings that were already hidden in an older project stay hidden until their wall or its neighbours change.
- Only Chromium and a mouse. Lengths typed in panels were not tried in the browser.

### X. Help texts

**Status:** mostly done, merged in #43 with steps 3 and 4 of the user experience plan (2027-01-02)

**What works now:** A choice of ways to start in an empty plan or 3D view, and a bar that says how to go on with a picture that has no walls yet. See [DESIGN.md](DESIGN.md#starting-and-moving).

**How to use it from other modules:** Add a way to start with `registries.starts.add(...)`.

**Decisions and why:** Every way to start changes the open project instead of making a new one, so undo brings the choice back. The card hides during a drag and while a tool is active, so that it never covers the place somebody aims at.

**Surprises and dead ends:** Playwright's `dragTo` waits for the card that covers the target. Move the mouse in steps, and wait for the preview before letting go.

**Not done or not tested:** Guidance after the first walls, such as what to do next. Chromium with a mouse only.

**Planned (2027-01-02):** Add [help finding 3D models](PLAN.md#25-importing-glb-models) in **My models**. The IKEA downloader is an external reference only. Users still import their own `.glb` files through the existing picker or drop target. This update covers the plan only.
