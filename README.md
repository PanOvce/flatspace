<img src="assets/icon.svg" width="64" height="64" alt="">

# Flatspace

Recreate your flat and try out how it would look with new furniture, colours and materials. Runs entirely in the browser: plans and photos never leave your computer.

[Open Flatspace](https://panovce.github.io/flatspace/) or [try a sample flat](https://panovce.github.io/flatspace/?sample=awkward).

## What works today

- Draw walls and openings, check room areas and explore in Walk or Fly mode.
- Open **Picture to trace** to import an image or PDF. Crop it, set the scale using a known distance and trace walls by hand.
- Import a self-contained `.glb` in **My models** and place a saved model. Change colours on selected item parts.
- Manage projects and export a `.flatspace` backup. Autosaves live in this browser. Save a backup before clearing site data or switching devices.

Wave 1 is merged. [Wave 2](docs/PLAN.md#53-wave-2-features-that-join-modules-up-to-6-agents) covers interactive placement in both views, wall review, surface editing, working lamps, furniture collision, a kitchen builder, templates and PNG export.

## Run locally

```
pnpm install
pnpm dev
```

Use Node 24 and pnpm 12. See the [contributor guide](AGENTS.md) for test commands, the [agent log](docs/AGENT_LOG.md) for implementation notes and the [credits](public/assets/CREDITS.md) for bundled models.

Created in [T3 Code](https://t3.codes).
