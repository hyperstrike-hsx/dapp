# Wildlife and destruction frame times

The targets are 60 fps on High and 120 fps on Performance. Averages can hide slow turns, expensive close-ups and isolated freezes. The table counts ranges or individual resident tracks reaching the average target. The last column counts late frames during wildlife tracking.

| Preset | Fire | Traversal | Wildlife | Late wildlife frames |
| --- | ---: | ---: | ---: | ---: |
| High | 19 / 24 | 22 / 24 | 23 / 29 | 20.8% |
| Performance | 21 / 24 | 24 / 24 | 29 / 29 | 0.6% |

The median of the 24 sustained-fire averages moved from 40.2 to 78.1 fps on High and from 96.7 to 223.7 fps on Performance relative to f45ee65. High recorded 10 fire frames longer than 50 ms, down from 220. Performance recorded zero in both sweeps. These are whole-system results.

The 60/120 goal remains open. Underline, Dust Court and Whiteout averaged 85.9, 96.3 and 97.7 fps during fire on Performance. Across all 48 map and preset pairs, none of the three slowest sampled fire or movement intervals per pair showed a net increase in the renderer's program count. Some long intervals included time waiting inside a draw call. A GPU trace is needed to separate queued work from the cost of the draw itself.

## Test conditions

Apple M1 Max on AC power, headless Chrome, local development server. Each range loads in a fresh page. The 1440 × 880 viewport gives a 1800 × 1020 drawing buffer on High and 1440 × 816 on Performance. Frame limiting and vsync are disabled. The measurements describe uncapped browser animation frames on this machine. A physical display, a different resolution and longer sessions can give different results.

Run the server on port 5147. With Playwright and Chrome available, run the benchmark from the repository root.

```sh
pnpm --filter @hyperstrike/web dev --port 5147
# In another terminal
TRACK_WILDLIFE=1 PROFILE=1 FIRE_STRESS=1 node apps/web/benchmark-range.mjs
```

The benchmark waits for the residents to move. It then samples a 7.6 second burst including reload, three ignitions, one forced explosion and destruction of wood and cardboard. The next 2.3 seconds cover a 16 metre traversal with two fast turns. Entry time is excluded. Frame times are milliseconds. Average fps is the frame count divided by elapsed time for each phase. Worst and late in the fire tables include both fire and traversal. A late frame exceeds 1000/60 ms on High or 1000/120 ms on Performance. Every interval counts, including the first turns. Adding `FRAME_BUDGET=1` makes any late frame fail the command.

## What caused the slowdown

At the start of the investigation the Mac reported 85–91% GPU device utilization with the benchmark closed. Sampling after other graphics work was paused gave about 26–27%. Three samples just before this full sweep were 31%, 20% and 5%. This is system-wide activity. It cannot identify a specific app or establish the load during an earlier run.

The six-range repeat used the previous rendering code with just the Eclipse exhaust fix. Most of the recovery was already visible in that repeat, before the other changes. The large drop across unrelated ranges is consistent with graphics contention. Some rooms also have substantial costs of their own. Compare paired runs with similar background load before attributing a small difference to a code change.

### Sustained fire, fps

Each cell gives High / Performance. The first column predates the scenery changes in Matsuri and Eclipse. The columns are individual runs with variable system load and timing, so they do not isolate the cost of each optimization.

| Range | Earlier (012d310) | Previous (f45ee65) | Six-range repeat | Current sweep |
| --- | ---: | ---: | ---: | ---: |
| Underline | 56.4 / 93.8 | 29.5 / 63.9 | 55.9 / 87.1 | 56.9 / 85.9 |
| Dust Court | 63.1 / 95.2 | 32 / 69.2 | 58.3 / 100.2 | 62.6 / 96.3 |
| Bazaar | 64.7 / 117.6 | 34.3 / 70.8 | 61.3 / 133 | 69.4 / 133 |
| Whiteout | 64.3 / 97.4 | 29.9 / 64.9 | 63.5 / 97 | 63.5 / 97.7 |
| Matsuri | 89.8 / 224.8 | 31.5 / 88.7 | 61.4 / 195.2 | 77.1 / 209.9 |
| Eclipse | 138.9 / 280.4 | 53.9 / 118.7 | 125 / 243.4 | 133.6 / 270.1 |

