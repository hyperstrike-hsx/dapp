# Wildlife and destruction frame times

The targets are 60 fps on High and 120 fps on Performance. Averages can hide slow turns, expensive close-ups and isolated freezes. The table counts ranges or individual resident tracks reaching the average target. The last column counts late frames during wildlife tracking.

| Preset | Fire | Traversal | Wildlife | Late wildlife frames |
| --- | ---: | ---: | ---: | ---: |
| High | 23 / 24 | 24 / 24 | 25 / 29 | 13.5% |
| Performance | 20 / 24 | 24 / 24 | 29 / 29 | 0.7% |

## Test conditions

Apple M1 Max on AC power, headless Chrome, local development server. Each range loads in a fresh page. The 1440 × 880 viewport gives a 1800 × 1020 drawing buffer on High and 1440 × 816 on Performance. Frame limiting and vsync are disabled. The measurements describe uncapped browser animation frames on this machine. A physical display, a different resolution and longer sessions can give different results.

Run the server on port 5147. With Playwright and Chrome available, run the benchmark from the repository root.

```sh
pnpm --filter @hyperstrike/web dev --port 5147
# In another terminal
TRACK_WILDLIFE=1 PROFILE=1 FIRE_STRESS=1 node apps/web/benchmark-range.mjs
```

The benchmark waits for the residents to move. It then samples a 7.6 second burst including reload, three ignitions, one forced explosion and destruction of wood and cardboard. The next 2.3 seconds cover a 16 metre traversal with two fast turns. Entry time is excluded. Frame times are milliseconds. Average fps is the frame count divided by elapsed time for each phase. Worst and late in the fire tables include both fire and traversal. A late frame exceeds 1000/60 ms on High or 1000/120 ms on Performance. Every interval counts, including the first turns. Adding `FRAME_BUDGET=1` makes any late frame fail the command.

## Jungle

On High, Jungle averaged 88.5 fps under fire and 107.5 fps during movement. The longest interval was 24.5 ms. On Performance, Jungle averaged 164.6 fps under fire and 274.4 fps during movement. The longest interval was 18.1 ms.

The field now submits visible tiles of the original 34,000 grass blades. Bounds include wind and animal contact, and tiles touched by active footsteps remain eligible for drawing. Large background stands of trees are partitioned spatially. The previous sweep saw a 340.8 ms interval in Jungle on battery power. Power and background activity affect the results. A separate plugged-in test before the changes already measured a much shorter 33.5 ms maximum. These short tests cannot rule out intermittent stalls.

Three more fresh launches on Performance reproduced the same fire and movement sequence. The table keeps these separate from the sweep above.

| Trial | Fire fps | Fire p95 | Fire worst | Move fps | Move p95 | Move worst |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 169.1 | 10.5 | 18.9 | 261.6 | 6.2 | 7.7 |
| 2 | 173.6 | 10.5 | 20.7 | 267.1 | 5.9 | 9.4 |
| 3 | 169.8 | 10.5 | 25.9 | 269.1 | 6.2 | 8.6 |

## Close wildlife

After traversal the camera follows each resident for three seconds at horizontal distances from 4 to 1.6 metres and back. The draw count indicates that the camera submitted the body for rendering. Objects can still occlude it. Fire and debris from the burst may remain. Each row represents one animal in one room. The [wildlife notes](RANGE_WILDLIFE.md) cover the rendering paths and fallback behaviour.

