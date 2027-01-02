# Performance measurements (package S)

Measured on 2027-01-02 with `scripts/performance`. "Before" is `dcea4bd`, the main branch after Wave 2b. "After" is package S without the later merge of packages V and W. *Second run* repeats the two main projects with V and W merged.

**These numbers are older than the new light and materials (#44).** That change adds no render pass, but it has only been timed when 3D opens: 539 ms instead of 632 ms for the first picture, and the page blocked for 695 ms instead of 651 ms.

## Conditions

- NVIDIA RTX 4070 (Direct3D 11), AMD Ryzen 7 7800X3D, Windows 11, Chromium 161.
- 1920 x 1080, quality *standard*, no waiting for the screen (vsync off).
- Three rounds, before and after alternating. The processor was 11 to 53 % free, because other work ran at the same time. Times are the median (lowest to highest) in ms. Counts are the same in every round unless a range is given.

**This computer has no integrated graphics. 60 pictures per second on an ordinary laptop is not verified.** See *Measuring on a laptop*.

Generated projects: **mixed** 6 rooms and 100 items; **lamps** 60 lamps at night; **imported** 60 copies of a model with 24 parts and 6 of one with 250,000 triangles; **large** 48 rooms and 500 items.

## Moving the camera

| Project | | Before | After |
|---|---|---|---|
| mixed | median time between pictures | 3.10 (3.10–3.40) | 1.60 (1.60–1.70) |
| | 95th percentile | 54.2 (52.7–59.7) | 23.3 (18.3–25.8) |
| | draw calls, of these shadows | 1120, 842 | 254, 116 |
| | triangles | 180,000 | 34,000 |
| lamps | median | 1.50 (1.40–1.60) | 1.40 (1.20–6.40) |
| | 95th percentile | 108 (88.6–118) | 16.4 (12.0–133) |
| | draw calls | 328 | 254 |
| imported | median | 10.0 (9.60–10.2) | 1.40 (1.10–1.80) |
| | 95th percentile | 13.2 (12.7–14.5) | 2.40 (1.50–44.7) |
| | draw calls | 3872 | 128 |
| | triangles | 5,360,000 | 616,000 |
| large | median | 25.7 (22.8–28.3) | 7.30 (5.40–12.4) |
| | 95th percentile | 1052 (815–1137) | 42.6 (40.6–62.7) |
| | draw calls | 6081 | 1259 |

## From an edit to the picture

| Project | Edit | Before | After |
|---|---|---|---|
| mixed | move a corner | 80.8 (71.2–91.0) | 44.6 (32.7–162) |
| | paint | 77.9 (60.3–82.2) | 16.4 (9.80–58.3) |
| | move an item | 13.6 (9.70–13.8) | 17.0 (14.0–17.7), see second run |
| lamps | corner | 109 (76.2–112) | 59.4 (42.4–92.6) |
| | paint | 90.1 (81.6–108) | 7.00 (5.70–7.90) |
| | item | 73.9 (69.4–104) | 46.2 (26.8–50.0) |
| imported | corner | 70.8 (60.0–83.9) | 23.3 (18.7–51.2) |
| | paint | 69.4 (57.2–79.3) | 5.80 (5.30–10.6) |
| | item | 13.1 (11.9–15.2) | 8.30 (7.00–12.0) |
| large | corner | 1232 (1165–1647) | 91.9 (77.9–124) |
| | paint | 1284 (1221–1700) | 44.5 (40.4–59.5) |
| | item | 61.3 (60.6–63.3) | 44.5 (36.5–73.8) |

The edit itself can be drawn first and its daylight one picture later. These times end at the first picture.

## Dragging, opening, storing

| | Before | After |
|---|---|---|
| Drag an item in 3D, work per step: mixed | 44.0 (26.9–47.3) | 32.5 (30.6–61.8), no clear change |
| imported | 127 (90.8–128) | 12.9 (11.0–17.4) |
| large | 169 (152–196) | 45.0 (43.4–97.3) |
| Drag an item in the plan: mixed | 9.42 (8.23–10.8) | 12.8 (11.4–14.7) |
| large | 28.8 (26.9–32.1) | 25.1 (21.6–37.4) |
| Drag a wall in the plan: mixed | 9.94 (9.25–11.1) | 12.0 (10.8–12.2) |
| large | 37.0 (31.8–42.9) | 31.9 (29.1–47.0) |
| Open 3D: mixed | 559 (545–910) | 645 (559–719) |
| lamps | 107 (107–141) | 148 (136–441) |
| imported | 135 (112–142) | 151 (129–236) |
| large | 364 (314–368) | 506 (390–577), see second run |
| Large project, 169 kB: save | 4.30 (3.60–5.40) | 3.60 (3.00–9.60) |
| load | 11.5 (11.1–11.9) | 10.7 (9.50–13.1) |

Nothing in package S changes the plan editor, so its differences show how far the measurement can be off.

Resting: no draw calls and no animation frames in the plan and in 3D, before and after.
First load, compressed: 580.7 kB before, 582.9 kB after. The limit is 1 MB.

## Second run

The first run showed a few slower results: moving an item in mixed, and opening 3D. Repeated against `b11f90d`, with the processor 29 to 81 % free, three rounds:

| | Before | After |
|---|---|---|
| Move the camera, mixed: median | 2.20 (2.20–3.10) | 1.30 (1.20–1.30) |
| 95th percentile | 40.3 (39.5–45.0) | 16.1 (13.2–18.2) |
| large: median | 18.7 (14.2–27.1) | 4.60 (3.30–5.80) |
| 95th percentile | 813 (781–1046) | 30.4 (23.2–34.0) |
| Edit an item, mixed | 10.2 (7.10–12.7) | 8.80 (7.80–10.8) |
| large | 59.9 (36.8–61.7) | 41.0 (39.4–45.1) |
| Edit a corner, mixed | 65.6 (53.2–70.0) | 25.0 (20.5–33.7) |
| large | 1217 (914–1611) | 74.8 (51.6–86.8) |
| Drag in 3D, mixed | 41.7 (24.0–60.3) | 16.3 (15.0–17.2) |
| large | 142 (44.0–152) | 49.7 (37.3–52.6) |
| Open 3D, mixed | 552 (497–697) | 574 (549–577) |
| large | 356 (269–385) | 366 (313–369) |

So opening 3D and moving an item in mixed are unchanged, not slower. Dragging in the plan showed no clear change either.

## Memory

| | Before | After |
|---|---|---|
| Canvases kept after opening 3D six times | 10 | 1 |
| Binary data then | 65.4 MB | 15.9 MB |
| Binary data after switching projects eight times | 73.3 MB | 12.1 MB |

## Pictures

50 pictures before and after: `furnished`, `awkward`, mixed, lamps and imported, each with five settings of the sun (high, low, strong, cloudy, night) in standard and low. The largest mean difference is 0.003 and the largest difference of one pixel is 2, both of 255. None is visible. Repeated after merging V and W, with the same result.

## Without a graphics card

Measured with Chromium's software renderer and the browser test `journey-flat.spec.ts` of package V, one run each, time in which the page was blocked:

| Step | Before | After |
|---|---|---|
| Set north and the time of day | 4.0 s, longest 1.0 s | 1.4 s, longest 1.0 s |
| Furnish a room in the plan and in 3D | 2.7 s, longest 0.9 s | 2.8 s, longest 0.9 s |
| Export a picture | 3.0 s, longest 0.7 s | 5.1 s, longest 0.7 s |

Before, every new picture was drawn in full until four in a row had been slow. Now movement is drawn simply from the start. Exporting takes longer because the exported picture is always drawn in full; on a slow computer it could be one with fewer pixels. The first picture still blocks for up to a second.

## Measuring on a laptop

1. Install Node 24 and pnpm 12. Plug the laptop in and close other programs.
2. `git clone https://github.com/PanOvce/flatspace`, then `pnpm install` in that folder.
3. `pnpm exec playwright install chromium`
4. `node scripts/performance/measure.ts --only mixed` takes a minute or two. Microsoft Edge also works: `--browser msedge`.
5. The line *Graphics* must name the integrated graphics, for example Intel Iris Xe or AMD Radeon Graphics. If it names a separate graphics card, choose the power-saving graphics for that browser in the system's graphics settings. If it names SwiftShader, the result is useless.
6. Look at *mixed: move camera*. 60 pictures per second need a *median* and ideally a *p95* below 16.7 ms.

Other options: `--quality low`, `--size 1366x768`, `--compare origin/main --rounds 3` for before and after, `--pictures` to compare pictures. The report is also written to `scripts/performance/dist/report.md`.
