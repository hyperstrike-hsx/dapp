# Wildlife and destruction frame times

**Neither preset held its budget on every frame.** All 22 ranges met their average target during traversal. Underline missed 60 fps during sustained fire on High. Dust Court, Underline, Whiteout, Bazaar and Jungle missed 120 fps during sustained fire on Performance.

The share of late frames changed from 23.5% to 18.6% on High and from 19.3% to 20.4% on Performance compared with the previous report. The previous sweep included plugged-in runs. The Mac reported battery power at the start and end of both the tracking and stress runs here. Power, background activity and different resident paths make the change between sweeps an imperfect measure of the rendering changes.

## Test conditions

Apple M1 Max, Chrome 159.0.8154.113 in headless mode, local development server. Each range loads in a fresh page. The 1440 × 880 viewport gives a 1800 × 1020 drawing buffer on High and 1440 × 816 on Performance. Frame limiting and vsync are disabled. The measurements describe uncapped browser animation frames on this machine. A physical display, a different resolution and longer sessions can give different results.

Run the server on port 5147. With Playwright and Chrome available, run the benchmark from the repository root.

```sh
pnpm --filter @hyperstrike/web dev --port 5147
# In another terminal
WILDLIFE=1 PROFILE=1 FIRE_STRESS=1 FRAME_BUDGET=1 node apps/web/benchmark-range.mjs
```

The benchmark waits for the residents to move. It then samples a 7.6 second burst including reload, three ignitions, one forced explosion and destruction of wood and cardboard. The next 2.3 seconds cover a 16 metre traversal with two fast turns. Entry time is excluded. Frame times are milliseconds. Average fps is the frame count divided by elapsed time for each phase. Worst and late include both phases. A late frame exceeds 1000/60 ms on High or 1000/120 ms on Performance. Every interval counts, including the first turns. Adding `FRAME_BUDGET=1` makes any late frame fail the command.

## Where time goes

The [wildlife renderer](RANGE_WILDLIFE.md) prepares multiple triangle lists for repeated fur layers. Each pass applies its own projected error limit. Both views share the same skinning result. The body and silhouette cards retain their original meshes. The worker spends extra time preparing the lists before entry.

In a separate fixed-pose test, the camera and animal stayed still while the renderer drew the animal alone at 1440 × 816. Each value is the median of three batches of 20 frames with a synchronous pixel read at the end of each batch. Both paths use the pose cache. Only the repeated shell triangles change. These measurements isolate the coat change and exclude the rest of the game.

| Animal | Distance | Coat setting | Original shell mesh, ms | Selected mesh, ms |
|---|---:|---|---:|---:|
| Cat | 4 m | High | 6.23 | 1.97 |
| Goat | 3 m | High | 7.51 | 3.68 |
| Chicken | 3 m | High | 6.51 | 3.90 |
| Fox | 1.5 m | High | 8.14 | 3.37 |
| Cat | 4 m | Medium | 2.25 | 0.88 |

For the room, the main and mirror cameras skip offscreen rigid instances, retaining transparent draw order, original shot slots and tints. Rounded fittings reuse matching corners after a check of every position, normal and UV. Fire retains all ray steps and skips fine turbulence reads only where the maximum possible contribution still leaves zero density.

## Following wildlife in the live room

The tracking run uses the same viewport and a moving camera. Each resident gets three seconds at horizontal distances from 4 to 1.6 metres and back. The draw count indicates that the camera submitted the body for rendering. Objects can still occlude it. These samples exclude the controlled fire sequence.

```sh
TRACK_WILDLIFE=1 node apps/web/benchmark-range.mjs courtyard metro outpost bazaar jungle
```

| Range | Resident | High fps | High p95 ms | High drawn / frames | Performance fps | Performance p95 ms | Performance drawn / frames |
|---|---|---:|---:|---:|---:|---:|---:|
| Dust Court | Chicken | 70.5 | 28.4 | 212 / 212 | 245 | 7.1 | 735 / 735 |
| Dust Court | Goat | 53.9 | 37.1 | 162 / 162 | 190.3 | 9.9 | 572 / 572 |
| Underline | Rat | 82.3 | 19.5 | 247 / 247 | 325.1 | 4.7 | 976 / 976 |
| Whiteout | Fox | 30.2 | 70.7 | 93 / 93 | 245.5 | 6.7 | 737 / 737 |
| Bazaar | Chicken | 58.1 | 37.4 | 175 / 175 | 210.8 | 9 | 633 / 633 |
| Bazaar | Cat | 52.7 | 37.9 | 159 / 159 | 262.4 | 6.3 | 788 / 788 |
| Jungle | Boar | 91.3 | 20.9 | 274 / 274 | 299.6 | 5.1 | 899 / 899 |
| Jungle | Frog | 139 | 13.9 | 417 / 417 | 275.3 | 6 | 826 / 826 |