### High repeat under the same settings

Partway through the High sweep, several consecutive maps slowed together. The repeat covers that group, Airframe where the wildlife slowdown first appeared, Cathedral for its longest frame and Underline for its sustained load. Each cell gives the full sweep followed by the separate repeat. The main totals and CSV retain every original sample. Worst covers both shooting and movement.

| Range | Fire fps | Move fps | Close wildlife fps | Worst ms | Fire frames over 50 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Airframe | 75.4 / 81.7 | 87.4 / 86.8 | dog 33.3 / 59.3 | 24.8 / 27.4 | 0 / 0 |
| Hospital | 58.7 / 118.5 | 63.8 / 136.4 | rat 55.6 / 110.9 | 46.5 / 19.2 | 0 / 0 |
| Jungle | 42.9 / 78.9 | 56.8 / 124.6 | boar 66.6 / 123, frog 70.6 / 133.6 | 58.5 / 36.8 | 4 / 0 |
| After Hours | 65.7 / 128 | 82.3 / 170.5 | cat 66.8 / 118.3 | 50.2 / 26.9 | 1 / 0 |
| Piazza | 51.1 / 90.3 | 50.7 / 93.4 | dog 47.5 / 87.9 | 62.7 / 24.4 | 3 / 0 |
| Core Hall | 48.7 / 104.7 | 73.9 / 103.8 | rat 82.8 / 114.6 | 49.7 / 27.1 | 0 / 0 |
| Cathedral | 101.6 / 103.4 | 119.5 / 116.8 | crow 126.3 / 118.9 | 76.2 / 30.3 | 2 / 0 |
| Underline | 56.9 / 57.5 | 65.5 / 67.3 | rat 74.3 / 74.9 | 42.1 / 41.6 | 0 / 0 |

## Rendering changes

- Unfocused idle previews draw at most ten times per second. Hidden documents skip drawing. Gameplay, a running horde and focused previews keep the full rendering path.
- Underline culls individual train pieces during the camera and mirror passes. The original transforms remain available for gameplay and shadow refreshes. Nearby debris buffer updates share an upload.
- Coats keep the existing screen-space error limit and shell counts. Large animals have extra intermediate mesh choices. The animal shader skips zero-contribution lamps and keeps backlighting and shadow support.
- Normal-mapped surfaces filter narrow highlights as described in the [art pipeline](RANGE_ART_PIPELINE.md). There is no change to rendering resolution or preset effects.

## Eclipse regression check

The moving shuttle's exhaust could take a fractional power of a negative interpolated coordinate near the silhouette. Bloom spread the resulting invalid values across the frame. In a separate capture, 4 of 60 frames with the exhaust visible were affected, with up to 375,200 invalid glow pixels. The corrected shader bounds the input and both presets passed the repeat capture. Run `SIGHTLINES=1 WILDLIFE=1 node apps/web/benchmark-range.mjs eclipse` to check the targets and scan the bloom buffer for non-finite values while following the shuttle for 48 frames per preset. The readback runs outside the timing benchmark.

## Close wildlife

After traversal the camera follows each resident for three seconds at horizontal distances from 4 to 1.6 metres and back. The draw count indicates that the camera submitted the body for rendering. Objects can still occlude it. Fire and debris from the burst may remain. Each row represents one animal in one room. The [wildlife notes](RANGE_WILDLIFE.md) cover the rendering paths and fallback behaviour.

