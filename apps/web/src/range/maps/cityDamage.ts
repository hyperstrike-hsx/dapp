import * as T from "three";

// Skyline walls store many floors in one quad. Reserve a run of texels
// only after the first shot into that wall, indexed by its local bay/floor.
export function cityDamage() {
  const pixels = new Uint8Array(1024 * 1024);
  const mask = new T.DataTexture(pixels, 1024, 1024, T.RedFormat);
  mask.needsUpdate = true;
  let cursor = 1;
  const glass = new T.MeshStandardMaterial({
    color: 0x9abdc5,
    roughness: 0.08,
  });
  function attach(mesh: T.Mesh) {
    const g = mesh.geometry,
      { uv, aCell, aWin, normal } = g.attributes;
    const layout = new T.BufferAttribute(new Float32Array(uv.count * 2), 2);
    g.setAttribute("aDamage", layout);
    mesh.userData.fixed = true;
    mesh.userData.cityPane = (
      hit: T.Intersection & { direction?: T.Vector3 },
    ) => {
      if (hit.faceIndex == null || !hit.uv) return;
      const i = Math.floor(hit.faceIndex / 2) * 4;
      const kind = Math.round(aCell.getZ(i));
      if (kind < 1 || kind > 4) return;
      const w = aCell.getX(i),
        h = aCell.getY(i),
        left = aWin.getX(i),
        bottom = aWin.getY(i),
        top = aWin.getZ(i);
      const x = Math.floor(hit.uv.x / w),
        y = Math.floor(hit.uv.y / h);
      const u = hit.uv.x - x * w,
        v = hit.uv.y - y * h;
      if (u <= left || u >= w - left || v <= bottom || v >= top) return;
      const n = new T.Vector3().fromBufferAttribute(normal, i).normalize();
      const tangent = new T.Vector3(n.z, 0, -n.x).normalize();
      if (hit.direction) {
        const offset = aWin.getW(i) / Math.max(0.04, -hit.direction.dot(n));
        const a = u + offset * hit.direction.dot(tangent),
          b = v + offset * hit.direction.y;
        if (a < left || a > w - left || b < bottom || b > top) return;
      }
      if (!layout.getY(i)) {
        const extent = new T.Box2();
        for (let j = i; j < i + 4; j++)
          extent.expandByPoint(new T.Vector2(uv.getX(j) / w, uv.getY(j) / h));
        extent.min.floor();
        extent.max.floor();
        const stride = extent.max.x - extent.min.x + 1,
          total = stride * (extent.max.y - extent.min.y + 1);
        if (cursor + total > pixels.length) return;
        const base = cursor - extent.min.y * stride - extent.min.x;
        for (let j = i; j < i + 4; j++) layout.setXY(j, base, stride);
        layout.addUpdateRange(i * 2, 8);
        layout.needsUpdate = true;
        cursor += total;
      }
      const slot = layout.getX(i) + layout.getY(i) * y + x;
      if (pixels[slot] === 255) return;
      const lamp = pixels[slot] !== 0;
      pixels[slot] = lamp ? 255 : 128;
      mask.needsUpdate = true;
      const piece = new T.Mesh(
        lamp
          ? new T.BoxGeometry(0.21, 0.14, 0.12)
          : new T.PlaneGeometry(w - left * 2, top - bottom),
        glass,
      );
      piece.userData.breakKind = lamp ? "bulb" : "pane";
      piece.position.copy(hit.point);
      if (!lamp) {
        piece.position.addScaledVector(tangent, w / 2 - u);
        piece.position.y += (top + bottom) / 2 - v;
      }
      piece.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), n);
      piece.updateMatrixWorld();
      return piece;
    };
  }
  return {
    mask,
    attach,
    dispose() {
      mask.dispose();
      glass.dispose();
    },
  };
}
