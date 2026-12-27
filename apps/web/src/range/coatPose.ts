import * as T from "three";

// Each shell repeats the same dual-quaternion blend (up to 28 layers, plus
// silhouette cards and the floor reflection). Compute it once per skin
// vertex. Keep position, normal and comb at the shader's full precision.
export function coatPose(renderer: T.WebGLRenderer, root: T.Object3D) {
  const shells = root.getObjectByName("shells"),
    fins = root.getObjectByName("fins");
  if (
    !(shells instanceof T.Mesh) ||
    !shells.visible ||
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
  reuse(cards, finBlend, "gl_InstanceID");

  return {
    refresh() {
      if (!shells.visible && !fins.visible) return;
      const before = renderer.getRenderTarget(),
        shadows = renderer.shadowMap.needsUpdate;
      try {
        renderer.shadowMap.needsUpdate = false;
        renderer.setRenderTarget(target);
        renderer.render(points, camera);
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