| Range | Animal | High fps | p95 | Worst | Drawn / total | Perf fps | p95 | Worst | Drawn / total |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Foundry | Cat | 69 | 26.6 | 29.6 | 208 / 208 | 308.7 | 5.4 | 10.2 | 927 / 927 |
| Dust Court | Chicken | 103.7 | 17.5 | 21.9 | 312 / 312 | 258 | 7 | 9 | 775 / 775 |
| Dust Court | Goat | 67.1 | 24.9 | 31.2 | 202 / 202 | 202.6 | 8.9 | 11.3 | 608 / 608 |
| Core Hall | Rat | 82.8 | 29.5 | 37.3 | 249 / 249 | 338.3 | 4.7 | 8.3 | 1015 / 1015 |
| Piazza | Dog | 47.5 | 39.1 | 60.9 | 144 / 144 | 313.4 | 5.1 | 6.7 | 941 / 941 |
| Nightline | Crow | 95 | 18.8 | 26.2 | 285 / 285 | 288.8 | 5.6 | 9.6 | 867 / 867 |
| Underline | Rat | 74.3 | 19.8 | 31.2 | 223 / 223 | 295.4 | 4.8 | 6.5 | 887 / 887 |
| Quayside | Cat | 58 | 30.7 | 34.5 | 174 / 174 | 243.9 | 6.8 | 15.6 | 733 / 733 |
| Airframe | Dog | 33.3 | 67.7 | 78.3 | 100 / 100 | 242.7 | 6.9 | 10.6 | 728 / 728 |
| Bazaar | Chicken | 104.8 | 16.2 | 21.1 | 315 / 315 | 240.5 | 7.1 | 9.3 | 722 / 722 |
| Bazaar | Cat | 108.7 | 15.5 | 19.8 | 327 / 327 | 271.4 | 6 | 7.6 | 815 / 815 |
| Whiteout | Fox | 50.8 | 37.3 | 43.2 | 153 / 153 | 193.2 | 10.1 | 13.2 | 580 / 580 |
| Siding | Fox | 65.7 | 30.3 | 37.3 | 197 / 197 | 280.6 | 5.7 | 8.8 | 842 / 842 |
| Vault | Spider | 129 | 13.5 | 17.1 | 387 / 387 | 357.3 | 4.8 | 6.3 | 1073 / 1073 |
| Backwater | Cat | 80.6 | 23.9 | 26.8 | 242 / 242 | 311.5 | 5.4 | 6.8 | 935 / 935 |
| Canopy | Snake | 105.2 | 17 | 19.5 | 316 / 316 | 336.5 | 5 | 6.8 | 1010 / 1010 |
| Glasshouse | Frog | 94.6 | 17.1 | 22.2 | 285 / 285 | 351.5 | 4.5 | 6.6 | 1056 / 1056 |
| Glasshouse | Rabbit | 70.3 | 25.5 | 29 | 211 / 211 | 307 | 5.3 | 7.6 | 922 / 922 |
| Spillway | Deer | 60.7 | 32.5 | 43 | 183 / 183 | 277.2 | 5.9 | 9.9 | 833 / 833 |
| Matinée | Rat | 162 | 11.7 | 16.7 | 486 / 486 | 346.7 | 4.7 | 6.4 | 1040 / 1040 |
| After Hours | Cat | 66.8 | 29.6 | 45.3 | 202 / 202 | 281.7 | 5.9 | 8 | 846 / 846 |
| Atoll | Shark | 89.9 | 22.3 | 23.6 | 270 / 270 | 267.2 | 6.1 | 8.1 | 802 / 802 |
| Atoll | Fish | 76.8 | 25.8 | 31.8 | 231 / 231 | 234 | 7.1 | 9.3 | 702 / 702 |
| Hospital | Rat | 55.6 | 38.8 | 54.2 | 167 / 167 | 341.3 | 4.6 | 6 | 1024 / 1024 |
| Jungle | Boar | 66.6 | 32.7 | 37.3 | 200 / 200 | 289.2 | 5.4 | 7.8 | 868 / 868 |
| Jungle | Frog | 70.6 | 30.6 | 44.5 | 212 / 212 | 280 | 5.8 | 8.2 | 841 / 841 |
| Cathedral | Crow | 126.3 | 17.4 | 24.1 | 379 / 379 | 311.4 | 4.9 | 8 | 935 / 935 |
| Matsuri | Fox | 55.7 | 35.6 | 37.9 | 168 / 168 | 273.7 | 5.8 | 8.7 | 822 / 822 |
| Eclipse | Cat | 83.4 | 25.6 | 29.2 | 251 / 251 | 335.1 | 4.5 | 7.7 | 1006 / 1006 |

## Fire and traversal by range

[Raw frame statistics](range-frame-times.csv) include entry time, render resolution, shots, peak burning objects and the timing of the slowest interval. Host timings include waits for graphics work and do not measure GPU execution directly.