| Range | Animal | High fps | p95 | Worst | Drawn / total | Perf fps | p95 | Worst | Drawn / total |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Foundry | Cat | 67.8 | 27.5 | 38.4 | 204 / 204 | 307.6 | 5.3 | 9.3 | 924 / 924 |
| Dust Court | Chicken | 102.5 | 16.8 | 19 | 308 / 308 | 256.9 | 6.7 | 10.5 | 771 / 771 |
| Dust Court | Goat | 66.4 | 29.7 | 34.8 | 200 / 200 | 181.2 | 10.5 | 13.7 | 545 / 545 |
| Core Hall | Rat | 114.9 | 14.7 | 18.8 | 345 / 345 | 358.3 | 4.7 | 6.2 | 1075 / 1075 |
| Piazza | Dog | 90.5 | 20.8 | 23.6 | 272 / 272 | 326.1 | 5 | 6.6 | 979 / 979 |
| Nightline | Crow | 96 | 17.6 | 23.2 | 289 / 289 | 289.7 | 5.6 | 10 | 870 / 870 |
| Underline | Rat | 77.4 | 19.7 | 21.4 | 233 / 233 | 242.4 | 9.1 | 12.4 | 729 / 729 |
| Quayside | Cat | 55.6 | 31.9 | 36.4 | 167 / 167 | 261.7 | 6.2 | 8.2 | 786 / 786 |
| Airframe | Dog | 59 | 34.1 | 37.7 | 177 / 177 | 252.2 | 6.4 | 11.9 | 757 / 757 |
| Bazaar | Chicken | 96.6 | 17.4 | 19.8 | 290 / 290 | 239.6 | 7.3 | 8.7 | 719 / 719 |
| Bazaar | Cat | 105.7 | 16.4 | 18.7 | 317 / 317 | 291.2 | 5.4 | 7.1 | 874 / 874 |
| Whiteout | Fox | 50 | 36 | 48.2 | 150 / 150 | 193.3 | 10.5 | 12.2 | 580 / 580 |
| Siding | Fox | 64.6 | 31.6 | 37 | 194 / 194 | 280.8 | 5.6 | 8.8 | 843 / 843 |
| Vault | Spider | 136.2 | 12.7 | 13.6 | 409 / 409 | 384.9 | 4.1 | 5.1 | 1155 / 1155 |
| Backwater | Cat | 78.6 | 24.2 | 29.8 | 236 / 236 | 313.6 | 5.3 | 7.9 | 942 / 942 |
| Canopy | Snake | 111 | 15.9 | 18.4 | 333 / 333 | 343 | 4.8 | 6.4 | 1030 / 1030 |
| Glasshouse | Frog | 120.3 | 14 | 15.7 | 361 / 361 | 366.2 | 4.5 | 5.5 | 1100 / 1100 |
| Glasshouse | Rabbit | 76.6 | 25.7 | 32.9 | 230 / 230 | 311.8 | 5.3 | 6.9 | 936 / 936 |
| Spillway | Deer | 58.1 | 39.1 | 42.2 | 175 / 175 | 287 | 6.1 | 9.5 | 861 / 861 |
| Matinée | Rat | 160.5 | 11.5 | 14.6 | 482 / 482 | 365.2 | 4.5 | 9.2 | 1096 / 1096 |
| After Hours | Cat | 117.4 | 15.2 | 22 | 353 / 353 | 287.4 | 5.6 | 7.5 | 863 / 863 |
| Atoll | Shark | 112 | 17.3 | 18.6 | 337 / 337 | 271.1 | 6 | 7.9 | 814 / 814 |
| Atoll | Fish | 92.2 | 19.8 | 25.8 | 278 / 278 | 233.7 | 7.1 | 8.5 | 702 / 702 |
| Hospital | Rat | 113.7 | 14.8 | 16.8 | 342 / 342 | 349.9 | 4.5 | 6.7 | 1050 / 1050 |
| Jungle | Boar | 121.5 | 15.9 | 20.2 | 365 / 365 | 297 | 5.2 | 7.3 | 892 / 892 |
| Jungle | Frog | 131.7 | 14.3 | 19.2 | 397 / 397 | 284.2 | 6 | 9.3 | 853 / 853 |
| Cathedral | Crow | 113.6 | 18.9 | 24.6 | 341 / 341 | 329.4 | 4.6 | 8.3 | 989 / 989 |
| Matsuri | Fox | 63 | 31.5 | 35.8 | 190 / 190 | 300 | 5.4 | 7.4 | 900 / 900 |
| Eclipse | Cat | 92.3 | 24.7 | 40.2 | 277 / 277 | 348.9 | 4.5 | 6.7 | 1047 / 1047 |

## High close-ups before and after

These separate tests used AC power and a fresh page for each map without the fire fixture. The camera followed each animal for three seconds. Random movement, occlusion and other work on the machine can affect the measurements. The High preset now smooths the fur in the strand shader at full resolution while leaving 4× multisampling on the room and body. It also removes silhouette cards guaranteed to be rejected by the shader.

```sh
TRACK_WILDLIFE=1 PRESET=HIGH node apps/web/benchmark-range.mjs outpost courtyard
```

