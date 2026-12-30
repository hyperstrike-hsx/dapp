"""Architectural surrounds for the nine live index displays. Metres, Z up.
The counter and supporting wall share one footing. Keep decoration out of the
display and sign apertures. The geometry is exported in the rack's local frame.
"""

import json
import sys
from math import sin, cos, pi, tau, atan2, hypot
import bpy
from landmarks import parts, box, rod, lathe, ring, front, OUT

dest = OUT / "galleries"
dest.mkdir(exist_ok=True)
# Finish, joinery, painted frame, trim, illuminant, head height
venues = {
    "foundry": ("riveted", "flywheel", 0x773C2A, 0xFF9835, 0xFF8C32, 6.65),
    "courtyard": ("gilt", "horseshoe", 0xFADCB6, 0x218FA2, 0xFFCE70, 7.15),
    "reactor": ("ceramic", "turbine", 0x465577, 0xF29434, 0x65FFFF, 6.7),
    "piazza": ("gilt", "campanile", 0xFAAD82, 0x70B6A8, 0xFFC971, 7.6),
    "rooftop": ("ceramic", "spire", 0x384766, 0xD387ED, 0xFF50B5, 7.35),
    "metro": ("riveted", "clock", 0x246469, 0xFFDF89, 0xFFB345, 5.63),
    "docks": ("salt", "beacon", 0xCC5140, 0xFFF9DF, 0xFFBB4A, 7.45),
    "hangar": ("riveted", "propeller", 0x586579, 0xFDAA30, 0xFFCC79, 7.1),
    "bazaar": ("gilt", "onion", 0x832537, 0xFFE6A1, 0xFF993A, 6.84),
    "outpost": ("salt", "chalet", 0x815E50, 0xEEFBFF, 0xFFCD86, 6.78),
    "yard": ("riveted", "gantry", 0x672C20, 0xFFB942, 0xFF5337, 6.58),
    "vault": ("gilt", "lock", 0x23584E, 0xFFDB8A, 0xFFCE6E, 6.21),
    "canal": ("salt", "steps", 0xAB5941, 0xFBD29E, 0xFFB458, 7.25),
    "ruin": ("gilt", "temple", 0x897D60, 0xB6CA82, 0xFFB247, 6.91),
    "glasshouse": ("salt", "palm", 0x1D6650, 0xE9CA74, 0x94FFC6, 6.24),
    "dam": ("riveted", "sluice", 0x455B67, 0xFFB435, 0x87E9FF, 6.6),
    "cinema": ("gilt", "sunrise", 0x84263A, 0xFFCA65, 0xFFAF52, 6.35),
    "office": ("ceramic", "deco", 0x23475C, 0x75EDDD, 0x7AFFDA, 5.48),
    "atoll": ("salt", "sail", 0x238F9B, 0xFFF4CD, 0x88FFFF, 6.92),
    "hospital": ("ceramic", "cross", 0x39716E, 0xF6FAFF, 0x8BFFED, 5.61),
    "jungle": ("salt", "rice", 0x945337, 0xE6BC62, 0xFFAF48, 6.5),
    "cathedral": ("gilt", "lancet", 0x334183, 0xFFD96D, 0xFFB545, 7.57),
    "matsuri": ("gilt", "pagoda", 0xC03825, 0xFFC25A, 0xFF7C36, 6.33),
    "eclipse": ("ceramic", "orrery", 0x405889, 0xB4E3FF, 0x68DFFF, 5.87),
}
black = (1, 0x394147)
gold = (0, 0xFFFFFF)
stone = (2, 0xFFFFFF)
wood = (3, 0xFFFFFF)


def slab(p, x, h, z, w, t, d):
    box(p, (x, -z, h), (w, d, t))


def beam(p, x, y, u, v, z, w, d):
    box(
        p,
        ((x + u) / 2, -z, (y + v) / 2),
        (hypot(u - x, v - y), d, w),
        tilt=-atan2(v - y, u - x),
    )


def line(p, x, y, u, v, z, r):
    rod(p, (x, -z, y), (u, -z, v), r, 7)