## High

24 ranges tested. 4,034 of 20,217 frames (20.0%) exceeded the 16.67 ms budget. 19 ranges averaged at least 60 fps during fire and 22 did during traversal. 0 held the budget on every frame.

| Range | Fire fps | Fire p50 | Fire p95 | Fire p99 | Move fps | Move p95 | Move p99 | Worst | Late / total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Foundry | 70 | 15.2 | 21.4 | 33 | 77.7 | 20 | 21.3 | 39.4 | 217 / 712 |
| Dust Court | 62.6 | 18.1 | 23.2 | 25.2 | 90.9 | 19.8 | 21.4 | 30.9 | 289 / 687 |
| Core Hall | 48.7 | 20.8 | 37 | 43.4 | 73.9 | 32.1 | 37 | 49.7 | 266 / 541 |
| Piazza | 51.1 | 17 | 39.2 | 46.9 | 50.7 | 39.4 | 42.1 | 62.7 | 256 / 506 |
| Nightline | 85.7 | 10.3 | 20.9 | 28.6 | 91.1 | 17.3 | 18.2 | 35.2 | 124 / 862 |
| Underline | 56.9 | 17.8 | 34.4 | 40.4 | 65.5 | 22.6 | 25.4 | 42.1 | 307 / 584 |
| Quayside | 79.1 | 12.5 | 26.1 | 30.7 | 78.5 | 19 | 21.3 | 36.7 | 198 / 783 |
| Airframe | 75.4 | 14 | 20.5 | 22.2 | 87.4 | 18.4 | 20.8 | 24.8 | 161 / 774 |
| Bazaar | 69.4 | 16.2 | 20.5 | 27 | 103.9 | 15.9 | 17.9 | 31.3 | 254 / 767 |
| Whiteout | 63.5 | 17 | 21.8 | 23.3 | 74.4 | 20.3 | 21.2 | 25.3 | 322 / 655 |
| Siding | 94.9 | 9.1 | 22.1 | 27.7 | 99.9 | 16.3 | 17.7 | 38.7 | 88 / 953 |
| Vault | 118.4 | 8.5 | 14 | 19.6 | 126.8 | 13.6 | 15.7 | 29.6 | 21 / 1193 |
| Backwater | 124.3 | 6.9 | 14 | 18.6 | 113.5 | 14.8 | 17 | 21.2 | 27 / 1206 |
| Canopy | 79.3 | 12.5 | 20.9 | 24.6 | 90.3 | 18.3 | 20.6 | 33.8 | 171 / 811 |
| Glasshouse | 95.3 | 10.9 | 16.8 | 19.6 | 89.3 | 18.8 | 20.5 | 28.9 | 74 / 931 |
| Spillway | 120.4 | 8 | 13.7 | 15.5 | 96.1 | 17.4 | 32 | 35.2 | 19 / 1137 |
| Matinée | 104.8 | 8.9 | 16.8 | 20.2 | 180.7 | 10.3 | 12.5 | 28.4 | 45 / 1213 |
| After Hours | 65.7 | 15.4 | 28.8 | 35.1 | 82.3 | 27.6 | 37 | 50.2 | 264 / 690 |
| Atoll | 92.9 | 11.7 | 17 | 18 | 119.1 | 17 | 21.3 | 26.3 | 81 / 981 |
| Hospital | 58.7 | 17.2 | 32.5 | 41.2 | 63.8 | 31.6 | 36.1 | 46.5 | 303 / 594 |
| Jungle | 42.9 | 23.3 | 44.1 | 48.8 | 56.8 | 37.8 | 41.3 | 58.5 | 287 / 458 |
| Cathedral | 101.6 | 9.1 | 19.5 | 26.9 | 119.5 | 15.8 | 20.4 | 76.2 | 78 / 1048 |
| Matsuri | 77.1 | 12.1 | 28.2 | 33.7 | 95.3 | 18.2 | 20.9 | 36.3 | 176 / 807 |
| Eclipse | 133.6 | 7.3 | 13.1 | 15.6 | 133.6 | 12.9 | 14.1 | 19.6 | 6 / 1324 |

