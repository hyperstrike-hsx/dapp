"""Matsuri. Terraced machiya with open verandas facing the shrine."""

from bake import Part, V, rgb
from coastal_parts import export, beam, oval
import random, sys
from math import pi, cos, sin

mobile = "--mobile" in sys.argv
rng = random.Random(942)
town, lamps, tiles, wood, stone = [
    Part(key) for key in ("Town", "Shoji", "Kawara", "Lattice", "Masonry")
]
interior = Part("Interior")
paper = Part("Washi")
glass = Part("Glazing")
road = Part("Street")
signs = Part("Signs")
waves = Part("Waves")
carved = Part("Ranma")
ink = 0x613530
gold = 0xFFBB58


# Emit one centred mesh per fixture design. Store placements with that
# mesh so mobile and desktop always use their own exact house coordinates.
fixtures = {}


def fixture(key, center):
    origin = V(center)
    if key not in fixtures:
        prototype = Part("Fixture_" + key)
        prototype.placements = []
        prototype.origin = origin
        fixtures[key] = prototype
    else:
        prototype = Part("unused")
    fixtures[key].placements.extend([origin.x, origin.z, -origin.y])
    return prototype


def house(side, row, j, quay=None):
    x = side * (20 + row * 10)
    y = (j - 4) * 8 + 10 + row % 2 * 4
    # Leave the five-storey pagoda foundations and their overhangs clear.
    for px, py, k in [(-26, 34, 1.58), (29, -5, 1.24), (-27.6, -25, 1.21)]:
        if (
            quay is None
            and abs(x - px) < 3.7 + 6.32 * k
            and abs(y - py) < 3.9 + 6.32 * k
        ):
            return
    base = [0.38, 3.2, 6.9][row]
    w = rng.uniform(4.96, 6.17)
    floors = rng.choice([1, 2, 2, 3]) if row else 2 + (j % 3 == 1)
    near = row == 0
    style = (j + side + row) % 4
    if near:
        floors = [1, 2, 2, 3][style]
    # Residential edges alternate with the more ornate festival businesses.
    home = style in (1, 3)
    detailed = near or (row == 1 and not mobile)
    lacquer = rng.choice([0xB97139, 0xAF6345, 0x855047, 0x794736])
    plaster = rng.choice([0xFFDBAD, 0xE1B786, 0xF5EBCA, 0xD1936E])
    curtain = rng.choice([0xB92320, 0x23505B, 0x344163, 0xE29B39])

    if home:
        lacquer = [0x604339, 0x413537, 0x6A4D3D][j % 3]
        plaster = [0xFFF4D8, 0xF5ECD9, 0xCCD2CC][j % 3]

    def at(u, v, z):
        if quay is not None:
            center, front = quay
            return V((center + v, front + side * u, base + z))
        return V((x - side * u, y + v, base + z))

    def block(p, u, v, z, d, b, h, c):
        n = len(p.points)
        for k in (0, 1):
            for a, l in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
                p.points.append(at(u - side * a * d / 2, v + l * b / 2, z + k * h))
                p.paint.append(rgb(c) * (0.73 + 0.24 * k))
        for f in [
            (3, 2, 1, 0),
            (4, 5, 6, 7),
            (0, 1, 5, 4),
            (1, 2, 6, 5),
            (2, 3, 7, 6),
            (3, 0, 4, 7),
        ]:
            # Shallow trim faces the shrine. Distant mullions need only
            # their inward face, hidden ends never approach the camera.
            if u > 2.3 and (not detailed or (mobile and d < 0.12)):
                if f != ((3, 0, 4, 7) if side == 1 else (1, 2, 6, 5)):
                    continue
            p.faces.append(tuple(n + i for i in f))

    block(stone, 0, 0, 0, 5.45, w + 0.29, 0.38, 0xC0A684)
    if near:
        # Two steps down from the wooden shop floor to the stone lane.
        for i in range(2):
            block(
                wood, 2.88 + i * 0.32, 0, 0, 0.32, w + 0.17, 0.245 - i * 0.122, 0xBF834D
            )
        if style in (0, 2):
            # Stall with a slatted front, indigo valance and lacquer ware.
            block(wood, 3.04, 0, 0.25, 0.49, 3.02, 0.65, ink)
            for i in range(19):
                block(wood, 3.29, (i - 9) * 0.157, 0.25, 0.045, 0.099, 0.65, lacquer)
            block(wood, 3.04, 0, 0.9, 0.68, 3.14, 0.074, 0xE5A25E)
            # Nested lacquer trays, bento boxes, chopstick sleeves.
            for i in range(5):
                v = (i - 2) * 0.55
                for n in range(1 + (i + j) % 3):
                    block(
                        wood,
                        3.04,
                        v,
                        0.974 + n * 0.076,
                        0.34,
                        0.43,
                        0.076,
                        0x953629 if i % 2 else ink,
                    )
                    block(signs, 3.215, v, 1.027 + n * 0.076, 0.013, 0.43, 0.012, gold)
                block(
                    town,
                    3.04,
                    v,
                    0.974 + (1 + (i + j) % 3) * 0.076,
                    0.36,
                    0.065,
                    0.008,
                    0xFFEDCF,
                )
        for d in () if home else (-1, 1):
            # Projecting shop lanterns and their brass fastenings.
            v = d * (w / 2 - 0.23)
            block(wood, 3.14, v, 2.89, 1.49, 0.088, 0.106, ink)
            beam(wood, at(3.78, v, 2.94), at(3.78, v, 2.58), 0.024, gold)
            light_part = fixture("Shop" + str(style), at(3.78, v, 2.16))
            oval(
                light_part,
                at(3.78, v, 2.16),
                (0.23, 0.23, 0.47),
                [0xF43612, 0xFFBF55, 0xFC6634, 0xFFCE88][style],
                steps=12,
            )
            for h in (1.72, 2.56):
                block(light_part, 3.78, v, h, 0.24, 0.24, 0.066, ink)
            for h in [-2, -1, 0, 1, 2]:
                r = 0.232 * (1 - (h * 0.14 / 0.47) ** 2) ** 0.5
                light_part.tube(
                    [
                        (
                            at(
                                3.78 + r * cos(i * pi / 6),
                                v + r * sin(i * pi / 6),
                                2.16 + h * 0.14,
                            ),
                            0.011,
                        )
                        for i in range(13)
                    ],
                    rgb(ink),
                    4,
                )
    if near and not home:
        # Carved projecting shop plaques with relief crests. The sign
        # brackets anchor to the outer columns, clear of the lanterns.
        v = (w / 2 - 0.62) * (-1 if style % 2 else 1)
        for h in (1.34, 2.52):
            block(wood, 3.38, v, h, 1.81, 0.086, 0.084, ink)
        block(wood, 4.27, v, 1.05, 0.14, 0.67, 1.82, ink)
        block(signs, 4.35, v, 1.12, 0.025, 0.56, 1.68, curtain)
        for d in (-1, 1):
            block(signs, 4.375, v + d * 0.271, 1.12, 0.024, 0.021, 1.68, gold)
        for h in (1.15, 2.75):
            block(signs, 4.375, v, h, 0.024, 0.52, 0.021, gold)
        # Japanese shop names (moon, river, flower, mountain) in relief.
        # Strokes run left to right as seen from the water on every quay.
        glyphs = [
            [
                [(-0.61, 0.91), (-0.61, -0.24), (-0.68, -0.65), (-0.88, -0.96)],
                [(-0.61, 0.91), (0.61, 0.91), (0.61, -0.94), (0.31, -0.85)],
                [(-0.61, 0.35), (0.61, 0.35)],
                [(-0.61, -0.22), (0.61, -0.22)],
            ],
            [
                [(-0.67, 0.88), (-0.67, -0.18), (-0.71, -0.54), (-0.93, -0.9)],
                [(0, 0.79), (0, -0.61)],
                [(0.71, 0.96), (0.71, -0.93)],
            ],
            [
                [(-0.94, 0.69), (0.94, 0.69)],
                [(-0.38, 0.99), (-0.38, 0.41)],
                [(0.39, 0.99), (0.36, 0.41)],
                [(-0.27, 0.25), (-0.61, -0.19), (-0.95, -0.46)],
                [(-0.53, -0.11), (-0.53, -0.96)],
                [
                    (0.12, 0.28),
                    (0.12, -0.75),
                    (0.23, -0.88),
                    (0.85, -0.88),
                    (0.93, -0.57),
                ],
                [(0.79, 0.16), (0.44, -0.13), (0.13, -0.28)],
            ],
            [
                [(-0.8, 0.4), (-0.8, -0.72), (0.8, -0.72)],
                [(0, 0.97), (0, -0.72)],
                [(0.8, 0.46), (0.8, -0.91)],
            ],
        ]
        for stroke in glyphs[style]:
            carved.tube(
                [
                    (at(4.375, v - side * 0.19 * dx, 1.92 + 0.25 * dy), 0.017)
                    for dx, dy in stroke
                ],
                rgb(0xFFE197),
                6,
            )
        for h, petals in [(1.43, 5), (2.43, 6 + style)]:

            def ring(a, r, depth=0.008):
                return at(4.361 + depth, v + r * cos(a), h + r * sin(a))

            for radius in (0.036, 0.194, 0.214):
                carved.tube(
                    [(ring(i * pi / 16, radius), 0.008) for i in range(33)],
                    rgb(gold),
                    5,
                )
            for i in range(petals):
                a = i * 2 * pi / petals
                # Notched tips and a raised central vein in each petal.
                path = [
                    (0, 0.034),
                    (-0.59, 0.094),
                    (-0.64, 0.148),
                    (-0.32, 0.172),
                    (0, 0.148),
                    (0.32, 0.172),
                    (0.64, 0.148),
                    (0.59, 0.094),
                    (0, 0.034),
                ]
                carved.tube(
                    [(ring(a + u * pi / petals, r), 0.009) for u, r in path],
                    rgb(0xFFE599),
                    5,
                )
                beam(carved, ring(a, 0.04), ring(a, 0.114), 0.007, gold, 5)
    for level in range(floors):
        z = 0.38 + level * 3
        if near:
            block(town, -0.79, 0, z, 3.22, w, 3, plaster)
            for sign in (-1, 1):
                block(town, 1.61, sign * (w / 2 - 0.044), z, 1.58, 0.088, 3, plaster)
            block(wood, 1.6, 0, z, 1.6, w, 0.38, ink)
            block(town, 1.6, 0, z + 2.32, 1.6, w, 0.68, plaster)
            # Recessed tokonoma, hanging textile and ink landscape print.
            mount = -0.90 if home else 0.14
            block(
                interior,
                0.86,
                mount,
                z + 1.39,
                0.035,
                0.68,
                0.886,
                0x444955 if home else 0x7D482D,
            )
            block(interior, 0.884, mount, z + 1.52, 0.016, 0.564, 0.633, 0xE8DBC4)
            for h in (1.39, 2.273):
                block(interior, 0.893, mount, z + h, 0.046, 0.73, 0.027, ink)
            for band in range(3):

                def ridge(u, v):
                    h = (
                        0.42
                        - 0.105 * band
                        + 0.063 * sin(u * 8 + band * 2 + j)
                        + 0.024 * cos(u * 21 + band)
                    )
                    return at(
                        0.895 + 0.003 * band,
                        mount + 0.56 * (u - 0.5),
                        z + 1.521 + v * h,
                    ), rgb([0x95969B, 0x506075, 0x263244][band])

                interior.grid(11, 1, ridge, False)
            # Archive shelves and linen-bound volumes away from the table.
            if (j + level) % 2:
                for h in (1.36, 1.71, 2.06):
                    block(interior, 1.042, 1.36, z + h, 0.36, 1.5, 0.04, lacquer)
                for k in (-1, 1):
                    block(
                        interior,
                        1.042,
                        1.36 + k * 0.76,
                        z + 1.36,
                        0.36,
                        0.04,
                        0.74,
                        ink,
                    )
                for i in range(13):
                    block(
                        interior,
                        1.046,
                        0.76 + i * 0.092,
                        z + 1.40,
                        0.27,
                        0.078,
                        0.215 + (i * 7 % 5) * 0.021,
                        [0x577876, 0xCFA474, 0x983F38, 0xEED4B3][i % 4],
                    )
            # Low lacquer tea tables, woven cushions and glazed tea service.
            for seat in (-1, 1) if not home else ():
                center = seat * w * 0.245
                block(interior, 1.94, center, z + 0.69, 0.66, 1.12, 0.055, lacquer)
                for a in (-1, 1):
                    block(
                        interior,
                        1.94,
                        center + a * 0.86,
                        z + 0.38,
                        0.52,
                        0.48,
                        0.097,
                        [0x345268, 0xB74830, 0xC68E55][(j + level + a) % 3],
                    )
                    for b in (-1, 1):
                        block(
                            interior,
                            1.94 + a * 0.25,
                            center + b * 0.46,
                            z + 0.38,
                            0.068,
                            0.068,
                            0.31,
                            ink,
                        )
                    interior.tube(
                        [
                            (at(2.04, center + a * 0.33, z + h), r)
                            for h, r in [
                                (0.745, 0.041),
                                (0.837, 0.068),
                                (0.837, 0.056),
                                (0.79, 0.039),
                            ]
                        ],
                        rgb(0xFFEFD7),
                        10,
                    )
                oval(
                    interior,
                    at(1.86, center, z + 0.846),
                    (0.122, 0.124, 0.105),
                    0x30555A,
                    steps=10,
                )
                oval(
                    interior,
                    at(1.86, center, z + 0.957),
                    (0.074, 0.074, 0.021),
                    gold,
                    steps=8,
                )
                beam(
                    interior,
                    at(1.86, center + 0.08, z + 0.843),
                    at(1.86, center + 0.195, z + 0.923),
                    0.026,
                    ink,
                    8,
                )
            if home:
                # Deep picture window onto a reading room. Exposed oak
                # bench frame, linen back cushions and walnut writing desk.
                for k in (-1, 1):
                    for a in (-1, 1):
                        block(
                            interior,
                            1.43 + 0.26 * a,
                            -1.13 + 0.83 * k,
                            z + 0.38,
                            0.08,
                            0.08,
                            0.24,
                            ink,
                        )
                        block(
                            interior,
                            1.76 + 0.27 * a,
                            1.04 + 0.56 * k,
                            z + 0.38,
                            0.063,
                            0.07,
                            0.69,
                            lacquer,
                        )
                    block(
                        interior,
                        1.42,
                        -1.13 + 0.46 * k,
                        z + 0.71,
                        0.74,
                        0.897,
                        0.16,
                        0xDED4B5,
                    )
                    block(
                        interior,
                        1.12,
                        -1.13 + 0.46 * k,
                        z + 0.87,
                        0.16,
                        0.897,
                        0.48,
                        0xAFBBB4,
                    )
                block(interior, 1.43, -1.13, z + 0.62, 0.78, 1.93, 0.09, ink)
                block(interior, 1.76, 1.04, z + 1.07, 0.75, 1.34, 0.062, lacquer)
                for n in range(3):
                    block(
                        interior,
                        1.73,
                        1.42 + n * 0.023,
                        z + 1.132 + 0.055 * n,
                        0.3,
                        0.22,
                        0.055,
                        [0x905D42, 0xFFFFDC, 0x465482][n],
                    )
                block(interior, 1.72, 0.65, z + 1.132, 0.167, 0.167, 0.25, ink)
                light_part = fixture("Desk", at(1.72, 0.65, z + 1.5385))
                block(light_part, 1.72, 0.65, z + 1.382, 0.26, 0.26, 0.313, 0xFFE6AF)
            else:
                # A stepped cabinet against one side, with sliding doors.
                for i in range(3):
                    h = 0.52 + i * 0.23
                    v = -1.98 + i * 0.54
                    block(interior, 1.08, v, z + 0.38, 0.395, 0.534, h, lacquer)
                    block(interior, 1.283, v, z + 0.414, 0.024, 0.48, h - 0.08, ink)
                    block(signs, 1.306, v, z + 0.31 + h, 0.028, 0.106, 0.019, gold)
        else:
            block(town, 0, 0, z, 4.8, w, 3, plaster)
        # Exposed gable ends are visible between neighboring verandas.
        if near:
            for d in (-1, 1):
                face = d * (w / 2 + 0.065)
                for k in range(5):
                    block(wood, (k - 2) * 1.14, face, z, 0.12, 0.13, 3, ink)
                for h in (0.18, 1.0, 2.34, 2.77):
                    block(wood, 0, face, z + h, 4.81, 0.15, 0.097, lacquer)
                for k in (-1, 1):
                    block(lamps, 0.57 * k, face, z + 1.14, 0.86, 0.06, 1.05, 0xBC5E2B)
                    for i in [-1, 0, 1]:
                        block(
                            wood,
                            0.57 * k + i * 0.217,
                            face + d * 0.06,
                            z + 1.14,
                            0.037,
                            0.07,
                            1.05,
                            ink,
                        )
        for k in range(5):
            if k == 2 and near and style == 1:
                continue
            block(wood, 2.51, w * (k / 4 - 0.5), z, 0.23, 0.135, 3, lacquer)
        for k in range(4):
            v = w * (k / 4 - 0.375)
            light = rng.choice([0xFFC073, 0xFF963F, 0x44202B, 0xFFD485, 0xE16526])
            if near:
                light = (
                    [0xFFCE8A, 0xFDE3B5, 0xEBB062, 0xFFD8A8][style]
                    if not level or (j + level) % 3
                    else 0x524E56
                )
            # Warm bounce on a continuous rear wall, no circular spot per pane.
            if detailed:

                def screen(a, b):
                    glow = (
                        (0.085 + 0.26 * b + 0.068 * cos((a + k - 2) * 1.6))
                        if near
                        else 0.25 + 0.45 * b
                    )
                    return at(
                        (0.84 if near else 2.456),
                        v + w * (0.25 if near else 0.218) * (a - 0.5),
                        z + 0.38 + 1.94 * b,
                    ), rgb(light) * glow

                lamps.grid(5, 6, screen, False)
                if near:

                    def pane(a, b):
                        return at(
                            2.449, v + w * 0.227 * (a - 0.5), z + 0.38 + 1.94 * b
                        ), rgb(0xFFEAC7)

                    (glass if k in (1, 2) or style == 2 else paper).grid(
                        1, 1, pane, False
                    )
                    if (k + j + level) % 4 == 1:
                        for i in range(9):
                            block(
                                wood,
                                2.55,
                                v,
                                z + 2.26 - i * 0.077,
                                0.055,
                                w * 0.22,
                                0.051,
                                0x98633E,
                            )
                    if not home and k == 2:
                        beam(
                            wood, at(1.7, v, z + 2.32), at(1.7, v, z + 1.97), 0.013, ink
                        )
                        light_part = fixture("Room" + str(quay is None), at(1.7, v, z + 1.85))
                        block(light_part, 1.7, v, z + 1.73, 0.46, 0.54, 0.24, 0xFFD596)
                        for h in (1.71, 1.97):
                            block(light_part, 1.7, v, z + h, 0.49, 0.57, 0.022, ink)
            else:
                block(lamps, 2.43, v, z + 0.38, 0.052, w * 0.218, 1.94, light)
            if near and k in (1, 2):
                block(wood, 2.5, v, z + 0.38, 0.096, w * 0.235, 0.071, ink)
                block(wood, 2.5, v, z + 2.06, 0.096, w * 0.235, 0.046, ink)
                if style == 3:
                    block(town, 2.51, v, z + 0.38, 0.117, w * 0.25, 0.426, plaster)
                    block(wood, 2.61, v, z + 0.806, 0.34, w * 0.25, 0.077, lacquer)
                continue
            if home and near and k == (3 if j % 2 else 0):
                block(town, 2.39, v, z + 0.38, 0.17, w * 0.24, 1.94, plaster)
                if not level:
                    for n in range(10):
                        block(
                            wood,
                            2.52,
                            v + (n - 4.5) * w * 0.024,
                            z + 0.38,
                            0.076,
                            w * 0.022,
                            1.94,
                            lacquer if n % 3 else ink,
                        )
                continue
            for dz in [0.81, 1.34, 1.89] if detailed else [1.32]:
                block(wood, 2.48, v, z + dz, 0.052, w * 0.22, 0.042, ink)
            for t in [-1, 0, 1] if detailed else [0]:
                block(wood, 2.49, v + w * 0.055 * t, z + 0.38, 0.06, 0.044, 1.94, ink)
        for dz in (2.34, 2.63) if near else (0.24, 2.34, 2.63):
            block(wood, 2.49, 0, z + dz, 0.37, w + 0.28, 0.134, lacquer)
        if not detailed:
            continue
        if near and home:
            block(town, 2.43, 0, z + 2.48, 0.112, w, 0.49, plaster)
            for i in range(16):
                block(wood, 2.97, (i - 7.5) * w / 16, z + 2.59, 1.26, 0.084, 0.093, ink)
        if near and not home:
            # Raised asanoha lattice over a shadowed wave panel. The two
            # rails are mitred into the projecting posts below the windows.
            block(waves, 2.52, 0, z + 0.055, 0.087, w - 0.08, 0.278, 0xFFEAC0)
            for h in (0.04, 0.339):
                block(wood, 2.57, 0, z + h, 0.076, w, 0.031, 0xD09146)
            # Deep-set transom below each eave, alternating gilt and cedar.
            block(waves, 2.69, 0, z + 2.35, 0.04, w, 0.25, 0xFFECCA)
            for k in range(4):
                v = w * (k / 4 - 0.375)
                for t in (-1, 1):
                    beam(
                        carved,
                        at(2.725, v, z + 2.48),
                        at(2.725, v + t * w * 0.113, z + 2.48),
                        0.016,
                        gold,
                        5,
                    )
                for m in (0,) if mobile else (-1, 0, 1):
                    mid = at(2.743, v + m * 0.246, z + 2.48)
                    points = [
                        mid
                        + V((0, 0, 0.108 * cos(a * pi / 3)))
                        + (at(0, 0.122 * sin(a * pi / 3), 0) - at(0, 0, 0))
                        for a in range(6)
                    ]
                    carved.tube(
                        [(p, 0.012) for p in points + [points[0]]], rgb(0xF9B851), 5
                    )
                    if not mobile:
                        for a in range(6):
                            beam(carved, mid, points[a], 0.009, 0xFFE093, 4)
        # Cantilever brackets, exposed rafter ends, tiled rain hood.
        for k in range(13):
            v = w * (k / 12 - 0.5)
            block(wood, 2.91, v, z + 2.55, 1.03, 0.095, 0.15, ink)
            block(town, 3.43, v, z + 2.57, 0.026, 0.097, 0.096, gold)
            if k % 4 == 0:
                beam(wood, at(2.53, v, z + 2.04), at(3.21, v, z + 2.56), 0.067, lacquer)

        # Sloped kawara hood, overlapping courses, copper gutter and rain chain.
        def hood(a, b):
            return at(
                2.36 + 1.31 * a,
                (w + 0.86) * (b - 0.5),
                z + 2.7 + 0.34 * (1 - a) ** 1.55,
            )

        tiles.grid(4, 1, lambda a, b: (hood(a, b), rgb(0x736D80)), False)
        if near:
            n = int((w + 0.86) / (0.32 if mobile else 0.205))
            for i in range(n + 1):
                tiles.tube(
                    [(hood(k / 3, i / n), 0.051) for k in range(4)],
                    rgb([0xA8A3B5, 0x948E9F, 0x847F91][i % 3]),
                    6,
                )
            for k in range(1, 5):
                beam(tiles, hood(k / 4, 0), hood(k / 4, 1), 0.023, 0x625E67, 5)
            v = w / 2 + 0.39
            beam(
                wood, at(3.65, -v, z + 2.62), at(3.65, v, z + 2.62), 0.078, 0x77958B, 8
            )
            beam(
                wood,
                at(3.65, v, z + 2.62),
                at(3.65, v, z if level else 0),
                0.044,
                0x799086,
                6,
            )
            if level and style in (1, 3):
                # rolled bamboo sunshade with binding cords
                for i in range(23):
                    block(
                        wood,
                        2.77,
                        -w * 0.22,
                        z + 2.41 - i * 0.052,
                        0.042,
                        w * 0.49,
                        0.045,
                        0xCB975D,
                    )
                for k in (-0.43, -0.23, -0.03):
                    block(wood, 2.80, k * w, z + 1.21, 0.019, 0.023, 1.26, ink)
                beam(
                    wood,
                    at(2.77, -w * 0.47, z + 1.2),
                    at(2.77, w * 0.03, z + 1.2),
                    0.08,
                    0xB78A5C,
                    8,
                )
        if level and style != 2:
            block(wood, 2.97, 0, z, 1.13, w + 0.22, 0.13, ink)
            block(wood, 3.46, 0, z + 0.91, 0.14, w + 0.31, 0.091, lacquer)
            for i in range(22 if not mobile else 12):
                block(
                    wood,
                    3.44,
                    w * (i / (21 if not mobile else 11) - 0.5),
                    z + 0.12,
                    0.06,
                    0.063,
                    0.8,
                    lacquer,
                )
        elif level == 0 and not home:
            for i in range(5):
                v = (i - 2) * 0.586
                block(town, 2.82, v, z + 1.59, 0.04, 0.57, 0.94, curtain)
                block(town, 2.85, v, z + 1.68, 0.016, 0.57, 0.03, gold)
                if near:
                    oval(
                        town,
                        at(2.846, v, z + 2.03),
                        (0.026, 0.139, 0.139),
                        0xFFD595,
                        steps=10,
                    )
        for d in () if home or near else (-1, 1):
            v = d * w * 0.4
            block(wood, 3.11, v, z + 2.29, 0.04, 0.04, 0.44, ink)
            light_part = fixture("Balcony", at(3.11, v, z + 1.95))
            oval(light_part, at(3.11, v, z + 1.95), (0.198, 0.198, 0.32), 0xFF6224, steps=8)
            for h in (1.63, 2.23):
                block(light_part, 3.11, v, z + h, 0.19, 0.19, 0.069, ink)
    eave = floors * 3 + 0.38
    width = w * 0.5 + 0.65
    height = [1.32, 2.55, 1.86, 1.62][style]

    # Turn selected ridges toward the canal, with boarded gable ends.
    if style == 1:

        def peak(u, v):
            return at(
                u * 3.54, v * width, eave + height * (1 - abs(v)) ** 1.15 + 0.10 * u**6
            )

        for d in (-1, 1):
            tiles.grid(
                5, 9, lambda a, b: (peak(2 * a - 1, b * d), rgb(0x69717D)), False
            )
            town.grid(
                1,
                9,
                lambda a, b: (
                    at(
                        2.42 * d,
                        b * w - w / 2,
                        eave + a * (peak(0.68, (b - 0.5) * w / width).z - eave),
                    ),
                    rgb(plaster),
                ),
                False,
            )
            if near:
                for i in range(-10, 11):
                    v = i * w / 21
                    block(
                        wood,
                        2.49 * d,
                        v,
                        eave,
                        0.121,
                        w / 22,
                        peak(0.68, v / width).z - eave,
                        ink if i % 3 else lacquer,
                    )
                for i in range(17 if mobile else 31):
                    u = i / (8 if mobile else 15) - 1
                    tiles.tube(
                        [(peak(u, d * k / 6), 0.061) for k in range(7)],
                        rgb(0x89919B),
                        6,
                    )
            wood.tube([(peak(1, d * k / 9), 0.121) for k in range(10)], rgb(lacquer), 6)
            beam(wood, peak(-1, d), peak(1, d), 0.105, ink)
        beam(tiles, peak(-1, 0), peak(1, 0), 0.14, 0x878893)
        return

    def roof(a, b):
        return at(
            3.64 * a,
            width * b * (1 - 0.45 * (1 - abs(a)) * (style == 3)),
            eave + height * (1 - abs(a)) ** 1.45 + 0.4 * b**6,
        )

    for d in [-1, 1]:

        def surface(u, v):
            return roof(d * u, 2 * v - 1), rgb(0x887991) * (0.79 + 0.2 * u)

        tiles.grid(8 if detailed else 4, 12 if detailed else 6, surface, False)
        count = 8 if detailed else 3
        for k in range(count * 2):
            beam(
                wood,
                roof(d, k / count - 1),
                roof(d, (k + 1) / count - 1),
                0.115,
                ink,
                5,
            )
        if near:
            for k in range(8):
                beam(wood, roof(k / 8, d), roof((k + 1) / 8, d), 0.123, lacquer)
            for k in range(25 if not mobile else 13):
                b = k / (6 if mobile else 12) - 1
                tiles.tube(
                    [(roof(d * i / 6, b), 0.069) for i in range(7)], rgb(0x948EA6), 6
                )
        for k in range(count):
            b = d * k / count
            beam(tiles, roof(0, b), roof(0, b + d / count), 0.166, 0x9388A2, 5)
        if detailed:
            oval(town, roof(0, d), (0.166, 0.166, 0.29), gold, steps=8)
    for end in (-1, 1):
        for slope in (-1, 1):

            def gable(u, v):
                p = roof(slope * u, end * 0.81)
                p.z = eave + (p.z - eave) * v
                return p, rgb(plaster) * (0.88 - 0.27 * v)

            town.grid(8, 1, gable, False)
            if near:
                for t in (0.02, 0.23, 0.46, 0.69):
                    a = gable(t, 0)[0]
                    b = gable(t, 1)[0]
                    beam(wood, a, b, 0.07, ink, 6)
                tiles.tube(
                    [(roof(slope * k / 8, end), 0.094) for k in range(9)],
                    rgb(0x726777),
                    6,
                )


