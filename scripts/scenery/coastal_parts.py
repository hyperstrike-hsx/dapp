from bake import OUT, bpy, V, rgb
from math import cos, sin, pi, tau


def export(name, parts):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for p in parts:
        obj = p.mesh(2.6, 8) if name == "lagoon-islets" else p.mesh(0.17, 4)
        if hasattr(p, "placements"):
            obj["placements"] = p.placements
        m = obj.data
        if name.startswith("lantern-quarter"):
            # Preserve squared joinery while letting round tile ends, lanterns
            # and carved lobes share normals. Unmapped parts need no UV splits.
            m.set_sharp_from_angle(angle=1.43)
            if p.name in {"Shoji", "Ranma", "Signs", "Glazing"}:
                continue
        uv = m.uv_layers.new(name="Metres")
        for f in m.polygons:
            axis = max(range(3), key=lambda j: abs(f.normal[j]))
            for i in f.loop_indices:
                q = m.vertices[m.loops[i].vertex_index].co
                uv.data[i].uv = (q[1 if axis == 0 else 0], q[1 if axis == 2 else 2])
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / (name + ".glb")),
        export_format="GLB",
        export_extras=name.startswith("lantern-quarter"),
        export_materials="NONE",
        export_vertex_color="ACTIVE",
        export_animations=False,
        export_cameras=False,
        export_lights=False,
    )


def beam(part, a, b, r, c, sides=8):
    part.tube([(V(a), r), (V(b), r)], rgb(c), sides)


def signed(x, e):
    return abs(x) ** e * (1 if x >= 0 else -1)


def oval(part, c, sz, col, exp=1, tilt=0, steps=16):
    def at(u, v):
        b = pi * (v - 0.5)
        x = sz[0] * signed(cos(b) * cos(tau * u), exp)
        y = sz[1] * signed(cos(b) * sin(tau * u), exp)
        z = sz[2] * signed(sin(b), exp)
        return V(c) + V(
            (x * cos(tilt) + z * sin(tilt), y, z * cos(tilt) - x * sin(tilt))
        ), rgb(col) * (0.78 + 0.22 * v)

    part.grid(steps, 10, at)
