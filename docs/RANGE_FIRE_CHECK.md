# Frame times and destruction checks

These measurements predate the replacement of Catacombs with Cathedral. See the [22-range wildlife and destruction measurements](RANGE_FRAME_TIMES.md) for the current maps.

## Reproduce

With Playwright on the Node module path and Chrome installed, start the Vite server in a separate terminal.

```sh
pnpm --filter @hyperstrike/web dev --port 5147
```

From the repository root, run the sweep or focus on a single range. Use FRAME_BUDGET=1 to return a failure if even one frame misses its preset's deadline. Otherwise timing results are informational. The regular checks still require collisions, multiple concurrent fires, sustained shooting, a confirmed explosion, loss of timber and cartons, and a live WebGL context.

```sh
FIRE_STRESS=1 node apps/web/benchmark-range.mjs
PROFILE=1 FIRE_STRESS=1 PRESET=HIGH node apps/web/benchmark-range.mjs reactor
FRAME_BUDGET=1 FIRE_STRESS=1 PRESET=PERFORMANCE node apps/web/benchmark-range.mjs
```

## Method

The test starts a new page for each map in headless Chrome with frame limiting and vsync disabled. It uses a 1440 × 880 viewport at DPR 1 and the game's own resolution and antialiasing policies. The first 7.6 measured seconds cover a held trigger, a reload, three ignited drum proxies, six timber pieces and four cardboard cartons. One drum is forced to explode and the others keep burning. The temporary row is passable to keep it clear of the walking survey. The second sample moves 16 metres with two fast camera turns in the spent scene over 2.3 seconds. Loading is excluded.

Frame times are in milliseconds. Late is the percentage of intervals across both parts of the run above 16.67 ms on High or 8.33 ms on Performance. Each percentage uses the unrounded budget. Frame intervals come from requestAnimationFrame. Profile timings describe browser-side submission and may include waits for the GPU. These short runs cannot establish sustained frame rates in a long play session.

## Full development sweep

The tables preserve the full sweep, including outliers. The High pass preceded the final seaward and grass pedestal changes and indexed mesh changes in Underline and Whiteout. The Performance pass followed them. Focused repeats are listed separately. The full sweep predates the final hand clearance and Jungle foliage optimizations.

### High

On High, 2,965 of 20,109 intervals exceeded budget (14.7%). The 95th percentile met the budget in both phases on 5 of 22 maps. The longest interval was 250.3 ms.

| Range | Fire median | Fire p95 | Fire max | Turn p95 | Turn max | Late |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Foundry | 12.6 | 24.5 | 37.9 | 19.8 | 28.1 | 19.4% |
| Dust Court | 14.0 | 20.2 | 28.2 | 21.3 | 27.5 | 27.1% |
| Core Hall | 8.8 | 20.6 | 250.3 | 20.6 | 24.8 | 13.8% |
| Piazza | 11.1 | 24.4 | 53.7 | 20.6 | 27.3 | 22.3% |
| Nightline | 9.5 | 19.2 | 36.1 | 17.5 | 22.0 | 12.9% |
| Underline | 17.2 | 22.9 | 36.2 | 23.2 | 28.1 | 50.9% |
| Quayside | 12.8 | 21.1 | 31.4 | 26.8 | 36.4 | 26.6% |
| Airframe | 10.6 | 19.2 | 33.4 | 18.9 | 22.0 | 15.0% |
| Bazaar | 14.5 | 19.8 | 24.4 | 20.1 | 23.3 | 25.3% |
| Whiteout | 14.9 | 21.8 | 34.3 | 19.4 | 21.8 | 31.4% |
| Siding | 10.1 | 21.4 | 59.6 | 18.7 | 26.0 | 11.4% |
| Vault | 9.6 | 21.9 | 79.9 | 20.3 | 22.5 | 14.4% |
| Backwater | 21.3 | 33.2 | 45.3 | 33.2 | 41.9 | 56.4% |
| Canopy | 32.1 | 49.7 | 73.8 | 49.0 | 63.2 | 80.7% |
| Glasshouse | 7.7 | 16.0 | 22.1 | 18.3 | 21.9 | 6.7% |
| Spillway | 8.1 | 15.2 | 24.1 | 16.5 | 19.5 | 4.1% |
| Matinée | 7.5 | 16.2 | 28.8 | 9.8 | 12.8 | 2.6% |
| After Hours | 9.1 | 13.8 | 47.5 | 12.1 | 17.6 | 2.0% |
| Atoll | 8.3 | 17.0 | 20.4 | 15.7 | 21.3 | 5.1% |
| Hospital | 6.1 | 11.9 | 17.5 | 13.0 | 17.7 | 0.3% |
| Jungle | 10.4 | 20.6 | 25.7 | 18.5 | 22.8 | 9.0% |
| Catacombs | 6.6 | 14.7 | 20.5 | 13.6 | 20.4 | 1.7% |

### Performance

On Performance, 4,296 of 45,983 intervals exceeded budget (9.3%). The 95th percentile met the budget in both phases on 1 of 22 maps. The longest interval was 119.5 ms.