## Performance

24 ranges tested. 3,545 of 55,049 frames (6.4%) exceeded the 8.33 ms budget. 21 ranges averaged at least 120 fps during fire and 24 did during traversal. 0 held the budget on every frame.

| Range | Fire fps | Fire p50 | Fire p95 | Fire p99 | Move fps | Move p95 | Move p99 | Worst | Late / total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Foundry | 187.4 | 4.6 | 10.5 | 13.7 | 300.3 | 4.9 | 6.6 | 18.4 | 131 / 2116 |
| Dust Court | 96.3 | 8 | 17.1 | 19.9 | 231.6 | 7.7 | 12.1 | 31.8 | 385 / 1265 |
| Core Hall | 220.3 | 3.9 | 8.3 | 10.7 | 332.5 | 4.8 | 5.6 | 12.7 | 80 / 2440 |
| Piazza | 220.5 | 3.9 | 8.7 | 11.3 | 329.9 | 4.7 | 5.4 | 17.5 | 107 / 2435 |
| Nightline | 226.9 | 3.9 | 8.1 | 10 | 316 | 5 | 5.9 | 15.7 | 70 / 2455 |
| Underline | 85.9 | 10.5 | 17.5 | 19.3 | 186.4 | 11.7 | 13.7 | 21.8 | 514 / 1082 |
| Quayside | 217.2 | 4 | 8.4 | 10.5 | 301.6 | 5.3 | 5.9 | 14.5 | 84 / 2345 |
| Airframe | 230.6 | 3.8 | 7.7 | 10.6 | 301.1 | 5.2 | 5.9 | 12.4 | 59 / 2446 |
| Bazaar | 133 | 6.6 | 13.4 | 16 | 233.7 | 7.4 | 11.2 | 20.9 | 339 / 1549 |
| Whiteout | 97.7 | 7.9 | 16.5 | 18.2 | 179.1 | 11.7 | 13.2 | 19.6 | 414 / 1156 |
| Siding | 232.2 | 3.6 | 7.9 | 10 | 342.1 | 4.7 | 5.2 | 14.5 | 68 / 2552 |
| Vault | 245.1 | 3.6 | 7.6 | 10.1 | 347.3 | 4.9 | 5.7 | 23.9 | 76 / 2662 |
| Backwater | 239.3 | 3.6 | 8.6 | 10 | 344.4 | 4.5 | 5 | 12.5 | 104 / 2612 |
| Canopy | 216 | 3.9 | 8.8 | 10.5 | 319.7 | 5.5 | 6.6 | 14.5 | 121 / 2378 |
| Glasshouse | 231.3 | 3.7 | 8.7 | 10.3 | 333 | 4.8 | 5.5 | 16.1 | 111 / 2525 |
| Spillway | 248.5 | 3.4 | 8.3 | 10 | 343.4 | 4.6 | 6.4 | 12.2 | 89 / 2679 |
| Matinée | 256 | 3.5 | 6.5 | 9.3 | 334.3 | 5 | 5.9 | 24.7 | 30 / 2715 |
| After Hours | 260.9 | 3.4 | 6.6 | 9.4 | 340.7 | 4.6 | 6.2 | 16.4 | 34 / 2768 |
| Atoll | 201.7 | 4 | 9.5 | 12.4 | 300 | 5.7 | 6.3 | 14.7 | 165 / 2223 |
| Hospital | 256.6 | 3.5 | 7.1 | 9.6 | 363.4 | 4.4 | 5 | 11.4 | 51 / 2787 |
| Jungle | 179.6 | 4.9 | 9.3 | 11 | 252.1 | 6.8 | 8.5 | 34.1 | 160 / 1946 |
| Cathedral | 238.6 | 3.4 | 9 | 10.3 | 326.2 | 5.2 | 6.1 | 14.9 | 124 / 2565 |
| Matsuri | 209.9 | 3.9 | 9.3 | 10.6 | 331.5 | 5 | 5.6 | 15.5 | 170 / 2358 |
| Eclipse | 270.1 | 3.1 | 7.6 | 9.1 | 407.3 | 4 | 4.6 | 15.1 | 59 / 2990 |
