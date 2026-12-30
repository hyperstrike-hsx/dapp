"""Native 4096² architectural finish sheets. Top row metal, bottom mineral/timber."""

from pathlib import Path
import numpy as np
from PIL import Image

out = Path(__file__).resolve().parents[2] / "apps/web/public/scenery/galleries"
out.mkdir(parents=True, exist_ok=True)
n = 2048
y, x = np.indices((n, n), dtype=np.float32) / n
for seed, (name, base) in enumerate(
    {
        "riveted": [(228, 181, 108), (169, 187, 190), (201, 194, 179), (188, 121, 77)],
        "gilt": [(255, 206, 117), (176, 162, 128), (246, 227, 191), (174, 89, 55)],
        "salt": [(239, 190, 126), (135, 196, 184), (249, 238, 211), (224, 180, 118)],
        "ceramic": [(229, 219, 196), (178, 193, 213), (233, 237, 239), (166, 122, 98)],
    }.items()
):
    rng = np.random.default_rng(815 + seed)

    def noise(w, h=None):
        a = rng.standard_normal((h or w, w), dtype=np.float32)
        return np.asarray(Image.fromarray(a).resize((n, n), Image.Resampling.BICUBIC))

    atlas = Image.new("RGB", (2 * n, 2 * n))
    for k, color in enumerate(base):
        coarse = noise(8) * 0.55 + noise(24) * 0.29 + noise(75) * 0.18
        grit = noise(n)
        pores = noise(500)
        wear = np.clip(coarse * 1.6 + pores * 0.28 + grit * 0.17 - 1.08, 0, 1)
        if k < 2:
            grain = noise(41, 1740)
            scuff = np.maximum(0, noise(15, 1972) - 1.9)
            intensity = (
                0.92 + 0.027 * grit + 0.035 * grain + 0.07 * coarse + 0.16 * scuff
            )
            stain = (58, 22, 6) if not k else (6, 20, 31)
            if name == "ceramic":
                intensity = 0.96 + 0.032 * grain + 0.035 * coarse + 0.012 * grit
        elif k == 2:
            fold = x * 2.35 + y * 0.91 + coarse * 0.065 + noise(101) * 0.002
            vein = np.exp(-np.abs(np.sin(fold * 8)) * 46)
            intensity = (
                0.955
                + coarse * 0.066
                + grit * 0.034
                - 0.23 * vein
                - 0.31 * np.maximum(pores - 1.95, 0)
            )
            stain = (25, 32, 38)
        else:
            ring = (
                x
                + 0.029 * np.sin(y * 6 + x * 12)
                + 0.023 * coarse
                + 0.002 * noise(171, 16)
            )
            for a, b in rng.random((4, 2)):
                r = np.hypot(x - a, (y - b) * 0.47)
                ring += 0.024 * np.exp(-r * 22) * np.sin(79 * r)
            grain = np.abs(np.sin(ring * 178))
            intensity = (
                0.89
                + 0.084 * coarse
                + 0.046 * grit
                + 0.12 * grain
                - 0.19 * (1 - grain) ** 4
                + 0.075 * noise(1709, 12)
            )
            stain = (23, 19, 12)
        pixels = np.stack([intensity * c - wear * t for c, t in zip(color, stain)], -1)
        atlas.paste(
            Image.fromarray(np.uint8(np.clip(pixels, 0, 255))),
            ((k % 2) * n, (k // 2) * n),
        )
    atlas.save(out / (name + ".webp"), quality=92)
    atlas.resize((1024, 1024), Image.Resampling.LANCZOS).save(
        out / (name + "-mobile.webp"), quality=88
    )
    print(name, flush=True)
