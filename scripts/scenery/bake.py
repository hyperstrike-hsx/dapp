"""Blender 4.5 / bpy. Metres, Z up. Each named part becomes one instance batch."""
import argparse
import math
import random
import sys
from math import sin, cos, pi, tau
from pathlib import Path

import bpy
from mathutils import Matrix, Vector as V, noise
from mathutils.bvhtree import BVHTree

OUT = Path(__file__).resolve().parents[2] / "apps/web/public/scenery"


def rgb(value):
    return V([((value >> shift & 255) / 255)**2.2 for shift in (16, 8, 0)])


def field(p):
    return noise.noise(V(p), noise_basis='PERLIN_NEW')


def polar(angle, r, h):
    return V((r*cos(angle), r*sin(angle), h))


class Part:
    def __init__(self, name):
        self.name = name
        self.points, self.faces, self.paint = [], [], []

    def grid(self, u, v, sample, loop=True):
        """Cross sections swept along a path. Avoid duplicate seam vertices."""
        stride = u if loop else u+1
        for j in range(v+1):
            for i in range(stride):
                p, c = sample(i/u, j/v)
                n = len(self.points)
                self.points.append(p)
                self.paint.append(c)
                if j and i < u:
                    m = n+1 if i+1 < stride else n-i
                    self.faces.append((n-stride, m-stride, m, n))

    def tube(self, path, color, sides=6):
        axes = []
        prev = V((1, 0, 0))
        for i, (p, r) in enumerate(path):
            d = (path[min(len(path)-1, i+1)][0] - path[max(i-1, 0)][0]).normalized()
            a = d.cross(prev)
            if a.length < .001:
                a = d.orthogonal()
            a.normalize()
            prev = a.cross(d)
            axes.append((p, prev*r, a*r))

        def at(u, v):
            p, a, b = axes[round(v*(len(axes)-1))]
            return p + a*cos(tau*u) + b*sin(tau*u), color
        self.grid(sides, len(path)-1, at)

    def mesh(self, reach, rays=18):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        assert not mesh.validate(), self.name
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        for face in mesh.polygons:
            face.use_smooth = True

        # Cast a cosine-weighted hemisphere at each vertex against the entire
        # sculpture. Bake short-range cavity shading, keeping direct light live.
        tree = BVHTree.FromPolygons(self.points, self.faces)
        colors = mesh.color_attributes.new(name="Patina", type='BYTE_COLOR', domain='POINT')
        mesh.color_attributes.active_color = colors
        samples = [polar(i*2.399963, math.sqrt((i+.5)/rays), math.sqrt(1-(i+.5)/rays))
                   for i in range(rays)]
        for vert, color, pixel in zip(mesh.vertices, self.paint, colors.data):
            origin = vert.co + vert.normal*(reach*.001)
            frame = vert.normal.to_track_quat('Z', 'Y')
            occ = 0
            for sample in samples:
                dist = tree.ray_cast(origin, frame @ sample, reach)[3]
                if dist is not None:
                    occ += 1-dist/reach
            pixel.color = (*[min(1, max(0, c*(1-.88*occ/rays))) for c in color], 1)
        if self.name not in {"Karst", "StranglerFig", "Montipora"}:
            return obj
        # World-unit box projection, independent of the slope of each ledge.
        uv = mesh.uv_layers.new(name="Stone")
        for face in mesh.polygons:
            axis = max(range(3), key=lambda k: abs(face.normal[k]))
            for i in face.loop_indices:
                p = self.points[mesh.loops[i].vertex_index]
                scale = .36 if self.name == "Montipora" else 2.8
                uv.data[i].uv = (p[1 if axis == 0 else 0]/scale, p[1 if axis == 2 else 2]/scale)
        return obj


