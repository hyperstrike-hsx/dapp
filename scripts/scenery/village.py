"""Atoll's west shore. Author in metres, Blender +X faces the lagoon."""
from bake import Part, OUT, V, rgb, field, bpy
from math import sin,cos,pi,tau
from mathutils import Euler
import random,sys
mobile="--mobile" in sys.argv

rng=random.Random(243)
wood,paint,cloth,rock=[Part(n) for n in ('Cedar','Shutters','Sailcloth','Headlands')]
ivory,teal,red,ochre,dark=0xffefcd,0x138587,0xe5643a,0xffbc47,0x442f2b
def box(part,c,size,color,rotation=(0,0,0)):
    q=Euler(rotation).to_matrix()
    i=len(part.points)
    for z in (-1,1):
        for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]:
            part.points.append(V(c)+q@V((x*size[0]/2,y*size[1]/2,z*size[2]/2)))
            part.paint.append(rgb(color)*(.93+.07*z))
    for f in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
        part.faces.append(tuple(i+j for j in f))
def pole(a,b,r,c,part=wood):
    part.tube([(V(a),r),(V(b),r)],rgb(c),10)
def roof(x,y,z,w,d,color):
    for side in (-1,1):
        angle=side*.43
        box(paint,(x+side*w/4,y,z),(w*.55,d,.08),color,(0,angle,0))
        for i in range(17):
            box(paint,(x+side*w/4,y-d*.5+i*d/16,z+.052),(w*.55,.03,.044),color,(0,angle,0))
        for end in (-1,1):
            box(wood,(x+side*w/4,y+end*(d/2+.033),z),(w*.55,.06,.17),ivory,(0,angle,0))
    pole((x,y-d/2,z+w*.115),(x,y+d/2,z+w*.115),.093,ivory,paint)

for idx,(y,color) in enumerate([(25,red),(12,teal),(-1,ochre),(-14,teal)]):
    x=-13.52
    # Weathered platform and crossed tidal bracing. Exterior stair faces the sand.
    for i in range(23):
        box(wood,(x+.12,y+(i-11)*.218,.78),(4.34,.212,.12),rng.choice([0xffdbab,0xffe6c6,0xe8c59d]))
    for side in (-1,1):
        for dx in [-1.76,1.76]:
            pole((x+dx,y+side*2.15,-.12),(x+dx,y+side*2.15,3.54),.115,ivory)
            for z in [1.01,2.72,3.12]:
                pole((x+dx,y+side*2.15,z),(x+dx,y+side*2.15,z+.07),.125,color,paint)
        box(wood,(x,y+side*2.15,.62),(4.35,.17,.2),dark)
        box(wood,(x+side*1.76,y,3.44),(.18,4.84,.22),ivory)
        for k in range(13):
            box(wood,(x-.37,y+side*1.95,.94+k*.195),(2.87,.074,.187),0xffd498)
        for t in range(4):
            box(wood,(x+1.86,y+side*(.83+t*.38),1.31),(.067,.07,.94),ivory)
        box(paint,(x+1.86,y+side*1.48,1.82),(.16,1.47,.1),color)
        for j in range(2):
            pole((x+1.87,y+side*(.83+j*.56),.86),(x+1.87,y+side*(1.39-j*.56),1.75),.03,ivory)
        # Recessed serving hatch with individual angled slats.
        box(paint,(x+1.05,y+side*1.49,2.26),(.14,.81,1.54),color)
        for j in range(10):
            box(paint,(x+1.147,y+side*1.49,1.62+j*.141),(.085,.72,.127),ivory,(0,.38,0))
    for k in range(12):
        box(wood,(x-1.82,y,.95+k*.21),(.13,3.9,.2),0x997552)
    box(wood,(x+1,y,1.18),(.14,3.9,.68),ivory)
    box(wood,(x+1.16,y,1.55),(.57,3.96,.09),0xffca87)
    for i in range(9):
        h=rng.uniform(.14,.36)
        px,py=x+1.18,y-1.6+i*.39
        paint.tube([(V((px,py,1.59+z*h)),r) for z,r in [(0,.057),(.7,.057),(.8,.025),(1,.025),(1,.001)]],rgb(rng.choice([teal,red,ochre,ivory])),10)
    for j in range(5):
        box(wood,(-11.12+.234*j,y,.73-.16*j),(.23,1.52,.14),ivory)
        for side in [-1,1]:
            box(wood,(-11.12+.234*j,y+side*.65,(.66-.16*j)/2),(.18,.09,.66-.16*j),dark)
    roof(x,y,3.82,4.65,5.25,color)
    for i in range(14):
        cy=y-2.1+i*.3
        def awning(u,v):
            return V((x+1+1.56*u,cy+.3*v,3.29-.54*u-.153*sin(pi*u))),rgb(color if i%2 else ivory)
        cloth.grid(10,1,awning,False)
        cloth.grid(10,1,lambda u,v:(V((x+2.56,cy+u*.3,2.75-v*(.09+.115*sin(pi*u)))),rgb(color if i%2 else ivory)),False)
    pole((x+2.56,y-2.1,2.75),(x+2.56,y+2.1,2.75),.033,ivory)
    for side in (-1,1):
        pole((x+1.76,y+2.1*side,2.24),(x+2.56,y+side*2.1,2.75),.035,ivory)
    if idx in (0,3):
        # Lookout supported from the sand, behind the low roof.
        tx=x-3.54
        for sign in (-1,1):
            for side in (-1,1):
                pole((tx+side*1.16,y+sign*1.22,-.1),(tx+side*1.16,y+sign*1.22,7.19),.116,ivory)
                pole((tx+side*1.16,y+sign*1.22,.3),(tx+side*1.16,y-sign*1.22,4.76),.082,dark)
            for j in range(12):
                box(wood,(tx+sign*1.19,y-1.21+j*.22,5.43),(.07,.063,1.06),ivory)
            box(paint,(tx+sign*1.19,y,5.98),(.16,2.71,.12),color)
            box(paint,(tx,y+sign*1.19,5.43),(2.31,.1,1.1),color)
        box(wood,(tx,y,4.85),(3,3,.18),ivory)
        roof(tx,y,7.25,3.58,3.72,color)
        pole((tx,y,7.62),(tx,y,9.52),.04,ivory)
        cloth.grid(20,4,lambda u,v:(V((tx+.14*sin(9*u)*u,y+1.84*u,8.7+.75*v-.17*u)),rgb(color if v<.4 else ivory)),False)
    # Layered surfboards with rails, longitudinal inlay and painted nose.
    for j in range(3):
        def board(u,v):
            w=.29*max(.001,sin(v*pi))**.56
            return V((x+1.8-j*.42+.054*cos(u*tau),y-2.65+w*sin(u*tau)+.35*v,2.34*v+.08*j*v)),rgb(ivory if .73<v<.81 or abs(sin(u*tau))<.1 else [teal,ochre,red][j])
        paint.grid(16,26,board)