| Animal | Before fps | After fps | Before p95 | After p95 |
| --- | ---: | ---: | ---: | ---: |
| Fox | 31 | 53.6 | 68.4 | 34.9 |
| Chicken | 69.6 | 101.5 | 31.3 | 17.5 |
| Goat | 59.7 | 68.1 | 34 | 27.1 |

## Fire and traversal by range

[Raw frame statistics](range-frame-times.csv) include entry time, render resolution, shots, peak burning objects and the timing of the slowest interval. Host timings include waits for graphics work and do not measure GPU execution directly.

## High

24 ranges tested. 2,860 of 23,086 frames (12.4%) exceeded the 16.67 ms budget. 23 ranges averaged at least 60 fps during fire and 24 did during traversal. 0 held the budget on every frame.

| Range | Fire fps | Fire p50 | Fire p95 | Fire p99 | Move fps | Move p95 | Move p99 | Worst | Late / total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Foundry | 68.5 | 15.7 | 21.5 | 23.2 | 75.5 | 20.3 | 21.3 | 38.2 | 267 / 695 |
| Dust Court | 63.1 | 17.9 | 21.8 | 23.3 | 96.8 | 18.3 | 19.7 | 29.8 | 318 / 704 |
| Core Hall | 100.1 | 9.7 | 17.7 | 22.2 | 107.2 | 15.3 | 16.4 | 31.2 | 63 / 1009 |
| Piazza | 88.8 | 11.6 | 17.1 | 19.4 | 90.8 | 17 | 18.4 | 24.7 | 64 / 884 |
| Nightline | 83 | 11.8 | 21.6 | 30 | 91.9 | 17.6 | 18.5 | 33.1 | 131 / 843 |
| Underline | 56.4 | 18 | 34.3 | 36.9 | 67.1 | 22.6 | 26.8 | 40.2 | 318 / 584 |
| Quayside | 77.8 | 12.3 | 26.5 | 31.3 | 78.2 | 18.7 | 19.9 | 37.5 | 211 / 772 |
| Airframe | 81 | 13.3 | 18.9 | 21.3 | 88.9 | 18 | 19.3 | 26.3 | 124 / 821 |
| Bazaar | 64.7 | 17.5 | 20.6 | 23.6 | 99.8 | 16.6 | 17.7 | 29.7 | 298 / 722 |
| Whiteout | 64.3 | 17.1 | 21.8 | 23.1 | 74.7 | 20.4 | 21.8 | 26.7 | 335 / 661 |
| Siding | 95.7 | 9.2 | 21.6 | 26.9 | 98.7 | 16.3 | 18.3 | 30.1 | 83 / 954 |
| Vault | 113 | 8.9 | 15.7 | 20.4 | 125.5 | 13.6 | 15.2 | 27.3 | 35 / 1149 |
| Backwater | 117.7 | 7.5 | 14.7 | 20.4 | 105.1 | 15.2 | 17.4 | 32.2 | 39 / 1137 |
| Canopy | 91.9 | 11.2 | 17.6 | 21.2 | 96.6 | 17.8 | 19 | 28.1 | 80 / 922 |
| Glasshouse | 91.6 | 10.5 | 22.6 | 28.2 | 102.1 | 16.1 | 18.5 | 30.8 | 91 / 932 |
| Spillway | 114.1 | 8.8 | 13.8 | 16.2 | 92.8 | 17.7 | 28.8 | 49.3 | 25 / 1082 |
| Matinée | 107.4 | 8.5 | 15.8 | 17.9 | 173.9 | 10.3 | 12.8 | 29.6 | 22 / 1217 |
| After Hours | 135.1 | 8.4 | 10.9 | 11.9 | 165 | 11.1 | 16.8 | 20.3 | 6 / 1408 |
| Atoll | 89.1 | 12.4 | 17.2 | 18.4 | 138.2 | 14.4 | 17.2 | 20.7 | 75 / 995 |
| Hospital | 122.6 | 8.2 | 13.7 | 15.6 | 132 | 13.4 | 14.5 | 21 | 10 / 1236 |
| Jungle | 88.5 | 12.5 | 17.6 | 21.4 | 107.5 | 17.8 | 20.1 | 24.5 | 71 / 921 |
| Cathedral | 105.5 | 9.4 | 19 | 24.6 | 118.4 | 15.7 | 16.8 | 28.2 | 67 / 1076 |
| Matsuri | 89.8 | 10.7 | 22.5 | 25.3 | 116.1 | 14.7 | 16.7 | 28.8 | 100 / 951 |
| Eclipse | 138.9 | 6.4 | 13.2 | 18.5 | 153.6 | 12 | 13.1 | 24.8 | 27 / 1411 |

