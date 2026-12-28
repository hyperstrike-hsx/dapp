# Wildlife and destruction frame times

The targets are 60 fps on High and 120 fps on Performance. Averages can hide slow turns, expensive close-ups and isolated freezes. The table counts ranges or individual resident tracks reaching the average target. The last column counts late frames during wildlife tracking.

| Preset | Fire | Traversal | Wildlife | Late wildlife frames |
| --- | ---: | ---: | ---: | ---: |
| High | 20 / 24 | 23 / 24 | 21 / 29 | 20.2% |
| Performance | 21 / 24 | 24 / 24 | 29 / 29 | 0.5% |

The full sweep preceded the final bird rendering change. A [focused repeat](#focused-repeat) covers all four affected rooms and two other slow ranges. The tables keep those runs separate.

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

- Close-up coat layers share world-space positions, normals and wind calculations via the pose texture. All fur layers and silhouette fins remain enabled at the same distances.
- Dust Court, Bazaar and Whiteout cull smaller sections of opaque scenery independently. The first two retain indexed geometry in decoration batches.
- Visibility setup includes the asynchronous [Blender scenery](RANGE_ART_PIPELINE.md) on Atoll, Jungle and Matsuri. The ranges use updated reflection probes.

## Sustained fire, fps

Each cell gives High / Performance. The columns are individual runs, with variable system load. They do not isolate the effect of a specific change. GPU utilization samples before this sweep were 66%, 16% and 14%. They do not measure other GPU activity during the sweep.

| Range | Previous (9486712) | Current sweep |
| --- | ---: | ---: |
| Foundry | 70 / 187.4 | 66.4 / 187.6 |
| Dust Court | 62.6 / 96.3 | 49.2 / 98.1 |
| Core Hall | 48.7 / 220.3 | 89.3 / 239.3 |
| Piazza | 51.1 / 220.5 | 92.2 / 228 |
| Nightline | 85.7 / 226.9 | 83.9 / 217.8 |
| Underline | 56.9 / 85.9 | 58.9 / 91.6 |
| Quayside | 79.1 / 217.2 | 80.1 / 220.2 |
| Airframe | 75.4 / 230.6 | 85.4 / 217 |
| Bazaar | 69.4 / 133 | 42.2 / 135.5 |
| Whiteout | 63.5 / 97.7 | 39 / 92.1 |
| Siding | 94.9 / 232.2 | 96 / 252.3 |
| Vault | 118.4 / 245.1 | 106.8 / 247.4 |
| Backwater | 124.3 / 239.3 | 116.6 / 246.8 |
| Canopy | 79.3 / 216 | 72.5 / 220.4 |
| Glasshouse | 95.3 / 231.3 | 97.3 / 232.7 |
| Spillway | 120.4 / 248.5 | 118.3 / 275.3 |
| Matinée | 104.8 / 256 | 97.3 / 248.8 |
| After Hours | 65.7 / 260.9 | 131.1 / 254 |
| Atoll | 92.9 / 201.7 | 71.6 / 204.6 |
| Hospital | 58.7 / 256.6 | 102.8 / 276.3 |
| Jungle | 42.9 / 179.6 | 80 / 178.6 |
| Cathedral | 101.6 / 238.6 | 103.7 / 235.2 |
| Matsuri | 77.1 / 209.9 | 73.5 / 202.7 |
| Eclipse | 133.6 / 270.1 | 125.8 / 249.5 |

## Close wildlife

After traversal the camera follows each resident for three seconds at horizontal distances from 4 to 1.6 metres and back. The draw count indicates that the camera submitted the body for rendering. Objects can still occlude it. Fire and debris from the burst may remain. Each row represents one animal in one room. The [wildlife notes](RANGE_WILDLIFE.md) cover the rendering paths and fallback behaviour.

| Range | Animal | High fps | p95 | Worst | Drawn / total | Perf fps | p95 | Worst | Drawn / total |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Foundry | Cat | 68.9 | 27.2 | 29.3 | 207 / 207 | 307.8 | 5.3 | 9.3 | 924 / 924 |
| Dust Court | Chicken | 53.4 | 36.7 | 42 | 161 / 161 | 255 | 6.5 | 8.1 | 766 / 766 |
| Dust Court | Goat | 40.3 | 42.6 | 54.3 | 121 / 121 | 209.6 | 8.2 | 11.5 | 629 / 629 |
| Core Hall | Rat | 102 | 16.9 | 19.6 | 306 / 306 | 336.3 | 5 | 6.5 | 1009 / 1009 |
| Piazza | Dog | 88.9 | 19.9 | 27.3 | 268 / 268 | 303.8 | 5.2 | 8.4 | 912 / 912 |
| Nightline | Crow | 94.5 | 18 | 23.7 | 284 / 284 | 291 | 5.6 | 10.2 | 874 / 874 |
| Underline | Rat | 77.3 | 20 | 23.6 | 232 / 232 | 297.9 | 4.7 | 7.9 | 894 / 894 |
| Quayside | Cat | 57 | 31.2 | 35.3 | 172 / 172 | 250.5 | 7.1 | 8.4 | 752 / 752 |
| Airframe | Dog | 61.4 | 32.2 | 35.7 | 186 / 186 | 234.6 | 7 | 10.8 | 704 / 704 |
| Bazaar | Chicken | 50.9 | 40.1 | 49.8 | 153 / 153 | 241.2 | 6.8 | 7.8 | 724 / 724 |
| Bazaar | Cat | 59.3 | 33.2 | 43.6 | 178 / 178 | 260.6 | 6.3 | 7.8 | 782 / 782 |
| Whiteout | Fox | 48.3 | 37.5 | 40.9 | 145 / 145 | 197.3 | 10.2 | 12.6 | 592 / 592 |
| Siding | Fox | 65.7 | 30.5 | 36.6 | 198 / 198 | 276.5 | 6.1 | 9.2 | 830 / 830 |
| Vault | Spider | 133.2 | 12.7 | 17.6 | 400 / 400 | 362.4 | 4.8 | 6.4 | 1088 / 1088 |
| Backwater | Cat | 79.2 | 24.2 | 31.2 | 238 / 238 | 315.9 | 5.3 | 9.2 | 948 / 948 |
| Canopy | Snake | 92 | 18.5 | 22.2 | 276 / 276 | 306.4 | 5.4 | 8.3 | 920 / 920 |
| Glasshouse | Frog | 116.1 | 15.1 | 17.3 | 349 / 349 | 343.6 | 4.6 | 8.4 | 1032 / 1032 |
| Glasshouse | Rabbit | 77.8 | 25.4 | 29.4 | 234 / 234 | 303.3 | 5.3 | 7.5 | 910 / 910 |
| Spillway | Deer | 59.7 | 34 | 40.5 | 180 / 180 | 258.2 | 6.4 | 10.5 | 775 / 775 |
| Matinée | Rat | 147.2 | 12.7 | 16.2 | 442 / 442 | 360 | 4.7 | 6.8 | 1080 / 1080 |
| After Hours | Cat | 111.7 | 17.5 | 27.8 | 336 / 336 | 253 | 7.1 | 9.4 | 760 / 760 |
| Atoll | Shark | 71.1 | 28.6 | 31.7 | 214 / 214 | 234.3 | 6.9 | 10.5 | 704 / 704 |
| Atoll | Fish | 74.2 | 25.3 | 32.2 | 223 / 223 | 214.1 | 7.5 | 10.1 | 643 / 643 |
| Hospital | Rat | 100.6 | 17.7 | 20.8 | 302 / 302 | 339.9 | 4.8 | 7 | 1020 / 1020 |
| Jungle | Boar | 115.6 | 16.3 | 18.3 | 347 / 347 | 273.1 | 6 | 8.2 | 820 / 820 |
| Jungle | Frog | 121.1 | 15.3 | 22.5 | 364 / 364 | 265.2 | 6.2 | 8.4 | 796 / 796 |
| Cathedral | Crow | 115.5 | 18 | 23.9 | 347 / 347 | 290.7 | 5.4 | 7.9 | 873 / 873 |
| Matsuri | Fox | 58.3 | 34.9 | 39.1 | 175 / 175 | 244.9 | 6.7 | 9.1 | 735 / 735 |
| Eclipse | Cat | 82.4 | 25.6 | 35.8 | 248 / 248 | 335.1 | 4.8 | 6.5 | 1006 / 1006 |

## Fire and traversal by range

[Raw frame statistics](range-frame-times.csv) include entry time, render resolution, shots, peak burning objects and the timing of the slowest interval. Host timings include waits for graphics work and do not measure GPU execution directly.

## High

24 ranges tested. 3,235 of 21,278 frames (15.2%) exceeded the 16.67 ms budget. 20 ranges averaged at least 60 fps during fire and 23 did during traversal. 0 held the budget on every frame.

| Range | Fire fps | Fire p50 | Fire p95 | Fire p99 | Move fps | Move p95 | Move p99 | Worst | Late / total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Foundry | 66.4 | 15.9 | 22.9 | 33.8 | 77.4 | 19.4 | 22.6 | 52.8 | 247 / 685 |
| Dust Court | 49.2 | 21.3 | 33.9 | 39.6 | 54.2 | 33.7 | 40.3 | 61.4 | 299 / 500 |
| Core Hall | 89.3 | 10.4 | 21.1 | 24.1 | 102.1 | 16.4 | 18.5 | 28.7 | 95 / 915 |
| Piazza | 92.2 | 10.5 | 17 | 18.3 | 94.2 | 17 | 18.2 | 22.9 | 66 / 918 |
| Nightline | 83.9 | 10.4 | 22.3 | 28.8 | 90.7 | 17.7 | 18.7 | 33.2 | 150 / 848 |
| Underline | 58.9 | 17.4 | 32.9 | 37.5 | 63.4 | 23.9 | 30.1 | 40.6 | 308 / 594 |
| Quayside | 80.1 | 10.9 | 23.6 | 29.9 | 78.9 | 18.9 | 20.5 | 32.8 | 187 / 791 |
| Airframe | 85.4 | 11.2 | 18.2 | 21.8 | 91.6 | 17.4 | 19.3 | 27.2 | 96 / 860 |
| Bazaar | 42.2 | 23.7 | 42.4 | 48.6 | 61.3 | 36.1 | 42.5 | 58.4 | 280 / 462 |
| Whiteout | 39 | 21.6 | 45.5 | 55.5 | 71.2 | 21.1 | 21.7 | 67.5 | 285 / 461 |
| Siding | 96 | 9.2 | 20.5 | 26.1 | 98.8 | 16.2 | 17.2 | 31.4 | 83 / 958 |
| Vault | 106.8 | 9.2 | 15 | 20.2 | 100.3 | 15.9 | 17.9 | 26.4 | 44 / 1044 |
| Backwater | 116.6 | 7.2 | 15.2 | 19.1 | 110.2 | 14.9 | 17.2 | 24.7 | 40 / 1141 |
| Canopy | 72.5 | 14 | 23.4 | 29 | 88.9 | 19 | 21 | 35.9 | 243 / 757 |
| Glasshouse | 97.3 | 10.8 | 15.9 | 19.3 | 101.9 | 16.2 | 17.7 | 28 | 28 / 975 |
| Spillway | 118.3 | 8.4 | 14 | 15.9 | 96.7 | 17.3 | 22.3 | 56.7 | 18 / 1123 |
| Matinée | 97.3 | 10.3 | 16.2 | 18.5 | 173.3 | 10.9 | 13.1 | 29.4 | 26 / 1139 |
| After Hours | 131.1 | 8.5 | 11.2 | 13.9 | 150.3 | 12.3 | 18.6 | 23.7 | 6 / 1344 |
| Atoll | 71.6 | 13.7 | 24.8 | 32.3 | 116.4 | 18.7 | 23.9 | 34.4 | 203 / 812 |
| Hospital | 102.8 | 9.4 | 16.3 | 21.5 | 126.9 | 14.7 | 16.1 | 30.3 | 40 / 1074 |
| Jungle | 80 | 11.9 | 22.6 | 25.4 | 96 | 21.4 | 23.6 | 28.8 | 199 / 830 |
| Cathedral | 103.7 | 9.5 | 20 | 26.6 | 105.2 | 18.8 | 22.9 | 29.8 | 100 / 1031 |
| Matsuri | 73.5 | 12.9 | 28.1 | 34.8 | 93 | 19.1 | 20.5 | 42.8 | 188 / 773 |
| Eclipse | 125.8 | 7.8 | 13.3 | 15.2 | 124.1 | 13.9 | 15.6 | 20.3 | 4 / 1243 |

## Performance

24 ranges tested. 3,022 of 55,162 frames (5.5%) exceeded the 8.33 ms budget. 21 ranges averaged at least 120 fps during fire and 24 did during traversal. 0 held the budget on every frame.

| Range | Fire fps | Fire p50 | Fire p95 | Fire p99 | Move fps | Move p95 | Move p99 | Worst | Late / total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Foundry | 187.6 | 4.6 | 9.8 | 11.5 | 310.2 | 4.8 | 6 | 15.6 | 139 / 2140 |
| Dust Court | 98.1 | 7.7 | 17.1 | 21.6 | 221.4 | 9.1 | 12.7 | 29.4 | 360 / 1256 |
| Core Hall | 239.3 | 3.9 | 6.6 | 7.2 | 309.6 | 5.5 | 6.5 | 11.9 | 6 / 2532 |
| Piazza | 228 | 3.8 | 8 | 11.1 | 338 | 4.8 | 5.5 | 18.6 | 73 / 2511 |
| Nightline | 217.8 | 3.9 | 8.4 | 10.3 | 296.3 | 6.5 | 8.8 | 15.2 | 100 / 2338 |
| Underline | 91.6 | 8.7 | 16.9 | 18.5 | 185.5 | 11.6 | 14.1 | 20.8 | 458 / 1124 |
| Quayside | 220.2 | 4.1 | 8.5 | 10.6 | 301.4 | 5.3 | 6.1 | 14.1 | 91 / 2368 |
| Airframe | 217 | 4.2 | 7.7 | 9.8 | 313.7 | 5 | 5.7 | 12.8 | 50 / 2372 |
| Bazaar | 135.5 | 6.5 | 12.9 | 17.1 | 232.5 | 6.9 | 12.1 | 21.3 | 307 / 1565 |
| Whiteout | 92.1 | 11.6 | 17.3 | 18.8 | 177 | 11.6 | 12.9 | 20.1 | 453 / 1108 |
| Siding | 252.3 | 3.5 | 7.6 | 9 | 338.3 | 4.9 | 5.7 | 16.4 | 45 / 2697 |
| Vault | 247.4 | 3.4 | 7.6 | 9.8 | 350.8 | 4.8 | 5.5 | 25.2 | 62 / 2687 |
| Backwater | 246.8 | 3.6 | 8 | 9.6 | 345.6 | 4.6 | 5.1 | 17 | 78 / 2671 |
| Canopy | 220.4 | 4.2 | 7.1 | 8.1 | 290.8 | 5.9 | 6.8 | 11.3 | 10 / 2345 |
| Glasshouse | 232.7 | 3.8 | 7.4 | 10.1 | 329.2 | 5 | 5.5 | 13.5 | 50 / 2527 |
| Spillway | 275.3 | 3.4 | 6 | 8.6 | 350.4 | 4.6 | 6.2 | 11.3 | 27 / 2899 |
| Matinée | 248.8 | 3.5 | 7.3 | 9.9 | 351.7 | 4.7 | 5.3 | 26 | 59 / 2701 |
| After Hours | 254 | 3.6 | 6.9 | 9.4 | 344.6 | 4.9 | 6.2 | 15.5 | 42 / 2724 |
| Atoll | 204.6 | 4.2 | 8.6 | 10.5 | 290 | 5.8 | 6.8 | 12.6 | 99 / 2223 |
| Hospital | 276.3 | 3.3 | 6.3 | 8.8 | 343.4 | 4.9 | 5.8 | 11.5 | 42 / 2891 |
| Jungle | 178.6 | 4.9 | 9.5 | 11 | 217.7 | 8.3 | 10.4 | 16.8 | 153 / 1859 |
| Cathedral | 235.2 | 3.7 | 7.8 | 9.4 | 321.6 | 5.4 | 6.2 | 13.5 | 69 / 2528 |
| Matsuri | 202.7 | 4.2 | 9 | 10.3 | 319.4 | 5 | 5.8 | 15.2 | 143 / 2276 |
| Eclipse | 249.5 | 3.3 | 8.5 | 9.5 | 401.3 | 3.9 | 4.5 | 15.7 | 106 / 2820 |

## Focused repeat

The final feather change skips only the outer triangles covered entirely by down, where the shader always discards the result. The repeat includes every room with a resident chicken or crow. Underline and Whiteout have no such resident and serve as checks on run-to-run variability. There were no new shader programs in the three worst intervals of each run. These figures cannot isolate GPU contention or predict a sustained minimum frame rate.

```sh
TRACK_WILDLIFE=1 PROFILE=1 FIRE_STRESS=1 node apps/web/benchmark-range.mjs courtyard bazaar metro outpost rooftop cathedral
```

For a visual cross-check, the same pose was rendered at 900 × 510 with all 28 layers, once using the full list and once with the two draw groups. The Dust Court chicken submitted 36,513 shell triangles instead of 90,720 and the Nightline crow submitted 26,222 instead of 68,516. Each pair of RGBA8 colour buffers matched byte for byte. Hiding the shells changed both images. This check covers those two views.

The first fps column is the full sweep. The remaining columns cover the repeat, with worst and late counting both phases.

| Range | Preset | Sweep fire fps | Fire fps | Fire p95 | Move fps | Worst | Late / total |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Dust Court | High | 49.2 | 54.1 | 34.8 | 83 | 46 | 268 / 604 |
| Bazaar | High | 42.2 | 49.4 | 37.2 | 85 | 60.9 | 269 / 572 |
| Underline | High | 58.9 | 54.3 | 35.9 | 64.5 | 42.7 | 297 / 563 |
| Whiteout | High | 39 | 66.4 | 21.1 | 72.7 | 29.2 | 319 / 673 |
| Nightline | High | 83.9 | 79.3 | 23.4 | 91.7 | 35.4 | 152 / 814 |
| Cathedral | High | 103.7 | 108.9 | 18 | 117 | 27.4 | 66 / 1098 |
| Dust Court | Performance | 98.1 | 101.2 | 16.3 | 225 | 24.3 | 365 / 1288 |
| Bazaar | Performance | 135.5 | 119.9 | 15.1 | 226.9 | 21.4 | 338 / 1433 |
| Underline | Performance | 91.6 | 94.7 | 16.3 | 190.3 | 19.8 | 484 / 1158 |
| Whiteout | Performance | 92.1 | 96.6 | 16.7 | 172.5 | 21.8 | 401 / 1132 |
| Nightline | Performance | 217.8 | 230.5 | 7.4 | 318.1 | 17.7 | 42 / 2485 |
| Cathedral | Performance | 235.2 | 228.9 | 8.7 | 305.9 | 14.6 | 117 / 2445 |

Close-up bird tracking during the repeat.

| Range | Resident | Preset | Sweep fps | Repeat fps | p95 | Worst | Late / total |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Dust Court | Chicken | High | 53.4 | 57.3 | 33.8 | 38.4 | 76 / 173 |
| Bazaar | Chicken | High | 50.9 | 95.8 | 18.6 | 24.1 | 44 / 288 |
| Nightline | Crow | High | 94.5 | 97.3 | 18.5 | 21.9 | 37 / 292 |
| Cathedral | Crow | High | 115.5 | 125 | 17.2 | 21.9 | 24 / 375 |
| Dust Court | Chicken | Performance | 255 | 255.5 | 6.6 | 9.7 | 2 / 768 |
| Bazaar | Chicken | Performance | 241.2 | 248.4 | 6.7 | 8.9 | 1 / 746 |
| Nightline | Crow | Performance | 291 | 273.1 | 6 | 7.7 | 0 / 820 |
| Cathedral | Crow | Performance | 290.7 | 316.9 | 4.6 | 6.6 | 0 / 951 |
