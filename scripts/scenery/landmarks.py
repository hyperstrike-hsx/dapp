"""Architectural set pieces. Blender units are metres, Z up, fronts face -Y."""

import argparse
import json
import random
from math import cos, sin, pi, tau
from pathlib import Path

import bpy
from mathutils import Vector as V, Matrix

from bake import OUT, Part, polar, rgb

# Quadrants in atelier.webp. A swatch has a UV cell and a linear tint.
GOLD = (0, 0xFFF6DC)
IRON = (1, 0x464D57)
STEEL = (1, 0xD8DFED)
OCHRE = (1, 0xFFAD27)
RED = (1, 0xDC3723)
JADE = (1, 0x379796)
DARK = (1, 0x192132)
STONE = (2, 0xFFFFFF)
MOSS = (2, 0x767E57)
WOOD = (3, 0xFFE6C6)
TEAK = (3, 0x916858)
IVORY = (2, 0xF6E6C6)
LAMP = (4, 0xFFC475)
ICE = (4, 0x9FEEFF)
RUBY = (4, 0xFF2814)
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
ORIGIN = V((0, 0, 0))
front = -Y
parts = {}
scenes = {}


def landmark(fn):
    scenes[fn.__name__] = fn
    return fn


def angles(n):
    return [tau * i / n for i in range(n)]


