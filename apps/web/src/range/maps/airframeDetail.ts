import * as T from "three";
import { apparatus } from "../apparatus";
import type { Kit } from "../kit";

// Local nose is -Z. External frames follow a rounded cabin cross section.
export function airframeDetail(kit: Kit, parent: T.Group, rescue: boolean) {
  const rig = apparatus(kit.scene, "Airframe trim", 0, 0, rescue ? 0 : Math.PI);
  parent.add(rig.root);
  if (!rescue) rig.root.position.z = 0.65;
  const edge = rescue ? 0xe8e5ce : 0x778893,
    rubber = 0x141c21;
  for (const d of [-1, 1]) {
    rig.barrel(rubber, d * 0.44, 1.02, 1.16, 0.205, 0.74);
    rig.ring(edge, d * 0.44, 1.02, 1.54, 0.199, 0.023);
    for (let i = 0; i < 8; i++)
      rig.box(
        rubber,
        d * 0.657,
        1.09,
        -0.61 + i * 0.12,
        0.07,
        0.29,
        0.05,
        0.014,
      );
    for (const z of [-0.61, 0.3]) {
      rig.part(
        new T.SphereGeometry(1, 24, 16).scale(0.135, 0.353, 0.408),
        0x123444,
        d * 0.938,
        0.165,
        z,
      );
      rig.box(edge, d * 1.012, -0.248, z, 0.054, 0.041, 0.83, 0.012);
      rig.box(edge, d * 1.02, -0.336, z + 0.23, 0.045, 0.045, 0.202, 0.012);
      for (let i = 0; i < 6; i++)
        rig.part(
          new T.SphereGeometry(0.014, 6, 5),
          0xd6d2b3,
          d * 1.041,
          -0.248,
          z - 0.35 + i * 0.14,
        );
    }
    rig.box(edge, d * 1.022, 0.113, -0.15, 0.048, 0.8, 0.049, 0.015);
    rig.part(
      new T.TubeGeometry(
        new T.CatmullRomCurve3([
          new T.Vector3(d * 0.92, -0.27, -1.05),
          new T.Vector3(d * 0.72, 0.41, -2.05),
          new T.Vector3(d * 0.41, 0.86, -1.59),
        ]),
        14,
        0.034,
        7,
      ),
      edge,
      0,
      0,
      0,
    );
    for (let i = 0; i < 3; i++)
      rig.box(
        i === 2 ? rubber : 0xffbd3d,
        d * 0.11,
        1.31 + i * 0.155,
        6.41,
        0.03,
        0.075,
        0.68,
      );
    rig.barrel(edge, d * 0.49, -0.91, -0.73, 0.059, 2.1);
  }
  rig.part(
    new T.SphereGeometry(1, 32, 20).scale(0.994, 0.742, 1.29),
    0x143046,
    0,
    0.224,
    -1.217,
  );
  rig.part(
    new T.TubeGeometry(
      new T.CatmullRomCurve3([
        new T.Vector3(0, -0.17, -2.34),
        new T.Vector3(0, 0.35, -2.505),
        new T.Vector3(0, 0.9, -1.78),
      ]),
      16,
      0.034,
      8,
    ),
    edge,
    0,
    0,
    0,
  );
  const body = rig.finish();
  body.material.userData.grain = "painted";
  kit.track(body.geometry);
  kit.track(body.material);
}
