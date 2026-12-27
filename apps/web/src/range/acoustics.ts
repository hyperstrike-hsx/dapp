import type { RangeMapId } from "./mapList";

// First returns off the sides of each venue, before the existing diffuse
// reverb tail. Distances are in metres from the centre of the playing lane.
// A distant facade has a longer, softer return than a platform wall.
type Boundary = [distance: number, reflection: number, cutoff: number];
export const boundaries: Record<RangeMapId, [Boundary, Boundary]> = {
  foundry: [
    [9.5, 0.2, 4300],
    [9.5, 0.17, 3150],
  ],
  courtyard: [
    [9, 0.11, 2900],
    [10, 0.13, 3600],
  ],
  reactor: [
    [10, 0.22, 4800],
    [11, 0.19, 4200],
  ],
  piazza: [
    [10, 0.16, 5100],
    [10, 0.12, 3200],
  ],
  rooftop: [
    [16, 0.045, 1800],
    [48, 0.035, 1300],
  ],
  metro: [
    [12, 0.21, 5500],
    [9, 0.23, 4700],
  ],
  docks: [
    [12, 0.13, 3400],
    [36, 0.055, 1700],
  ],
  hangar: [
    [15, 0.19, 4100],
    [14, 0.18, 3800],
  ],
  bazaar: [
    [9, 0.09, 1700],
    [10, 0.08, 2100],
  ],
  outpost: [
    [13, 0.03, 950],
    [21, 0.023, 800],
  ],
  yard: [
    [14, 0.09, 2400],
    [13, 0.08, 2900],
  ],
  vault: [
    [10, 0.24, 5700],
    [10, 0.23, 5100],
  ],
  canal: [
    [27, 0.115, 3300],
    [10, 0.145, 3700],
  ],
  ruin: [
    [11, 0.078, 1800],
    [13, 0.069, 1450],
  ],
  glasshouse: [
    [10, 0.15, 6100],
    [10, 0.13, 5200],
  ],
  dam: [
    [42, 0.07, 1700],
    [14, 0.16, 3000],
  ],
  cinema: [
    [10, 0.085, 1800],
    [10, 0.085, 1550],
  ],
  atoll:[[13,.045,3200],[27,.017,1100]],
  hospital:[[10,.19,4500],[10,.16,2800]],
  jungle:[[11,.069,1700],[14,.049,1250]],
  matsuri:[[14,.06,1800],[26,.035,1260]],
  eclipse:[[10,.19,2800],[12,.16,2200]],
  cathedral:[[9.5,.23,3100],[9.5,.21,2300]],
  office: [
    [10, 0.09, 3200],
    [10, 0.06, 1450],
  ],
};

export function roomReturns(ctx: BaseAudioContext, map: RangeMapId, out: AudioNode) {
  const input = ctx.createGain();
  input.channelCount = 1;
  input.channelCountMode = "explicit";
  const walls = boundaries[map].map(([width, reflect, hz], i) => {
    const side = i === 0 ? -1 : 1;
    const eq = ctx.createBiquadFilter(),
      delay = ctx.createDelay(0.4),
      level = ctx.createGain(),
      pan = ctx.createStereoPanner();
    eq.type = "lowpass";
    eq.frequency.value = hz;
    eq.Q.value = 0.5;
    delay.delayTime.value = (2 * width) / 343;
    level.gain.value = reflect;
    pan.pan.value = side * 0.82;
    input.connect(eq).connect(delay).connect(level).connect(pan).connect(out);
    return { side, width, reflect, delay, level, pan };
  });
  let lastX = 0,
    lastYaw = 0;
  return {
    input,
    listen(x: number, yaw: number, t: number) {
      if (Math.abs(x - lastX) < 0.035 && Math.abs(yaw - lastYaw) < 0.015) return;
      for (const w of walls) {
        const d = Math.max(0.65, w.width - x * w.side);
        w.delay.delayTime.setTargetAtTime((2 * d) / 343, t, 0.18);
        w.level.gain.setTargetAtTime(w.reflect * Math.sqrt((w.width + 5) / (d + 5)), t, 0.15);
        w.pan.pan.setTargetAtTime(w.side * 0.82 * Math.cos(yaw), t, 0.08);
      }
      lastX = x;
      lastYaw = yaw;
    },
    dispose() {
      input.disconnect();
      for (const w of walls) w.pan.disconnect();
    },
  };
}
