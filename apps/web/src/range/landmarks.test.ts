import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { landmarks, sheet } from "./maps/landmarks";
import { RANGE_MAPS } from "./mapList";

for (const { id } of RANGE_MAPS) {
  it(
    id + " has a mounted landmark and a casting clear of the market display",
    async () => {
      expect(landmarks[id].mounts.length).toBeGreaterThan(0);
      const data = readFileSync(
        new URL("../../public/scenery/details/" + id + ".glb", import.meta.url),
      );
      const { scene } = await new GLTFLoader().parseAsync(
        Uint8Array.from(data).buffer,
        "",
      );
      const names = scene.children.map((m) => m.name);
      expect(names).toContain("Body");
      expect(names).toContain("Crown");
      if (id === "canal") expect(names).toContain("Wheel");
      expect(
        names.filter((n) =>
          ["Pottery", "Case", "Water", "Wine", "Pressure"].includes(n),
        ),
      ).toHaveLength(1);
      expect(
        readFileSync(
          new URL(
            "../../public/scenery/details/" + sheet(id) + ".webp",
            import.meta.url,
          ),
        ).toString("ascii", 8, 12),
      ).toBe("WEBP");
      if (id === "piazza")
        expect(names).toEqual(expect.arrayContaining(["Drum", "Copper"]));
      let faces = 0;
      for (const obj of scene.children) {
        expect(obj).toBeInstanceOf(T.Mesh);
        const g = (obj as T.Mesh).geometry;
        expect(g.index).toBeTruthy();
        faces += g.index!.count / 3;
        for (const field of ["position", "uv", "color", "normal"]) {
          expect(g.attributes[field].count).toBe(g.attributes.position.count);
          expect(g.attributes[field].array.every(Number.isFinite)).toBe(true);
        }
        const uv = g.getAttribute("uv");
        if (obj.name === "Drum") continue;
        // Every face lives inside a single quadrant, with a filtering margin.
        const cells = new Uint8Array(uv.count);
        let margin = 1;
        for (let i = 0; i < uv.count; i++) {
          const u = uv.getX(i),
            v = uv.getY(i);
          margin = Math.min(
            margin,
            u,
            v,
            1 - u,
            1 - v,
            Math.abs(0.5 - u),
            Math.abs(0.5 - v),
          );
          cells[i] = Number(u > 0.5) + 2 * Number(v > 0.5);
        }
        expect(margin).toBeGreaterThan(0.01);
        const idx = g.index!.array;
        for (let i = 0; i < idx.length; i += 3) {
          if (
            cells[idx[i]] !== cells[idx[i + 1]] ||
            cells[idx[i]] !== cells[idx[i + 2]]
          )
            throw Error("Crossed the material atlas seam in " + obj.name);
        }
        if (obj.name === "Crown") {
          g.computeBoundingBox();
          const bounds = g.boundingBox!;
          // Jambs may descend along either side. Each triangle must
          // remain entirely above or outside the active display.
          const p=g.attributes.position;
          for(let i=0;i<idx.length;i+=3){
            const tri=[idx[i],idx[i+1],idx[i+2]];
            if(!tri.every(k=>p.getY(k)>1.02) && !tri.every(k=>p.getX(k)>1.63) && !tri.every(k=>p.getX(k)<-1.63))
              throw Error("Trim overlaps the active market display");
          }
          expect(bounds.max.y).toBeLessThan(1.7);
          expect(Math.max(-bounds.min.x, bounds.max.x)).toBeLessThan(1.81);
        }
      }
      expect(faces).toBeLessThanOrEqual(40000);
    },
  );
}
