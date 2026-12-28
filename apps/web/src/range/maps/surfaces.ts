import * as T from "three";
import type { RangeOptions } from "../kit";

export function surface(
  options: RangeOptions,
  name: "limestone" | "polyps" | "ashlar" | "copper",
  x: number,
  y = x,
) {
  const texture = new T.TextureLoader(options.loadingManager).load(
    "/scenery/surfaces/" + name + ".webp",
  );
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.MirroredRepeatWrapping;
  texture.repeat.set(x, y);
  texture.anisotropy = Math.min(
    16,
    options.renderer.capabilities.getMaxAnisotropy(),
  );
  return texture;
}

export type Reef = { limestone: T.Texture; polyps: T.Texture };
export function relief(
  material: T.MeshStandardMaterial,
  map: T.Texture,
  depth: number,
) {
  material.map = material.bumpMap = map;
  material.bumpScale = depth;
  return material;
}
