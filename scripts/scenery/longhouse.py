"""Vietnamese highland stilt house. Ridge runs along Blender Y."""
from bake import Part,OUT,bpy,V,rgb
from math import sin,cos,pi
from mathutils import Euler
import random

rng=random.Random(67)
timber=Part('Ironwood')
roof=Part('PalmThatch')
bamboo=Part('Lattice')
def bar(p,a,b,r,c):
    p.tube([(V(a),r),(V(b),r)],rgb(c),8)
def plank(p,at,dims,c,angles=(0,0,0)):
    q=Euler(angles).to_matrix()
    i=len(p.points)
    for z in (-1,1):
        for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]:
            p.points.append(V(at)+q@V((x*dims[0]/2,y*dims[1]/2,z*dims[2]/2)))
            p.paint.append(rgb(c)*(.87+z*.13))
    for f in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
        p.faces.append(tuple(i+j for j in f))
brown=0x9c6e47
for side in [-1,1]:
    for y in [-2,0,2]:
        x=side*1.52
        bar(timber,(x,y,-.12),(x,y,3.54),.107,brown)
        for z in [.4,1.22,2.77,3.21]:
            for j in range(3):bar(bamboo,(x,y,z+j*.025),(x,y,z+j*.025+.023),.117,0xbb9763)
        bar(timber,(x,y,2.92),(0,y,4.59),.075,brown)
        bar(timber,(x,y,.11),(x*.42,y,1.01),.064,brown)
        plank(timber,(0,y,1),(3.75,.13,.16),0xc39470)
    for i in range(17):
        plank(timber,(.18,side*1.97,1.23+i*.134),(2.92,.057,.127),rng.choice([0xc19860,0xeab976,0xd3a271]))
    for j in range(5):
        plank(timber,(0,side*2,3.53+j*.208),(2.61-j*.47,.081,.204),0xac784b)
    plank(timber,(side*1.53,0,3.45),(.16,4.81,.18),0x93553b)
    for j in range(17):
        y=-2.4+.3*j
        bar(bamboo,(0,y,4.63),(side*2.15,y,3.04),.048,0xcfa665)
    # Layered bundles with staggered ends, attached to paired rafters.
    for course in range(7):
        x=.17+course*.307
        for j in range(48):
            y=(j-23.5)*.11
            length=rng.uniform(.52,.67)
            plank(roof,(side*x,y,4.81-.755*x-.014*course),(length,.112,.083),
                  rng.choice([0xdaac64,0x92763f,0x927041,0xc69c62]),(0,side*.645,0))
for i in range(24):
    plank(timber,(0,(i-11.5)*.195,1.12),(3.79,.188,.095),0xe5b78e)
for i in range(13):
    plank(timber,(1.59,0,1.26+i*.173),(.1,4.07,.166),0xd6ac87)
for side in [-1,1]:
    for i in range(14):
        y=side*(.57+i*.106)
        bar(bamboo,(-1.54,y,1.16),(-1.54,y,2.08),.038,0xc8945b)
        bar(bamboo,(-1.54,y,2.85),(-1.54,y,3.41),.038,0xe5b878)
    plank(timber,(-1.54,side*1.27,2.06),(.19,1.51,.1),0xc78258)
    bar(timber,(-1.86,.49*side,1.17),(-2.39,.49*side,-.06),.039,0xbc8b5a)
for j in range(6):
    bar(timber,(-2.31+.087*j,-.49,.14+j*.186),(-2.31+.087*j,.49,.14+j*.186),.044,0xcca57b)
bar(timber,(0,-2.75,4.98),(0,2.75,4.98),.16,brown)
bpy.ops.wm.read_factory_settings(use_empty=True)
for p in [timber,roof,bamboo]:
    m=p.mesh(.43,8).data
    uv=m.uv_layers.new(name='Metres')
    for f in m.polygons:
        f.use_smooth=False
        axis=max(range(3),key=lambda j:abs(f.normal[j]))
        for i in f.loop_indices:
            v=m.vertices[m.loops[i].vertex_index].co
            uv.data[i].uv=(v[1 if axis==0 else 0],v[1 if axis==2 else 2])
bpy.ops.export_scene.gltf(filepath=str(OUT/'longhouse.glb'),export_format='GLB',export_materials='NONE',export_vertex_color='ACTIVE',export_animations=False,export_cameras=False,export_lights=False)
