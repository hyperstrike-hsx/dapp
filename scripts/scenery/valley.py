"""Cathedral exterior, metres in Blender. North (+Y) faces the old town."""
import bpy
import random
from math import sin,cos,pi,tau,exp
from bake import V,Part,OUT,rgb,field,polar

bpy.ops.wm.read_factory_settings(use_empty=True)
rng=random.Random(277)
rand=rng.random
scene=Part("CathedralVista")

def block(x,y,z,w,d,h,color,top=1):
    corners=[(-1,-1),(1,-1),(1,1),(-1,1)]
    a=len(scene.points)
    for k in range(2):
        for u,v in corners:
            f=.5*(top if k else 1)
            scene.points.append(V((x+u*w*f,y+v*d*f,z+k*h)))
            scene.paint.append(rgb(color)*(.84+.11*k-.07*u))
    for i in range(4):
        b=a+i;c=a+(i+1)%4
        scene.faces.append((b,c,c+4,b+4))
    scene.faces.append(tuple(range(a+4,a+8)))

def tower(x,y,h):
    block(x,y,0,4.4,4.4,h,0xd1ae8d)
    for dh in (-6,-5.7,-1.1,-.4,0):
        block(x,y,h+dh,4.94,4.94,.26,0xffddaa,.97)
    for u in (-1,1):
        for v in (-1,1):
            a=x+2.18*u;b=y+2.18*v
            block(a,b,0,.68,.68,h+.6,0xc9ae97,.7)
            block(a,b,h+.6,.63,.63,2.4,0x354858,.02)
    for u in [-1,0,1]:
        a=x+u*1.14
        block(a,y-2.23,h-5.3,.83,.14,3.54,0x342c3b)
        block(a,y-2.23,h-1.76,.83,.14,.56,0x342c3b,.04)
        for side in (-1,1):
            block(a+.44*side,y-2.32,h-5.38,.1,.24,3.8,0xf2ce8b)
        for i in range(8):
            block(a,y-2.34,h-5.1+i*.36,.77,.1,.068,0x836950)
    for i in range(3):
        block(x,y,h+.25+i*.36,4.5-i*.31,4.5-i*.31,.4,0x3e5961,.91)
    block(x,y,h+1.3,4,4,7.8,0x324753,.018)
    block(x,y,h+9,.09,.09,1.8,0xffcb72)
    block(x,y,h+10,.93,.1,.12,0xffcb72)

tower(-6.3,47,19)
tower(7.5,50,24)
for j in range(2):
    for i in range(-9,10):
        x=i*4.5+1.1*j
        y=54+j*12+rand()
        h=12+7*j+rand()*5
        block(x,y,0,4.4,5,h,rng.choice([0xd7b598,0xf2d1af,0xe2c7af]))
        block(x,y,h,4.68,5.25,.25,0xffdfbb)
        block(x,y,h+.25,4.6,5.12,2.2,0x455267,.58)
        block(x+1.31,y,h+.9,.59,.78,2.3,0xa47763)
        for k in [-1,0,1]:
            for level in (1,2):
                block(x+k*1.25,y-2.54,h-level*2.7,.74,.15,1.9,0x383747)
            block(x+k*1.25,y-2,h+.44,.67,1,.95,0xffdda8)
            block(x+k*1.25,y-2.53,h+.5,.43,.09,.78,0x374151)
# Abutting terracotta cloister visible from the southern aisle.
for i in range(18):
    y=-15+3.1*i
    h=10+rand()*8
    block(23,y,0,5,3.08,h,0xe1b078)
    block(23,y,h,5.5,3.12,2.3,0x994e39,.3)
    for k in (-1,1):
        for level in (1,2,3):
            block(20.45,y+k*.66,h-3*level,.15,.86,1.8,0x3b4050)
            block(20.37,y+k*.66,h-3*level,.28,1.08,.12,0xefd1ac)
# Sculpted ridges, eroded gullies and snow that follows the rock.
for layer in [0,1]:
    def ridge(u,v):
        x=126*(u-.5)
        y=-24-21*v-15*layer
        crest=1-abs(v-.59-.1*sin(x*.21))**1.25
        p=V((x*.088,y*.091,2+layer))
        fold=sum(abs(field(p*(2**j)))*.51**j for j in range(6))
        z=crest*(32+layer*18+5*sin(x*.31+layer)+4*sin(.14*x))-10*fold
        rock=rgb(0x675377 if layer else 0x443c5b)
        snow=max(0,min(1,(z-36+5*field(p*5))*1.2))
        c=rock.lerp(rgb(0xffc7af),snow)*(.95-.32*fold+.16*sin(.7*x))
        return V((x,y,z)),c
    scene.grid(164,32,ridge,False)
for i in range(100):
    x,y=((rand()-.5)*68,-17-rand()*8) if i<60 else (-15-rand()*8,rand()*58-19)
    h=9+rand()*10
    for j in range(4):
        centre=V((x,y,h*(.28+.14*j)))
        width=h*(.137-.019*j)
        def branch(u,v):
            angle=tau*u
            return centre+polar(angle,(1-v*.99)*width*(1+.26*sin(angle*5+i)),h*.39*v),rgb(0x354940 if i>=60 else 0x292639)*(.71+.22*cos(angle)+.17*v)
        scene.grid(9,1,branch)

obj=scene.mesh(.7,5)
bpy.ops.export_scene.gltf(filepath=str(OUT/'cathedral-vista.glb'),export_format="GLB",
    export_materials="NONE",export_normals=False,export_vertex_color="ACTIVE",
    export_animations=False,export_cameras=False,export_lights=False)
