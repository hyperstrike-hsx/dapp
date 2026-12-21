import * as T from "three";

// The hit volumes of trains and vehicles are invisible. Project soot onto
// nearby triangles of the static shell instead of blackening its entire batch.
export function fireScars(scene: T.Scene, surfaces: Set<T.Mesh>) {
  const capacity = 24576;
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(
    new Float32Array(capacity * 3),
    3,
  ).setUsage(T.DynamicDrawUsage);
  const local = new T.BufferAttribute(
    new Float32Array(capacity * 3),
    3,
  ).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position", positions);
  geometry.setAttribute("scar", local);
  geometry.setDrawRange(0, 3);
  const mat = new T.ShaderMaterial({
    vertexShader: `
      attribute vec3 scar;
      varying vec3 vScar;
      void main(){
        vScar=scar;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 vScar;
      void main(){
        vec3 p=vScar;
        float flecks=sin(dot(p,vec3(19.,12.,31.)))*sin(dot(p,vec3(24.,-35.,15.)));
        float ash=sin(dot(p,vec3(103.,73.,0.)))*sin(dot(p,vec3(-7.,128.,67.)));
        float d=length(p)+flecks*.087+ash*.04;
        if(d>1.) discard;
        gl_FragColor=vec4(vec3(.019,.013,.008)*(.63+.27*ash),.91*(1.-smoothstep(.38,1.,d)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetUnits: -2,
    polygonOffsetFactor: -1,
    side: T.DoubleSide,
  });
  const mesh = new T.Mesh(geometry, mat);
  mesh.name = "Vehicle scorch marks";
  mesh.userData.walkThrough =
    mesh.userData.infrastructure =
    mesh.userData.prime =
      true;
  mesh.visible = mesh.frustumCulled = false;
  scene.add(mesh);
  const area = new T.Box3(),
    box = new T.Box3(),
    tri = new T.Triangle(),
    delta = new T.Vector3();
  const corners = [tri.a, tri.b, tri.c];
  let cursor = 0,
    used = 0;
  function mark(at: T.Vector3, radius: number) {
    area.set(at, at).expandByScalar(radius);
    let count = 0;
    for (const obj of surfaces) {
      if (
        !obj.visible ||
        obj instanceof T.InstancedMesh ||
        obj.userData.removable ||
        obj.userData.walkThrough
      )
        continue;
      const g = obj.geometry as T.BufferGeometry;
      if (
        !g.boundingBox ||
        !box
          .copy(g.boundingBox)
          .applyMatrix4(obj.matrixWorld)
          .intersectsBox(area)
      )
        continue;
      const pos = g.attributes.position,
        idx = g.index;
      const end = idx?.count ?? pos.count;
      for (let i = 0; i + 2 < end && count < 8190; i += 3) {
        for (let j = 0; j < 3; j++)
          corners[j]
            .fromBufferAttribute(pos, idx?.getX(i + j) ?? i + j)
            .applyMatrix4(obj.matrixWorld);
        if (!box.setFromPoints(corners).intersectsBox(area)) continue;
        for (const v of corners) {
          delta.subVectors(v, at).divideScalar(radius);
          positions.setXYZ(cursor, v.x, v.y, v.z);
          local.setXYZ(cursor, delta.x, delta.y * 0.8, delta.z);
          cursor = (cursor + 1) % capacity;
          count++;
        }
      }
    }
    if (!count) return;
    used = Math.min(capacity, used + count);
    geometry.setDrawRange(0, used);
    mesh.visible = true;
    positions.needsUpdate = local.needsUpdate = true;
  }
  return {
    mesh,
    mark,
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      mat.dispose();
    },
  };
}
