import { expect, it } from "vitest";
import { Mesh, PlaneGeometry, Raycaster, Vector3 } from "three";
import { BUY_HSX, hitsHsxBuy } from "./hsxChart";

it("only accepts hits on the lower-right purchase area of the chart", () => {
  const panel = new Mesh(new PlaneGeometry(12, 6));
  panel.position.set(0, 3.8, 9.5);
  panel.rotation.y = Math.PI;
  panel.updateMatrixWorld();
  const shot = (x: number, y: number) => {
    const ray = new Raycaster(new Vector3(x, y, 4), new Vector3(0, 0, 1));
    return hitsHsxBuy(ray.intersectObject(panel)[0]?.uv);
  };
  expect(shot(-4.45, 1.41)).toBe(true);
  expect(shot(-4.45, 1.9)).toBe(false);
  expect(shot(-3.1, 1.41)).toBe(false);
  expect(shot(-5.95, 1.41)).toBe(false);
  expect(shot(0, 3.8)).toBe(false);
  expect(shot(7, 1.41)).toBe(false);
});

it("opens the HYPE to HSX pair on HyperEVM without presetting a spend", () => {
  const link = new URL(BUY_HSX);
  expect(link.origin).toBe("https://www.prjx.com");
  expect(Object.fromEntries(link.searchParams)).toEqual({
    type: "swap",
    fromToken: "0x" + "0".repeat(40),
    fromChain: "999",
    toToken: "0xab5dbc5a6070d066697d8e55471877ea4343ece3",
    toChain: "999",
  });
});