## Sustained fire and traversal

The [full interval summaries](range-frame-times.csv) include entry time and host timings at the slowest frame. A long host call can include waiting for the GPU to finish earlier draws. Loading the room and compiling its shaders happen outside the measured interval.

### Repeated stalls

Jungle recorded the longest interval at 340.8 ms during fire on Performance. Three separate Chrome launches averaged 149.2, 94.4 and 96.1 fps during fire, with worst intervals of 395.1, 300.7 and 343.4 ms respectively. The table keeps the original sweep. In an additional instrumented run the boar stayed on the same 8 layers and 5,808 shell indices across a 281.9 ms interval. Chrome attributed about 191 ms of the long animation frame to time before rendering began. In other runs most of the delay appeared inside the scene draw. No additional shader programs appeared in the slowest samples. The cause remains unresolved.

Whiteout’s fox averaged 29.7 fps in a separate High tracking run with a 69.7 ms p95. The much faster fixed-pose measurement excludes the moving camera, multisampled room, reflections and postprocessing. It does not predict gameplay performance.

## High

22 ranges tested. 3,486 of 18,720 frames (18.6%) exceeded the 16.67 ms budget. 21 ranges averaged at least 60 fps during fire and 22 did during traversal. 0 held the budget on every frame.

| Range | Fire fps | Fire p50 | Fire p95 | Fire p99 | Move fps | Move p95 | Move p99 | Worst | Late / total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Foundry | 67.7 | 16 | 19.9 | 22 | 70.8 | 20.9 | 23 | 31.9 | 245 / 678 |
| Dust Court | 63 | 18.2 | 23.2 | 25.9 | 87.1 | 19.8 | 31.8 | 34.8 | 316 / 680 |
| Core Hall | 77.2 | 12.4 | 24.7 | 31.7 | 95.3 | 17.4 | 18.7 | 34.5 | 149 / 808 |
| Piazza | 85.6 | 12.7 | 16.7 | 17.9 | 79.3 | 17.8 | 21.1 | 27.4 | 60 / 835 |
| Nightline | 81.7 | 11.3 | 24.1 | 28.5 | 88.8 | 17.8 | 18.6 | 34.3 | 154 / 826 |
| Underline | 58 | 17.7 | 32.4 | 35.8 | 66.5 | 22.2 | 25.1 | 38.6 | 328 / 596 |
| Quayside | 73.8 | 11.9 | 28.8 | 31.9 | 73.4 | 20.2 | 20.8 | 34.3 | 211 / 732 |
| Airframe | 80.1 | 13.1 | 18.4 | 19.7 | 84.7 | 19.5 | 22.7 | 24.9 | 122 / 804 |
| Bazaar | 65.6 | 17.1 | 21 | 22.5 | 95.1 | 17.8 | 19.1 | 26 | 305 / 718 |
| Whiteout | 62.8 | 17.4 | 21.7 | 22.6 | 74.4 | 20.9 | 23 | 33.8 | 346 / 650 |
| Siding | 91.5 | 9.4 | 24.1 | 26.6 | 82.1 | 20.3 | 22 | 27.7 | 120 / 885 |
| Vault | 102.5 | 9.4 | 17.5 | 20.2 | 74.6 | 22.1 | 24.8 | 38.7 | 110 / 952 |
| Backwater | 111.3 | 7.9 | 15.5 | 19.5 | 101.6 | 16.4 | 18.1 | 24.3 | 42 / 1080 |
| Canopy | 78.1 | 12.8 | 20.3 | 23.1 | 79.5 | 21.1 | 26.2 | 34.2 | 175 / 777 |
| Glasshouse | 86.7 | 10.6 | 21.7 | 27 | 91.2 | 18.7 | 20.4 | 31.8 | 157 / 870 |
| Spillway | 112.6 | 8.8 | 14 | 16.8 | 89.8 | 22.6 | 33.9 | 52.3 | 33 / 1064 |
| Matinée | 97.5 | 11.3 | 15.1 | 16.2 | 135.1 | 12.5 | 13.6 | 30.1 | 5 / 1053 |
| After Hours | 98.7 | 10.2 | 16.5 | 19.2 | 140.2 | 14.5 | 36.6 | 48.9 | 52 / 1073 |
| Atoll | 84.2 | 11.9 | 20.5 | 22.8 | 99.5 | 21.7 | 24.4 | 26.5 | 192 / 870 |
| Hospital | 105.2 | 9.5 | 15.4 | 17.3 | 112.3 | 15.4 | 17.4 | 26.9 | 20 / 1059 |
| Jungle | 73.6 | 14.1 | 26.2 | 29.4 | 84.3 | 26.4 | 30.2 | 55 | 217 / 754 |
| Cathedral | 95.5 | 10.1 | 20.2 | 24.7 | 99.9 | 20.2 | 23.5 | 31.3 | 127 / 956 |

