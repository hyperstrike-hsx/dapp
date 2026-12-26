import * as T from "three";
import type { RangeSound } from "./sound";

// Reference distance, dry level. Independent of the one-shot pass-by cues.
const mix = {
  floatplane: [42, 0.34],
  outboard: [18, 0.31],
  rigging: [15, 0.18],
  traffic: [32, 0.16],
};
type Clip = keyof typeof mix;
export function vehicleSound(scene: T.Scene, sound: RangeSound) {
  const anchors: T.Object3D[] = [];
  scene.traverse((o) => {
    if (Object.hasOwn(mix, o.userData.motor)) anchors.push(o);
  });
  const abort = new AbortController();
  const delta = new T.Vector3(),
    right = new T.Vector3();
  const voices: {
    anchor: T.Object3D;
    node: AudioBufferSourceNode;
    gain: GainNode;
    pan: StereoPannerNode;
    distance: number;
  }[] = [];
  const clips = new Map<Clip, Promise<AudioBuffer>>();
  let active = false,
    started = false,
    tick = 0;
  async function attach(anchor: T.Object3D) {
    const id = anchor.userData.motor as Clip;
    const ctx = sound.context();
    if (!clips.has(id))
      clips.set(
        id,
        fetch("/audio/range/motors/" + id + ".mp3", { signal: abort.signal })
          .then((r) => {
            if (!r.ok) throw Error(id);
            return r.arrayBuffer();
          })
          .then((b) => ctx.decodeAudioData(b)),
      );
    const buffer = await clips.get(id)!;
    if (abort.signal.aborted) return;
    const node = ctx.createBufferSource(),
      gain = ctx.createGain(),
      pan = ctx.createStereoPanner();
    node.buffer = buffer;
    node.loop = true;
    gain.gain.value = 0;
    node.connect(pan).connect(gain).connect(sound.bus(0.09));
    node.start(0, (voices.length * 2.83) % buffer.duration);
    voices.push({ anchor, node, gain, pan, distance: 0 });
  }
  return {
    setActive(on: boolean) {
      active = on;
      if (on && !started) {
        started = true;
        for (const a of anchors)
          void attach(a).catch(() => {
            /* Optional ambience, offline. */
          });
      }
      if (!on)
        for (const v of voices) {
          v.distance = 0;
          v.gain.gain.setTargetAtTime(0, v.node.context.currentTime, 0.055);
        }
    },
    update(camera: T.Camera, dt: number) {
      if (!active || !voices.length || (tick += dt) < 0.032) return;
      right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      for (const v of voices) {
        const { anchor, node, gain, pan } = v;
        const id = anchor.userData.motor as Clip,
          [range, level] = mix[id];
        anchor.getWorldPosition(delta).sub(camera.position);
        const d = delta.length(),
          t = node.context.currentTime;
        const approach = v.distance
          ? T.MathUtils.clamp((v.distance - d) / tick, -36, 36)
          : 0;
        const throttle = anchor.userData.throttle ?? 1;
        v.distance = d;
        node.playbackRate.setTargetAtTime(
          ((id === "outboard" ? 0.75 + 0.39 * throttle : 1) * 343) /
            (343 - approach),
          t,
          0.095,
        );
        pan.pan.setTargetAtTime(
          (0.9 * right.dot(delta)) / Math.max(d, 1),
          t,
          0.064,
        );
        gain.gain.setTargetAtTime(
          anchor.visible
            ? (level * (0.38 + 0.62 * throttle)) / (1 + (d / range) ** 2)
            : 0,
          t,
          0.11,
        );
      }
      tick = 0;
    },
    dispose() {
      abort.abort();
      for (const v of voices) {
        v.node.stop();
        v.node.disconnect();
        v.gain.disconnect();
        v.pan.disconnect();
      }
      voices.length = 0;
      clips.clear();
    },
  };
}