def arc(p, x, y, z, r, thick, start=0, end=pi, n=20):
    for i in range(n):
        a, b = start + (end - start) * i / n, start + (end - start) * (i + 1) / n
        line(
            p, x + cos(a) * r, y + sin(a) * r, x + cos(b) * r, y + sin(b) * r, z, thick
        )


def build(id):
    atlas, mode, paint, accent, light, top = venues[id]
    trim = (1, accent) if atlas != "gilt" else gold
    main = (2, paint)
    lamp = (4, light)
    frame = wood if mode in ("rice", "chalet", "sail", "pagoda", "steps") else main
    # Plinth, independent recessed fronts, inset drawer pulls and bullnose.
    slab(black, 0, 0.06, 0.2, 16.46, 0.12, 2.25)
    slab(frame, 0, 0.56, 0.2, 16.32, 0.88, 2.1)
    slab(trim, 0, 1.03, 0.2, 16.54, 0.06, 2.3)
    slab(black, 0, 1.085, 0.2, 16.6, 0.05, 2.4)
    for i in range(-5, 6):
        x = i * 1.47
        slab(black, x, 0.56, 1.26, 1.43, 0.78, 0.02)
        slab(frame, x, 0.56, 1.29, 1.36, 0.71, 0.04)
        slab(trim, x, 0.56, 1.326, 1.19, 0.027, 0.032)
        for side in (-1, 1):
            slab(trim, x + 0.63 * side, 0.56, 1.322, 0.023, 0.68, 0.024)
            for h in (0.28, 0.84):
                rod(
                    gold,
                    (x + side * 0.56, -1.31, h),
                    (x + side * 0.56, -1.332, h),
                    0.024,
                    6,
                )
    # Backplane finishes behind the original LCD attachment plane, z=-.39.
    slab(black, 0, 3.15, -0.7, 17.2, 4.08, 0.62)
    slab(black, 0, 0.555, -0.9675, 17.2, 1.11, 0.085)
    for side in (-1, 1):
        slab(black, side * 8.416, 0.555, -0.658, 0.368, 1.11, 0.534)
    slab(frame, 0, 4.88, -0.335, 14.4, 0.83, 0.11)
    slab(black, 0, 5.17, -0.2725, 8.48, 1.3, 0.015)
    slab(black, 0, 5.17, -0.18, 8.6, 1.34, 0.17)
    for h in (4.525, 5.815):
        slab(trim, 0, h, -0.073, 8.61, 0.045, 0.044)
    for x in (-4.265, 4.265):
        slab(trim, x, 5.17, -0.073, 0.07, 1.24, 0.044)
    for h in (2.745, 4.455):
        slab(trim, 0, h, -0.295, 14.4, 0.025, 0.19)
    for x in (-4.315, -1.44, 1.44, 4.315):
        slab(frame, x, 3.63, -0.31, 0.1, 1.61, 0.16)
    # Enclosed rooms already have their own skyline and load-bearing walls.
    if id in "foundry reactor metro hangar bazaar vault glasshouse cinema office hospital cathedral eclipse matsuri".split():
        for side in (-1, 1):
            slab(frame, side*7.89, 3.14, -.34, 1.36, 4.06, .12)
            for i in range(6):
                slab(black, side*7.89, 1.42+.103*i, -.268, 1.04, .056, .03)
            slab(lamp, side*7.89, 4.88, -.268, .74, .022, .028)
        return
    for side in (-1, 1):
        # A bank of backlit fins either side of the nameplate.
        for j in range(13):
            x = side * (4.42 + j * 0.21)
            slab(trim, x, 4.89, -0.21, 0.074, 0.77, 0.14)
            if j % 3 == 0:
                slab(lamp, x, 4.89, -0.132, 0.033, 0.58, 0.016)
        for j in range(7):
            x = side * (5.93 + j * 0.18)
            slab(frame, x, 1.92, -0.27, 0.14, 1.58, 0.24)
            slab(trim, x, 1.92, -0.137, 0.052, 1.2, 0.026)
        wing(side, mode, top, frame, trim, lamp, main)

    # The lintel bears the centre ornament independently of the end bays.
    roof = 5.84
    if mode in ("pagoda", "rice", "chalet", "sail"):
        for side in (-1, 1):
            last = (0, 7.36 if mode != "pagoda" else 6.85)
            for i in range(1, 13):
                f = i / 12
                height = 5.91 + (1.45 if mode != "pagoda" else 0.94) * (1 - f) ** (
                    2 if mode in ("pagoda", "rice") else 1
                )
                if mode == "pagoda":
                    height += 0.35 * f**7
                pt = (side * 5.58 * f, height)
                beam(
                    main
                    if mode == "sail" and i % 2
                    else stone
                    if mode in ("chalet", "sail")
                    else black,
                    *last,
                    *pt,
                    -0.02,
                    0.105,
                    1.58,
                )
                beam(trim, *last, *pt, 0.788, 0.094, 0.045)
                beam(frame, *last, *pt, 0.69, 0.19, 0.12)
                last = pt
            for i in range(9):
                f = i / 12
                h = 5.91 + (1.45 if mode != "pagoda" else 0.94) * (1 - f) ** (
                    2 if mode in ("pagoda", "rice") else 1
                )
                if mode == "pagoda":
                    h += 0.35 * f**7
                if i and h > 6:
                    slab(
                        frame,
                        side * 5.58 * f,
                        (h + roof) / 2,
                        -0.12,
                        0.11,
                        h - roof,
                        0.23,
                    )
            beam(frame, side * 4.58, 5.21, side * 5.49, 5.89, -0.21, 0.12, 0.19)
            if mode == "pagoda":
                for i in range(3):
                    x = side * (4.48 + 0.42 * i)
                    rod(gold, (x, -0.55, 5.6), (x, -0.55, 6.17), 0.016)
                    lathe(
                        (4, 0xFF5322),
                        (x, -0.55, 5.38),
                        [(0, 0.06), (0.07, 0.14), (0.32, 0.14), (0.4, 0.055)],
                        n=12,
                        flutes=6,
                    )
        slab(frame, 0, 5.9, -0.15, 10.96, 0.12, 0.24)
    elif mode in (
        "campanile",
        "horseshoe",
        "onion",
        "lancet",
        "palm",
        "steps",
        "sunrise",
        "temple",
    ):
        # Radial fan of gilded tracery. The lower rail meets the sign casing.
        count = {"palm": 13, "onion": 9, "steps": 7, "lancet": 15, "temple": 5}.get(
            mode, 11
        )
        rise = 1.48 if mode != "sunrise" else 0.99
        for j in range(count):
            angle = pi * (j + 0.5) / count
            ex, ey = cos(angle) * 2.1, roof + rise * sin(angle)
            beam(trim, 0, roof, ex, ey, -0.22, 0.056, 0.14)
            if mode == "lancet":
                ring(
                    (4, [0xFF6042, 0x4599FF, 0xB86AFD][j % 3]),
                    (ex, 0.22, ey),
                    0.116,
                    0.025,
                    front,
                    n=12,
                )
            else:
                rod(lamp, (ex, 0.29, ey), (ex, 0.14, ey), 0.047, 8)
        for side in (-1, 1):
            beam(
                trim, side * 4.18, roof, side * 1.22, roof + 0.68, -0.215, 0.053, 0.085
            )
        for r in (0.29, 0.54, 0.73):
            arc(trim, 0, roof, -0.11, r, 0.044)
    elif mode in (
        "flywheel",
        "turbine",
        "propeller",
        "lock",
        "sluice",
        "gantry",
        "spire",
        "beacon",
    ):
        for s in (-1, 1):
            for j in range(5):
                x = s * (0.38 + j * 0.78)
                h = (0.34 if mode in ("deco", "orrery") else 0.84) * (1 - j * 0.19)
                slab(frame, x, roof + h * 0.49, -0.13, 0.75, h, 0.32)
                slab(trim, x, roof + h, -0.13, 0.76, 0.045, 0.36)
                slab(lamp, x, roof + h * 0.63, 0.038, 0.66, 0.035, 0.016)
        if mode in ("flywheel", "gantry", "turbine", "propeller", "sluice"):
            for j in range(12):
                a = tau * j / 12
                beam(
                    trim,
                    0.2 * cos(a),
                    6.12 + 0.2 * sin(a),
                    0.51 * cos(a),
                    6.12 + 0.51 * sin(a),
                    0.11,
                    0.05,
                    0.1,
                )
            ring(gold, (0, -0.11, 6.12), 0.51, 0.06, front)
            rod(lamp, (0, 0, 6.12), (0, -0.12, 6.12), 0.2, 24)