def crossing(side, y):
    # Walkway apron to opposite quay. Each railing follows the deck camber.
    def point(t, v, h):
        return V(
            (
                side * (10.42 + 5.16 * t),
                y + v,
                0.123 + 0.27 * t + 0.43 * sin(pi * t) + h,
            )
        )

    for k in range(24):
        wood.grid(
            1,
            1,
            lambda u, v: (
                point((k + u) / 24, 1.88 * (v - 0.5), 0),
                rgb([0xCE9763, 0xBA8151, 0xAC7547][k % 3]),
            ),
            False,
        )
    for d in (-1, 1):
        for h, r, c in [
            (-0.09, 0.135, ink),
            (0.39, 0.042, 0xB73319),
            (0.73, 0.068, 0xCC4723),
        ]:
            wood.tube([(point(k / 24, d * 0.87, h), r) for k in range(25)], rgb(c), 8)
        for k in range(13):
            a = k / 12
            post = k % 3 == 0
            beam(
                wood,
                point(a, d * 0.87, 0),
                point(a, d * 0.87, 0.84 if post else 0.39),
                0.076 if post else 0.032,
                ink if post else 0xBA4026,
                8,
            )
            if post:
                oval(
                    town, point(a, d * 0.87, 0.86), (0.093, 0.093, 0.119), gold, steps=8
                )
        for k in (0, 1):
            beam(
                stone,
                point(k, d * 0.87, -0.71),
                point(k, d * 0.87, -0.04),
                0.19,
                0x8B7873,
                8,
            )


