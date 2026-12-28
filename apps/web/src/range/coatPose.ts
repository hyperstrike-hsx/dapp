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

// Reject only triangles where the pinned fragment shader would discard
// every sample. Mixed triangles and the underlying skin remain intact.
// Each level keeps its own start so selection is independent of compaction.
function visibleShells(shells: T.Mesh, levels?: CoatLevels) {
  const skin = shells.material as T.ShaderMaterial,
    g = shells.geometry;
  const scale = skin.uniforms?.uFurScale?.value;
  const { aCoat: coat, aTint: tint } = g.attributes;
  const source = levels?.index ?? g.index?.array;
  if (
    !source ||
    !coat ||
    !tint ||
    !(scale > 0) ||
    !skin.fragmentShader.includes("furLen < 0.0006 || !hairy(mat)") ||
    !skin.fragmentShader.includes("alpha = vCoat.w > 1e-4") ||
    skin.uniforms.uForceMat?.value !== -1
  )
    return levels;

  const ranges = levels?.ranges ?? [
    { start: 0, count: source.length, error: 0 },
  ];
  const visible = new Uint32Array(source.length);
  let removed = 0;
  const packed = ranges.map(({ start, count, error }) => {
    let n = start;
    for (let i = start; i < start + count; i += 3) {
      const a = source[i],
        b = source[i + 1],
        c = source[i + 2];
      if (
        Math.max(coat.getZ(a), coat.getZ(b), coat.getZ(c)) * scale < 0.00059 ||
        Math.max(coat.getW(a), coat.getW(b), coat.getW(c)) < 0.00009
      )
        continue;
      const m = tint.getW(a);
      if (
        Number.isInteger(m) &&
        m > 0 &&
        m !== 4 &&
        m !== 8 &&
        m !== 9 &&
        m === tint.getW(b) &&
        m === tint.getW(c)
      )
        continue;
      visible[n++] = a;
      visible[n++] = b;
      visible[n++] = c;
    }
    removed += start + count - n;
    return { start, count: n - start, error };
  });
  if (!removed) return levels;
  if (levels) return { ...levels, ranges: packed, index: visible };
  g.setIndex(new T.BufferAttribute(visible.subarray(0, packed[0].count), 1));
}

