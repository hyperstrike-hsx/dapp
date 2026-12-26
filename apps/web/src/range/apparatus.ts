import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

import type { RoomAction } from "./maps/workshop";

// Merge the static metalwork of each instrument into a single draw.
// Separate front glass permits a live reading without rebuilding its chassis.
export function apparatus(
  scene: T.Scene,
  name: string,
  x: number,
  z: number,
  yaw: number,
) {
  const root = new T.Group();
  root.name = name;
  root.userData.infrastructure = true;
  root.position.set(x, 0, z);
  root.rotation.y = yaw;
  scene.add(root);
  const pieces: T.BufferGeometry[] = [];
  function part(
    geometry: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const c = new T.Color(color),
      tints = new T.BufferAttribute(
        new Float32Array(g.attributes.position.count * 3),
        3,
      );
    for (let i = 0; i < tints.count; i++) tints.setXYZ(i, c.r, c.g, c.b);
    g.setAttribute("color", tints);
    pieces.push(g);
  }
  function box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    angle = 0,
  ) {
    part(
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
      c,
      x,
      y,
      z,
      0,
      0,
      angle,
    );
  }
  function barrel(
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    d: number,
    up = false,
  ) {
    part(new T.CylinderGeometry(r, r, d, 24), c, x, y, z, up ? 0 : Math.PI / 2);
  }
  function ring(
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    t: number,
    up = false,
  ) {
    part(new T.TorusGeometry(r, t, 7, 32), c, x, y, z, up ? Math.PI / 2 : 0);
  }
  function display(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    draw: (c: CanvasRenderingContext2D) => void,
  ) {
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = 224;
    draw(canvas.getContext("2d")!);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const panel = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, toneMapped: false }),
    );
    panel.position.set(x, y, z);
    root.add(panel);
    return map;
  }
  function finish(action?: RoomAction) {
    const body = new T.Mesh(
      mergeGeometries(pieces),
      new T.MeshStandardMaterial({
        vertexColors: true,
        metalness: 0.48,
        roughness: 0.36,
      }),
    );
    pieces.forEach((p) => p.dispose());
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);
    if (action)
      for (const item of root.children) item.userData.rangeAction = action;
    return body;
  }
  return { root, part, box, barrel, ring, display, finish };
}
