// Offline only. See README.md for source links, license and filenames.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { Vector3 } from "three";

function input(name, digest) {
  const b = readFileSync(join(process.argv[2], name));
  if (createHash("sha256").update(b).digest("hex") !== digest) throw Error("Source changed: " + name);
  return b;
}
function save(name, value) {
  writeFileSync(new URL(name + ".json.gz", import.meta.url), gzipSync(JSON.stringify(value), { level: 9 }));
}

// Keep just the usable, straight segments plus handles for crossfading.
// Preserve the channel order from the hierarchy instead of relying on indices.
for (const [take, start, frames, digest] of [
  ["FW", 9190, 83, "de7e80f07d879e7541aa75cc7eac2e3a6318d1b116bec9376ae309e024028d12"],
  ["FR", 554, 45, "543c69d4aac68b8342e236ca52efd31a14b2d1c76563e2b17904d9e6cbae251c"],
  ["ID", 345, 156, "13cd5fa6315637422f861f05d2c926f392c8fd4f5c5276f62128f56c34159199"],
]) {
  const [hierarchy, motion] = input("Zombie_" + take + ".bvh", digest)
    .toString()
    .split("MOTION");
  const names = [...hierarchy.matchAll(/(?:ROOT|JOINT) (\w+)/g)].map((m) => m[1]);
  if (hierarchy.match(/Yrotation Xrotation Zrotation/g).length !== names.length) throw Error("Unexpected BVH");
  const rows = motion
    .trim()
    .split(/\r?\n/)
    .slice(2 + start, 2 + start + frames + 13)
    .map((l) => l.trim().split(/\s+/).map(Number));
  if (rows.some((r) => r.length !== 3 + 3 * names.length)) throw Error("Incomplete motion");
  save(take, { names, frames, rows });
}

for (const [name, id, digest] of [
  ["wasting", "4cd9c13dabcc4181b4546e976e444068", "8ad4152e4c2d0d3372ce732161cf958453b7510be3c0c1fb93bb5eb55be1439e"],
  ["hollow", "b0b1e49ce75d460d8c0626c84cad9593", "44917688cab2feeb71a1b5f35097d13c40a90dabf2bd1816d4b61590704a28b2"],
]) {
  const b = input(id + ".glb", digest);
  const end = 20 + b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, end));
  const bin = b.subarray(end + 8);
  // Preserve the artist's original UVs and compressed tangent maps. No browser image
  // loader is required when the Vite config runs in Node.
  for (const [i, m] of json.materials.entries()) {
    for (const [suffix, slot] of [
      ["", m.pbrMetallicRoughness.baseColorTexture],
      ["-normal", m.normalTexture],
    ]) {
      const image = json.images[json.textures[slot.index].extensions.EXT_texture_webp.source];
      const { byteOffset = 0, byteLength } = json.bufferViews[image.bufferView];
      writeFileSync(
        new URL("../public/models/zombies/" + name + i + suffix + ".webp", import.meta.url),
        bin.subarray(byteOffset, byteOffset + byteLength),
      );
    }
  }
  for (const k of ["images", "textures", "materials", "samplers"]) delete json[k];
  for (const mesh of json.meshes) for (const p of mesh.primitives) delete p.material;
  json.buffers[0].uri = "data:application/octet-stream;base64," + bin.toString("base64");
  globalThis.ProgressEvent ??= class {};
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(JSON.stringify(json), "");
  scene.updateMatrixWorld(true);
  const surfaces = [];
  scene.traverse((m) => {
    if (!m.isMesh) return;
    const { position, uv } = m.geometry.attributes;
    const vertices = Array.from({ length: position.count }, (_, i) => {
      const p = new Vector3().fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld);
      return [
        ...p.toArray().map((x) => Math.round(x * 1000) / 1000),
        Math.round(uv.getX(i) * 65535),
        Math.round(uv.getY(i) * 65535),
      ];
    });
    surfaces.push({ vertices, indices: [...m.geometry.index.array] });
  });
  save(name, surfaces);
}
