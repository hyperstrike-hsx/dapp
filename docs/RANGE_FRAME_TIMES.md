# Wildlife and destruction frame times

**Neither preset held its frame budget throughout the test.** All 22 ranges reached the target average while moving. During fire, Dust Court, Underline, Bazaar and Whiteout missed the average on both presets. Jungle also missed on Performance.

The longest High interval was 110.2 ms during the turn in After Hours. The longest Performance interval was 191.3 ms during fire in Jungle. No new shader programs appeared in either sample. In a separate fresh-browser check, Jungle averaged 94.2 fps during fire, with a 17.5 ms 95th percentile and a 63.8 ms worst interval. The large single delay did not recur, but the sustained slowdown did. The tables keep the original sweep values.

## Test conditions

Apple M1 Max, Chrome 159.0.8154.113 in headless mode, local development server. Each range loads in a fresh page. The 1440 × 880 viewport gives a 1800 × 1020 drawing buffer on High and 1440 × 816 on Performance. Frame limiting and vsync are disabled. The measurements describe uncapped browser animation frames on this machine. A physical display, a different resolution and longer sessions can give different results.

Run the server on port 5147. With Playwright and Chrome available, run the benchmark from the repository root.

```sh
pnpm --filter @hyperstrike/web dev --port 5147
# In another terminal
WILDLIFE=1 PROFILE=1 FIRE_STRESS=1 FRAME_BUDGET=1 node apps/web/benchmark-range.mjs
```

The benchmark waits for the residents to move. It then samples a 7.6 second burst including reload, three ignitions, one forced explosion and destruction of wood and cardboard. The next 2.3 seconds cover a 16 metre traversal with two fast turns. Entry time is excluded. Frame times are milliseconds. Average fps is the frame count divided by elapsed time for each phase. Worst and late include both phases. A late frame exceeds 1000/60 ms on High or 1000/120 ms on Performance. Every interval counts, including the first turns. Adding `FRAME_BUDGET=1` makes any late frame fail the command.

## What changed

- The High pass reads the resolved multisample texture and multiplies in denoised ambient occlusion before applying volumetric scattering. This removes three full-size HDR operations while preserving sample counts.
- The floor mirror and main camera keep separate lists of visible rigid instances. Per-instance colors follow the transforms and the original shot and destruction slots are restored after drawing.
- Smoke uses a separate shader with the same turbulence, lighting and opacity. The flame ray marcher retains its original sample counts.
- The [wildlife renderer](RANGE_WILDLIFE.md) prepares close-up geometry during loading and shares the pose across fur layers. This trades some entry time and GPU memory for less work during gameplay.

## Reading the results

The first full set crossed a change of power source. The Mac was on battery during the slowdown and back on AC during the recovery. Other browsers were active, and macOS reported no thermal warning. The power source was sampled between runs. It was not logged for each frame, so these results do not isolate the effect of running on battery.

The tables use the latest complete sample for each map and preset. I repeated the first 12 High maps through Hospital and all 22 Performance maps after confirming AC power. The remaining 10 High samples come from the end of the earlier sweep, starting with Jungle. The [full interval summaries](range-frame-times.csv) retain both the initial mixed-power measurements and the repeats, including entry times and the slowest frame's host timings. The host can stall while waiting for the GPU, so the pass with the longest submission time may be waiting on earlier draws. Loading the room and compiling its shaders happen outside the measured interval.

## High

22 ranges tested. 4,128 of 17,561 frames (23.5%) exceeded the 16.67 ms budget. 18 ranges averaged at least 60 fps during fire and 22 did during traversal. 0 held the budget on every frame.

| Range | Fire fps | Fire p50 | Fire p95 | Fire p99 | Move fps | Move p95 | Move p99 | Worst | Late / total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Foundry | 61.7 | 16.2 | 27.7 | 32.1 | 73 | 21.5 | 24.8 | 36.7 | 286 / 637 |
| Dust Court | 50.7 | 22.6 | 28.7 | 32.1 | 70.9 | 41.6 | 68.6 | 81.7 | 279 / 550 |
| Core Hall | 97 | 9.7 | 18.4 | 23.7 | 101.4 | 16.9 | 19.3 | 27.7 | 84 / 972 |
| Piazza | 69.6 | 14.4 | 25.3 | 30.3 | 89.5 | 20.5 | 23.3 | 32.9 | 212 / 735 |
| Nightline | 78.4 | 13.1 | 23.4 | 31 | 89.3 | 18.4 | 21.3 | 33.3 | 165 / 802 |
| Underline | 55 | 18.5 | 36.2 | 39 | 64 | 23.1 | 26.1 | 41.8 | 312 / 567 |
| Quayside | 68 | 14.2 | 31.1 | 40.3 | 74.3 | 20.6 | 24.2 | 56.4 | 222 / 689 |
| Airframe | 68.1 | 14.3 | 28.8 | 34.2 | 79 | 22.8 | 33.2 | 41.2 | 195 / 700 |
| Bazaar | 59.9 | 18.1 | 27.9 | 31.5 | 91.7 | 19.5 | 22.9 | 35.6 | 318 / 667 |
| Whiteout | 55.9 | 17.8 | 31.1 | 34.5 | 68.5 | 26.3 | 34.4 | 51.6 | 316 / 583 |
| Siding | 75.7 | 11.4 | 30.3 | 36.1 | 87.8 | 22.9 | 27.9 | 47 | 175 / 778 |
| Vault | 107.5 | 9.5 | 15.2 | 20.1 | 84.9 | 18.4 | 21 | 28.4 | 58 / 1014 |
| Backwater | 84.8 | 10.3 | 24 | 27.6 | 89.8 | 23.1 | 32.1 | 36.2 | 159 / 852 |
| Canopy | 93.1 | 10.8 | 17.1 | 19 | 89.8 | 19.3 | 20.4 | 27.9 | 81 / 915 |
| Glasshouse | 89.1 | 10.4 | 22.1 | 29.5 | 97.1 | 17.3 | 19.6 | 39.3 | 121 / 902 |
| Spillway | 64.1 | 15.9 | 26.7 | 35.2 | 72.8 | 31.4 | 73.3 | 96.8 | 263 / 656 |
| Matinée | 95.7 | 10.9 | 17.9 | 20.2 | 145.9 | 11.5 | 14.8 | 28.5 | 76 / 1064 |
| After Hours | 111.4 | 9 | 15.4 | 18.3 | 120.4 | 19 | 93.4 | 110.2 | 40 / 1124 |
| Atoll | 71 | 14 | 22.7 | 30.7 | 110.8 | 20.5 | 22.9 | 99.1 | 199 / 795 |
| Hospital | 85.1 | 10.8 | 23.3 | 29.5 | 126.2 | 14.4 | 17.1 | 43.9 | 153 / 938 |
| Jungle | 75.1 | 13.3 | 21.8 | 32.6 | 65.2 | 32.7 | 38.2 | 41.4 | 240 / 724 |
| Cathedral | 92.9 | 10.3 | 22.9 | 25.5 | 82.4 | 24.6 | 34.3 | 41.4 | 174 / 897 |

