import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { RANGE_MAPS } from "../mapList";
import { loadMap } from "./index";

it.each(RANGE_MAPS)("can load $name and both preview sizes", async ({ id }) => {
  expect(await loadMap(id)).toBeTypeOf("function");
  for (const dir of ["", "thumbs/"]) {
    expect(existsSync(`public/maps/${dir}${id}.webp`)).toBe(true);
  }
});
