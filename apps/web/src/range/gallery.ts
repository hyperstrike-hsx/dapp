import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { RangeMapId } from "./mapList";
import type { RangeOptions } from "./kit";
import { textureLimit } from "./touch";
import finishes from "./galleryFinishes.json";

const root = "/scenery/galleries/";

// All four finish sheets use the same UV islands. Retain the authored
// cavity shading and put local light spill in the material, so dozens
// of lamps don't each require a shadow pass.
function veneer(map: T.Texture) {
  const mat = new T.MeshStandardMaterial({
    map,
    vertexColors: true,
    bumpMap: map,
    bumpScale: 0.0018,
    metalness: 1,
    roughness: 1,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 vRack;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vRack=position;",
      );
    shader.fragmentShader =
      "varying vec3 vRack;\n" +
      shader.fragmentShader
        .replace(
          "#include <roughnessmap_fragment>",
          `
        #include <roughnessmap_fragment>
        float grain=dot(sampledDiffuseColor.rgb,vec3(.2126,.7152,.0722));
        bool alloy=vMapUv.y<.5;
        roughnessFactor=clamp((alloy ? .53 : .86)-.29*grain,.24,.92);
      `,
        )
        .replace(
          "#include <metalnessmap_fragment>",
          `
        #include <metalnessmap_fragment>
        metalnessFactor=alloy ? (vMapUv.x<.5 ? .78 : .51) : .014;
      `,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `
        #include <emissivemap_fragment>
        float cove=exp(-abs(vRack.y-1.11)*6.)*smoothstep(.85,1.3,vRack.z);
        float spill=exp(-abs(vRack.y-4.88)*2.5)*smoothstep(4.1,4.6,abs(vRack.x))*(1.-smoothstep(7.,7.5,abs(vRack.x)));
        totalEmissiveRadiance+=diffuseColor.rgb*(vec3(.085)+vec3(.08,.38,.32)*cove+vec3(.32,.23,.13)*spill);
        diffuseColor.rgb*=smoothstep(-.22,.25,vRack.y);
      `,
        );
  };
  return mat;
}

export function mountGallery(
  id: RangeMapId,
  options: RangeOptions,
  center: T.Group,
  targets: T.Object3D[],
  textures: T.Texture[],
  disposed: () => boolean,
  fallback: () => void,
) {
  const { loadingManager, renderer } = options;
  const compact =
    options.quality !== "HIGH" ||
    Math.min(textureLimit(), renderer.capabilities.maxTextureSize) < 4096;
  const url = root + finishes[id] + (compact ? "-mobile" : "") + ".webp";
  const atlas = new T.TextureLoader(loadingManager).load(
    url,
    undefined,
    undefined,
    () => {
      if (!disposed() && !compact)
        new T.TextureLoader(loadingManager).load(
          root + finishes[id] + "-mobile.webp",
          (t) => {
            if (!disposed()) {
              atlas.image = t.image;
              atlas.needsUpdate = true;
            }
            t.dispose();
          },
        );
    },
  );
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.flipY = false;
  atlas.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  textures.push(atlas);
  new GLTFLoader(loadingManager).load(
    root + id + ".glb",
    (gltf) => {
      const meshes: T.Mesh[] = [];
      gltf.scene.traverse((obj) => {
        if (!(obj instanceof T.Mesh)) return;
        for (const m of [obj.material].flat()) m.dispose();
        if (disposed()) obj.geometry.dispose();
        else meshes.push(obj);
      });
      if (disposed()) return;
      if (!meshes.length) {
        fallback();
        return;
      }
      const body = veneer(atlas);
      const lights = new T.MeshBasicMaterial({
        vertexColors: true,
        color: new T.Color(2.15, 2.15, 2.15),
      });
      for (const mesh of meshes) {
        const lit = mesh.name === "Glow";
        mesh.material = lit ? lights : body;
        mesh.castShadow = !lit;
        mesh.receiveShadow = !lit;
        if (!lit) targets.push(mesh);
      }
      gltf.scene.name = "Index gallery / " + id;
      center.add(gltf.scene);

      // Short, feathered contact shadow under the continuous plinth.
      const shade = new T.ShaderMaterial({
        depthWrite: false,
        transparent: true,
        vertexShader: `varying vec2 p;
        void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec2 p;
        void main(){vec2 q=abs(p)-vec2(8.23,1.125);
          float d=length(max(q,vec2(0.)));
          gl_FragColor=vec4(.012,.009,.006,.56*exp(-7.5*d)*(1.-smoothstep(.32,.56,d)));}`,
      });
      const contact = new T.Mesh(new T.PlaneGeometry(17.6, 3.4), shade);
      contact.rotation.x = -Math.PI / 2;
      contact.position.set(0, 0.009, 0.2);
      contact.raycast = () => {};
      center.add(contact);
    },
    undefined,
    () => {
      if (!disposed()) fallback();
    },
  );
}
