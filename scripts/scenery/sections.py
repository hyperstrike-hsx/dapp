"""Bake the measured cross sections from capture.cjs into per-range mesh packs.
Positions and UVs are stored in 10-micron units. Blender axes are local here.
"""
import json,bpy,bmesh
from pathlib import Path
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[2]
src=json.loads((ROOT/'output/sections.json').read_text())
dest=ROOT/'apps/web/public/scenery/sections'
dest.mkdir(exist_ok=True)
def chunks(a,n):
    return [a[i:i+n] for i in range(0,len(a),n)]

def bake(name,d):
    mesh=bpy.data.meshes.new(name)
    coords=chunks(d['p'],3)
    indexed=bool(d['i'])
    faces=chunks(d['i'] or list(range(len(coords))),3)
    if indexed:
        # Revolve each profile at a finer angular resolution. Preserve the
        # duplicated texture seam and the end angles on partial revolutions.
        stride=next(i for i in range(1,len(coords)) if d['uv'][i*2]!=d['uv'][0])
        columns=len(coords)//stride
        if columns<=33 and len(coords)<1200:
            from math import atan2,cos,sin
            pts=[]; tex=[];faces=[]
            for col in range(2*columns-1):
                for row in range(stride):
                    j=col//2*stride+row
                    x,y,z=coords[j]
                    u,v=d['uv'][2*j:2*j+2]
                    if col%2:
                        a,_,b=coords[j+stride]
                        angle=.5*atan2(a*z-b*x,x*a+z*b)
                        x,z=x*cos(angle)+z*sin(angle),z*cos(angle)-x*sin(angle)
                        u=.5*(u+d['uv'][2*(j+stride)])
                    pts.append((x,y,z));tex.extend((u,v))
                    if col and row:
                        k=len(pts)-1
                        faces.extend([(k-stride-1,k-1,k-stride),(k,k-stride,k-1)])
            coords=pts
            d['uv']=tex
    mesh.from_pydata(coords,[],faces)
    mesh.update()
    uv=mesh.uv_layers.new()
    for loop in mesh.loops:
        j=loop.vertex_index*2
        uv.data[loop.index].uv=d['uv'][j:j+2]
    for group in d['groups']:
        for j in range(group['start']//3,(group['start']+group['count'])//3):
            mesh.polygons[j].material_index=group['materialIndex']
    bm=bmesh.new()
    bm.from_mesh(mesh)
    if not indexed:
        bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.000002)
        # Bevel only hard exposed edges. Arc facets and existing roundovers
        # stay smooth. Cap the radius on shallow reveals and thin flashing.
        span=[max(a)-min(a) for a in zip(*coords)]
        radius=min(.012,min(span)*.056)
        hard=[e for e in bm.edges if e.is_manifold and e.calc_face_angle()>1.32 and e.calc_length()>radius*6]
        if radius>.0003 and hard and len(bm.faces)<1500 and all(e.is_manifold for e in bm.edges):
            bmesh.ops.bevel(bm,geom=hard,offset=radius,segments=2,affect='EDGES',clamp_overlap=True)
        bmesh.ops.triangulate(bm,faces=list(bm.faces))
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    # Store seams, material groups and winding explicitly. Shared positions
    # are expanded for the nonindexed builders only when installed.
    def packed(values):return [round(x*100000) for x in values]
    p=[];t=[];indices=[];groups=[]
    layer=mesh.uv_layers.active.data
    slots={}
    if indexed:
        p=packed(v for pt in mesh.vertices for v in pt.co)
        t=packed(d['uv'])
    for face in sorted(mesh.polygons,key=lambda f:f.material_index):
        if not groups or groups[-1][2]!=face.material_index:
            groups.append([len(indices),0,face.material_index])
        for i in face.loop_indices:
            j=mesh.loops[i].vertex_index
            if indexed: indices.append(j)
            else:
                u=packed(layer[i].uv)
                key=(j,*u)
                if key not in slots:
                    slots[key]=len(slots)
                    p.extend(packed(mesh.vertices[j].co))
                    t.extend(u)
                indices.append(slots[key])
            groups[-1][1]+=1
    # Fit the finished mesh back into its exact mounting envelope. Extra
    # radial samples can otherwise expand a six-sided post by centimetres.
    for j in range(3):
        orig=d['p'][j::3]
        lo,hi=min(p[j::3]),max(p[j::3])
        low,high=round(min(orig)*1e5),round(max(orig)*1e5)
        if hi>lo and (lo!=low or hi!=high):
            p[j::3]=[round(low+(q-lo)*(high-low)/(hi-lo)) for q in p[j::3]]
    bpy.data.meshes.remove(mesh)
    assert len(indices)%3==0 and indices,name
    return [p,t,indices,groups if d['groups'] else [],indexed]

parts={k:bake(k,d) for k,d in src['parts'].items()}
for name,keys in src['maps'].items():
    if keys:
        (dest/(name+'.json')).write_text(json.dumps({k:parts[k] for k in keys},separators=(',',':'))+'\n')
print(len(parts),'sections')