def fit_medallion(start, x, h, radius):
    # Limit the mounted casting to the free bay between the outer LCD and
    # side return. Scale the round face uniformly, preserving mount depth.
    for key, part in parts.items():
        for point in part.points[start.get(key, 0) :]:
            point.x = x + (point.x - x) * radius
            point.z = h + (point.z - h) * radius


def wing(side, mode, top, frame, trim, lamp, main):
    x = side * 7.85
    cap = 5.19
    slab(frame, x, 3.15, -0.15, 1.3, 4.08, 0.48)
    for k in (-1, 1):
        col = x + k * 0.56
        lathe(
            trim,
            (col, -0.17, 1.11),
            [
                (0, 0.13),
                (0.13, 0.13),
                (0.17, 0.09),
                (0.22, 0.11),
                (0.26, 0.085),
                (3.72, 0.075),
                (3.76, 0.11),
                (3.82, 0.095),
                (3.9, 0.14),
                (4.08, 0.14),
            ],
            n=16,
            flutes=8,
        )
    slab(black, x, 3.12, 0.11, 0.91, 3.77, 0.04)
    for h in (1.3, 4.95, 5.18):
        slab(trim, x, h, 0.10, 1.38, 0.074, 0.54)
    # Continuous inlaid pilaster lights, with protective straps.
    for k in (-1, 1):
        slab(lamp, x + k * 0.39, 3.11, 0.145, 0.038, 3.38, 0.03)
    for i in range(9):
        slab(trim, x, 1.53 + 0.387 * i, 0.17, 0.67, 0.034, 0.08)
    if mode in (
        "flywheel",
        "turbine",
        "propeller",
        "clock",
        "lock",
        "sluice",
        "orrery",
    ):
        # Recessed circular machines. Their outer casings carry the drive.
        h = 4.36
        slab(frame, x, (top + cap) / 2, -0.25, 1.23, top - cap, 0.69)
        for j in range(4):
            slab(trim, x, cap + (j + 0.5) * (top - cap) / 4, 0.11, 1.12, 0.035, 0.08)
        start = {key: len(part.points) for key, part in parts.items()}
        for radius, z, p in (
            (0.93, 0.29, black),
            (0.91, 0.34, trim),
            (0.77, 0.37, lamp),
            (0.69, 0.39, frame),
        ):
            ring(p, (x, -z, h), radius, 0.042, front, n=48)
        rod(black, (x, -0.15, h), (x, -0.332, h), 0.91, 40)
        size = {
            "turbine": 19,
            "clock": 12,
            "lock": 8,
            "propeller": 3,
            "flywheel": 6,
            "orrery": 4,
            "sluice": 5,
        }[mode]
        for j in range(size):
            a = tau * j / size
            r = 0.55 if mode == "clock" else 0.13
            b = a + (0.34 if mode in ("turbine", "propeller") else 0)
            beam(
                trim,
                x + r * cos(a),
                h + r * sin(a),
                x + 0.69 * cos(b),
                h + 0.69 * sin(b),
                0.4,
                0.17 if size == 3 else 0.052,
                0.062,
            )
        if mode == "clock":
            for a, r in ((0.96, 0.52), (2.8, 0.33)):
                line(lamp, x, h, x + cos(a) * r, h + sin(a) * r, 0.47, 0.03)
        if mode == "orrery":
            for a in (0.37, 1.83, 4.63):
                ring(gold, (x, -0.48, h), 0.54, 0.022, (cos(a), -0.4, sin(a)))
                rod(
                    lamp,
                    (x + 0.51 * cos(a), -0.5, h + 0.51 * sin(a)),
                    (x + 0.51 * cos(a), -0.61, h + 0.51 * sin(a)),
                    0.09,
                )
        rod(trim, (x, -0.28, h), (x, -0.47, h), 0.18, 20)
        rod(lamp, (x, -0.47, h), (x, -0.49, h), 0.11, 18)
        fit_medallion(start, x, h, 0.73)
        for j in range(3):
            u = x + (j - 1) * 0.19
            rod(trim, (u, -0.23, 1.38), (u, -0.23, 3.73), 0.048)
            for y in (1.58, 2.77, 3.23):
                ring(gold, (u, -0.23, y), 0.052, 0.014, n=10)
    elif mode in ("rice", "pagoda", "chalet", "sail", "steps", "gantry"):
        if mode == "sail":
            rod(wood, (x, -0.26, 1.14), (x, -0.26, top), 0.078, 12, end=0.043)
            for j in range(11):
                y = 5.26 + 0.133 * j
                slab(
                    stone if j % 3 else main,
                    x - side * (0.04 + 0.48 * (1 - j / 11)),
                    y,
                    0.26,
                    0.96 * (1 - j / 11),
                    0.13,
                    0.09,
                )
            ring(gold, (x, -0.26, top), 0.13, 0.025, front)
        elif mode == "steps":
            for i in range(6):
                w = 1.84 - 0.29 * i
                slab(main, x, 5.35 + i * 0.33, -0.18, w, 0.32, 0.67)
                slab(stone, x, 5.51 + i * 0.33, -0.18, w + 0.1, 0.055, 0.78)
        elif mode == "gantry":
            for k in (-1, 1):
                slab(frame, x + k * 0.51, (top + cap) / 2, -0.12, 0.1, top - cap, 0.26)
                beam(trim, x + k * 0.51, cap, x - k * 0.51, top, 0.04, 0.063, 0.07)
            slab(trim, x, top, -0.12, 1.37, 0.13, 0.42)
        else:
            tiers = 2 if mode == "pagoda" else 1
            for t in range(tiers):
                y = cap + t * 0.54
                w = (0.91 if mode == "pagoda" else 1.04) - 0.22 * t
                slab(main, x, y + 0.24, -0.16, w * 1.14, 0.48, 0.56)
                for k in (-1, 1):
                    last = (x, y + (top - y) / (tiers - t))
                    for j in range(1, 7):
                        f = j / 6
                        v = (
                            x + k * w * f,
                            y
                            + 0.1
                            + ((top - cap) / tiers - 0.1)
                            * (1 - f) ** (1 if mode == "chalet" else 2),
                        )
                        beam(black, *last, *v, -0.25, 0.12, 1.24)
                        beam(trim, *last, *v, 0.39, 0.052, 0.045)
                        last = v
                    if mode == "pagoda":
                        line(
                            gold, *last, last[0] + k * 0.18, last[1] + 0.18, 0.39, 0.036
                        )
        for j in range(5):
            beam(
                trim,
                x - 0.34,
                1.52 + j * 0.62,
                x + 0.34,
                2.13 + j * 0.62,
                0.235,
                0.045,
                0.052,
            )
            beam(
                trim,
                x + 0.34,
                1.52 + j * 0.62,
                x - 0.34,
                2.13 + j * 0.62,
                0.235,
                0.045,
                0.052,
            )
    elif mode in ("cross", "sunrise", "deco", "spire", "temple"):
        for j in range(-3, 4):
            height = top - abs(j) * (top - cap) * 0.26
            u = x + j * 0.183
            slab(frame, u, (cap + height) / 2, -0.22, 0.177, height - cap, 0.55)
            slab(trim, u, (height + cap) / 2, 0.07, 0.07, height - cap, 0.046)
            slab(lamp, u, height, 0.07, 0.108, 0.042, 0.065)
        if mode == "cross":
            slab(lamp, x, 4.18, 0.21, 0.23, 1.04, 0.08)
            for k in (-1, 1):
                slab(lamp, x + k * 0.32, 4.18, 0.21, 0.41, 0.23, 0.08)
        elif mode == "sunrise":
            rod(black, (x, -0.12, 3.83), (x, -0.29, 3.83), 0.097, 16)
            for i in range(15):
                a = pi * i / 14
                line(
                    gold, x, 3.83, x + cos(a) * 0.65, 3.83 + sin(a) * 0.65, 0.29, 0.031
                )
            arc(lamp, x, 3.83, 0.29, 0.63, 0.039)
        elif mode == "temple":
            for j in range(6):
                slab(stone, x, 1.68 + j * 0.52, 0.24, 0.34 + 0.14 * (j % 3), 0.31, 0.1)
        else:
            for j in (-1, 0, 1):
                slab(trim, x + j * 0.19, 3.22, 0.24, 0.075, 3.35 - abs(j) * 0.82, 0.08)
    else:
        # Bell arcade, cusped pavilion, lantern, or stained-glass rose.
        for k in (-1, 1):
            rod(
                trim,
                (x + k * 0.51, -0.04, cap),
                (x + k * 0.51, -0.04, top - 0.58),
                0.068,
            )
        if mode in ("horseshoe", "campanile", "lancet", "palm"):
            slab(trim, x, top - 0.65, -0.18, 1.26, 0.083, 0.73)
            for z in (0.04, -0.43):
                arc(trim, x, top - 0.65, z, 0.56, 0.078)
            if mode == "campanile":
                rod(black, (x, -0.04, top - 0.2), (x, -0.04, top - 0.65), 0.058)
                lathe(
                    gold,
                    (x, -0.04, top - 1.42),
                    [
                        (0, 0.43),
                        (0.05, 0.45),
                        (0.16, 0.33),
                        (0.48, 0.25),
                        (0.61, 0.19),
                        (0.69, 0.045),
                        (0.77, 0.04),
                    ],
                    n=28,
                )
            else:
                h = 4.04
                start = {key: len(part.points) for key, part in parts.items()}
                rod(black, (x, -0.15, h), (x, -0.26, h), 0.82, 36)
                ring(trim, (x, -0.26, h), 0.82, 0.055, front)
                for j in range(8):
                    a = tau * j / 8
                    ring(
                        (4, [0xFF7432, 0x379CFF, 0xE7397B, 0xFFD351][j % 4])
                        if mode == "lancet"
                        else lamp,
                        (x + 0.52 * cos(a), -0.28, h + 0.52 * sin(a)),
                        0.198,
                        0.029,
                        front,
                        n=14,
                    )
                ring(gold, (x, -0.28, h), 0.29, 0.041, front)
                fit_medallion(start, x, h, 0.799)
        else:
            slab(trim, x, top - 0.62, 0, 1.31, 0.09, 0.98)
            if mode == "beacon":
                rod(lamp, (x, 0, cap), (x, 0, top - 0.69), 0.35, 20)
                for j in range(6):
                    ring(main, (x, 0, cap + 0.25 * j), 0.385, 0.029)
            lathe(
                main,
                (x, 0, top - 0.6),
                [(0, 0.64), (0.11, 0.68), (0.29, 0.54), (0.48, 0.21), (0.6, 0.022)],
                n=24,
                flutes=8,
            )


