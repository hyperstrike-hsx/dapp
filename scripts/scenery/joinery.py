"""Bake unit architectural solids into the synchronous range builder.
Positions are quantized to 1/10000 of the span. Only shared vertices and
triangle indices are stored. Builders cut to length before projecting UVs.
"""
import json
from pathlib import Path
import bpy
import bmesh
from math import sin, cos, tau

library = {}
def solid(name, section, rings):
    # Section runs counterclockwise in Blender XY. Ring scale controls
    # moulding, shaft entasis and the recessed joints between courses.
    n=len(section)
    mesh=bpy.data.meshes.new(name)
    verts=[(x*sx/2,y*sy/2,z-.5) for z,sx,sy in rings for x,y in section]
    faces=[tuple(reversed(range(n))),tuple(range(len(verts)-n,len(verts)))]
    for j in range(len(rings)-1):
        for i in range(n):
            a=j*n+i
            b=j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    mesh.from_pydata(verts,[],faces)
    assert not mesh.validate()
    bm=bmesh.new()
    bm.from_mesh(mesh)
    assert all(e.is_manifold for e in bm.edges) and bm.calc_volume(signed=True)>0
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    library[name]=[[round(k*10000) for v in mesh.vertices for k in (v.co.x,v.co.z,-v.co.y)],
                   [i for f in mesh.polygons for i in f.vertices]]
    bpy.data.meshes.remove(mesh)

def eased(t):
    return [(-1+t,-1),(1-t,-1),(1,-1+t),(1,1-t),(1-t,1),(-1+t,1),(-1,1-t),(-1,-1+t)]

def shaft(key,section,profile):
    solid(key,section,[(h,r,r) for h,r in profile])

# Braced fabricated steel with double splice plates.
shaft('steel',eased(.09),[(0,1),(.027,1),(.03,.85),(.085,.85),(.092,.75),(.28,.75),(.281,.85),(.295,.85),(.296,.75),(.88,.75),(.89,.93),(.975,.93),(.98,1),(1,1)])
shaft('cedar',eased(.18),[(0,1),(.08,1),(.093,.86),(.128,.86),(.129,.92),(.15,.92),(.151,.86),(.88,.81),(.885,.9),(.898,.9),(.9,.83),(.945,.83),(.974,1),(1,1)])
base=[(0,1),(.048,1),(.055,.91),(.067,.91),(.072,.96),(.085,.96),(.102,.79),(.131,.79),(.134,.73),(.32,.73),(.862,.66),(.864,.78),(.88,.78),(.883,.7),(.91,.7),(.95,.94),(.97,.94),(.972,1),(1,1)]
shaft('pier',eased(.17),base)
shaft('cluster',[(cos(tau*i/32)*r,sin(tau*i/32)*r) for i in range(32) for r in [1 if i%4==0 else .92 if i%2 else .77]],base)
# Return lips and negative reveals. Keep full thickness at the perimeter.
square=[(-1,-1),(1,-1),(1,1),(-1,1)]
for name,levels in [('course',[.18,.79,.92]),('panel',[.085,.46,.88]),('dado',[.12,.16,.82,.86])]:
    rings=[(0,1,1)]
    for h in levels:
        rings.extend([(h-.004,1,1),(h-.002,1,.93),(h+.002,1,.93),(h+.004,1,1)])
    solid(name,square,rings+[(1,1,1)])
shaft('lintel',eased(.13),[(0,1),(.023,1),(.024,.88),(.037,.88),(.038,.95),(.96,.95),(.961,.88),(.976,.88),(.977,1),(1,1)])
out=Path(__file__).resolve().parents[2]/'apps/web/src/range/joinery.json'
out.write_text(json.dumps(library,separators=(',',':'))+'\n')
