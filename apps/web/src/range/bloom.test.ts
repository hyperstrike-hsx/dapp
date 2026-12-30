import { expect, test } from "vitest";
import { Vector2 } from "three";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { protectBloom } from "./foundryLook";

test("the installed Three bloom shader sanitizes HDR values before calculating brightness", () => {
  const bloom = new UnrealBloomPass(new Vector2(640, 360), 0.1, 0.28, 1.32);
  try {
    const filter = bloom.materialHighPassFilter;
    protectBloom(filter);
    expect(filter.fragmentShader).toMatch(
      /vec4 texel = texture2D[^;]+;\s*if \(any\(isnan\(texel\)\) \|\| any\(isinf\(texel\)\)\) texel = vec4\(0\.\);\s*texel = clamp[^;]+;\s*float v = luminance/,
    );
  } finally {
    bloom.dispose();
  }
});