## Performance

24 ranges tested. 4,423 of 54,947 frames (8.0%) exceeded the 8.33 ms budget. 20 ranges averaged at least 120 fps during fire and 24 did during traversal. 0 held the budget on every frame.

| Range | Fire fps | Fire p50 | Fire p95 | Fire p99 | Move fps | Move p95 | Move p99 | Worst | Late / total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Foundry | 180.8 | 4.6 | 10.9 | 12.6 | 315.5 | 5.1 | 6 | 16.1 | 197 / 2102 |
| Dust Court | 95.2 | 8.3 | 17.1 | 19.5 | 224.8 | 8.7 | 12.6 | 20.6 | 387 / 1241 |
| Core Hall | 227 | 3.6 | 9.2 | 10.9 | 348 | 5 | 5.7 | 19.5 | 139 / 2526 |
| Piazza | 224.3 | 3.9 | 8.6 | 10.6 | 334.4 | 4.7 | 5.4 | 14.3 | 99 / 2475 |
| Nightline | 213.1 | 3.8 | 9.8 | 11.1 | 330.4 | 5 | 5.8 | 16.3 | 175 / 2380 |
| Underline | 93.8 | 9.2 | 16.2 | 17.8 | 186 | 12.1 | 13.6 | 19.6 | 488 / 1141 |
| Quayside | 198.9 | 4.2 | 9.6 | 11.6 | 315.7 | 5 | 5.6 | 18.5 | 186 / 2238 |
| Airframe | 230 | 3.8 | 8.3 | 10.6 | 328.4 | 5 | 5.6 | 12.3 | 86 / 2504 |
| Bazaar | 117.6 | 6.8 | 15.4 | 18.4 | 226.4 | 8.7 | 12.3 | 19.4 | 338 / 1415 |
| Whiteout | 97.4 | 8.9 | 16.6 | 18.3 | 179.9 | 11.3 | 12.7 | 20.2 | 440 / 1155 |
| Siding | 237.1 | 3.4 | 8.7 | 10.8 | 345.8 | 4.7 | 5 | 14.4 | 111 / 2598 |
| Vault | 213.2 | 3.5 | 9.4 | 10.5 | 357.6 | 4.6 | 5.2 | 25.5 | 199 / 2443 |
| Backwater | 229.5 | 3.6 | 9.1 | 10.3 | 343.3 | 4.6 | 5.3 | 15.2 | 132 / 2535 |
| Canopy | 217.5 | 3.8 | 8.9 | 10.6 | 323 | 5.2 | 5.9 | 14.3 | 128 / 2397 |
| Glasshouse | 225.6 | 3.8 | 8.7 | 11.2 | 337.2 | 4.8 | 5.4 | 15.2 | 107 / 2491 |
| Spillway | 259.4 | 3.3 | 8.1 | 9.9 | 362.3 | 4.6 | 6.2 | 11.9 | 90 / 2806 |
| Matinée | 227.2 | 3.6 | 8.8 | 11 | 346.4 | 4.7 | 5.3 | 25.9 | 120 / 2524 |
| After Hours | 257.9 | 3.3 | 7.9 | 10 | 379.7 | 4.3 | 5.8 | 13.8 | 77 / 2835 |
| Atoll | 204.3 | 4 | 9.5 | 11.8 | 300.4 | 5.4 | 6.5 | 16.3 | 162 / 2244 |
| Hospital | 258.8 | 3.3 | 8.2 | 9.7 | 382.6 | 4.3 | 5.3 | 14.4 | 93 / 2847 |
| Jungle | 164.6 | 4.8 | 10.6 | 12.3 | 274.4 | 6.3 | 7.3 | 18.1 | 269 / 1883 |
| Cathedral | 216.4 | 3.6 | 9.1 | 10.4 | 343.9 | 4.8 | 5.7 | 12.7 | 161 / 2436 |
| Matsuri | 224.8 | 3.5 | 9 | 10.6 | 387.5 | 4.2 | 4.8 | 13 | 141 / 2601 |
| Eclipse | 280.4 | 3 | 8.3 | 9.2 | 434.2 | 3.9 | 4.5 | 19.1 | 98 / 3130 |
