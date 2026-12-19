// Bake the new meshes against the existing Free Zombies skeleton and actions.
import { Matrix4, Vector3 } from "three";
import { rigSculpt } from "./characters/rig.mjs";
import { capturedMotion } from "./characters/mocap.mjs";
import { infectedGeometry } from "./infected.mjs";
// Use each family’s complete A skeleton for every outfit. The old female D skin omitted four finger joints.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("./public/models/zombies/", import.meta.url));
const motions = {
  attackLeft: "attack_left_70f",
  attackRight: "attack_right_70f",
  shamble: "slowWalk_85f",
  aggressive: "walk_agressive_64f",
  limp: "walk_limp_60f",
};
function source(path) {
  const json = JSON.parse(readFileSync(join(root, path), "utf8"));
  const binary = readFileSync(join(root, dirname(path), json.buffers[0].uri));
  if (binary.length !== json.buffers[0].byteLength) throw Error("Incomplete zombie asset " + path);
  return { json, binary };
}
const uint = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
};
function pack(skeleton, letter, low) {
  const { json: g, binary } = source(`rig-gltf_joined/${skeleton}_A_joined.gltf`);
  const rig = g.skins[0],
    matrix = g.accessors[rig.inverseBindMatrices],
    view = g.bufferViews[matrix.bufferView];
  const bind = new Float32Array(
    binary.buffer,
    binary.byteOffset + (view.byteOffset ?? 0) + (matrix.byteOffset ?? 0),
    rig.joints.length * 16,
  );
  const { parts, guides } =
    letter === "F"
      ? rigSculpt(g, bind, skeleton === "ZombieFemale")
      : infectedGeometry(g, bind, letter.charCodeAt(0) - 65 + (skeleton === "ZombieFemale" ? 5 : 0), low);
  g.meshes = [];
  g.bufferViews = [];
  g.accessors = [];
  g.animations = [];
  delete g.images;
  delete g.textures;
  delete g.samplers;
  delete g.materials;
  const chunks = [];
  let length = 0;
  function append(data) {
    const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const padding = Buffer.alloc((4 - (bytes.length % 4)) % 4);
    const bufferView = g.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length }) - 1;
    chunks.push(bytes, padding);
    length += bytes.length + padding.length;
    return bufferView;
  }
  function attribute(data, type, componentType, width, metadata = {}) {
    return (
      g.accessors.push({ bufferView: append(data), type, componentType, count: data.length / width, ...metadata }) - 1
    );
  }
  // The head is one draw call including the gear. Keep the morph payload
  // proportional to the affected area instead of the entire skinned mesh.
  function sparse(entries, count) {
    const keys = [...entries.keys()].sort((a, b) => a - b);
    const values = new Float32Array(keys.length * 3);
    const min = [0, 0, 0],
      max = [0, 0, 0];
    keys.forEach((key, i) => {
      values.set(entries.get(key), i * 3);
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], values[3 * i + k]);
        max[k] = Math.max(max[k], values[3 * i + k]);
      }
    });
    const sparse = {
      count: keys.length,
      indices: { bufferView: append(new Uint16Array(keys)), componentType: 5123 },
      values: { bufferView: append(values) },
    };
    return g.accessors.push({ type: "VEC3", componentType: 5126, count, min, max, sparse }) - 1;
  }
  if (letter === "A") capturedMotion(g, bind, attribute);
  const inverses = Array.from(bind);
  const simulations = [];
  for (const { parent, points, nodes, cloth, free } of guides) {
    const anchor = g.nodes[rig.joints[parent]];
    const inverse = new Matrix4().fromArray(bind, parent * 16);
    for (const i of nodes) {
      if (rig.joints.length !== i || i > 255) throw Error("Invalid guide joint");
      const index = g.nodes.push({ name: "guide_" + i }) - 1;
      (anchor.children ??= []).push(index);
      rig.joints.push(index);
      inverses.push(...inverse.elements);
    }
    if (points.length) {
      const local = points.map((p) => new Vector3(...p).applyMatrix4(inverse).toArray());
      simulations.push({ parent, points: local, nodes, cloth, free });
    }
  }
  rig.inverseBindMatrices = attribute(new Float32Array(inverses), "MAT4", 5126, 16);
  const body = g.nodes.findIndex((n) => n.mesh === 0);
  for (const p of parts) {
    const attributes = {
      POSITION: attribute(new Float32Array(p.pos), "VEC3", 5126, 3, {
        min: p.bounds.min.toArray(),
        max: p.bounds.max.toArray(),
      }),
      NORMAL: attribute(p.normal, "VEC3", 5126, 3),
      TEXCOORD_0: attribute(new Uint16Array(p.uv), "VEC2", 5123, 2, { normalized: true }),
      COLOR_0: attribute(new Uint8Array(p.tint), "VEC4", 5121, 4, { normalized: true }),
      JOINTS_0: attribute(new Uint8Array(p.joints), "VEC4", 5121, 4),
      WEIGHTS_0: attribute(new Uint8Array(p.weights), "VEC4", 5121, 4, { normalized: true }),
      _FINISH: attribute(new Uint8Array(p.surface), "VEC4", 5121, 4),
    };
    const indices = attribute(new Uint16Array(p.indices), "SCALAR", 5123, 1);
    const primitive = { attributes, indices };
    const mesh = { name: p.name + "Surface", primitives: [primitive] };
    if (p.shapes.size) {
      const count = p.pos.length / 3;
      mesh.extras = { targetNames: [...p.shapes.keys()] };
      primitive.targets = [...p.shapes.values()].map(({ displacements, changes }) => ({
        POSITION: sparse(displacements, count),
        ...(changes.size ? { NORMAL: sparse(changes, count) } : {}),
      }));
    }
    const node = {
      name: p.name,
      skin: 0,
      mesh: g.meshes.push(mesh) - 1,
    };
    if (p.name === "trunk") node.extras = { simulations };
    if (p.eyeCenter) node.extras = { eyeCenter: p.eyeCenter };
    if (p === parts[0]) g.nodes[body] = node;
    else g.scenes[0].nodes.push(g.nodes.push(node) - 1);
  }
  if (letter === "A")
    for (const [name, file] of Object.entries(motions)) {
      const { json, binary: motion } = source(`animations-gltf/gltf_${skeleton}/${skeleton}@${file}.gltf`);
      const clip = json.animations[0],
        channels = [],
        samplers = [],
        cache = new Map();
      function copy(index) {
        const a = json.accessors[index],
          v = json.bufferViews[a.bufferView];
        const start = v.byteOffset + (a.byteOffset ?? 0),
          size = a.count * { SCALAR: 4, VEC3: 12, VEC4: 16 }[a.type];
        if (a.componentType !== 5126 || v.byteStride || !size || start + size > motion.length)
          throw Error("Unexpected motion layout " + file);
        const bytes = motion.subarray(start, start + size);
        // Each track in this pack repeats the same time array.
        const key = a.type === "SCALAR" ? bytes.toString("base64") : index;
        if (cache.has(key)) return cache.get(key);
        const bufferView = g.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: size }) - 1;
        chunks.push(bytes);
        length += size;
        const id = g.accessors.push({ ...a, bufferView, byteOffset: 0 }) - 1;
        cache.set(key, id);
        return id;
      }
      for (const { sampler, target } of clip.channels) {
        const bone = json.nodes[target.node].name;
        if (target.path !== "rotation" && !(target.path === "translation" && ["bip", "bip Pelvis"].includes(bone)))
          continue;
        const node = g.nodes.findIndex((n) => n.name === bone);
        if (node < 0) throw Error("Missing joint " + bone);
        const s = clip.samplers[sampler];
        channels.push({ target: { ...target, node }, sampler: samplers.length });
        samplers.push({ ...s, input: copy(s.input), output: copy(s.output) });
      }
      g.animations.push({ name, channels, samplers });
    }
  if (!g.animations.length) delete g.animations;
  g.buffers = [{ byteLength: length }];
  const encoded = Buffer.from(JSON.stringify(g));
  const header = Buffer.concat([encoded, Buffer.alloc((4 - (encoded.length % 4)) % 4, 32)]);
  return Buffer.concat([
    Buffer.from("glTF"),
    uint(2),
    uint(28 + header.length + length),
    uint(header.length),
    Buffer.from("JSON"),
    header,
    uint(length),
    Buffer.from("BIN\0"),
    ...chunks,
  ]);
}

export function zombieAssets() {
  const files = new Map();
  for (const rig of ["Male", "Female"])
    for (const variant of "ABCDEF") {
      for (const low of variant === "F" ? [false] : [false, true]) {
        const filename = rig.toLowerCase() + "-" + variant + (low ? "-lite" : "") + ".glb";
        files.set("models/zombies/crew/" + filename, () => pack("Zombie" + rig, variant, low));
      }
    }
  return {
    name: "range-zombie-assets",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const make = files.get(req.url.split("?")[0].slice(1));
        if (!make) return next();
        res.setHeader("Content-Type", "model/gltf-binary");
        res.end(make());
      });
    },
    generateBundle() {
      for (const [fileName, make] of files) this.emitFile({ type: "asset", fileName, source: make() });
    },
  };
}