def surface(paint, u, v, point, group="Body", smooth=True):
    cell, shade = paint
    if cell == 4:
        group, cell = "Glow", 2
    if group not in parts:
        part = parts[group] = Part(group)
        part.loops, part.smooth = [], []
    part = parts[group]
    start = len(part.points)
    colour = rgb(shade)
    for j in range(v + 1):
        for i in range(u + 1):
            part.points.append(V(point(i / u, j / v)))
            part.paint.append(colour)
            if i and j:
                k = start + j * (u + 1) + i
                part.faces.append((k - u - 2, k - u - 1, k, k - 1))
                part.smooth.append(smooth)
                for a, b in [(i - 1, j - 1), (i, j - 1), (i, j), (i - 1, j)]:
                    part.loops.append(
                        (
                            0.5 * (cell % 2) + 0.014 + 0.472 * a / u,
                            0.5 * (1 - cell // 2) + 0.014 + 0.472 * b / v,
                        )
                    )


def frame(axis):
    n = V(axis).normalized()
    x = n.cross(Z if abs(n.z) < 0.94 else X).normalized()
    return x, n.cross(x), n


def lathe(p, c, profile, axis=Z, n=24, group="Body", flutes=0):
    x, y, z = frame(axis)

    def sample(u, v):
        h, r = profile[round(v * (len(profile) - 1))]
        a = tau * u
        return (
            V(c)
            + h * z
            + (x * cos(a) + y * sin(a))
            * max(0.0001, r)
            * (1 + 0.055 * cos(flutes * a) if flutes else 1)
        )

    surface(p, n, len(profile) - 1, sample, group)


def rod(p, a, b, r, n=10, group="Body", end=None):
    d = V(b) - V(a)
    h = d.length
    if h < 0.00001:
        return
    s = r if end is None else end
    # Return the caps separately to keep the rolled lip sharp.
    lathe(p, a, [(0, r), (h, s)], d, n, group)
    for c, radius, axis in [(a, r, -d), (b, s, d)]:
        if radius > 0.032:
            lathe(p, c, [(0, radius), (0, 0)], axis, n, group)


def box(p, c, size, a=0, group="Body", tilt=0):
    m = Matrix.Rotation(a, 3, "Z") @ Matrix.Rotation(tilt, 3, "Y")
    axes = [m @ axis * (d / 2) for axis, d in zip([X, Y, Z], size)]
    for i in range(3):
        for sign in (-1, 1):
            face = V(c) + axes[i] * sign
            b, d = axes[(i + 1) % 3] * sign, axes[(i + 2) % 3]
            surface(
                p,
                1,
                1,
                lambda u, v: face + (2 * u - 1) * b + (2 * v - 1) * d,
                group,
                False,
            )


def ring(p, c, r, width, axis=Z, group="Body", n=32, sides=6):
    lathe(
        p,
        c,
        [(width * sin(a), r + width * cos(a)) for a in angles(sides) + [tau]],
        axis,
        n,
        group,
    )


def sweep(p, path, r, sides=7, group="Body"):
    points = [V(t) for t in path]
    basis = []
    prev = frame(points[1] - points[0])[0]
    for i, pt in enumerate(points):
        tangent = (
            points[min(i + 1, len(points) - 1)] - points[max(0, i - 1)]
        ).normalized()
        y = tangent.cross(prev).normalized()
        prev = y.cross(tangent)
        basis.append((pt, prev, y))

    def sample(u, v):
        pt, x, y = basis[round(v * (len(points) - 1))]
        return pt + (x * cos(tau * u) + y * sin(tau * u)) * (r(v) if callable(r) else r)

    surface(p, sides, len(path) - 1, sample, group)


def chain(a, b, r):
    a, b = V(a), V(b)
    x, y, z = frame(b - a)
    count = max(1, round((b - a).length / (3 * r)))
    for i in range(count):
        c = a.lerp(b, (i + 0.5) / count)
        w = x if i % 2 else y
        sweep(
            IRON,
            [
                c + w * (r * cos(t)) + z * (r * 2.15 * sin(t))
                for t in angles(10) + [tau]
            ],
            0.29 * r,
            5,
        )


def bolts(c, r, axis=front, count=12, size=0.034, p=STEEL):
    x, y, z = frame(axis)
    for a in angles(count):
        at = V(c) + r * (x * cos(a) + y * sin(a))
        rod(p, at, at + z * size, size, 6)


def plate(p, c, r, d, axis=front):
    c = V(c)
    rod(p, c - axis * d / 2, c + axis * d / 2, r, 32)
    ring(STEEL, c + axis * d / 2, r * 0.91, r * 0.043, axis)
    bolts(c + axis * d / 2, r * 0.74, axis, 10, r * 0.065)


@landmark
def foundry():
    # Twin-sheave snatch block, reeved steel cable and tapered forged hook.
    box(IRON, (0, 0, 1.08), (1.54, 0.52, 0.24))
    for side in (-1, 1):
        for x in (-0.56, 0.56):
            rod(STEEL, (x, side * 0.18, 0.99), (x, side * 0.18, 0), 0.038)
        plate(IRON, Y * side * 0.17, 0.58, 0.25, Y * side)
        plate(OCHRE, Y * side * 0.31, 0.49, 0.08, Y * side)
        for i in range(-1, 2):
            box(DARK, (i * 0.22, side * 0.36, 0), (0.103, 0.018, 0.56), tilt=-0.46)
        plate(STEEL, Y * side * 0.38, 0.156, 0.085, Y * side)
    lathe(
        IRON,
        ORIGIN,
        [(-0.86, 0.13), (-0.83, 0.21), (-0.72, 0.21), (-0.68, 0.17), (-0.49, 0.18)],
    )
    sweep(
        STEEL,
        [
            (0, 0, -0.8),
            (-0.02, 0, -0.93),
            (-0.24, 0, -1.13),
            (-0.31, 0, -1.36),
            (-0.23, 0, -1.53),
            (0, 0, -1.63),
            (0.22, 0, -1.55),
            (0.32, 0, -1.38),
            (0.34, 0, -1.21),
        ],
        lambda t: 0.121 * (1 - t**4) + 0.007,
        14,
    )
    rod(OCHRE, (0, 0, -0.98), (0.32, 0, -1.34), 0.032)
    chain((-0.67, 0, 1.04), (-0.7, 0, -1.02), 0.061)


@landmark
def reactor():
    # High-pressure steam header, lifting shoes and exposed valve gear.
    for i in (-1, 0, 1):
        c = Y * i * 0.79
        rod([JADE, STEEL, IRON][i + 1], c - X * 9.68, c + X * 9.68, 0.34, 24)
        for x in [-8, -4.6, -1.75, 1.75, 4.6, 8]:
            rod(IRON, c + X * (x - 0.12), c + X * (x + 0.12), 0.448, 20)
            bolts(c + X * (x + 0.12), 0.39, X, 8, 0.032)
    for x in (-7.15, -3.3, 3.3, 7.15):
        box(IRON, (x, 0, -0.45), (0.28, 2.85, 0.16))
        for side in (-1, 1):
            rod(STEEL, (x, side * 1.35, -0.5), (x, side * 1.35, 5.6), 0.057)
        rod(JADE, (x, -0.85, 0), (x, -1.45, 0), 0.24)
        plate(STEEL, (x, -1.43, 0), 0.38, 0.13)
        rod(IRON, (x, -1.5, 0), (x, -1.73, 0), 0.08)
        c = V((x, -1.73, 0))
        ring(RED, c, 0.51, 0.054, front)
        for a in angles(6):
            rod(RED, c, c + V((0.5 * cos(a), 0, 0.5 * sin(a))), 0.029)


@landmark
def metro():
    # Backlit station clock. Mark every minute and inset the enamel hands.
    for s in (-1, 1):
        rod(IRON, (s * 0.42, 0, 0.74), (s * 0.42, 0, 3.2), 0.048)
    rod(JADE, (0, -0.21, 0), (0, 0.21, 0), 1.02, 64)
    for s in (-1, 1):
        axis = Y * s
        c = axis * 0.231
        rod(LAMP, c - axis * 0.025, c, 0.913, 64)
        ring(IRON, c, 0.963, 0.072, axis, n=56)
        ring(GOLD, c, 0.895, 0.028, axis, n=56)
        for i, a in enumerate(angles(60)):
            box(
                DARK,
                axis * 0.248
                + V((sin(a), 0, cos(a))) * (0.752 if i % 5 == 0 else 0.805),
                (0.064 if i % 5 == 0 else 0.022, 0.03, 0.19 if i % 5 == 0 else 0.084),
                tilt=a,
            )
        for i, (angle, length) in enumerate([(-1.04, 0.49), (1.12, 0.78), (3.36, 0.8)]):
            a = s * angle
            box(
                RED if i == 2 else DARK,
                axis * (0.282 + 0.03 * i) + V((sin(a), 0, cos(a))) * length * 0.41,
                (0.023 if i == 2 else 0.076, 0.018, length * 1.18),
                tilt=a,
            )
        rod(GOLD, c, c + axis * 0.15, 0.1, 18)


@landmark
def hangar():
    # Cutaway air-cooled radial engine with paired pushrods, fins and twisted blades.
    for x in [-1, 1]:
        rod(IRON, (x, 0.48, 1), (x, 0.48, 10.8), 0.04)
    ring(IRON, (0, 0.48, 0), 1.48, 0.113, front)
    lathe(
        STEEL,
        ORIGIN,
        [(-0.76, 0.66), (-0.6, 0.89), (0.46, 0.93), (0.8, 0.62), (0.97, 0.37)],
        front,
        48,
    )
    bolts((0, -0.82, 0), 0.56, front, 18, 0.054)
    for a in angles(9):
        d = V((sin(a), 0, cos(a)))
        t = d.cross(Y)
        rod(IRON, d * 0.68, d * 1.91, 0.355, 16)
        for j in range(9):
            c = d * (1.09 + j * 0.081)
            rod(STEEL, c, c + d * 0.041, 0.402, 14)
        box(IRON, d * 1.96, (0.79, 0.74, 0.34), tilt=a)
        for s in (-1, 1):
            rod(
                STEEL,
                d * 0.68 + t * s * 0.12 - Y * 0.58,
                d * 1.98 + t * s * 0.28 - Y * 0.38,
                0.037,
            )
            plate(STEEL, d * 1.92 + t * s * 0.21 - Y * 0.39, 0.136, 0.07)
    lathe(
        STEEL,
        (0, -1, 0),
        [(-0.2, 0.34), (0.23, 0.44), (0.5, 0.32), (0.62, 0.16), (0.65, 0)],
        front,
    )
    for a in angles(3):
        d = V((sin(a + 0.3), 0, cos(a + 0.3)))
        t = d.cross(Y)

        def blade(u, v):
            angle = tau * u
            return (
                d * (0.26 + v * 3.59)
                + t * (0.03 + 0.31 * sin(pi * v) ** 0.44) * cos(angle)
                + Y * (-1.09 + 0.082 * sin(angle) + 0.25 * cos(angle) * (0.6 - v))
            )

        surface(DARK, 14, 20, lambda u, v: blade(u, v * 0.92))
        surface(OCHRE, 14, 5, lambda u, v: blade(u, 0.92 + v * 0.08))


def drop(c, r, h, p=GOLD):
    lathe(
        p,
        c,
        [
            (-h, 0.001),
            (-0.74 * h, 0.54 * r),
            (-0.43 * h, r),
            (-0.2 * h, 0.9 * r),
            (0, 0.22 * r),
        ],
        n=12,
    )


@landmark
def bazaar():
    chain((0, 0, 1.05), (0, 0, 3.8), 0.05)
    lathe(
        GOLD,
        ORIGIN,
        [
            (-0.95, 0.05),
            (-0.75, 0.41),
            (-0.55, 0.62),
            (-0.43, 0.68),
            (-0.39, 0.65),
            (0.38, 0.65),
            (0.42, 0.69),
            (0.49, 0.6),
            (0.6, 0.42),
            (0.76, 0.25),
            (0.92, 0.17),
            (1.04, 0.02),
        ],
        n=60,
        flutes=12,
    )
    for i, a in enumerate(angles(12)):
        d = polar(a, 1, 0)
        t = Z.cross(d)
        for side in (-1, 1):
            sweep(
                GOLD,
                [
                    d * 0.685 + t * side * w + Z * h
                    for w, h in [
                        (0, -0.38),
                        (0.126, -0.17),
                        (0.124, 0.08),
                        (0.09, 0.21),
                        (0, 0.36),
                    ]
                ],
                0.026,
            )
        surface(
            [RUBY, LAMP, ICE, LAMP][i % 4],
            4,
            8,
            lambda u, v: d * 0.693
            + t * (u - 0.5) * 0.212 * sin(pi * v) ** 0.57
            + Z * (v - 0.5) * 0.63,
        )
        drop(d * 0.53 - Z * 0.66, 0.068, 0.34)
    for h in [-0.435, 0.436]:
        ring(GOLD, Z * h, 0.67, 0.05)
    drop(-Z * 0.91, 0.15, 0.57)


@landmark
def cinema():
    # Film gate, spoked feed and takeup reels, focus barrel and flared hood.
    box(IRON, ORIGIN, (1.59, 0.77, 1.09))
    box(TEAK, (0, -0.408, 0), (1.43, 0.077, 0.92))
    for x in (-0.81, 0.81):
        rod(IRON, (x, 0.21, 1.3), (x, 0.21, 7), 0.053)
        box(GOLD, (x * 0.85, -0.46, 0), (0.062, 0.04, 0.96))
        c = V((x, -0.21, 1.24))
        rod(IRON, (x * 0.5, 0, 0.4), c, 0.124)
        rod(DARK, c - Y * 0.16, c + Y * 0.16, 0.541, 36)
        for dy in (-0.22, 0.22):
            p = c + Y * dy
            ring(GOLD, p, 0.71, 0.043, front)
            ring(STEEL, p, 0.63, 0.023, front)
            for a in angles(7):
                rod(GOLD, p, p + V((sin(a), 0, cos(a))) * 0.7, 0.061)
            plate(GOLD, p, 0.18, 0.112)
    for i in range(9):
        box(DARK, (-0.31, -0.467, 0.34 - i * 0.079), (0.49, 0.04, 0.04))
    for a in (0, 0.23):
        plate(GOLD, (0.35, -0.461, a), 0.099, 0.072)
    lathe(
        GOLD,
        X * 0.75,
        [
            (-0.1, 0.4),
            (0.31, 0.38),
            (0.38, 0.27),
            (0.78, 0.28),
            (0.97, 0.47),
            (1.01, 0.44),
            (0.96, 0.4),
        ],
        X,
    )
    rod(LAMP, X * 1.52, X * 1.57, 0.304, 32)
    for i in range(6):
        ring(IRON, X * (1.15 + 0.05 * i), 0.28, 0.018, X)


@landmark
def vault():
    rod(GOLD, Z * 1.35, Z * 4.68, 0.112)
    for i in range(5):
        h = 0.36 * i
        r = 1.53 - 0.217 * i
        lathe(
            GOLD,
            ORIGIN,
            [
                (h - 0.38, r * 0.85),
                (h - 0.12, r),
                (h, r),
                (h + 0.04, r - 0.12),
                (h + 0.04, 0),
            ],
            n=40,
        )
        ring(LAMP, Z * (h - 0.15), r - 0.014, 0.052, n=48)
    lathe(
        LAMP, ORIGIN, [(-0.99, 0.1), (-0.92, 0.47), (-0.77, 0.91), (-0.39, 1.27)], n=48
    )
    for a in angles(20):
        d = polar(a, 1, 0)
        sweep(
            GOLD,
            [
                d * r + Z * z
                for r, z in [
                    (0.05, -1),
                    (0.48, -0.95),
                    (0.93, -0.78),
                    (1.31, -0.4),
                    (1.54, -0.06),
                ]
            ],
            0.028,
        )
    drop(-Z * 0.98, 0.18, 0.47)


@landmark
def office():
    # Three nested tilted architectural light rings with individual stays.
    for i in range(3):
        n = V((0.15 * sin(i * 2), 0.21 * cos(i * 2), 1)).normalized()
        c = Z * (0.37 * i)
        x, y, _ = frame(n)
        radius = 1.12 + 0.55 * i
        ring(IRON, c, radius, 0.091, n, n=64)
        ring(ICE, c - n * 0.067, radius, 0.048, n, n=64)
        for a in angles(3):
            p = c + radius * (x * cos(a) + y * sin(a))
            rod(STEEL, p, V((p.x, p.y, 2.88)), 0.011, 6)


@landmark
def hospital():
    # Cantilevered surgical reflector and six surrounding optical pods.
    rod(STEEL, (0, 0, 1.11), (0, 0, 3.46), 0.107)
    rod(IVORY, (0, 0, 3.19), (0, 0, 3.46), 0.36, 24)
    box(IVORY, (0.65, 0, 1.14), (1.58, 0.29, 0.26))
    plate(JADE, (1.32, -0.02, 1.1), 0.23, 0.38)
    sweep(
        STEEL,
        [
            (1.32, 0, 1.12),
            (1.42, 0, 0.87),
            (1.44, 0, 0.31),
            (1.26, 0, 0.06),
            (0.9, 0, 0),
        ],
        0.071,
    )
    n = V((0, -0.61, -0.79)).normalized()
    x, y, _ = frame(n)
    lathe(
        IVORY,
        ORIGIN,
        [
            (-0.35, 0),
            (-0.29, 0.35),
            (-0.19, 0.67),
            (-0.11, 0.94),
            (0.06, 0.98),
            (0.1, 0.91),
            (0.11, 0),
        ],
        n=48,
    )
    ring(JADE, n * 0.057, 0.95, 0.038, n)
    for a in angles(6):
        c = 0.588 * (x * cos(a) + y * sin(a)) + n * 0.119
        rod(DARK, c, c + n * 0.039, 0.271, 20)
        ring(STEEL, c + n * 0.055, 0.259, 0.023, n, n=22)
        for t in angles(7):
            at = c + 0.156 * (x * cos(t) + y * sin(t))
            rod(ICE, at + n * 0.039, at + n * 0.075, 0.061, 10)
    rod(JADE, ORIGIN, n * 0.46, 0.102)
    ring(IVORY, n * 0.38, 0.163, 0.034, n)


@landmark
def eclipse():
    # Stabilised survey optics slung under the observatory ribs.
    rod(IRON, Z * 1.02, Z * 3.47, 0.16, 18)
    for i in range(8):
        ring(STEEL, Z * (1.36 + i * 0.189), 0.174, 0.042)
    box(STEEL, (0, 0, 1.16), (2.42, 0.65, 0.38))
    for side in (-1, 1):
        x = side * 1.11
        box(OCHRE, (x, 0, 0.6), (0.29, 0.64, 1.35))
        plate(IRON, (x, 0, 0), 0.48, 0.57, X * side)
        ring(ICE, (side * 1.405, 0, 0), 0.3, 0.031, X)
    lathe(
        STEEL,
        ORIGIN,
        [
            (-0.95, 0.11),
            (-0.84, 0.49),
            (-0.62, 0.8),
            (-0.27, 0.96),
            (0.42, 0.93),
            (0.68, 0.75),
            (0.77, 0.53),
        ],
        front,
        n=40,
    )
    rod(DARK, ORIGIN, -Y * 0.807, 0.64, 36)
    for i in range(3):
        ring(ICE, -Y * 0.818, 0.25 + i * 0.15, 0.018, front)
    for i in range(12):
        a = tau * i / 12
        box(IRON, (0.938 * sin(a), 0.04, 0.938 * cos(a)), (0.21, 1.04, 0.073), tilt=a)


@landmark
def cathedral():
    chain(Z * 2.7, Z * 13.8, 0.119)
    lathe(
        GOLD,
        ORIGIN,
        [
            (-1.85, 0.02),
            (-1.38, 0.26),
            (-1.21, 0.17),
            (-0.96, 0.5),
            (-0.75, 0.54),
            (-0.59, 0.27),
            (0.53, 0.17),
            (0.76, 0.45),
            (0.95, 0.36),
            (1.16, 0.19),
            (2.24, 0.095),
            (2.43, 0.29),
            (2.88, 0.056),
        ],
        n=48,
        flutes=12,
    )
    for tier, (r, h, count) in enumerate([(2.3, -0.48, 18), (1.39, 0.83, 12)]):
        ring(GOLD, Z * h, 0.71 * r, 0.086, n=48)
        ring(GOLD, Z * (h - 0.16), 0.71 * r, 0.052, n=48)
        for a in angles(count):
            d = polar(a, 1, 0)
            sweep(
                GOLD,
                [
                    d * r * k + Z * (h + v)
                    for k, v in [
                        (0.07, 0.1),
                        (0.32, 0.33),
                        (0.52, 0.3),
                        (0.71, 0),
                        (0.81, -0.15),
                        (0.93, -0.18),
                        (1, -0.05),
                        (1, 0.19),
                    ]
                ],
                0.05,
            )
            drop(d * 0.71 * r + Z * (h - 0.14), 0.12, 0.64)
            if tier == 0 and round(a * count / tau) % 3 == 0:
                rod(GOLD, d * 0.71 * r + Z * h, Z * 2.53, 0.031)
            c = d * r + Z * (h + 0.19)
            lathe(
                GOLD, c, [(0, 0.066), (0.11, 0.2), (0.155, 0.19), (0.17, 0.082)], n=12
            )
            rod(IVORY, c + Z * 0.16, c + Z * 0.52, 0.063)
            lathe(
                LAMP,
                c,
                [(0.52, 0), (0.55, 0.05), (0.61, 0.073), (0.69, 0.038), (0.78, 0)],
                n=9,
            )


def leaf(c, d, size, p, fall):
    right = Z.cross(d).normalized()
    surface(
        p,
        4,
        7,
        lambda u, v: c
        + size
        * (
            d * v
            + Z
            * (0.39 * sin(pi * v) - fall * v * v - 0.074 * abs(2 * u - 1) * sin(pi * v))
            + right * (2 * u - 1) * 0.178 * sin(pi * v) ** 0.68
        ),
    )


@landmark
def glasshouse():
    for a in angles(3):
        rod(IRON, polar(a, 0.62, 0.22), Z * 2.01, 0.022)
    rod(IRON, Z * 2, Z * 7.26, 0.034)
    lathe(
        TEAK,
        ORIGIN,
        [(-0.64, 0), (-0.55, 0.37), (-0.35, 0.59), (0.19, 0.71), (0.26, 0.65)],
        n=36,
    )
    for h, r in [(-0.45, 0.49), (-0.14, 0.65), (0.17, 0.72)]:
        ring(GOLD, Z * h, r, 0.045)
    for i, a in enumerate(angles(26)):
        leaf(
            Z * 0.22,
            polar(a, 1, 0),
            1.16 + random.random() * 0.61,
            (2, random.choice([0x3E7936, 0x538832, 0x19542B])),
            random.random() * 0.93,
        )
        if i % 3:
            continue
        tip = polar(a, 0.84, 0.59 + random.random() * 0.53)
        sweep((2, 0x356220), [Z * 0.1, tip * 0.55 + Z * 0.21, tip], 0.019)
        for b in angles(6):
            leaf(
                tip,
                polar(b, 0.9, 0.2),
                0.37,
                (2, 0xFC4892 if i % 2 else 0xFFF7DC),
                0.23,
            )
        drop(tip + Z * 0.1, 0.098, 0.144, LAMP)
    for i, a in enumerate(angles(7)):
        vine = [
            polar(a, 0.81 + 0.13 * sin(t * 0.71 + i), 0.19 - 0.187 * t)
            for t in range(10 + i % 4)
        ]
        sweep((2, 0x39571B), vine, 0.015)
        for j, c in enumerate(vine):
            leaf(c, polar(a + (-1) ** j, 1, 0), 0.37, (2, 0x77AE3E), 0.42)


def arcade(radius, h, base, count, stone, trim):
    # Recessed arch voussoirs wrapping a drum.
    half = pi * radius / count * 0.77
    for a in angles(count):
        d = polar(a, 1, 0)
        t = Z.cross(d)
        foot = d * radius + Z * base
        for sign in (-1, 1):
            c = foot + sign * t * half
            rod(stone, c, c + Z * h, 0.13 * half, 10)
            for k in [0, h - 0.23 * half]:
                rod(trim, c + Z * k, c + Z * (k + 0.23 * half), 0.225 * half, 10)
        sweep(
            trim,
            [
                foot + Z * h + half * (cos(i * pi / 12) * t + sin(i * pi / 12) * Z)
                for i in range(13)
            ],
            half * 0.127,
            6,
        )


@landmark
def courtyard():
    # Desert windcatcher, recessed intake bays and projecting timber tie beams.
    plaster = (2, 0xFFDBAC)
    box(plaster, Z * 5, (4.9, 4.9, 18))
    for k in range(4):
        a = k * pi / 2
        d = polar(a, 1, 0)
        t = Z.cross(d)
        box(DARK, d * 2.08 + Z * 17.23, (0.3, 4.43, 6.51), a)
        for j in range(-3, 4):
            c = d * 2.48 + t * j * 0.74
            box(plaster, c + Z * 17.25, (0.63, 0.18, 6.65), a)
            for h in [14.44, 20.05]:
                box(WOOD, c + d * 0.18 + Z * h, (1.41, 0.148, 0.22), a)
        for i in range(10):
            c = d * 2.51 + t * (i - 4.5) * 0.49
            box(JADE, c + Z * 13.32, (0.32, 0.39, 0.39), a, tilt=0)
            box(plaster, c + Z * 21.35, (0.39, 0.31, 0.81), a)
    for h, s, p in [
        (12.86, 5.33, plaster),
        (13.8, 5.84, WOOD),
        (14, 5.52, plaster),
        (20.53, 5.44, plaster),
        (20.83, 5.96, TEAK),
        (21.02, 6.13, plaster),
    ]:
        box(p, Z * h, (s, s, 0.23))


@landmark
def piazza():
    # Ribbed copper cupola with a lantern above a double Tuscan drum.
    lathe(
        STONE,
        ORIGIN,
        [
            (-4, 6.1),
            (12, 6.1),
            (12.48, 6.7),
            (12.72, 6.7),
            (13, 5.9),
            (18, 5.9),
            (18.4, 6.69),
            (18.9, 6.69),
        ],
        n=48,
        group="Drum",
    )
    rod((2, 0x3C3939), Z * 12.7, Z * 17.88, 5.974, 48)
    arcade(6.11, 3.54, 12.95, 12, STONE, IVORY)
    for z in [12.4, 13.1, 17.92, 18.64]:
        ring(IVORY, Z * z, 6.5, 0.185, n=48)
    dome = [(19 + 7.82 * sin(i * 0.112), 6.49 * cos(i * 0.112)) for i in range(13)]
    lathe((1, 0xB6F8EE), ORIGIN, dome, n=60, group="Copper")
    for a in angles(12):
        sweep(IVORY, [polar(a, r, h) for h, r in dome], 0.149)
        rod(STONE, polar(a, 6.44, 12.68), polar(a, 6.44, 18.44), 0.246, 10)
    lathe(
        STONE,
        ORIGIN,
        [
            (26.58, 1.56),
            (26.87, 1.81),
            (27.13, 1.11),
            (29.41, 1.11),
            (29.67, 1.61),
            (30.08, 1.34),
            (30.8, 0.66),
            (31.1, 0.11),
        ],
    )
    arcade(1.34, 1.8, 27.2, 8, STONE, STONE)
    rod(GOLD, Z * 30.9, Z * 33.25, 0.075)
    rod(GOLD, Z * 32 - X * 0.66, Z * 32 + X * 0.66, 0.075)


def tower(heights, widths, paints):
    for i, (lo, hi) in enumerate(zip(heights, heights[1:])):
        p = paints[i % len(paints)]

        def foot(j, k):
            return polar(pi / 4 + pi * j / 2, widths[k], heights[k])

        for j in range(4):
            a, b, c, d = foot(j, i), foot(j + 1, i), foot(j, i + 1), foot(j + 1, i + 1)
            rod(p, a, c, 0.17, 8)
            rod(p, c, d, 0.124, 8)
            rod(p, a, d, 0.078, 6)
            rod(p, b, c, 0.078, 6)


@landmark
def rooftop():
    tower(
        [-6, 2, 9, 15, 20, 24, 28, 32],
        [3.3, 3, 2.4, 1.73, 1.47, 1.18, 0.88, 0.48],
        [RED, STEEL],
    )
    for h in [15, 24, 32]:
        box(IRON, Z * h, (3.61, 3.61, 0.3))
        for a in angles(4):
            d = polar(a, 1, 0)
            box(ICE if h == 15 else RUBY, d * 1.82 + Z * h, (0.06, 3.63, 0.11), a)
            if h != 32:
                rod(IRON, d + Z * h, d * 2.21 + Z * (h + 1.6), 0.089)
                box(STEEL, d * 2.21 + Z * (h + 1.6), (0.27, 0.65, 2.89), a)
    rod(RED, Z * 31, Z * 40, 0.23, end=0.071)
    for h in [34, 37, 40]:
        rod(RUBY, Z * h, Z * (h + 0.35), 0.194)


@landmark
def docks():
    lathe(
        STONE,
        ORIGIN,
        [
            (-5, 5.31),
            (3, 5.14),
            (4, 4.81),
            (26, 3.05),
            (27, 3.77),
            (27.4, 4.34),
            (28, 4.34),
        ],
        n=48,
    )
    for h in [6, 14, 22]:
        r = 4.83 - (h - 4) * 0.08
        rod(RED, Z * h, Z * (h + 4), r, 48, end=r - 0.32)
    for i in range(5):
        h = 4.55 + i * 4.3
        r = 4.86 - (h - 4) * 0.08
        for a in angles(4):
            box(DARK, polar(a, r, h), (0.33, 0.69, 1.42), a)
            box(STONE, polar(a, r + 0.13, h - 0.76), (0.48, 0.97, 0.169), a)
    rod(IRON, Z * 28, Z * 29.21, 2.48, 32)
    rod(LAMP, Z * 29.21, Z * 32.29, 1.94, 40)
    for a in angles(16):
        rod(IRON, polar(a, 2.11, 29.13), polar(a, 2.11, 32.31), 0.092)
        rod(IRON, polar(a, 4.14, 27.95), polar(a, 4.14, 29.22), 0.056)
    for h in [28.58, 29.22]:
        ring(IRON, Z * h, 4.14, 0.073)
    lathe(
        RED,
        ORIGIN,
        [(32.23, 2.54), (32.5, 2.64), (33.7, 1.68), (34.31, 0.53), (36, 0.06)],
    )


@landmark
def outpost():
    tower([-3, 2, 7, 12], [4.3, 3.6, 2.83, 1.88], [IRON])
    plate(OCHRE, Z * 12.64, 1.6, 1.47)
    axis = V((0.28, -0.73, 0.63)).normalized()
    x, y, _ = frame(axis)
    hub = Z * 13.9
    rod(IRON, Z * 11.4, hub, 0.73)

    def dish(u, v):
        return (
            hub
            + axis * (v * v * 2.8)
            + (x * cos(tau * u) + y * sin(tau * u)) * (0.36 + v * 6.41)
        )

    surface((1, 0xF6FDFF), 72, 10, dish)
    ring(STEEL, hub + axis * 2.8, 6.77, 0.141, axis, n=60)
    for j in range(24):
        sweep(IRON, [dish(j / 24, i / 8) - axis * 0.09 for i in range(9)], 0.083)
        if j % 6 == 0:
            rod(RED, dish(j / 24, 0.78), hub + axis * 6.77, 0.091)
    rod(IRON, hub + axis * 6.37, hub + axis * 7.7, 0.58, 16, end=0.32)
    rod(RUBY, hub + axis * 7.7, hub + axis * 8.01, 0.22)


@landmark
def yard():
    # Floodlit grain elevator with fluted silos, roof gallery and caged access.
    for i, x in enumerate([-5, 0, 5]):
        c = X * x
        lathe(
            STEEL,
            c,
            [(-6, 2.43), (16, 2.43), (16.21, 2.59), (17.96, 0.79), (18.1, 0.71)],
            n=64,
            flutes=32,
        )
        for k in range(7):
            ring(IRON, c + Z * (4 + k * 2), 2.52, 0.087)
        box(IRON, c - Y * 2.58 + Z * 14, (2.3, 0.28, 0.84))
        box(LAMP, c - Y * 2.75 + Z * 14, (2.11, 0.07, 0.29))
        rod(IRON, c + Z * 17.95, c + Z * 19.59, 0.48)
    box(IRON, Z * 19.58, (15.8, 1.81, 0.46))
    for i in range(21):
        for y in [-0.82, 0.82]:
            rod(RED, ((i - 10) * 0.77, y, 19.7), ((i - 10) * 0.77, y, 21.04), 0.054)
    for y in [-0.82, 0.82]:
        rod(RED, (-7.8, y, 21), (7.8, y, 21), 0.074)
    for x in [-0.43, 0.43]:
        rod(STEEL, (x, -2.86, 0), (x, -2.86, 16), 0.055)
    for i in range(37):
        rod(STEEL, (-0.43, -2.86, i * 0.432), (0.43, -2.86, i * 0.432), 0.042)


def pylon():
    tower([-4, 6, 14, 22, 28, 33, 38], [7.6, 6, 4.4, 2.7, 2.62, 1.71, 0.48], [STEEL])
    for h, r in [(22, 14), (28, 11), (33, 8)]:
        for side in (-1, 1):
            c = X * r * side + Z * h
            for y in [-1, 1]:
                rod(STEEL, (0, y, h), c + Y * y, 0.21)
                rod(STEEL, (0, y, h + 4), c + Y * y, 0.17)
                for i in range(8):
                    rod(
                        STEEL,
                        (side * r * i / 8, y, h),
                        (side * r * (i + 0.5) / 8, y, h + 4 * (1 - (i + 0.5) / 8)),
                        0.12,
                    )
            rod(IRON, c + Y, c - Y, 0.14)
            rod(JADE, c, c - 3 * Z, 0.13)
            for i in range(10):
                rod(JADE, c - Z * 0.28 * i, c - Z * (0.28 * i + 0.13), 0.36, 10)


@landmark
def dam():
    # Keep both ends of all six conductors attached to their insulators.
    pylon()
    part = parts["Body"]
    length = 68
    for v in part.points:
        v.y += length
    pylon()
    for h, r in [(22, 14), (28, 11), (33, 8)]:
        for side in (-1, 1):
            sweep(
                IRON,
                [
                    V((side * r, length * j / 20, h - 3 - 4 * sin(j * pi / 20)))
                    for j in range(21)
                ],
                0.076,
            )


@landmark
def canal():
    # The origin sits on the main bearing so all four sails turn together.
    lathe(
        TEAK,
        Y * 6,
        [
            (-22, 5),
            (-6, 4),
            (-5, 3.46),
            (-4, 3.18),
            (0, 2.61),
            (0.95, 2.82),
            (2.31, 1.76),
            (2.81, 0.53),
            (2.89, 0),
        ],
        n=16,
    )
    rod(IRON, (0, 4.24, 0), (0, -0.54, 0), 0.48)
    for h in [-5, -4.76, -4.28, -3.93]:
        ring(IVORY, Y * 6 + Z * h, 5.33, 0.102)
    for a in angles(20):
        c = Y * 6 + polar(a, 5.33, -5)
        rod(IVORY, c, c + Z * 1.1, 0.078)
        rod(TEAK, c, c - Z * 2.53 - polar(a, 1.32, 0), 0.143)
    rod(TEAK, (0, 6, -5.22), (0, 6, -5), 5.41, 32)
    for a in angles(4):
        d = V((sin(a), 0, cos(a)))
        t = d.cross(Y)
        rod(TEAK, ORIGIN, d * 10, 0.17, 8, "Wheel", 0.11)
        for i in range(4):
            rod(
                IVORY,
                d * 1.67 + t * (i * 0.53),
                d * 9.8 + t * (i * 0.53),
                0.063,
                6,
                "Wheel",
            )
        for i in range(17):
            c = d * (1.71 + i * 0.5)
            rod(WOOD, c - t * 0.36, c + t * 1.74, 0.06, 6, "Wheel")
        surface(
            IVORY,
            2,
            9,
            lambda u, v: d * (3.46 + v * 6.26)
            + t * (0.52 + 1.05 * u)
            - Y * (0.09 + 0.16 * sin(pi * u)),
            "Wheel",
        )


@landmark
def ruin():
    # Tiered sandstone sanctuary. Ribs and offset courses break up the skyline.
    for j in range(8):
        r = 4.46 - j * 0.48
        y = j * 2.37
        p = random.choice([MOSS, (2, 0x948560), (2, 0xB7A57F)])
        for k, w in enumerate([1, 1.07, 1.02]):
            box(p, (0, 0, y + 0.25 + k * 0.41), (r * 2 * w, r * 2 * w, 0.46), 0.018 * j)
        box(p, Z * (y + 1.74), (r * 1.78, r * 1.78, 1.35))
        for a in angles(4):
            d = polar(a, 1, 0)
            t = Z.cross(d)
            for s in (-0.68, 0, 0.68):
                c = d * r * 0.91 + t * r * s + Z * (y + 1.72)
                box((2, 0x3E4330), c, (0.13, 0.37 * r, 1.16), a)
                for side in (-1, 1):
                    box(p, c + t * r * 0.19 * side, (0.36, 0.096 * r, 1.43), a)
                rod(MOSS, c + Z * 0.56, c + Z * 1.59, 0.204, 7, end=0.045)
        for i in range(10):
            a = random.choice(angles(4))
            leaf(
                polar(a, r + 0.039, y + 0.67),
                polar(a + random.uniform(-1, 1), 1, 0),
                random.uniform(0.32, 0.88),
                (2, 0x548139),
                0.66,
            )
    lathe(
        MOSS,
        Z * 18.77,
        [(0, 0.8), (0.61, 1), (1.2, 0.56), (1.41, 0.7), (2.34, 0)],
        n=32,
        flutes=8,
    )


def hip(h, r, colour, curl):
    # Concave four-sided tiled roof with a swept-up ridge at every hip.
    for a in angles(4):
        d = polar(a, 1, 0)
        t = Z.cross(d)

        def eave(u, v):
            s = 2 * u - 1
            height = h + r * (0.67 * v**1.67 + curl * (1 - v) * abs(s) ** 4)
            return (d + t * s) * r * (1 - 0.83 * v) + Z * height

        surface(colour, 24, 8, eave)
        sweep(GOLD, [eave(0, i / 10) + Z * 0.06 for i in range(11)], 0.086)
        sweep(GOLD, [eave(i / 20, 0) for i in range(21)], 0.091)
        for j in range(1, 20):
            sweep(colour, [eave(j / 20, i / 5) for i in range(6)], 0.056, 5)
        for j in range(8):
            c = eave((j + 0.5) / 8, 0) - d * r * 0.27
            rod(RED, c - Z * 0.44, c + d * r * 0.22, 0.099, 7)
        rod(
            GOLD,
            eave(0, 0),
            eave(0, 0) + d * 0.48 - t * 0.48 + Z * 0.82,
            0.156,
            9,
            end=0.018,
        )
    box(TEAK, Z * (h - 0.17), (1.47 * r, 1.47 * r, 0.39))
    box(colour, Z * (h + 0.62 * r), (0.35 * r, 0.35 * r, 0.12 * r))


@landmark
def matsuri():
    # Twisted shimenawa spans the torii, anchored above the lantern row.
    def cord(t):
        return V((8.96 * t, 0, 0.81 * t * t))

    straw = (2, 0xE3AA55)
    for a in angles(3):
        path = [
            cord(j / 140) + 0.088 * (Y * cos(j * 0.57 + a) + Z * sin(j * 0.57 + a))
            for j in range(-140, 141)
        ]
        sweep(straw, path, 0.083, 7)
    for i in range(-8, 9):
        c = cord(i / 9)
        for j in (-1, 0, 1):
            ring(GOLD, c + j * 0.045 * X, 0.175, 0.026, X, n=12, sides=5)
        if i % 2 == 0:
            drop(c - Z * 0.12, 0.147, 0.74, straw)
            ring(RED, c - Z * 0.31, 0.129, 0.033)
            for a in angles(10):
                rod(
                    straw,
                    c + polar(a, 0.068, -0.47),
                    c + polar(a, 0.154, -0.94),
                    0.019,
                    5,
                )
        else:
            for j in range(4):
                box(
                    IVORY,
                    c + V((0.097 * (-1) ** j, 0, -0.249 - 0.176 * j)),
                    (0.39, 0.023, 0.184),
                    tilt=-0.25,
                )


@landmark
def jungle():
    # Lacquered mountain pavilion with stacked glazed green roof and long finials.
    for i in [-1, 1]:
        for j in [-1, 1]:
            c = V((i * 3, j * 3, 0))
            rod(STONE, c - Z * 2, c + Z * 4.66, 0.56, 12)
            rod(RED, c + Z * 4.5, c + Z * 10, 0.42, 14)
            for h in (4.7, 5.16, 9.44):
                ring(GOLD, c + Z * h, 0.456, 0.087)
            if j < 0:
                for k in (-1, 1):
                    drop(c + X * 0.71 * k + Z * 9.1, 0.38, 1.16, RUBY)
                    rod(
                        GOLD,
                        c + X * 0.71 * k + Z * 7.31,
                        c + X * 0.71 * k + Z * 9.91,
                        0.039,
                    )
    box(RED, Z * 9.74, (8.74, 8.74, 0.44))
    hip(10, 6.17, JADE, 0.201)
    box(TEAK, Z * 12.21, (4.67, 4.67, 3.83))
    hip(13.71, 4.56, JADE, 0.28)
    lathe(
        GOLD,
        Z * 16.58,
        [(0, 0.6), (0.6, 0.81), (1.1, 0.44), (1.41, 0.61), (2.1, 0)],
        n=32,
        flutes=8,
    )


@landmark
def atoll():
    # Moored two-masted schooner. Cambered sails, stays, bulwarks and deckhouse.
    def hull(u, v):
        x = 2 * u - 1
        return V(
            (
                x * 10.83,
                (1 - x * x) ** 0.72 * 2.71 * sin(tau * v),
                1.31 + 1.12 * x**4 + 1.96 * cos(tau * v),
            )
        )

    surface((1, 0x006A83), 36, 24, hull)
    for side in [-1, 1]:
        for f, p in [(0.178, GOLD), (0.216, IVORY), (0.28, RED)]:
            sweep(p, [hull(i / 36, f * side) for i in range(37)], 0.085)
        for i in range(18):
            c = hull((i + 1) / 19, 0.24 * side)
            rod(DARK, c, c + Y * side * 0.051, 0.148)
            ring(GOLD, c + Y * side * 0.061, 0.16, 0.031, Y, n=10, sides=5)
    box(WOOD, (0.73, 0, 3.41), (6.48, 2.4, 1.06))
    box(IVORY, (0.73, 0, 3.98), (6.8, 2.72, 0.23))
    for j in range(8):
        box(DARK, (j * 0.78 - 2, -1.23, 3.46), (0.57, 0.074, 0.51))
    for x, h, w in [(-3.3, 17.1, 6.1), (4.17, 14.18, 5.42)]:
        c = X * x + Z * 4.49
        mast = X * x + Z * h
        rod(WOOD, X * x + Z * 2.95, mast, 0.179, 12, end=0.085)
        rod(WOOD, c, c + X * w, 0.136)
        for d in (-1, 1):
            rod(TEAK, mast, (x + 1, d * 1.88, 2.81), 0.027, 6)
        for i in range(8):

            def sail(u, v):
                f = (v + i) / 8
                return (
                    c
                    + X * (0.12 + w * u * (1 - 0.94 * f))
                    + Z * (0.18 + (h - 4.97) * f)
                    - Y * (0.86 * sin(u * pi) * (1 - f))
                )

            surface(RED if i in (0, 5) else IVORY, 12, 3, sail)
            sweep(TEAK, [sail(j / 12, 0) for j in range(13)], 0.024, 5)
    rod(TEAK, (-8.1, 0, 3.81), (-13.11, 0, 5.53), 0.14)
    rod(TEAK, (-13.11, 0, 5.53), (-3.3, 0, 17.1), 0.041)
    surface(
        IVORY,
        12,
        10,
        lambda u, v: V(
            (
                -4 - 8.33 * (1 - u) * (1 - v),
                -0.47 * sin(pi * u) * (1 - v),
                5.91 + 9.62 * v,
            )
        ),
    )


def crest(name):
    """Upper moulding in turning-head coordinates. Keep the screen/dial clear."""
    carving = name in ("cathedral", "piazza", "vault", "cinema", "courtyard", "bazaar")
    green = name in ("jungle", "ruin", "glasshouse", "matsuri", "atoll", "canal")
    finish = GOLD if carving or green else STEEL
    base = WOOD if green or name in ("cinema", "bazaar") else IRON
    tint = {
        "rooftop": JADE,
        "reactor": JADE,
        "foundry": OCHRE,
        "metro": JADE,
        "eclipse": OCHRE,
        "hospital": RED,
        "office": STEEL,
        "yard": OCHRE,
        "hangar": RED,
        "docks": RED,
        "dam": JADE,
        "outpost": OCHRE,
        "atoll": JADE,
        "matsuri": RED,
        "canal": JADE,
        "jungle": JADE,
        "ruin": MOSS,
        "glasshouse": IVORY,
        "piazza": IVORY,
        "vault": DARK,
        "cinema": RED,
        "cathedral": TEAK,
        "courtyard": JADE,
        "bazaar": JADE,
    }[name]
    box(base, (0, 0, 1.139), (3.48, 0.341, 0.074), group="Crown")
    for s in [-1, 1]:
        # Return the cornice into a pair of fluted jambs with stepped
        # capitals. Keep everything outside the display and pivot envelope.
        x = s * 1.705
        box(base, (x, -.054, .623), (.083, .238, .912), group="Crown")
        for height, span in [(.19,.132),(.24,.114),(.98,.108),(1.028,.137)]:
            box(finish,(x,-.065,height),(span,.298,.028),group="Crown")
        for j in [-1,0,1]:
            u=x+.027*j
            if carving or green:
                rod(tint if not j else finish,(u,-.18,.25),(u,-.18,.97),.013,8,"Crown")
            else:
                box(tint if not j else finish,(u,-.181,.612),(.013,.023,.704),group="Crown")
        for height in [.297,.91]:
            rod(finish,(x,-.18,height),(x,-.207,height),.027,6,"Crown",.019)
            rod(DARK,(x,-.207,height),(x,-.21,height),.012,6,"Crown",0)
        box(finish, (s * 1.697, -0.033, 1.118), (0.118, 0.414, 0.153), group="Crown")
        box(tint, (s * 0.891, -0.182, 1.145), (1.513, 0.029, 0.039), group="Crown")
        for i in range(3):
            box(
                finish,
                (s * (1.59 - 0.055 * i), -0.207, 1.147),
                (0.023, 0.026, 0.067),
                group="Crown",
                tilt=0.27 * s,
            )

    if name in ("matsuri", "jungle", "canal", "atoll"):
        # Bent lamellae, turned up at the end like the ridge of the pavilion.
        lift = 0.201 if name in ("matsuri", "jungle") else 0.094
        for i in range(4):
            path = [
                V((j * 0.066, -0.106, 1.18 + lift * (j / 26) ** 6 + i * 0.029))
                for j in range(-26, 27)
            ]
            sweep(finish if i in (0, 3) else tint, path, 0.017, 5, "Crown")
        for j in range(-5, 6):
            box(base, (j * 0.31, 0, 1.207), (0.072, 0.29, 0.135), group="Crown")
    elif name in ("ruin", "glasshouse", "cathedral", "bazaar"):
        # Openwork paired scrolls.
        for s in [-1, 1]:
            for i in range(4):
                c = V((s * (0.325 + i * 0.358), 0, 1.178))
                for sign in (-1, 1):
                    path = []
                    for j in range(17):
                        a = pi * j / 9
                        k = 0.146 * (1 - 0.042 * j)
                        path.append(
                            c
                            + X * (sign * (0.134 - k * cos(a)))
                            + Z * (0.141 + k * sin(a) - 0.13 * max(0, 1 - j * 0.48))
                        )
                    sweep(finish, path, 0.018, 6, "Crown")
                drop_at = c + Z * 0.094
                lathe(
                    tint,
                    drop_at,
                    [(-0.07, 0), (0, 0.055), (0.049, 0.028), (0.1, 0)],
                    n=8,
                    group="Crown",
                )
    elif name in ("piazza", "cinema", "vault", "courtyard"):
        for j in range(-10, 11):
            a = j * 0.067
            h = 0.061 + 0.27 * (1 - abs(j / 11)) ** 2
            box(
                finish if j % 2 == 0 else tint,
                (j * 0.116, -0.04, 1.16 + h * 0.48),
                (0.087, 0.12, h),
                group="Crown",
                tilt=a,
            )
        for k in range(2):
            box(
                finish,
                (0, -0.106, 1.18 + 0.037 * k),
                (3.13 - 0.39 * k, 0.075, 0.031),
                group="Crown",
            )
    elif name in ("office", "rooftop", "hospital", "eclipse"):
        for side in (-1, 1):
            box(tint, (side * 1.046, 0, 1.236), (1.028, 0.24, 0.14), group="Crown")
            box(IRON, (side * 1.046, -0.139, 1.24), (0.89, 0.053, 0.094), group="Crown")
            for j in range(10):
                box(
                    STEEL,
                    (side * (0.677 + 0.081 * j), -0.166, 1.24),
                    (0.021, 0.021, 0.083),
                    group="Crown",
                    tilt=side * 0.51,
                )
            box(finish, (side * 0.38, 0, 1.191), (0.46, 0.19, 0.037), group="Crown")
    else:
        for side in (-1, 1):
            sweep(
                tint,
                [
                    (side * x, 0, z)
                    for x, z in [
                        (0.2, 1.165),
                        (0.26, 1.26),
                        (0.35, 1.3),
                        (1.22, 1.3),
                        (1.31, 1.26),
                        (1.37, 1.165),
                    ]
                ],
                0.039,
                8,
                "Crown",
            )
            for x in [0.193, 1.37]:
                box(finish, (side * x, 0, 1.19), (0.107, 0.141, 0.064), group="Crown")
            for j in range(5):
                box(
                    tint if j % 2 else DARK,
                    (side * (1.26 - 0.16 * j), -0.176, 1.145),
                    (0.084, 0.05, 0.058),
                    group="Crown",
                    tilt=0.46 * side,
                )

    if green or carving:
        c = V((0, -0.16, 1.225))
        rod(tint, c, c - Y * 0.082, 0.159, 24, "Crown")
        ring(finish, c - Y * 0.084, 0.159, 0.023, front, "Crown", 24)
        for a in angles(8):
            box(
                finish,
                c - Y * 0.096 + V((sin(a), 0, cos(a))) * 0.091,
                (0.034, 0.023, 0.075),
                group="Crown",
                tilt=a,
            )
        rod(finish, c - Y * 0.084, c - Y * 0.123, 0.045, 12, "Crown")


# Raised trade marks are part of the vessel, so they follow the same
# fracture and removal as the wall beneath them. Dimensions in metres.
def maker(name, kind):
    marks = {
        "foundry":"ARC", "reactor":"N2", "hangar":"AIR", "dam":"H2",
        "yard":"RAIL", "outpost":"ICE", "eclipse":"O2",
        "atoll":"REEF", "canal":"PORT", "jungle":"TEA", "hospital":"ER",
        "cinema":"FILM", "office":"CAFE", "rooftop":"NEON", "metro":"LINE",
        "docks":"PIER", "vault":"MINT",
    }
    if kind == "Pottery":
        petals, glaze = {
            "courtyard":(8,JADE), "bazaar":(6,GOLD), "piazza":(9,IVORY),
            "glasshouse":(4,MOSS), "ruin":(7,TEAK), "matsuri":(5,IVORY),
            "cathedral":(12,GOLD),
        }[name]
        for a in angles(3):
            c=polar(a,.264,.363)
            axis=polar(a,1,0)
            rod(DARK,c-axis*.018,c+axis*.014,.068,20)
            for b in angles(petals):
                tip=Z*cos(b)+axis.cross(Z)*sin(b)
                rod(glaze,c+axis*.015+tip*.016,c+axis*.015+tip*.057,.011,6,end=.003)
            rod(GOLD,c+axis*.012,c+axis*.025,.014,10)
        return
    letters = {
        "A":"25755","C":"34443","E":"74647","F":"74644","H":"55755",
        "I":"72227","L":"44447","M":"57755","N":"57775","O":"25552",
        "P":"65644","R":"65655","T":"72222","2":"61647",
    }
    crate=kind=="Case"
    r,h = (.225,.248) if crate else (.183,.407) if kind=="Pressure" else (.202,.245)
    step=.011
    code=marks[name]
    # Enamel escutcheon with a rolled metal rim and slotted screws.
    box(GOLD,(0,-r,h),(.231,.017,.106))
    box(DARK,(0,-r-.009,h),(.222,.006,.097))
    for sign in (-1,1):
        centre=V((sign*.098,-r-.012,h))
        rod(STEEL,centre,centre+front*.004,.007,8)
        box(IRON,centre+front*.005,(.009,.002,.0016))
    for i,letter in enumerate(code):
        for row,digit in enumerate(letters[letter]):
            for x in range(3):
                if int(digit)&(4>>x):
                    box(IVORY,((4*i+x-2*len(code)+1)*step,-r-.013,h+(2-row)*step),(.0108,.003,.0108))
    if kind=="Case":
        # Close the bottom of the case, including a separate inner surface.
        for i in range(4):
            box(TEAK,(0,(i-1.5)*.09,.028),(.546,.089,.023))
    if kind=="Pressure":
        for i in range(11):
            a=(i-5)*.39
            box(IRON,(.046*sin(a),-.15,.804+.046*cos(a)),(.003,.005,.012),tilt=a)


def stock(name):
    """Floor stock beside the local fixture. Group all fittings for one fracture."""
    origin = ORIGIN
    if name in (
        "courtyard",
        "bazaar",
        "piazza",
        "glasshouse",
        "ruin",
        "matsuri",
        "cathedral",
    ):
        colour = {
            "courtyard": 0x38AFA9,
            "bazaar": 0x295ABF,
            "piazza": 0xB45128,
            "glasshouse": 0xC3764B,
            "ruin": 0x867955,
            "matsuri": 0xB33521,
            "cathedral": 0x38467E,
        }[name]
        clay = (2, colour)
        urn = name not in ("glasshouse", "ruin")
        lip = 0.126 if urn else 0.248
        lathe(
            clay,
            origin,
            [
                (0, 0),
                (0, 0.148),
                (0.026, 0.161),
                (0.057, 0.15),
                (0.125, 0.18),
                (0.24, 0.24),
                (0.36, 0.265),
                (0.445, 0.261),
                (0.514, 0.238),
                (0.61, lip),
                (0.67, lip),
                (0.68, lip + 0.022),
                (0.71, lip + 0.022),
                (0.72, lip - 0.021),
                (0.61, lip - 0.023),
                (0.49, 0.2),
                (0.36, 0.234),
                (0.19, 0.168),
                (0.056, 0.118),
                (0.056, 0),
            ],
            n=48,
            flutes=12 if name in ("piazza", "glasshouse") else 0,
        )
        trim = GOLD if name not in ("ruin", "glasshouse") else (2, 0x684528)
        for z, r in [(0.051, 0.156), (0.281, 0.256), (0.44, 0.268), (0.661, lip)]:
            ring(trim, Z * z, r, 0.012)
        for a in angles(16):
            box(
                trim,
                polar(a, 0.266, 0.36),
                (0.013, 0.065, 0.065),
                a + pi / 2,
                tilt=0.785,
            )
        if urn:
            for d in (-1, 1):
                sweep(
                    clay,
                    [
                        X * d * x + Z * z
                        for x, z in [
                            (0.12, 0.64),
                            (0.196, 0.672),
                            (0.26, 0.65),
                            (0.294, 0.58),
                            (0.28, 0.513),
                            (0.229, 0.47),
                        ]
                    ],
                    0.026,
                    10,
                )
        return "Pottery"
    if name in ("atoll", "canal", "jungle", "hospital", "cinema", "office"):
        # Hand blown carboy with fluted foot and a rolled lip.
        neck = 0.082
        lathe(
            (2, 0xFFFFFF),
            origin,
            [
                (0, 0),
                (0, 0.158),
                (0.018, 0.19),
                (0.072, 0.203),
                (0.35, 0.202),
                (0.41, 0.19),
                (0.475, 0.148),
                (0.51, 0.081),
                (0.59, 0.072),
                (0.606, neck),
                (0.654, neck),
                (0.66, 0.062),
                (0.53, 0.06),
                (0.44, 0.146),
                (0.361, 0.183),
                (0.048, 0.179),
                (0.04, 0),
            ],
            n=36,
        )
        ring((2, 0xDDEDED), Z * 0.608, 0.08, 0.008)
        for h in (0.046, 0.063, 0.08):
            ring((2, 0xC2E8DE), Z * h, 0.204, 0.006)
        return "Wine" if name in ("canal", "cinema", "office") else "Water"
    if name in ("foundry", "reactor", "hangar", "dam", "yard", "outpost", "eclipse"):
        lathe(
            IRON,
            origin,
            [
                (0, 0),
                (0, 0.192),
                (0.04, 0.204),
                (0.113, 0.198),
                (0.14, 0.183),
                (0.61, 0.183),
                (0.68, 0.161),
                (0.731, 0.108),
                (0.75, 0.061),
                (0.78, 0.059),
                (0.78, 0),
            ],
            n=36,
        )
        for h in [0.051, 0.139, 0.59, 0.63]:
            ring(OCHRE, Z * h, 0.189, 0.014, n=32)
        rod(STEEL, Z * 0.75, Z * 0.891, 0.039)
        ring(RED, Z * 0.887, 0.094, 0.013, n=20)
        for a in angles(4):
            rod(RED, Z * 0.887, polar(a, 0.092, 0.887), 0.009, 6)
        rod(GOLD, Z * 0.804, Z * 0.804 - Y * 0.11, 0.026)
        plate(IVORY, Z * 0.804 - Y * 0.13, 0.066, 0.035)
        box(IRON, (0, -0.153, 0.821), (0.008, 0.01, 0.048), tilt=-0.47)
        for x in (-1, 1):
            sweep(
                STEEL,
                [
                    (x * 0.142, 0, 0.68),
                    (x * 0.137, 0, 0.895),
                    (x * 0.104, 0, 0.945),
                    (0, 0, 0.945),
                ],
                0.017,
            )
        return "Pressure"
    # Joinery, lid battens, inset lock and two folding handles.
    for i in range(5):
        h = 0.056 + i * 0.096
        for sign in (-1, 1):
            box(WOOD, (0, sign * 0.204, h), (0.623, 0.036, 0.092))
            box(TEAK, (sign * 0.292, 0, h), (0.037, 0.37, 0.092))
            for x in (-0.232, 0.232):
                rod(STEEL, (x, sign * 0.22, h), (x, sign * 0.239, h), 0.013, 7)
        box(WOOD, (0, (i - 2) * 0.087, 0.506), (0.615, 0.085, 0.043))
    for sign in (-1, 1):
        for x in (-0.232, 0.232):
            box(IRON, (x, sign * 0.226, 0.246), (0.044, 0.014, 0.491))
            box(IRON, (x, 0, 0.535), (0.044, 0.466, 0.016))
        sweep(
            IRON,
            [
                (sign * 0.312, y, z)
                for y, z in [
                    (-0.1, 0.33),
                    (-0.1, 0.24),
                    (-0.08, 0.22),
                    (0.08, 0.22),
                    (0.1, 0.24),
                    (0.1, 0.33),
                ]
            ],
            0.014,
        )
    box(GOLD, (0, -0.228, 0.392), (0.104, 0.023, 0.163))
    ring(IRON, (0, -0.25, 0.354), 0.029, 0.008, front, n=12)
    return "Case"


def preview_materials(objects, name):
    """Pack the atlas for artists. GLB exports use the game's shared material."""
    sheets = json.loads((OUT.parents[1] / "src/range/maps/finishes.json").read_text())
    atlas = bpy.data.images.load(str(OUT / "details" / (sheets[name] + ".webp")))
    atlas.pack()
    for obj in objects:
        material = bpy.data.materials.new(obj.name + " preview")
        material.use_nodes = True
        nodes = material.node_tree.nodes
        link = material.node_tree.links.new
        shader = nodes.get("Principled BSDF")
        colour = nodes.new("ShaderNodeVertexColor")
        colour.layer_name = obj.data.color_attributes.active_color.name
        colour.location = (-880, 370)
        if obj.name == "Glow":
            link(colour.outputs["Color"], shader.inputs["Emission Color"])
            shader.inputs["Emission Strength"].default_value = 2.45
            link(colour.outputs["Color"], shader.inputs["Base Color"])
        else:
            texture = nodes.new("ShaderNodeTexImage")
            texture.image = atlas
            texture.location = (-940, 100)
            mix = nodes.new("ShaderNodeMixRGB")
            mix.location = (-525, 325)
            mix.blend_type = "MULTIPLY"
            mix.inputs[0].default_value = 1
            link(colour.outputs[0], mix.inputs[1])
            link(texture.outputs[0], mix.inputs[2])
            link(mix.outputs[0], shader.inputs["Base Color"])
            bump = nodes.new("ShaderNodeBump")
            bump.location = (-525, -125)
            bump.inputs["Distance"].default_value = 0.012
            link(texture.outputs[0], bump.inputs["Height"])
            link(bump.outputs["Normal"], shader.inputs["Normal"])
            coords = nodes.new("ShaderNodeTexCoord")
            coords.location = (-1290, -315)
            split = nodes.new("ShaderNodeSeparateXYZ")
            split.location = (-945, -320)
            metal = nodes.new("ShaderNodeMath")
            metal.location = (-515, -400)
            metal.operation = "GREATER_THAN"
            metal.inputs[1].default_value = 0.5
            link(coords.outputs["UV"], split.inputs[0])
            link(split.outputs["Y"], metal.inputs[0])
            if obj.name in ("Drum", "Copper"):
                copper = obj.name == "Copper"
                tile = "copper" if copper else "ashlar"
                texture.image = bpy.data.images.load(str(OUT / "surfaces" / (tile + ".webp")))
                texture.image.pack()
                texture.extension = "MIRROR"
                mapping = nodes.new("ShaderNodeMapping")
                mapping.inputs["Scale"].default_value = (
                    (24 / .472, 4 / .472, 1) if copper else (16 / .472, 8 / (.028 * 22.9), 1)
                )
                mapping.inputs["Location"].default_value[1] = 1 - mapping.inputs["Scale"].default_value[1]
                link(coords.outputs["UV"], mapping.inputs[0])
                link(mapping.outputs[0], texture.inputs[0])
                shader.inputs["Metallic"].default_value = .64 if copper else 0
            else:
                link(metal.outputs[0], shader.inputs["Metallic"])
        obj.data.materials.append(material)


def export(name, opts):
    if opts.source:
        bpy.ops.wm.open_mainfile(
            filepath=str((opts.source / (name + ".blend")).resolve(strict=True)),
            use_scripts=False,
        )
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        parts.clear()
        random.seed(name)
        scenes[name]()
        crest(name)
        main = parts.pop("Body")
        kind = stock(name)
        maker(name, kind)
        cargo = parts.pop("Body")
        cargo.name = kind
        parts[kind] = cargo
        parts["Body"] = main
        for part in parts.values():
            obj = part.mesh(0.34, rays=12 if part.name != "Glow" else 1)
            mesh = obj.data
            if part.name == "Drum":
                # Wrap ashlar in continuous metre-sized courses, independent of profile rings.
                part.loops = [
                    (u, 0.028 * mesh.vertices[loop.vertex_index].co.z + 0.2)
                    for (u, _), loop in zip(part.loops, mesh.loops)
                ]
            uv = mesh.uv_layers.new(name="Atelier")
            assert len(uv.data) == len(part.loops)
            for item, coord in zip(uv.data, part.loops):
                item.uv = coord
            for face, smooth in zip(mesh.polygons, part.smooth):
                face.use_smooth = smooth

    objects = list(bpy.context.scene.objects)
    names = {obj.name for obj in objects}
    if not {"Body", "Crown"} <= names or names - {
        "Body",
        "Glow",
        "Wheel",
        "Crown",
        "Pottery",
        "Case",
        "Pressure",
        "Wine",
        "Water",
        "Drum",
        "Copper",
    }:
        raise ValueError(f"{name}: keep the original mesh names")
    total = 0
    for obj in objects:
        if (
            obj.type != "MESH"
            or obj.modifiers
            or obj.parent
            or obj.matrix_world != Matrix.Identity(4)
        ):
            raise ValueError(f"Apply modifiers and transforms on {obj.name}")
        mesh = obj.data
        if not mesh.color_attributes.active_color or not mesh.uv_layers:
            raise ValueError(f"{obj.name} needs vertex colour and UV layers")
        mesh.calc_loop_triangles()
        total += len(mesh.loop_triangles)
    if total > 40000:
        raise ValueError(f"{name} has {total} triangles")
    if opts.editable:
        opts.editable.mkdir(parents=True, exist_ok=True)
        path = opts.editable / (name + ".blend")
        if path.exists():
            raise FileExistsError(path)
        preview_materials(objects, name)
        bpy.ops.wm.save_as_mainfile(
            filepath=str(path.resolve()), copy=True, compress=True
        )
    file = opts.output / (name + ".glb")
    result = bpy.ops.export_scene.gltf(
        filepath=str(file.resolve()),
        export_format="GLB",
        export_yup=True,
        export_materials="NONE",
        export_vertex_color="ACTIVE",
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_attributes=False,
    )
    if result != {"FINISHED"}:
        raise RuntimeError(file)
    print("Baked", name, total, file.stat().st_size, flush=True)


if __name__ == "__main__":
    if not bpy.app.background:
        raise RuntimeError("Run as a standalone offline process")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("maps", nargs="*")
    parser.add_argument("--output", type=Path, default=OUT / "details")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--editable", type=Path)
    mode.add_argument("--source", type=Path)
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    for name in args.maps or scenes:
        export(name, args)