## Performance

22 ranges tested. 7,067 of 34,693 frames (20.4%) exceeded the 8.33 ms budget. 17 ranges averaged at least 120 fps during fire and 22 did during traversal. 0 held the budget on every frame.

| Range | Fire fps | Fire p50 | Fire p95 | Fire p99 | Move fps | Move p95 | Move p99 | Worst | Late / total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Foundry | 136.1 | 7.3 | 11.6 | 14.2 | 205.2 | 8.3 | 9.9 | 17.4 | 387 / 1507 |
| Dust Court | 102.5 | 7.6 | 16.4 | 18.6 | 221.9 | 7.7 | 12.3 | 22.5 | 353 / 1291 |
| Core Hall | 143.1 | 6.5 | 11.5 | 14.5 | 187.6 | 10 | 10.8 | 16.2 | 411 / 1520 |
| Piazza | 158.1 | 5.5 | 12.3 | 16.5 | 165.2 | 11.3 | 16.6 | 30.1 | 315 / 1582 |
| Nightline | 146.8 | 6.8 | 10.6 | 13.6 | 187.2 | 9.9 | 12.9 | 18.3 | 402 / 1547 |
| Underline | 87.5 | 9.6 | 17.3 | 20.4 | 178.5 | 11.6 | 13.2 | 25.2 | 503 / 1076 |
| Quayside | 151.9 | 5.5 | 13 | 16.1 | 169.9 | 11 | 12.5 | 39.4 | 312 / 1546 |
| Airframe | 149.2 | 6.5 | 10.7 | 12.9 | 197.6 | 8.9 | 10.2 | 20.3 | 350 / 1590 |
| Bazaar | 119.3 | 6.8 | 14.1 | 15.5 | 216.8 | 7.8 | 11.6 | 20.1 | 348 / 1406 |
| Whiteout | 94.4 | 8.7 | 16.3 | 18.8 | 142.6 | 14.8 | 16.3 | 21.9 | 485 / 1046 |
| Siding | 145.2 | 7.1 | 11.3 | 13.4 | 199.8 | 8.8 | 10.8 | 14.9 | 336 / 1564 |
| Vault | 143.8 | 7.1 | 11.2 | 15.4 | 206.9 | 9.1 | 10.8 | 59 | 378 / 1569 |
| Backwater | 208.2 | 4.1 | 8 | 9.2 | 247.2 | 6.3 | 8.3 | 11.4 | 62 / 2152 |
| Canopy | 132.2 | 7.9 | 13.3 | 22.8 | 179.5 | 10.5 | 12.2 | 38.3 | 501 / 1418 |
| Glasshouse | 163.1 | 5.2 | 11.1 | 15.5 | 187 | 9.6 | 12.5 | 24.9 | 306 / 1671 |
| Spillway | 193.8 | 4.5 | 8.4 | 10.1 | 220.1 | 8.5 | 12.8 | 18.6 | 112 / 1980 |
| Matinée | 190.9 | 4.3 | 9.4 | 11 | 213.5 | 8.6 | 10.1 | 70.6 | 210 / 1944 |
| After Hours | 159.8 | 5.9 | 10.8 | 14.1 | 199.7 | 9.8 | 14.8 | 23.5 | 300 / 1675 |
| Atoll | 191.7 | 4.7 | 7.9 | 8.8 | 183.9 | 10.7 | 13.7 | 15.4 | 72 / 1880 |
| Hospital | 177.1 | 5.1 | 9.2 | 13.1 | 183 | 10.5 | 12.6 | 23.6 | 208 / 1767 |
| Jungle | 100.1 | 8.8 | 18.5 | 25.3 | 152.1 | 12.7 | 15.2 | 340.8 | 479 / 1111 |
| Cathedral | 180.3 | 4.6 | 10.4 | 14.5 | 208.1 | 9.1 | 11.2 | 21.8 | 237 / 1851 |
