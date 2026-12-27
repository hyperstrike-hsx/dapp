# Wildlife and destruction frame times

The targets are 60 fps on High and 120 fps on Performance. Averages can hide slow turns, expensive close-ups and isolated freezes. The table counts ranges or individual resident tracks reaching the average target. The last column counts late frames during wildlife tracking.

| Preset | Fire | Traversal | Wildlife | Late wildlife frames |
| --- | ---: | ---: | ---: | ---: |
| High | 0 / 24 | 3 / 24 | 1 / 29 | 62.4% |
| Performance | 0 / 24 | 20 / 24 | 12 / 29 | 42.5% |

## Test conditions

Apple M1 Max on AC power, headless Chrome, local development server. Each range loads in a fresh page. The 1440 × 880 viewport gives a 1800 × 1020 drawing buffer on High and 1440 × 816 on Performance. Frame limiting and vsync are disabled. The measurements describe uncapped browser animation frames on this machine. A physical display, a different resolution and longer sessions can give different results.

Run the server on port 5147. With Playwright and Chrome available, run the benchmark from the repository root.

```sh
pnpm --filter @hyperstrike/web dev --port 5147
# In another terminal
TRACK_WILDLIFE=1 PROFILE=1 FIRE_STRESS=1 node apps/web/benchmark-range.mjs
```

The benchmark waits for the residents to move. It then samples a 7.6 second burst including reload, three ignitions, one forced explosion and destruction of wood and cardboard. The next 2.3 seconds cover a 16 metre traversal with two fast turns. Entry time is excluded. Frame times are milliseconds. Average fps is the frame count divided by elapsed time for each phase. Worst and late in the fire tables include both fire and traversal. A late frame exceeds 1000/60 ms on High or 1000/120 ms on Performance. Every interval counts, including the first turns. Adding `FRAME_BUDGET=1` makes any late frame fail the command.

## What changed

Matsuri renders 6,600 airborne petals and 2,600 on the paving in a single instanced draw. The canopy and petal motion follow the same wind. Eclipse animates the planet, orbital stations, rock belt and shuttle. Both ranges use updated local reflection probes.

The camera pass now tests long rigid objects and small instance batches against the view using boxes. Visibility is restored before gameplay uses the original objects. The wildlife renderer excludes shell triangles that fail the fur shader’s length, density or material test across the entire triangle. The base skin, mixed boundaries, shell count and screen-space detail thresholds remain unchanged.

The measurements below are whole-game results. The test does not isolate a particular change or guarantee a frame rate on other hardware.

## Comparison with the previous run

