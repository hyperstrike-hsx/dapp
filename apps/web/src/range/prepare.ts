import { leanAssets, leanUrl } from "./touch";

// Both glTFs have external buffers and images. Start the requests together with
// the range chunk so loading them doesn't wait for scene construction and parsing.
export function prepareModels() {
  const lean = leanAssets();
  const preload = (path: string) => {
    const url = lean ? leanUrl(path) : path;
    if (document.querySelector(`link[rel="preload"][href="${url}"]`)) return;
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "fetch";
    link.crossOrigin = "anonymous";
    link.href = url;
    document.head.append(link);
  };
  for (const file of [
    "scene.gltf",
    "scene.bin",
    "textures/arms_baseColor.png",
    "textures/arms_metallicRoughness.png",
    "textures/arms_normal.png",
  ])
    preload("/models/arms/" + file);
  const rifle = "/models/bolt-action-rifle/";
  preload(rifle + "rifle.gltf");
  preload(rifle + "bolt_action_rifle_7_62.bin");
  for (const channel of ["diff", "nor_gl", "arm"]) {
    preload(rifle + "textures/bolt_action_rifle_7_62_" + channel + "_2k.jpg");
    preload(rifle + "textures/bolt_action_rifle_7_62_accesories_" + channel + "_1k.jpg");
  }
}