def karst():
    # Opposing towers and their eroded bridge leave a real, open sea cave.
    rock = Part("Karst")
    for x, y, radius, height, seed in [
        (-6,0,3.8,12,4), (-9,1,2.4,8,2), (-5,1.3,2.2,14,1),
        (6,0,3.45,10,7), (9.1,1.6,2.48,6.8,3), (6.6,-2,1.32,6.4,1),
        (-7.6,-3.3,1.4,3.3,1), (12,1,1.1,2.5,4)]:
        def strata(u, v):
            a = tau*u
            h = height*v-.6
            # Karst fluting, planar fractures, horizontal bedding and tidal erosion.
            r = 1+.115*sin(5*a+seed)+.095*cos(9*a+v*3)+.052*sin(16*a+v*4)
            r += .122*field((6*cos(a), 6*sin(a), h*.63)) + .021*sin(h*5+sin(4*a))
            r -= .22*math.exp(-((h-1.42)/.76)**2)
            r *= (1-.24*v)*(1-.99*max(0,(v-.87)/.13)**3)
            p = polar(a, r*radius, h+v*(.53*cos(3*a+seed)+.16*sin(13*a)))
            p += V((x+sin(seed)*v, y+.6*sin(3*v+seed), 0))
            p += V((.27*field(p*1.35),.24*field(p*2.7),.26*field(p*1.9)))
            color = rgb(0xe9f3f5 if h>2 else 0x5e6664)
            if v>.79+.13*sin(a*5+seed) or (v>.26 and cos(a*7+seed)>.89):
                color = rgb(0x60843b)
            return p, color*(.83+.48*field(p*1.6)+.13*sin(13*a))
        rock.grid(44, 26, strata)

    def bridge(u,v):
        x = (v-.5)*12
        a = tau*u
        r = 1.85+.22*sin(13*v+3*a)+.14*sin(13*a+21*v)+.55*field((3*cos(a),4*sin(a),11*v))
        p = V((x, .3+r*cos(a), 7.15-.086*x*x+.79*r*sin(a)+.21*sin(1.46*x)))
        return p, rgb(0x618b37 if sin(a)>.58 else 0xd3dbda)*(.9+.52*field(p))
    rock.grid(26, 42, bridge)
    outcrop = rock.mesh(2.7)
    outcrop.data.set_sharp_from_angle(angle=math.radians(45))

    reef = Part("Montipora")
    for j in range(8):
        t = 2.4*j
        center = polar(t, .245*(1-j/12), .016+j*.055)
        def cup(u, v):
            a = tau*u
            r = (.43-.022*j)*(.06+.94*sin(pi*v*.935))*(1+.1*sin(6*a+t)+.052*cos(17*a))
            h = (.058*sin(3*a+t)+.02*sin(11*a)+.068)*r*2 - .044*sin(tau*v)
            p = center + polar(a, r, h)
            return p, rgb(0xffdfb1 if .49<v<.58 else 0xf07649)*(.86+.4*field(p*20))
        reef.grid(28, 8, cup)
    reef.mesh(.13)


def fig():
    tree = Part("StranglerFig")
    bark, moss = rgb(0xffedca), rgb(0x99b957)

    def trunk(u, v):
        a = tau*u
        web = (.5+.5*cos(8*a+1.9*sin(v*5)))**4
        r = .69+1.3*(1-v)**6 + web*(.19+1.85*(1-v)**14)
        r += .1*cos(5*a+v*6)+.076*sin(17*a+v*9)
        p = polar(a, r, v*11.8-.44)+V((.47*sin(v*4), .31*sin(v*9), 0))
        return p, (moss if field(p*.85)>.12 else bark)*(.96+.44*field(p*3))
    tree.grid(88, 42, trunk)
    for i in range(12):
        t = i*2.4
        path = []
        for j in range(15):
            f = j/14
            a = t+.43*sin(6*f+t)
            h = f*10.4-.3
            p = polar(a,.74+.1*sin(t+f*10)+2.64*(1-f)**7,h)
            p += V((.47*sin(f*3.5),.31*sin(f*8),0))
            path.append((p, .045+(.108+.23*(1-f)**4)*(.6+.4*cos(t))))
        tree.tube(path, bark*.62, 7)

    # Arching boughs, looping lianas and fine hanging aerial roots.
    leaf = Part("Epiphyte")
    for i in range(8):
        a = i*2.4
        y = 6.7+.62*i
        path = []
        for j in range(9):
            f = j/8
            p = polar(a+.16*sin(5*f), f*5.2, y+1.85*f+2*f**4)
            path.append((p, .48*(1-f)**1.4+.03))
        tree.tube(path,bark*.64,9)
        for j in range(2,7):
            p = path[j][0]
            drop = random.uniform(1, y+1)
            tree.tube([(p+V((.12*sin(k*.7),.12*sin(k*.64),-drop*k/10)),.042-.0037*k)
                       for k in range(11)],moss*.52,4)
        level = 1.65+i*.62
        f = (level+.44)/11.8
        anchor = polar(a, .70, level)+V((.47*sin(f*4),.31*sin(f*9),0))
        for j in range(18):
            angle = a+random.uniform(-1.52,1.52)
            length = random.uniform(.45,1.48)
            def blade(u,v):
                p = anchor+polar(angle,length*v,length*(.55*sin(v*2.7)-.03*v+.49*v*(j%3)))
                p += polar(angle+pi/2,(u-.5)*.28*sin(v*pi),abs(u-.5)*.11*sin(v*pi))
                c = (0xff4821 if j<3 else 0xb5e04a if j%3 else 0x49a957)
                return p, rgb(c)*(.33+.67*v)*(1.55 if u==.5 else .91)
            leaf.grid(2,7,blade,False)
    tree.mesh(1.38)
    leaf.mesh(.4)