for side in [-1, 1]:
    # Contiguous stepped terrain under the entire quarter, including the
    # gaps left for the pagodas. A stone apron meets the shrine retaining wall.
    def strip(x0, h0, x1, h1, part, tint):
        part.grid(
            1,
            1,
            lambda u, v: (
                V((side * (x0 + (x1 - x0) * u), -45 + 110 * v, h0 + (h1 - h0) * u)),
                rgb(tint),
            ),
            False,
        )

    strip(15.55, -0.65, 15.55, 0.38, stone, 0xA49689)
    for cy in (-5.25, 22):
        crossing(side, cy)
    for x0, x1, h in [(15.55, 25, 0.38), (25, 35, 3.2), (35, 46, 6.9)]:
        strip(x0, h, x1, h, road, 0xB5998B)
        strip(x1, h, x1, h + 3.72, stone, 0x66505A)
    strip(46, 10.62, 74, 16, stone, 0x584754)
    for i in range(32):
        y = -25 + i * 2.35
        if min(abs(y + 5.25), abs(y - 22)) < 1:
            continue
        beam(wood, (side * 15.68, y, 0.38), (side * 15.68, y, 1.01), 0.061, ink)
        if i and min(abs(y + 5.25 - 1.175), abs(y - 22 - 1.175)) > 2.12:
            beam(
                wood,
                (side * 15.68, y - 2.35, 0.95),
                (side * 15.68, y, 0.95),
                0.053,
                0xAC3621,
            )
    for row in range(3):
        for j in range(9):
            house(side, row, j)
