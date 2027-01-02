<img src="assets/icon.svg" width="64" height="64" alt="">

# Flatspace

Recreate your flat and try out how it would look with new furniture, colours and materials. Runs entirely in the browser: plans and photos never leave your computer.

[Open Flatspace](https://panovce.github.io/flatspace/) or [try a sample flat](https://panovce.github.io/flatspace/?sample=awkward).

## What works today

- Start with a ready-made flat, an empty one or a picture of your floor plan.
- Draw walls and openings, check room areas and explore in Walk or Fly mode.
- Open **Picture to trace** in the **Build** tab to import an image or PDF. Crop it and set the scale using a known distance. Trace walls by hand, or detect them and review the suggestions.
- Drag furniture, lamps and accessories from the **Furnish** tab into the plan or 3D view, then move and turn them. In 3D, click a thing before you drag it; any other drag looks around. Import your own self-contained `.glb` files in **My models**.
- Group and align items.
- Set north, the season and the time of day to see where the sun falls.
- Change colours and materials on floors, ceilings, wall sides, wall zones and item parts.
- Build a straight or L-shaped kitchen along the walls of a room.
- Export the 3D view as PNG, manage projects and export a `.flatspace` backup. Autosaves live in this browser. Save a backup before clearing site data or switching devices.

All features of the first version are built. The [new look, layout and furniture](docs/PLAN.md#54a-user-experience-first) are in too. [Fixes and checks](docs/PLAN.md#54b-left-before-the-release) come before the release.

Tested on Windows in Chromium and, before the new layout, in Edge, Firefox and WebKit, the engine of Safari. Phones and tablets are for viewing. Real phones and Safari itself are not tested yet.

## Run locally

```
pnpm install
pnpm dev
```

Use Node 24 and pnpm 12. See the [contributor guide](AGENTS.md) for test commands, the [interface design](docs/DESIGN.md) for how it should look, the [agent log](docs/AGENT_LOG.md) for implementation notes and the [credits](public/assets/CREDITS.md) for bundled models.

Created in [T3 Code](https://t3.codes).