def shrine():
    # Openwork gilt transom. Overlapping feather vanes grow out of the sun seal.
    relief = Part("GiltPlumage")
    for d in (-1, 1):
        for row in range(3):
            for i in range(12):
                x = .76+i*.434
                y = -.08-row*.069
                h = .32-.36*row+.115*sin(x*1.52+row)
                def feather(u,v):
                    u *= d
                    w = sin(v*pi)**.66
                    p = V((d*(x+1.24*v), y+.114*sin(tau*u)*w-.06*sin(v*pi),
                           h+.18*w*cos(tau*u)+.18*v**3-.17*sin(v*3.4+row*.68)))
                    return p, rgb([0xfac870,0xc57726,0xffd683][row])*(.62+.38*v)
                relief.grid(6,7,feather)
                relief.tube([(V((d*(x+1.24*f),y-.18*sin(f*pi),
                              h+.18*f**3-.17*sin(f*3.4+row*.68))),.022-.016*f)
                             for f in [n/7 for n in range(8)]],rgb(0xffe6a3),4)
        for k in range(3):
            # A cloud scroll attached to the top rail.
            path = []
            for n in range(33):
                t = n/32
                angle = t*2.7*pi
                radius = .22*(1-t*.84)
                path.append((V((d*(1.9+1.91*k+cos(angle)*radius),-.35,.4+radius*sin(angle))),.041-.014*t))
            relief.tube(path,rgb(0xffc767))
        for h in [-.61,.62]:
            relief.tube([(V((d*x,-.05,h)),.048) for x in [.69,7.53]],rgb(0xf8b34f),8)
    relief.mesh(.22)

    # Recessed lotus moulding and a pierced geometric grille around the light.
    metal = Part("Lotus")
    for side in range(4):
        t = side*pi/2
        for sign in (-1,1):
            for j in range(-2,3):
                x0 = max(-.22,j*.18-.29)
                x1 = min(.22,j*.18+.29)
                line = [(polar(t,.248,1.54+sign*(x-j*.18))+polar(t+pi/2,x,0),.012)
                        for x in (x0,x1)]
                metal.tube(line,rgb(0x824119),5)
        for h,r in [(1.26,.359),(1.83,.387)]:
            metal.tube([(polar(t+pi/4+s*pi/4,r,h),.024) for s in (-1,1)],rgb(0xf5ab46))
    for j in range(12):
        def petal(u, v):
            w = sin(pi*v)
            p = polar(tau*j/12+.245*cos(tau*u)*w,.227+.096*w+.038*w*sin(tau*u),.91+v*.204)
            return p,rgb(0xf1ad48)*(.55+.45*v)
        metal.grid(6,5,petal)
    metal.mesh(.16)


SCULPTS = {
    "atoll": (karst, {"Karst", "Montipora"}),
    "jungle": (fig, {"StranglerFig", "Epiphyte"}),
    "matsuri": (shrine, {"GiltPlumage", "Lotus"}),
}


def bake(name, options):
    create, expected = SCULPTS[name]
    if options.source:
        source = (options.source / (name+".blend")).resolve(strict=True)
        bpy.ops.wm.open_mainfile(filepath=str(source), use_scripts=False)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        random.seed(421)
        noise.seed_set(421)
        create()
    objects = list(bpy.context.scene.objects)
    if {o.name for o in objects} != expected:
        raise ValueError(f"{name} must contain exactly {sorted(expected)}")
    total = 0
    for obj in objects:
        if obj.type != "MESH" or obj.parent or obj.modifiers or obj.matrix_world != Matrix.Identity(4):
            raise ValueError(f"Apply modifiers and transforms on {obj.name} before exporting")
        mesh = obj.data
        if mesh.color_attributes.active_color is None:
            raise ValueError(f"Missing vertex colors on {obj.name}")
        if obj.name in {"Karst", "StranglerFig", "Montipora"} and not mesh.uv_layers:
            raise ValueError(f"Missing UVs on {obj.name}")
        mesh.calc_loop_triangles()
        total += len(mesh.loop_triangles)
    if total > 30000:
        raise ValueError(f"{name} has {total} triangles. Reduce the source mesh.")
    if options.editable:
        options.editable.mkdir(parents=True, exist_ok=True)
        file = options.editable / (name+".blend")
        if file.exists():
            raise FileExistsError(f"Choose an empty workspace to protect edits to {file}")
        bpy.ops.wm.save_as_mainfile(filepath=str(file.resolve()), copy=True, compress=True)

    file = options.output / (name+".glb")
    result = bpy.ops.export_scene.gltf(
        filepath=str(file.resolve()), export_format='GLB', export_yup=True, export_materials='NONE',
        export_vertex_color='ACTIVE', export_animations=False, export_cameras=False,
        export_lights=False, export_attributes=False, export_tangents=False,
    )
    if result != {'FINISHED'}:
        raise RuntimeError(f"Could not export {file}")
    print(name, total, "triangles,", file.stat().st_size, "bytes", flush=True)


if __name__ == "__main__":
    if not bpy.app.background:
        raise RuntimeError("Run as a standalone offline process, outside the Blender editor")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("maps", nargs="*", help=", ".join(SCULPTS))
    parser.add_argument("--output", type=Path, default=OUT)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--editable", type=Path, help="Also write editable Blender files here")
    mode.add_argument("--source", type=Path, help="Export these edited .blend files instead")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else sys.argv[1:])
    if set(args.maps).difference(SCULPTS):
        parser.error("Choose from "+", ".join(SCULPTS))
    args.output.mkdir(exist_ok=True, parents=True)
    for name in args.maps or SCULPTS:
        bake(name, args)
    if not args.maps or "jungle" in args.maps:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from bark import bake as bake_texture
        bake_texture(args.output)
