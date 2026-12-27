import * as T from "three";
import type { CoatLevels } from "./coatGeometry";

// At normal incidence the allowed geometric deviation is under half
// a screen pixel. Use the nearest side of the animal and the actual
// projection of this pass, including the magnified view and floor mirror.
export function coatRange(
  levels: CoatLevels,
  distance: number,
  height: number,
  focalScale: number,
) {
  const maxError =
    (0.84 * Math.max(0, distance - levels.radius)) /
    Math.max(1, height * focalScale);
  let i = levels.ranges.length - 1;
  while (i && levels.ranges[i].error > maxError) --i;
  return levels.ranges[i];
}

function selectCoat(shells: T.Mesh, levels: CoatLevels) {
  const g = shells.geometry;
  const eye = new T.Vector3(),
    size = new T.Vector2();
  g.setIndex(new T.BufferAttribute(levels.index, 1));
  g.setDrawRange(0, levels.ranges[0].count);
  shells.onBeforeRender = (renderer, _scene, camera) => {
    if (!g.boundingSphere) return;
    const distance = eye
      .setFromMatrixPosition(camera.matrixWorld)
      .distanceTo(g.boundingSphere.center);
    const height =
      renderer.getRenderTarget()?.height ??
      renderer.getDrawingBufferSize(size).y;
    const range = coatRange(
      levels,
      distance,
      height,
      camera.projectionMatrix.elements[5],
    );
    g.setDrawRange(range.start, range.count);
  };
}

// The pinned rig builds a silhouette card at every skin vertex, even on
// bare surfaces. Compact only roots the shader rejects at every angle.
// Preserve the original atlas addresses and blending order of all survivors.
function compactRoots(mesh: T.Mesh, cards: T.ShaderMaterial) {
  const geo = mesh.geometry;
  if (!(geo instanceof T.InstancedBufferGeometry)) return;
  const { iCoat: coat, iTint: tint, iSurf: surf } = geo.attributes;
  const u = cards.uniforms,
    scale = u.uFurScale.value,
    min = u.uFinMinLen.value;
  if (
    !coat ||
    !tint ||
    !surf ||
    u.uForceMat.value !== -1 ||
    !scale ||
    !min ||
    geo.instanceCount !== coat.count
  )
    return;
  const ids = new Float32Array(coat.count);
  let count = 0;
  for (let i = 0; i < coat.count; i++) {
    const m = Math.round(tint.getW(i));
    if (m !== 0 && m !== 4 && m !== 8 && m !== 9) continue;
    if (coat.getZ(i) * scale < min - 1e-7 || coat.getW(i) < 0.04999) continue;
    if (m === 0 && u.uFinMask.value > 0.5 && surf.getY(i) > 0.99001) continue;
    ids[count++] = i;
  }
  if (count > coat.count * 0.9) return;
  for (const [name, attribute] of Object.entries(geo.attributes)) {
    if (!(attribute instanceof T.InstancedBufferAttribute)) continue;
    const a = new T.InstancedBufferAttribute(
      new Float32Array(count * attribute.itemSize),
      attribute.itemSize,
    );
    for (let i = 0; i < count; i++) a.copyAt(i, attribute, ids[i]);
    geo.setAttribute(name, a);
  }
  geo.setAttribute(
    "poseId",
    new T.InstancedBufferAttribute(ids.subarray(0, count), 1),
  );
  geo.instanceCount = count;
  cards.vertexShader = "attribute float poseId;\n" + cards.vertexShader;
  return true;
}

