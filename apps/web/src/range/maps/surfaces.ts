import { FOCUS_GLSL } from "../water";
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

export type Reef = {
  limestone: T.Texture;
  polyps: T.Texture;
  time: { value: number };
};

export function submerged(material: T.MeshStandardMaterial, reef: Reef) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.reefClock = reef.time;
    shader.vertexShader =
      "varying vec3 reefWorld;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `
      #include <project_vertex>
      vec4 coralPos=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        coralPos=instanceMatrix*coralPos;
      #endif
      reefWorld=(modelMatrix*coralPos).xyz;
    `,
      );
    shader.fragmentShader =
      "varying vec3 reefWorld; uniform float reefClock;\n" +
      FOCUS_GLSL +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
      #include <color_fragment>
      float reefDepth=.884-reefWorld.y;
      float lightNet=wFocus((reefWorld.xz+vec2(.26,.17)*reefDepth)/.84,reefClock);
      diffuseColor.rgb*=1.+smoothstep(.01,.19,reefDepth)*(lightNet*vec3(.92,1.24,1.36)-.06);
    `,
      );
  };
  return material;
}
export function relief(
  material: T.MeshStandardMaterial,
  map: T.Texture,
  depth: number,
) {
  material.map = material.bumpMap = map;
  material.bumpScale = depth;
  return material;
}