The previous [recorded run](https://github.com/hyperstrike-hsx/dapp/blob/012d310407ce046977c7d3c3afa536ca932ec0e4/docs/range-frame-times.csv) was faster overall. These are averages during sustained fire, in fps. The last row gives the median of the 24 map averages. They are separate sessions on the same machine.

| Range | Previous High | Current High | Previous Performance | Current Performance |
| --- | ---: | ---: | ---: | ---: |
| Underline | 56.4 | 29.5 | 93.8 | 63.9 |
| Dust Court | 63.1 | 32.0 | 95.2 | 69.2 |
| Bazaar | 64.7 | 34.3 | 117.6 | 70.8 |
| Whiteout | 64.3 | 29.9 | 97.4 | 64.9 |
| Matsuri | 89.8 | 31.5 | 224.8 | 88.7 |
| Eclipse | 138.9 | 53.9 | 280.4 | 118.7 |
| Median | 90.7 | 40.2 | 220.9 | 96.7 |

To check the slowdown during development, an additional High run alternated the previous visibility and fur modules from `012d310` with the revised modules on the same server. Whiteout averaged 29.9 then 48.4 fps under fire. Underline averaged 45.2 then 31.4 fps. Both versions ran below the earlier report. The direction changed between rooms, so these single pairs do not establish an overall speedup or explain the full difference.

A separate Whiteout trace caught a depth shader for the radar during the burst. The final sweep excludes unlit camera lamps from destruction shadow refreshes and primes dormant effects before entry. The final measurements still include late frames. The 60 and 120 fps targets remain open.

## Close wildlife

After traversal the camera follows each resident for three seconds at horizontal distances from 4 to 1.6 metres and back. The draw count indicates that the camera submitted the body for rendering. Objects can still occlude it. Fire and debris from the burst may remain. Each row represents one animal in one room. The [wildlife notes](RANGE_WILDLIFE.md) cover the rendering paths and fallback behaviour.

| Range | Animal | High fps | p95 | Worst | Drawn / total | Perf fps | p95 | Worst | Drawn / total |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Foundry | Cat | 34.2 | 59.2 | 72.3 | 103 / 103 | 116.9 | 16.7 | 24.1 | 352 / 352 |
| Dust Court | Chicken | 46.6 | 41.2 | 62.9 | 141 / 141 | 108.3 | 19.4 | 27.6 | 325 / 325 |
| Dust Court | Goat | 34.8 | 62 | 73.6 | 105 / 105 | 86.1 | 24.1 | 26.4 | 259 / 259 |
| Core Hall | Rat | 50.3 | 37.8 | 46.5 | 151 / 151 | 135.6 | 15.8 | 23 | 409 / 409 |
| Piazza | Dog | 43.3 | 48.6 | 57.8 | 131 / 131 | 120.3 | 18.6 | 24.4 | 361 / 361 |
| Nightline | Crow | 44.5 | 40.7 | 52.4 | 134 / 134 | 110.6 | 16.8 | 29.6 | 332 / 332 |
| Underline | Rat | 34.3 | 53.7 | 62.5 | 103 / 103 | 124 | 16.1 | 21.9 | 372 / 372 |
| Quayside | Cat | 28 | 69.2 | 85.1 | 84 / 84 | 98.3 | 21.2 | 26.8 | 296 / 296 |
| Airframe | Dog | 28.9 | 66.6 | 82.7 | 87 / 87 | 98 | 20.3 | 34.9 | 294 / 294 |
| Bazaar | Chicken | 45.2 | 46.5 | 65.3 | 136 / 136 | 97.1 | 21 | 29.4 | 292 / 292 |
| Bazaar | Cat | 50.4 | 36.8 | 53.5 | 152 / 152 | 114.2 | 18.4 | 24.6 | 343 / 343 |
| Whiteout | Fox | 25 | 79.2 | 98.5 | 76 / 76 | 94.2 | 22.1 | 32.4 | 283 / 283 |
| Siding | Fox | 33.1 | 65.8 | 73.2 | 100 / 100 | 106.9 | 17.9 | 24.1 | 322 / 322 |
| Vault | Spider | 59.1 | 31.9 | 38.5 | 178 / 178 | 139 | 15 | 20.7 | 418 / 418 |
| Backwater | Cat | 37.2 | 55.5 | 76 | 112 / 112 | 121.2 | 16.6 | 22 | 364 / 364 |
| Canopy | Snake | 50.3 | 39 | 47.4 | 151 / 151 | 142.9 | 15.6 | 20.9 | 429 / 429 |
| Glasshouse | Frog | 53.3 | 37.5 | 42.2 | 161 / 161 | 159.9 | 13.4 | 19.4 | 480 / 480 |
| Glasshouse | Rabbit | 33.2 | 66 | 73.4 | 101 / 101 | 128.5 | 16.1 | 21.8 | 387 / 387 |
| Spillway | Deer | 28.7 | 73.5 | 92.4 | 87 / 87 | 105.6 | 19.6 | 26.2 | 317 / 317 |
| Matinée | Rat | 66.2 | 31.5 | 41.1 | 199 / 199 | 135.5 | 15.9 | 22 | 407 / 407 |
| After Hours | Cat | 53.4 | 39 | 61.8 | 162 / 162 | 108.5 | 19.3 | 25.2 | 326 / 326 |
| Atoll | Shark | 41.8 | 48.6 | 56.7 | 126 / 126 | 115 | 17.1 | 30.9 | 345 / 345 |
| Atoll | Fish | 38.7 | 54 | 67.9 | 117 / 117 | 106.3 | 18.7 | 24.7 | 320 / 320 |
| Hospital | Rat | 51.6 | 38.7 | 48 | 155 / 155 | 144.2 | 14.6 | 20.4 | 433 / 433 |
| Jungle | Boar | 52.8 | 39.9 | 47 | 159 / 159 | 114.2 | 18.7 | 26.1 | 343 / 343 |
| Jungle | Frog | 59.4 | 33.9 | 40.2 | 179 / 179 | 113.2 | 18.6 | 25.8 | 340 / 340 |
| Cathedral | Crow | 50.5 | 44.5 | 54 | 152 / 152 | 130.1 | 15.8 | 24 | 391 / 391 |
| Matsuri | Fox | 27.2 | 76.7 | 81.1 | 82 / 82 | 107.3 | 19.3 | 26.7 | 322 / 322 |
| Eclipse | Cat | 42 | 50.2 | 58.9 | 126 / 126 | 132.5 | 15.3 | 24.1 | 399 / 399 |

## Fire and traversal by range

[Raw frame statistics](range-frame-times.csv) include entry time, render resolution, shots, peak burning objects and the timing of the slowest interval. Host timings include waits for graphics work and do not measure GPU execution directly.

## High

24 ranges tested. 6,494 of 10,164 frames (63.9%) exceeded the 16.67 ms budget. 0 ranges averaged at least 60 fps during fire and 3 did during traversal. 0 held the budget on every frame.

| Range | Fire fps | Fire p50 | Fire p95 | Fire p99 | Move fps | Move p95 | Move p99 | Worst | Late / total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Foundry | 34.6 | 30.9 | 44.2 | 48.9 | 42.5 | 41.2 | 48.3 | 64.7 | 262 / 361 |
| Dust Court | 32 | 34.7 | 53.1 | 59.1 | 46.9 | 39.5 | 45.1 | 72.7 | 238 / 352 |
| Core Hall | 45.1 | 23.8 | 40.1 | 45.2 | 51.2 | 37.7 | 41.3 | 50.8 | 274 / 462 |
| Piazza | 41.6 | 24.9 | 42.5 | 49.8 | 49 | 37.7 | 40.9 | 58.5 | 283 / 429 |
| Nightline | 40.9 | 24.5 | 44.4 | 52.1 | 46.8 | 40 | 42.7 | 58.8 | 278 / 419 |
| Underline | 29.5 | 37.5 | 52.1 | 61.7 | 37.3 | 45.1 | 49.6 | 72 | 239 / 310 |
| Quayside | 35.3 | 30.4 | 46.9 | 53.5 | 39.3 | 43.8 | 47.9 | 73.2 | 265 / 360 |
| Airframe | 39.5 | 26 | 44 | 51 | 45.3 | 46.4 | 50.5 | 73.8 | 274 / 405 |
| Bazaar | 34.3 | 32.5 | 50.3 | 58.9 | 47.7 | 40.5 | 43.4 | 67.4 | 249 / 371 |
| Whiteout | 29.9 | 36 | 51.1 | 67.3 | 36.7 | 49.9 | 55.7 | 83 | 232 / 313 |
| Siding | 44.6 | 24.2 | 39.4 | 45.6 | 50.3 | 37.8 | 41.4 | 49.8 | 288 / 456 |
| Vault | 46.3 | 22.7 | 40.2 | 51.9 | 54.7 | 37.4 | 43.4 | 55.9 | 287 / 479 |
| Backwater | 47.7 | 20.8 | 39.8 | 50.4 | 55.1 | 36.1 | 41.7 | 58 | 288 / 490 |
| Canopy | 35.3 | 29.2 | 50.7 | 64.5 | 43.9 | 45.9 | 51.7 | 73.7 | 272 / 370 |
| Glasshouse | 37.9 | 25.3 | 49.6 | 56 | 46.7 | 43 | 47.9 | 59.9 | 248 / 397 |
| Spillway | 49.3 | 21.1 | 37.8 | 43.8 | 45.1 | 44.8 | 79.1 | 112.1 | 270 / 480 |
| Matinée | 47 | 23 | 38 | 41.3 | 63.4 | 31.9 | 36.7 | 46.2 | 302 / 505 |
| After Hours | 54.2 | 18.7 | 33.1 | 36.3 | 70.2 | 32.5 | 42.1 | 46.7 | 304 / 574 |
| Atoll | 37.8 | 26.5 | 48.1 | 53.1 | 53.1 | 43.8 | 49.7 | 55.3 | 283 / 411 |
| Hospital | 50.4 | 20.3 | 37.2 | 45.9 | 59.6 | 33 | 42.4 | 53.5 | 281 / 522 |
| Jungle | 35.3 | 29 | 49.4 | 56.2 | 48.6 | 44.1 | 46.2 | 69.3 | 292 / 381 |
| Cathedral | 43 | 22.7 | 48.9 | 58.8 | 48.1 | 41.4 | 47.5 | 72.5 | 265 / 439 |
| Matsuri | 31.5 | 31.8 | 64.8 | 73.1 | 38.2 | 48.3 | 59.1 | 93.1 | 233 / 328 |
| Eclipse | 53.9 | 18.4 | 35.9 | 44.7 | 60.4 | 32.4 | 40.6 | 49.1 | 287 / 550 |

## Performance

24 ranges tested. 12,539 of 24,065 frames (52.1%) exceeded the 8.33 ms budget. 0 ranges averaged at least 120 fps during fire and 20 did during traversal. 0 held the budget on every frame.

| Range | Fire fps | Fire p50 | Fire p95 | Fire p99 | Move fps | Move p95 | Move p99 | Worst | Late / total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Foundry | 87 | 10.4 | 21.7 | 24 | 126 | 16.1 | 20.8 | 27.4 | 538 / 953 |
| Dust Court | 69.2 | 14.3 | 24.8 | 27.4 | 122.3 | 17.3 | 21.2 | 34.3 | 536 / 808 |
| Core Hall | 93 | 9.9 | 21.1 | 24.2 | 128.8 | 16.2 | 20.9 | 33 | 529 / 1005 |
| Piazza | 98.3 | 9.1 | 19 | 23.1 | 131.8 | 16.8 | 20 | 25.4 | 512 / 1052 |
| Nightline | 98.3 | 9.1 | 19.5 | 22.5 | 124.2 | 17.1 | 21.6 | 26.8 | 528 / 1033 |
| Underline | 63.9 | 13.8 | 25.3 | 29.1 | 99.9 | 21.2 | 26.1 | 32 | 614 / 716 |
| Quayside | 89.2 | 9.8 | 21.3 | 24.4 | 123.4 | 18.1 | 20.6 | 27 | 529 / 964 |
| Airframe | 96.4 | 9.4 | 19.6 | 22.8 | 132.5 | 16.7 | 19.9 | 24.9 | 522 / 1039 |
| Bazaar | 70.8 | 14.1 | 24.1 | 27 | 108.9 | 18.5 | 21.5 | 33.6 | 527 / 789 |
| Whiteout | 64.9 | 15.3 | 24.2 | 27.2 | 103.2 | 19.2 | 22.1 | 36.6 | 566 / 731 |
| Siding | 103.7 | 8.6 | 19.8 | 23.1 | 130.8 | 17.1 | 22.3 | 24.8 | 508 / 1090 |
| Vault | 95.9 | 9.4 | 19.2 | 22.1 | 133.7 | 16.7 | 21 | 37 | 536 / 1037 |
| Backwater | 110.5 | 8 | 17 | 20.1 | 138.9 | 15.6 | 18.9 | 21.8 | 490 / 1162 |
| Canopy | 93.7 | 9.6 | 20.4 | 23.8 | 124.9 | 16.9 | 20.1 | 26.4 | 531 / 1000 |
| Glasshouse | 102.7 | 8.6 | 19.1 | 22.6 | 140.3 | 15.8 | 19.8 | 26.1 | 505 / 1104 |
| Spillway | 111.9 | 8 | 16.5 | 19.8 | 142.6 | 15.9 | 22.1 | 37.8 | 479 / 1179 |
| Matinée | 98.4 | 9.3 | 18.8 | 22.7 | 131.6 | 18.2 | 20.3 | 33.4 | 536 / 1051 |
| After Hours | 105.2 | 8.5 | 18.4 | 22.5 | 144.7 | 15.3 | 18.9 | 25.1 | 509 / 1133 |
| Atoll | 97.7 | 9.2 | 19.9 | 22.5 | 127.6 | 15.6 | 19.2 | 24.8 | 514 / 1037 |
| Hospital | 109.3 | 7.9 | 18 | 21.5 | 148 | 14.3 | 19.2 | 23.8 | 474 / 1172 |
| Jungle | 66.7 | 14 | 28.3 | 37.3 | 98.7 | 21.2 | 31 | 43.4 | 506 / 735 |
| Cathedral | 96.9 | 9.3 | 19.8 | 24.6 | 124.2 | 17.9 | 21.6 | 32 | 536 / 1024 |
| Matsuri | 88.7 | 10.3 | 21.2 | 24.4 | 131.5 | 16.2 | 22.1 | 29.4 | 547 / 979 |
| Eclipse | 118.7 | 7.4 | 16 | 18.2 | 160.4 | 14 | 18.5 | 21.7 | 467 / 1272 |