// Each shell repeats the same dual-quaternion blend (up to 28 layers, plus
// silhouette cards and the floor reflection). Compute it once per skin
// vertex. Keep position, normal and comb at the shader's full precision.
export function coatPose(
  renderer: T.WebGLRenderer,
  root: T.Object3D,
  levels?: CoatLevels,
) {
  const shells = root.getObjectByName("shells"),
    fins = root.getObjectByName("fins");
  if (!(shells instanceof T.Mesh) || !shells.visible) return;
  if (levels) selectCoat(shells, levels);
  if (
    !(fins instanceof T.Mesh) ||
    !renderer.extensions.has("EXT_color_buffer_float")
  )
    return;
  const skin = shells.material as T.ShaderMaterial,
    cards = fins.material as T.ShaderMaterial;
  const shader = skin.vertexShader;
  const start = shader.indexOf("uniform highp sampler2D uDQ;");
  const end = shader.indexOf("attribute vec4 skinIndex;");
  const shellBlend = "dqsSkin(sP, sN, sC);";
  const finBlend = "dqsSkinW(sP, sN, sC, iSkinIndex, iSkinWeight);";
  // A different upstream rig can always use its own inline skinning path.
  if (
    start < 0 ||
    end < start ||
    !shader.includes(shellBlend) ||
    !cards.vertexShader.includes(finBlend) ||
    !skin.uniforms.uDQ
  )
    return;

  // No interpolation of three short hairs can pass the fragment shader's
  // 0.6 mm cut-off. Keep boundary triangles and the entire underlying skin.
  const geometry = shells.geometry;
  const scale = skin.uniforms.uFurScale?.value;
  if (
    !levels &&
    geometry.index &&
    scale > 0 &&
    skin.fragmentShader.includes("furLen < 0.0006")
  ) {
    const source = geometry.index.array;
    const lengths = geometry.attributes.aCoat;
    const visible = source.slice();
    let n = 0;
    for (let i = 0; i < source.length; i += 3) {
      const a = source[i],
        b = source[i + 1],
        c = source[i + 2];
      if (
        Math.max(lengths.getZ(a), lengths.getZ(b), lengths.getZ(c)) * scale <
        0.00059
      )
        continue;
      visible[n++] = a;
      visible[n++] = b;
      visible[n++] = c;
    }
    if (n < source.length * 0.97)
      geometry.setIndex(new T.BufferAttribute(visible.subarray(0, n), 1));
  }
  const vertices = new T.BufferGeometry();
  for (const name of ["position", "normal", "aComb", "skinIndex", "skinWeight"])
    vertices.setAttribute(name, shells.geometry.attributes[name]);
  const height = Math.ceil(vertices.attributes.position.count / 256);
  const target = new T.WebGLRenderTarget(256, height, {
    type: T.FloatType,
    count: 3,
    depthBuffer: false,
    generateMipmaps: false,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  });
  const shaderMaterial = new T.RawShaderMaterial({
    glslVersion: T.GLSL3,
    uniforms: { uDQ: skin.uniforms.uDQ, rows: { value: height } },
    depthTest: false,
    depthWrite: false,
    blending: T.NoBlending,
    vertexShader: `
      precision highp float;
      precision highp int;
      in vec3 position, normal, aComb;
      in vec4 skinIndex, skinWeight;
      uniform float rows;
      flat out vec3 posed, axis, comb;
      ${shader.slice(start, end)}
      void main(){
        posed=position; axis=normal; comb=aComb;
        dqsSkinW(posed,axis,comb,skinIndex,skinWeight);
        vec2 pixel=vec2(gl_VertexID & 255,gl_VertexID >> 8)+0.5;
        gl_Position=vec4(pixel*2.0/vec2(256.0,rows)-1.0,0.0,1.0);
        gl_PointSize=1.0;
      }`,
    fragmentShader: `
      precision highp float;
      flat in vec3 posed, axis, comb;
      layout(location=0) out vec4 p;
      layout(location=1) out vec4 n;
      layout(location=2) out vec4 c;
      void main(){p=vec4(posed,1.);n=vec4(axis,0.);c=vec4(comb,0.);}`,
  });
  const points = new T.Points(vertices, shaderMaterial);
  points.frustumCulled = false;
  const camera = new T.Camera();
  function reuse(material: T.ShaderMaterial, blend: string, index: string) {
    material.uniforms.poseAtlas = { value: target.textures };
    material.vertexShader =
      "uniform highp sampler2D poseAtlas[3];\n" +
      material.vertexShader.replace(
        blend,
        `
        ivec2 atPose=ivec2(${index} & 255,${index} >> 8);
        sP=texelFetch(poseAtlas[0],atPose,0).xyz;
        sN=texelFetch(poseAtlas[1],atPose,0).xyz;
        sC=texelFetch(poseAtlas[2],atPose,0).xyz;`,
      );
  }
  reuse(skin, shellBlend, "gl_VertexID");
  // Reject the same bald/short roots as the upstream silhouette shader
  // before fetching all three atlas textures for each corner of the card.
  const test = "L < uFinMinLen || !hairy(m) || iCoat.w < 0.05";
  if (cards.vertexShader.includes(test)) {
    cards.vertexShader = cards.vertexShader.replace(
      finBlend,
      `if (iCoat.z * uFurScale < uFinMinLen || !hairy(matId(iTint.a)) || iCoat.w < 0.05) {
        gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
        vFin = vec4(0.0);
        return;
      }
      ${finBlend}`,
    );
  }
  const compact =
    cards.vertexShader.includes(test) && compactRoots(fins, cards);
  reuse(cards, finBlend, compact ? "int(poseId)" : "gl_InstanceID");

  // Keep simulating offscreen. Upload only the latest pose, once, to
  // whichever pass sees it first. A resting animal can re-enter between ticks.
  let dirty = true;
  return {
    invalidate() {
      dirty = true;
    },
    refresh(view?: T.Frustum) {
      if (!shells.visible && !fins.visible) return;
      if (
        view &&
        (!dirty ||
          ((!shells.visible || !view.intersectsObject(shells)) &&
            (!fins.visible || !view.intersectsObject(fins))))
      )
        return;
      const before = renderer.getRenderTarget(),
        shadows = renderer.shadowMap.needsUpdate;
      try {
        renderer.shadowMap.needsUpdate = false;
        renderer.setRenderTarget(target);
        renderer.render(points, camera);
        dirty = false;
      } finally {
        renderer.setRenderTarget(before);
        renderer.shadowMap.needsUpdate = shadows;
      }
    },
    dispose() {
      vertices.dispose();
      shaderMaterial.dispose();
      target.dispose();
    },
  };
}
