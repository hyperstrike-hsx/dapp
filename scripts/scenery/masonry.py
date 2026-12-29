"""Bake masonry with through-openings, stone reveals and bevels. Blender Z up."""
from pathlib import Path
import bpy, bmesh, json
from math import cos,sin,pi

HERE=Path(__file__).parent
out=HERE.parents[1]/'apps/web/src/range/masonry.json'
bpy.ops.wm.read_factory_settings(use_empty=True)

def prism(p,depth):
    verts=[(x,y,z) for y in (-depth/2,depth/2) for x,z in p]
    n=len(p)
    faces=[tuple(range(n)),tuple(reversed(range(n,2*n)))]
    for i in range(n):
        j=(i+1)%n
        faces.append((j,i,i+n,j+n))
    m=bpy.data.meshes.new("cut")
    m.from_pydata(verts,[],faces)
    m.update()
    obj=bpy.data.objects.new("wall",m)
    bpy.context.collection.objects.link(obj)
    return obj

def bake(w,h,d,holes):
    a=w/2
    body=prism([(-a,0),(a,0),(a,h),(-a,h)],d)
    bpy.context.view_layer.objects.active=body
    for o in holes:
        x,r,y=o['x'],o['width']/2,o['spring']
        bottom=o.get('sill',-.3)
        if o.get('round'):
            points=[(x+r*cos(i*pi/48),y+r*sin(i*pi/48)) for i in range(96)]
        else:
            points=[(x-r,bottom),(x+r,bottom)]
            points+=([(x+r,y),(x-r,y)] if o.get('flat') else
                [(x+r*cos(i*pi/32),y+r*sin(i*pi/32)) for i in range(33)])
        cutter=prism(points,d+1)
        mod=body.modifiers.new("Arch","BOOLEAN")
        mod.operation='DIFFERENCE'
        mod.object=cutter
        mod.solver='EXACT'
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(cutter,do_unlink=True)
    mod=body.modifiers.new("Reveal","BEVEL")
    mod.width=min(.032,d*.09)
    mod.segments=2
    mod.limit_method='ANGLE'
    mod.angle_limit=.45
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bm=bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    bm.to_mesh(body.data)
    bm.free()
    mesh=body.data
    data=[[round(k*10000) for v in mesh.vertices for k in (v.co.x,v.co.z,-v.co.y)],
          [i for f in mesh.polygons for i in f.vertices]]
    assert len(data[1])>36
    bpy.data.objects.remove(body,do_unlink=True)
    return data

def key(w,h,d,holes):
    fields=[w,h,d]
    for o in holes:
        fields.extend([o['x'],o['width'],o['spring'],o.get('sill',-1),int(o.get('flat',False))])
    return ','.join(str(round(v*1000)) for v in fields)

solids={key(*wall):bake(*wall) for wall in json.loads((HERE/'openings.json').read_text())}
solids['rose']=bake(23,23,.44,[dict(round=True,x=0,spring=13.1,width=11.54)])
solids['aisle']=bake(5.8,21.2,.46,[dict(round=True,x=0,spring=13.85,width=2.57)]+[
    dict(x=i*1.46,spring=10.4,sill=4.66,width=1.38,flat=True) for i in (-1,0,1)])
out.write_text(json.dumps(solids,separators=(',',':'))+'\n')
