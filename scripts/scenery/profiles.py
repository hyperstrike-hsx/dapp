"""Structural pieces shared by the ranges. Unit stock, Y up after export."""
from pathlib import Path
import math, json, bpy, bmesh
from math import sin,cos,pi

stock={}
def mesh(key,p,faces,bevel=0):
    m=bpy.data.meshes.new(key)
    m.from_pydata(p,[],faces)
    assert not m.validate(),key
    bm=bmesh.new()
    bm.from_mesh(m)
    if bevel:
        bmesh.ops.bevel(bm,geom=list(bm.edges),offset=bevel,segments=2,affect='EDGES')
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    bm.to_mesh(m)
    bm.free()
    stock[key]=[[round(k*100000) for v in m.vertices for k in v.co],[i for f in m.polygons for i in f.vertices]]
    bpy.data.meshes.remove(m)

# Profiles sweep horizontally. Z relief is restricted in metres by the builder.
def moulding(name,profile):
    points=[(y-.5,d/2) for y,d in profile]+[(y-.5,-d/2) for y,d in reversed(profile)]
    n=len(points)
    p=[(x,y,z) for x in [-.5,.5] for y,z in points]
    faces=[tuple(range(n)),tuple(reversed(range(n,2*n)))]
    for i in range(n):
        j=(i+1)%n
        faces.append((j,i,i+n,j+n))
    mesh(name,p,faces)

moulding('cornice',[(0,1),(.1,1),(.13,.74),(.27,.74),(.29,.83),(.4,.83),(.49,.7),(.56,.71),(.68,.81),(.78,.97),(.81,.8),(.84,1),(1,1)])
moulding('gutter',[(0,.8),(.05,1),(.15,1),(.18,.71),(.27,.67),(.31,.58),(.74,.58),(.76,.97),(.88,.97),(.9,.78),(.95,.78),(1,1)])
moulding('soffit',[(0,.8),(.12,1),(.25,1),(.27,.62),(.72,.62),(.74,1),(.96,1),(1,.95)])
moulding('casing',[(0,1),(.07,1),(.09,.65),(.16,.65),(.18,.89),(.59,.89),(.64,.66),(.86,.66),(.91,1),(1,1)])
moulding('lint',[(0,.83),(.065,1),(.22,1),(.24,.91),(.79,.91),(.81,1),(.94,1),(1,.83)])
moulding('flange',[(0,1),(.09,1),(.105,.21),(.13,.13),(.87,.13),(.895,.21),(.91,1),(1,1)])
for name,steps in [('quarry',[.06,.12,.64,.81,.94]),('rainscreen',[.07,.31,.55,.79,.96]),('wainscot',[.09,.135,.32,.71,.88,.92]),('clapboard',[i/12 for i in range(1,12)])]:
    profile=[(0,1)]
    for level in steps:
        profile += [(level-.005,1),(level-.002,.62),(level+.002,.62),(level+.005,1)]
    moulding(name,profile+[(1,1)])

def shell(name,w,h,point):
    p=[point(2*i/w-1,2*j/h-1) for j in range(h+1) for i in range(w+1)]
    faces=[]
    for j in range(h):
        for i in range(w):
            a=j*(w+1)+i
            faces.append((a,a+w+1,a+w+2,a+1))
    mesh(name,p,faces)

def vault(u,v):
    t=math.sqrt(1-abs(u))
    # Lift the outer haunch over the aisle rose, easing into the old rib at the keystone.
    y=13.2+8.05*(1.27*t-.27*t*t)+2.46*(1-v*v)**1.4*abs(u)**3
    return (10.08*u,y,2.9*v)

def hip(x,z):
    d=max(abs(x),abs(z))
    return (x,(1-d)**2*.68+.21*(x*z)**4+.013*cos(d*12*pi)**6,z)

shell("vault",48,16,vault)
shell("hip",32,32,hip)
shell("distantHip",8,8,hip)
# Four roofs share the same ridge section but independent drip and coping edges.
for name,shape in [('cap',[(0,.84),(.2,1),(.72,1),(.86,.8),(1,.8)]),('rake',[(0,1),(.07,1),(.16,.82),(.78,.82),(.9,.99),(1,.99)])]:
    moulding(name,shape)
out=Path(__file__).resolve().parents[2]/'apps/web/src/range/profiles.json'
out.write_text(json.dumps(stock,separators=(',',':'))+'\n')