| Range | Fire median | Fire p95 | Fire max | Turn p95 | Turn max | Late |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Foundry | 4.9 | 9.6 | 20.0 | 6.8 | 7.7 | 7.3% |
| Dust Court | 4.5 | 10.8 | 27.0 | 6.4 | 13.2 | 9.7% |
| Core Hall | 3.8 | 9.1 | 16.6 | 6.9 | 9.7 | 6.8% |
| Piazza | 4.2 | 9.3 | 19.6 | 6.7 | 15.2 | 7.6% |
| Nightline | 3.9 | 9.3 | 17.8 | 5.5 | 8.7 | 8.2% |
| Underline | 8.6 | 16.4 | 19.3 | 9.8 | 16.1 | 33.8% |
| Quayside | 4.4 | 9.9 | 17.5 | 7.7 | 10.7 | 10.1% |
| Airframe | 4.0 | 9.1 | 17.0 | 6.1 | 12.6 | 8.1% |
| Bazaar | 4.5 | 10.3 | 16.9 | 7.1 | 10.4 | 14.2% |
| Whiteout | 7.4 | 15.6 | 18.9 | 10.9 | 14.6 | 33.5% |
| Siding | 3.7 | 9.1 | 15.6 | 6.5 | 10.1 | 6.4% |
| Vault | 3.5 | 9.6 | 24.6 | 6.4 | 8.3 | 8.2% |
| Backwater | 3.6 | 9.1 | 16.8 | 6.1 | 9.5 | 7.1% |
| Canopy | 4.1 | 10.2 | 22.7 | 8.0 | 17.4 | 13.1% |
| Glasshouse | 3.6 | 10.6 | 22.9 | 6.6 | 8.7 | 7.7% |
| Spillway | 3.4 | 8.4 | 14.4 | 5.2 | 9.7 | 4.1% |
| Matinée | 3.5 | 9.3 | 28.8 | 6.5 | 11.6 | 8.0% |
| After Hours | 3.9 | 9.2 | 14.0 | 5.7 | 47.3 | 8.3% |
| Atoll | 3.9 | 10.1 | 22.3 | 9.4 | 12.7 | 9.5% |
| Hospital | 3.3 | 8.2 | 17.8 | 6.1 | 8.1 | 2.8% |
| Jungle | 4.2 | 9.0 | 15.6 | 13.7 | 119.5 | 11.7% |
| Catacombs | 3.7 | 8.4 | 17.2 | 6.9 | 20.5 | 4.6% |

## Focused repeats

| Range | Fire median | Fire p95 | Fire max | Turn p95 | Turn max | Late |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Core Hall (High) | 8.6 | 19.1 | 66.1 | 21.0 | 26.2 | 12.8% |
| Underline (High) | 16.9 | 23.9 | 35.7 | 22.6 | 26.7 | 49.7% |
| Whiteout (High) | 14.8 | 21.9 | 37.0 | 19.7 | 22.9 | 33.2% |
| Atoll (High) | 9.9 | 22.7 | 186.9 | 18.9 | 30.5 | 10.8% |
| Jungle (High) | 14.6 | 26.9 | 439.4 | 19.9 | 22.5 | 25.9% |
| Canopy (High) | 10.0 | 25.7 | 107.7 | 23.8 | 32.4 | 19.6% |
| Backwater (High) | 7.6 | 17.0 | 29.6 | 16.6 | 24.5 | 5.9% |
| Jungle (Performance) | 5.1 | 11.0 | 58.3 | 10.0 | 13.3 | 21.2% |

### After the hand clearance changes

| Range | Fire median | Fire p95 | Fire max | Turn p95 | Turn max | Late |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Core Hall (High) | 10.2 | 18.5 | 35.3 | 17.7 | 21.3 | 9.0% |
| Jungle (High) | 11.7 | 24.7 | 617.0 | 19.4 | 22.6 | 22.7% |
| Atoll (High) | 10.4 | 19.8 | 60.0 | 17.2 | 22.8 | 15.3% |
| Jungle (Performance) | 4.7 | 10.2 | 43.7 | 7.6 | 10.9 | 16.3% |

### After spatially grouping bamboo and bounding the footstep shader

| Range | Fire median | Fire p95 | Fire max | Turn p95 | Turn max | Late |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Jungle (High) | 14.0 | 28.1 | 185.4 | 20.7 | 27.0 | 22.8% |
| Jungle (Performance) | 4.3 | 10.3 | 17.4 | 8.5 | 11.9 | 14.6% |

The hand and foliage repeats launched a separate Chrome process for each row. The timings varied significantly. In Core Hall, the original 250.3 ms frame did not recur in the two focused runs. In Jungle, a 439.4 ms frame included 322.2 ms inside the hand update, while the separate 617 ms frame included 438 ms in the main scene pass. Neither showed a new Three.js shader program. This does not isolate a single cause or exclude driver stalls, garbage collection or scheduling delays. The focused runs cannot establish a stable 60 or 120 fps.

## Interaction checks

- A shot traced against a low window and one against the roof in Glasshouse each removed the selected pane.
- Destroying the concessions support in Matinée removed its glazing and left no suspended broken rim.
- Atoll, Hospital, Jungle and Catacombs reported clear drill lanes. Calling the drill test controls through eight hits granted and equipped the corresponding finish in each range.
- The unit suite separately covers delayed explosions, solid cover, burn duration, slot swaps and shots through burnt openings.
