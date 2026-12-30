"""Lacquered wave carving for Matsuri's shop transoms, generated at 4096²."""

from native import ROOT, SIZE, noise, maps, encode
import numpy as np


def carve():
    field = noise(np.random.default_rng(4137), SIZE)
    axis = np.arange(SIZE, dtype=np.float32) / SIZE
    x, y = axis[None, :], axis[:, None]
    # Successive banks of overlapping semicircles. The closest row in
    # front wins so each gouge terminates at the lower wave's outer rim.
    row = np.floor(y * 24)
    r = np.zeros((SIZE, SIZE), np.float32)
    for k in range(3):
        v = (row + k - y * 24) * 0.5
        u = (x * 6 + (row + k) * 0.5 + 0.5) % 1 - 0.5
        d = np.sqrt((2 * u) ** 2 + v * v)
        r = np.where((d <= 1) & (v >= 0), d, r)
    tool = field(450, 31) * 0.001 + field(1024) * 0.0008
    phase = (r + tool) * np.pi * 5
    gouge = np.sin(phase) ** 2
    grain = np.sin(1800 * y + field(42, 5) * 4 + field(8) * 18)
    fine = field(SIZE)
    rub = field(18) + 0.54 * field(170) + 0.31 * fine
    gilt = np.clip((gouge - 0.74) * 8, 0, 1) * np.clip(0.95 + 0.22 * rub, 0, 1)
    varnish = (0.78 + 0.1 * grain + 0.07 * rub + 0.04 * fine) * (0.45 + 0.55 * gouge)
    colour = [
        varnish * c + gilt * g for c, g in zip((0.69, 0.32, 0.16), (0.44, 0.45, 0.21))
    ]
    h = 9 * gouge + 0.48 * grain + 0.12 * fine
    return maps(
        colour,
        h,
        0.61 + 0.39 * gouge,
        0.54 - 0.26 * gilt + 0.05 * rub,
        0.68 * gilt,
        0.12 + 0.76 * gouge,
    )


if __name__ == "__main__":
    encode(ROOT / "surfaces", "seigaiha", carve())
