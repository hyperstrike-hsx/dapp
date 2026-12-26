import * as T from "three";
import { beforeRemoval } from "./breakables";
import type { Kit } from "./kit";

// Accessories keep the original relative pose of their support, even as a
// falling stack moves it or removal compacts its instance buffer.
export function followSupports(
  kit: Pick<Kit, "updates">,
  source: T.InstancedMesh,
  slots: (T.Object3D | undefined)[],
  fall = false,
) {
  const local = new T.Matrix4(),
    current = new T.Matrix4();
  const links = slots.map((node, i) => {
    if (!node) return;
    source.getMatrixAt(i, local);
    node.updateMatrix();
    return { node, offset: local.clone().invert().multiply(node.matrix) };
  });
  const drops: {
    node: T.Object3D;
    start: number;
    y: number;
    scale: T.Vector3;
  }[] = [];
  let clock = 0,
    version = source.instanceMatrix.version;
  const previous = beforeRemoval.get(source);
  beforeRemoval.set(source, (i) => {
    previous?.(i);
    const link = links[i];
    if (link) {
      const { node } = link;
      if (fall)
        drops.push({
          node,
          start: clock,
          y: node.position.y,
          scale: node.scale.clone(),
        });
      else node.visible = false;
    }
    links[i] = links[links.length - 1];
    links.pop();
  });
  kit.updates.push((now) => {
    clock = now;
    if (version !== source.instanceMatrix.version) {
      version = source.instanceMatrix.version;
      links.forEach((link, i) => {
        if (!link) return;
        source.getMatrixAt(i, current);
        const { node, offset } = link;
        current
          .multiply(offset)
          .decompose(node.position, node.quaternion, node.scale);
      });
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i],
        t = (now - d.start) * 0.001;
      const h = d.y - 4.905 * t * t;
      d.node.position.y = Math.max(0.02, h);
      d.node.scale.y = d.scale.y * Math.max(0.09, Math.min(1, 1 + h * 1.9));
      if (h < -0.5) {
        d.node.visible = false;
        drops.splice(i, 1);
      }
    }
  });
}