# Turn the ends of the street to face the return canals. The larger
# pagodas occupy the east ends of these embankments.
for side, front in [(1, -20.3), (-1, 40.9)]:
    for j, center in enumerate([-11.67, -4.06]):
        house(side, 0, j + 1, (center, front))
    # A row of bonbori with peaked copper caps and timber balustrade.
    edge = front + side * 4.74
    for i in range(16):
        x = -15 + i * 2
        beam(wood, (x, edge, 0.38), (x, edge, 1.08), 0.067, ink)
        if i:
            for z in (0.65, 1.01):
                beam(wood, (x - 2, edge, z), (x, edge, z), 0.046, 0xBF3926)
        if i % 2 == 0:
            beam(wood, (x, edge, 1.06), (x, edge, 1.46), 0.065, ink)
            light_part = fixture("Quay", (x, edge, 1.695))
            beam(light_part, (x, edge, 1.45), (x, edge, 1.94), 0.167, 0xFFA048, 6)
            for j in range(6):
                a = j * pi / 3
                p = (x + 0.17 * cos(a), edge + 0.17 * sin(a))
                beam(wood, (*p, 1.44), (*p, 1.95), 0.016, ink, 4)
            tiles.tube(
                [
                    (V((x, edge, h)), r)
                    for h, r in [(1.94, 0.18), (1.97, 0.27), (2.07, 0.08), (2.14, 0.02)]
                ],
                rgb(0x698383),
                6,
            )