# Smooth granite headlands close the previously empty ends of the sandbank.
for sign in (-1,1):
    for i in range(29):
        x=-18+rng.random()*17
        y=(31 if sign>0 else -20)+sign*rng.random()*6
        h=rng.uniform(1,6.6)*min(1,-x*.16)
        def cliff(u,v):
            a=tau*u
            b=(v-.5)*pi
            p=V((cos(a)*cos(b),sin(a)*cos(b),sin(b)))
            t=1+.22*field(p*1.65+V((i,1,0)))+.045*field(p*6)
            return V((x+2.62*p.x*t,y+2.37*p.y*t,h*(p.z*t+.16))),rgb(0xffefd7)*(.7+.24*p.z+.11*field(p*8))
        rock.grid(20 if mobile else 32,12 if mobile else 18,cliff)
# Leaning pandanus leaves in pockets between the village paths, dry sand
# at the base, and clusters of strongly weathered granite alongside the poles.
plants=Part("Pandanus")
for x,y in [(-10.85,21.8),(-11.4,16),(-11.7,8.35),(-11.5,4.35),(-11.3,-4.45),(-11.4,-9.6),(-10.8,-16.8),(-7.55,-12),(-7.8,28.5)]:
    for j in range(8):
        cx=x+rng.uniform(-.48,.46)
        cy=y+rng.uniform(-.95,.95)
        h=rng.uniform(.28,1.04)
        def pebble(u,v):
            p=V((cos(tau*u)*sin(pi*v),sin(tau*u)*sin(pi*v),-cos(v*pi)))
            k=h*(.84+.24*field(p*1.6)+.06*field(p*5))
            return V((cx+k*p.x,cy+.81*k*p.y,k*p.z)),rgb(0xffebce)*(.74+.25*p.z)
        rock.grid(12 if mobile else 20,8 if mobile else 12,pebble)
    for j in range(7):
        root=V((x+.74*cos(j*2.39),y+1.13*sin(j*2.39),-.045))
        for k in range(12 if mobile else 19):
            a=k*2.39
            w=rng.uniform(.045,.108)
            length=rng.uniform(.46,.93)
            height=rng.uniform(.53,1.54)
            c=rgb(rng.choice([0x83a820,0x53802e,0xb6b52e,0x336435]))
            def blade(u,v):
                r=length*v**1.7
                d=w*(u*2-1)*sin(pi*v)**.54
                return root+V((r*cos(a)-d*sin(a),r*sin(a)+d*cos(a),height*(1.9*v-1.11*v*v)+abs(d)*.5)),c*(.21+.85*v)
            plants.grid(2,5 if mobile else 8,blade,False)
bpy.ops.wm.read_factory_settings(use_empty=True)
for part in [wood,paint,cloth,rock,plants]:
    obj=part.mesh(.54,8)
    m=obj.data
    uv=m.uv_layers.new(name='Metres')
    for f in m.polygons:
        if part in (wood,paint): f.use_smooth=False
        axis=max(range(3),key=lambda j:abs(f.normal[j]))
        for i in f.loop_indices:
            p=m.vertices[m.loops[i].vertex_index].co
            uv.data[i].uv=(p[1 if axis==0 else 0],p[1 if axis==2 else 2])
bpy.ops.export_scene.gltf(filepath=str(OUT/('west-shore-mobile.glb' if mobile else 'west-shore.glb')),export_format='GLB',export_materials='NONE',export_vertex_color='ACTIVE',export_animations=False,export_cameras=False,export_lights=False)