## Performance

22 ranges tested. 7,014 of 36,353 frames (19.3%) exceeded the 8.33 ms budget. 17 ranges averaged at least 120 fps during fire and 22 did during traversal. 0 held the budget on every frame.

| Range | Fire fps | Fire p50 | Fire p95 | Fire p99 | Move fps | Move p95 | Move p99 | Worst | Late / total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Foundry | 134.8 | 7.2 | 13.3 | 15.4 | 214.9 | 7 | 10.5 | 22.2 | 380 / 1520 |
| Dust Court | 93.1 | 8.1 | 17.9 | 19.9 | 219.3 | 8.9 | 13.4 | 22.8 | 381 / 1213 |
| Core Hall | 151.8 | 6.4 | 11.3 | 14.2 | 197.5 | 8.8 | 16.8 | 28.8 | 352 / 1609 |
| Piazza | 160.5 | 5.4 | 11.3 | 14.3 | 186.4 | 9.2 | 13.4 | 25.7 | 302 / 1649 |
| Nightline | 147.6 | 6.9 | 11.1 | 13.9 | 223.5 | 7.5 | 11.1 | 16.9 | 394 / 1637 |
| Underline | 90.2 | 9.1 | 17.3 | 19.5 | 175.8 | 12 | 13.3 | 33.1 | 476 / 1092 |
| Quayside | 161.6 | 4.8 | 11.9 | 14.8 | 191.5 | 8.9 | 11.4 | 26.2 | 334 / 1670 |
| Airframe | 157.2 | 5.5 | 11.3 | 14.4 | 184.7 | 9.8 | 14.7 | 90.6 | 344 / 1620 |
| Bazaar | 119 | 6.8 | 15.5 | 17.9 | 215.9 | 8.9 | 12.1 | 19.9 | 339 / 1402 |
| Whiteout | 93.6 | 9.4 | 18.2 | 20 | 162.4 | 12 | 14.4 | 29 | 432 / 1087 |
| Siding | 153.5 | 6.1 | 11.3 | 13.6 | 197.6 | 9.2 | 13.4 | 22 | 346 / 1622 |
| Vault | 164 | 5.7 | 10.8 | 14.1 | 194.1 | 9.7 | 12.1 | 64.3 | 268 / 1694 |
| Backwater | 218.8 | 3.8 | 9.5 | 11.1 | 242.7 | 6.8 | 9.2 | 12.2 | 137 / 2222 |
| Canopy | 154.6 | 5.4 | 11.6 | 18.4 | 164.1 | 11.1 | 13.8 | 91.4 | 391 / 1553 |
| Glasshouse | 170 | 4.9 | 10.5 | 13.7 | 224.2 | 7.8 | 9.6 | 22.3 | 275 / 1809 |
| Spillway | 195.5 | 4.2 | 10.5 | 13 | 230.7 | 8.1 | 12.9 | 17.3 | 205 / 2017 |
| Matinée | 199.2 | 4 | 10 | 12 | 221.6 | 7.9 | 9.8 | 52.3 | 221 / 2024 |
| After Hours | 187.7 | 4.6 | 9.7 | 12.4 | 210.8 | 12.3 | 20.9 | 35.1 | 178 / 1912 |
| Atoll | 207.4 | 3.9 | 9.2 | 10.5 | 235.1 | 7.5 | 10.8 | 19.4 | 194 / 2119 |
| Hospital | 170.6 | 5.2 | 10.5 | 13.5 | 207.7 | 7.7 | 17.5 | 35.5 | 283 / 1775 |
| Jungle | 116.1 | 8.2 | 15 | 21.2 | 156.4 | 11.9 | 15.8 | 191.3 | 482 / 1243 |
| Cathedral | 191.3 | 4 | 10.6 | 14 | 177.9 | 10.9 | 15.6 | 44.5 | 300 / 1864 |