# Join the bare pagoda plinths to the town with lantern galleries. The
# roof is open underneath and carried on pairs of mortised timber posts.
for side, center, extent in [(1, -5, 9), (-1, -25, 6)]:
    for i in range(extent + 1):
        a = center + 2 * i - extent
        for u in (16.52, 18.55):
            beam(stone, (side * u, a, 0.38), (side * u, a, 0.72), 0.21, 0xC5A692, 8)
            beam(wood, (side * u, a, 0.72), (side * u, a, 3.15), 0.103, 0xCC4826)
            for h in (0.8, 2.89):
                beam(carved, (side * u, a, h), (side * u, a, h + 0.091), 0.114, gold)
        beam(wood, (side * 16.08, a, 3.06), (side * 18.99, a, 3.06), 0.124, ink)
        if i == extent:
            continue
        beam(wood, (side * 16.5, a, 2.99), (side * 16.5, a + 2, 2.99), 0.106, ink)
        for t in (0.5, 1.5):
            beam(
                wood, (side * 16.5, a + t, 2.94), (side * 16.5, a + t, 2.59), 0.022, ink
            )
            light_part = fixture("Gallery" + str(i % 2), (side * 16.5, a + t, 2.29))
            oval(
                light_part,
                (side * 16.5, a + t, 2.29),
                (0.196, 0.196, 0.319),
                0xFE602B if i % 2 else 0xFFD680,
                steps=8,
            )
            for h in (1.97, 2.55):
                beam(
                    light_part,
                    (side * 16.5, a + t, h),
                    (side * 16.5, a + t, h + 0.055),
                    0.113,
                    ink,
                )
        for d in (-1, 1):

            def canopy(u, v):
                return V(
                    (
                        side * (17.53 + d * 1.6 * u),
                        a + 2 * v,
                        3.16 + 0.86 * (1 - u) ** 1.43,
                    )
                )

            tiles.grid(5, 1, lambda u, v: (canopy(u, v), rgb(0x888C9B)), False)
            for b in range(0, 7, 2 if mobile else 1):
                tiles.tube(
                    [(canopy(k / 4, b / 7), 0.051) for k in range(5)], rgb(0xB0A9AD), 5
                )
            beam(wood, canopy(1, 0), canopy(1, 1), 0.093, ink)
        beam(tiles, canopy(0, 0), canopy(0, 1), 0.121, 0xA7A5A9)
for prototype in fixtures.values():
    prototype.points = [p - prototype.origin for p in prototype.points]

export(
    "lantern-quarter" + ("-mobile" if mobile else ""),
    [
        town,
        lamps,
        tiles,
        wood,
        stone,
        road,
        interior,
        paper,
        glass,
        signs,
        waves,
        carved,
        *fixtures.values(),
    ],
)
