// Token IDs are permanent. Never derive them from menu or shader order.
export const finishIds = [
  "foundry",
  "courtyard",
  "reactor",
  "piazza",
  "rooftop",
  "metro",
  "docks",
  "hangar",
  "bazaar",
  "outpost",
  "yard",
  "vault",
  "canal",
  "ruin",
  "glasshouse",
  "dam",
  "cinema",
  "office",
] as const;
export type FinishId = (typeof finishIds)[number];
export const tokenId = (id: FinishId) => finishIds.indexOf(id) + 1;
export const rise = 0.33,
  resetTime = 0.56;
export const windowSeconds = (round: number) => rise + 3.4 - 0.16 * (round - 1);
export function tilt(t: number) {
  const u = Math.min(1, t / rise);
  return -Math.PI * 0.5 * (1 - u) ** 3 + 0.06 * Math.sin(u * Math.PI * 2) * u;
}
export const awardTypes = {
  Award: [
    { name: "player", type: "address" },
    { name: "family", type: "uint256" },
    { name: "run", type: "bytes32" },
    { name: "deadline", type: "uint256" },
  ],
};
export const domain = (verifyingContract: string) => ({
  name: "HyperStrike Range Finishes",
  version: "1",
  chainId: 999,
  verifyingContract,
});
export type Shot = { lane: number; time: number; origin: number[]; direction: number[] };
// [x, z, piston travel] in metres. The two deep lanes shoot through
// the gaps between the market islands. The centre pair split vertically.
export const lanes = [
  [-0.46, -1.65, 0],
  [-2.46, -0.55, 0.84],
  [2.35, -0.96, 0.18],
  [-5.85, -2.4, 1.68],
  [5.85, -2.4, 1.28],
  [-3.02, -8.45, 1.56],
  [3.02, -8.45, 0.5],
  [0.65, -4.17, 2.28],
] as const;
export function liftHeight(lane: number, time: number) {
  const u = Math.min(1, Math.max(0, time / rise));
  return lanes[lane][2] * u * u * (3 - 2 * u);
}
export const hingeY = 0.17;
export const laneYaw = (lane: number) => Math.atan2(-lanes[lane][0], 5 - lanes[lane][1]);

export const outline = [
  [-0.29, 0.45],
  [-0.405, 0.59],
  [-0.405, 1.26],
  [-0.32, 1.36],
  [-0.14, 1.42],
  [-0.14, 1.63],
  [-0.09, 1.69],
  [0.09, 1.69],
  [0.14, 1.63],
  [0.14, 1.42],
  [0.32, 1.36],
  [0.405, 1.26],
  [0.405, 0.59],
  [0.29, 0.45],
];