def export(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    parts.clear()
    build(name)
    count = 0
    for part in parts.values():
        obj = part.mesh(0.43, rays=16 if part.name == "Body" else 1)
        mesh = obj.data
        uv = mesh.uv_layers.new(name="Veneer")
        assert len(uv.data) == len(part.loops)
        for loop, coord in zip(uv.data, part.loops):
            loop.uv = coord
        for face, smooth in zip(mesh.polygons, part.smooth):
            face.use_smooth = smooth
        mesh.calc_loop_triangles()
        count += len(mesh.loop_triangles)
        assert all(
            abs(v.co.x) < 9 and -0.001 <= v.co.z < 8 and -1.41 < v.co.y < 1.04
            for v in mesh.vertices
        ), name
    assert count < 30000
    result = bpy.ops.export_scene.gltf(
        filepath=str(dest / (name + ".glb")),
        export_format="GLB",
        export_yup=True,
        export_materials="NONE",
        export_vertex_color="ACTIVE",
        export_animations=False,
    )
    assert result == {"FINISHED"}
    print("Exported", name, count, flush=True)


if __name__ == "__main__":
    for name in sys.argv[1:] or venues:
        export(name)
    (OUT.parents[1] / "src/range/galleryFinishes.json").write_text(
        json.dumps({k: v[0] for k, v in venues.items()}, indent=2) + "\n"
    )