// Feather down (material 9) ends at 30% of coat height. Its outer
// layers would discard every fragment, after transforming and rasterising
// virtually the entire bird. Split the instanced draw at that exact height.
// The second draw retains mixed triangles and the original strand heights.
function splitDown(shells: T.Mesh, levels: CoatLevels) {
  const g = shells.geometry;
  const skin = shells.material as T.ShaderMaterial;
  const tint = g.getAttribute("aTint");
  const layer = "float(gl_InstanceID) + 1.0";
  if (
    !(g instanceof T.InstancedBufferGeometry) ||
    g.groups.length ||
    !tint ||
    !skin.vertexShader.includes(`(${layer}) / uShells`) ||
    !skin.fragmentShader.includes("if (down && h > 0.3) discard;") ||
    !skin.fragmentShader.includes("down = abs(mat - 9.0) < 0.5") ||
    skin.uniforms.uForceMat?.value !== -1
  )
    return;
  let feathers = 0;
  for (let i = 0; i < tint.count; i++) if (tint.getW(i) === 9) feathers++;
  if (feathers < tint.count / 2) return;

  const extra: number[] = [];
  const outside = new Map<number, { start: number; count: number }>();
  const src = levels.index;
  for (const { start, count } of levels.ranges) {
    const first = extra.length;
    for (let i = start; i < start + count; i += 3) {
      const a = src[i],
        b = src[i + 1],
        c = src[i + 2];
      if (tint.getW(a) !== 9 || tint.getW(b) !== 9 || tint.getW(c) !== 9)
        extra.push(a, b, c);
    }
    outside.set(start, {
      start: src.length + first,
      count: extra.length - first,
    });
  }
  const index = new Uint32Array(src.length + extra.length);
  index.set(src);
  index.set(extra, src.length);
  g.setIndex(new T.BufferAttribute(index, 1));
  const offset = { value: 0 };
  skin.uniforms.layerStart = offset;
  skin.vertexShader =
    "uniform float layerStart;\n" +
    skin.vertexShader.replace(layer, layer + " + layerStart");
  shells.material = [skin, skin];
  g.addGroup(0, Infinity, 0);
  g.addGroup(0, Infinity, 1);
  const select = shells.onBeforeRender;
  let fullCount = 0;
  shells.onBeforeRender = function (...args) {
    select.apply(this, args);
    fullCount = g.instanceCount;
    // Keep an extra layer at the cutoff to cover interpolation roundoff.
    const inner = Math.min(
      fullCount,
      Math.floor(skin.uniforms.uShells.value * 0.3) + 1,
    );
    const outer = Object.is(args[5], g.groups[1]);
    if (outer) {
      const range = outside.get(g.drawRange.start)!;
      g.setDrawRange(range.start, range.count);
    }
    offset.value = outer ? inner : 0;
    g.instanceCount = outer ? fullCount - inner : inner;
    skin.uniformsNeedUpdate = true;
  };
  shells.onAfterRender = () => {
    g.instanceCount = fullCount;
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
  const coat = visibleShells(shells, levels);
  if (coat) selectCoat(shells, coat);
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
  // Shells and fins are siblings on the same rig. Their transform and
  // wind response are independent of view and hair layer. Evaluate the pinned
  // rig's own code per root and pack force in the three unused alpha lanes.
  const transform = shader.match(
    /sP = \(modelMatrix [^;]+;\s+sN = normalize[^;]+;\s+sC = mat3[^;]+;\s+sC = normalize[^;]+;/,
  )?.[0];
  const force = shader.match(
    /float hash31\(vec3 p\)[\s\S]*?vec3 furForce\([\s\S]*?return force;\s*}/,
  )?.[0];
  // A different upstream rig can always use its own inline skinning path.
  if (
    start < 0 ||
    end < start ||
    !shader.includes(shellBlend) ||
    !cards.vertexShader.includes(finBlend) ||
    !transform ||
    !force ||
    !cards.vertexShader.includes(transform) ||
    !shader.includes("vec3 force = furForce(position, sN);") ||
    !cards.vertexShader.includes("vec3 force = furForce(iPos, sN);") ||
    !["uTime", "uWind", "uFurForce"].every(
      (key) => skin.uniforms[key] && skin.uniforms[key] === cards.uniforms[key],
    ) ||
    !skin.uniforms.uDQ
  )
    return;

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
    uniforms: {
      uDQ: skin.uniforms.uDQ,
      rows: { value: height },
      rigWorld: { value: shells.matrixWorld },
      uTime: skin.uniforms.uTime,
      uWind: skin.uniforms.uWind,
      uFurForce: skin.uniforms.uFurForce,
    },
    depthTest: false,
    depthWrite: false,
    blending: T.NoBlending,
    vertexShader: `
      precision highp float;
      precision highp int;
      in vec3 position, normal, aComb;
      in vec4 skinIndex, skinWeight;
      uniform float rows;
      uniform mat4 rigWorld;
      uniform float uTime, uWind;
      uniform vec3 uFurForce;
      flat out vec3 posed, axis, comb, forceAtRoot;
      ${force}
      ${shader.slice(start, end)}
      void main(){
        vec3 sP=position, sN=normal, sC=aComb;
        dqsSkinW(sP,sN,sC,skinIndex,skinWeight);
        ${transform.replaceAll("modelMatrix", "rigWorld")}
        posed=sP; axis=sN; comb=sC;
        forceAtRoot=furForce(position,sN);
        vec2 pixel=vec2(gl_VertexID & 255,gl_VertexID >> 8)+0.5;
        gl_Position=vec4(pixel*2.0/vec2(256.0,rows)-1.0,0.0,1.0);
        gl_PointSize=1.0;
      }`,
    fragmentShader: `
      precision highp float;
      flat in vec3 posed, axis, comb, forceAtRoot;
      layout(location=0) out vec4 p;
      layout(location=1) out vec4 n;
      layout(location=2) out vec4 c;
      void main(){p=vec4(posed,forceAtRoot.x);n=vec4(axis,forceAtRoot.y);c=vec4(comb,forceAtRoot.z);}`,
  });
  const points = new T.Points(vertices, shaderMaterial);
  points.frustumCulled = false;
  const camera = new T.Camera();
  function reuse(material: T.ShaderMaterial, blend: string, index: string) {
    material.uniforms.poseAtlas = { value: target.textures };
    material.vertexShader =
      "uniform highp sampler2D poseAtlas[3];\n" +
      material.vertexShader
        .replace(transform!, "")
        .replace(
          /vec3 force = furForce\((position|iPos), sN\);/,
          "vec3 force = vec3(rootP.w, rootN.w, rootC.w);",
        )
        .replace(
          blend,
          `
        ivec2 atPose=ivec2(${index} & 255,${index} >> 8);
        vec4 rootP=texelFetch(poseAtlas[0],atPose,0);
        vec4 rootN=texelFetch(poseAtlas[1],atPose,0);
        vec4 rootC=texelFetch(poseAtlas[2],atPose,0);
        sP=rootP.xyz;
        sN=rootN.xyz;
        sC=rootC.xyz;`,
        );
  }
  reuse(skin, shellBlend, "gl_VertexID");
  if (coat) splitDown(shells, coat);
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
