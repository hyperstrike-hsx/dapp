"""Cathedral exterior, metres in Blender. North (+Y) faces the old town."""
import bpy
import random
from math import sin,cos,pi,tau,exp
from bake import V,Part,OUT,rgb,field,polar

bpy.ops.wm.read_factory_settings(use_empty=True)
rng=random.Random(277)
rand=rng.random
masonry=scene=Part("CathedralVista")
panes=Part("Glazing")

def block(x,y,z,w,d,h,color,top=1):
    scene=panes if color in (0x383747,0x374151,0x3b4050) else masonry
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
    # Stepped lead courses with raised copper seams on the bell roofs.
    def spire(u,v):
        a=tau*u
        k=round(v*60)
        t=(k//2 + .95*(k%2))/30
        r=(.04+2.15*(1-t)**1.28)*(.94+.06*cos(8*a)+(.034 if k%2==0 else 0))
        c=0xe6a558 if round(u*64)%8==0 else (0x4d7180 if k%2 else 0x263953)
        return V((x,y,h+1.3))+polar(a,r,7.8*t),rgb(c)*(.93+.26*cos(a+.8))
    scene.grid(64,60,spire)
    for i in range(8):
        a=tau*i/8
        X=x+1.95*cos(a)
        Y=y+1.95*sin(a)
        block(X,Y,h+1,.54,.54,1.05,0xcbaa87)
        block(X,Y,h+2,.63,.63,1.15,0x537985,.025)
        block(X,Y,h+3.1,.07,.07,.38,0xffcb72)
    # Punched quatrefoil parapet and lancet mouldings below the spire.
    for i in range(13):
        X=x+(i-6)*.36
        block(X,y-2.37,h-.86,.115,.23,.55,0xd5a66e)
        block(X,y-2.4,h-.59,.18,.28,.14,0xffdda2)
    for i in range(-1,2):
        X=x+1.14*i
        for j in range(13):
            a=pi*j/12
            block(X+.435*cos(a),y-2.33,h-1.82+.64*sin(a),.12,.18,.16,0xecc78f)
        for side in (-1,1):
            block(X+.44*side,y-2.35,h-1.8,.21,.23,.18,0xfad497)
    block(x,y,h+9,.09,.09,1.8,0xffcb72)
    block(x,y,h+10,.93,.1,.12,0xffcb72)

# Copper lantern above the crossing. Raised seams follow each gore.
def lantern(x,y,h):
    def sweep(profile,n=64,ribs=0):
        def section(u,v):
            angle=tau*u
            r,z,c=profile[round(v*(len(profile)-1))]
            rib=max(0,cos(angle*16))**6
            return V((x,y,h))+polar(angle,r*(1+ribs*rib),z),rgb(c)*(.78+.36*cos(angle+1.1)+ribs*7*rib)
        scene.grid(n,len(profile)-1,section)
    stone=0xe6bf94
    gold=0xffce73
    sweep([(5,-h,stone),(5,0,stone),(5.4,.15,stone),(5.4,.45,stone),
           (4.8,.6,0x483e44),(4.8,4,0x453944),(5.2,4.2,stone),(5.2,4.6,gold)])
    for i in range(24):
        a=tau*i/24
        for z,r,w in [(.5,5,.36),(3.8,5,.54),(4.6,5,.22)]:
            block(x+r*cos(a),y+r*sin(a),h+z,w,w,3.3 if z==.5 else .48,stone)
    sweep([(4.9*cos(i*pi/40),4.6+7*sin(i*pi/40),0x357078) for i in range(19)],128,.042)
    sweep([(1.65,11.44,gold),(1.72,11.67,gold),(1.16,11.85,stone),(1.16,13.7,stone),
           (1.42,13.8,gold),(1.35,14,0x385569),(.62,15,0x305465),(.14,16,gold),(.04,18,gold)],32)
    block(x,y,h+17,1.4,.14,.15,gold)
lantern(1,63,26)
tower(-6.3,47,24)
tower(7.5,50,29)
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
                a=x+k*1.25
                z=h-level*2.7
                for off in (-.43,.43):
                    block(a+off,y-2.56,z-.08,.11,.24,2.1,0xf4d1aa)
                block(a,y-2.64,z,.045,.08,1.9,0xc0ad99)
                block(a,y-2.64,z+1.25,.78,.08,.05,0xc0ad99)
                block(a,y-2.62,z-.12,1.07,.42,.14,0xffddb4)
                block(a,y-2.62,z+1.96,1.06,.32,.13,0xffddb4,.88)
                if level==1 and i%2:
                    block(a,y-2.86,z+.66,1,.05,.06,0x302c35)
                    for b in range(7):
                        block(a+(b-3)*.15,y-2.86,z,.032,.04,.66,0x383134)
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
        z=crest*(39+layer*23+5*sin(x*.31+layer)+4*sin(.14*x))-10*fold
        rock=rgb(0x947f9e if layer else 0x675879)
        snow=max(0,min(1,(z-30+7*field(p*5))*1.2))
        c=rock.lerp(rgb(0xffe6da),snow)*(.95-.32*fold+.16*sin(.7*x))
        return V((x,y,z)),c
    scene.grid(288,64,ridge,False)

# Pine crowns are animated and lit by the shared tree system at runtime.
obj=scene.mesh(.9,7)
uv=obj.data.uv_layers.new(name="Weathering")
for face in obj.data.polygons:
    axis=max(range(3),key=lambda k:abs(face.normal[k]))
    for idx in face.loop_indices:
        point=obj.data.vertices[obj.data.loops[idx].vertex_index].co
        uv.data[idx].uv=[point[k]/3.6 for k in range(3) if k!=axis]
panes.mesh(.12,3)
bpy.ops.export_scene.gltf(filepath=str(OUT/'cathedral-vista.glb'),export_format="GLB",
    export_materials="NONE",export_normals=False,export_vertex_color="ACTIVE",
    export_animations=False,export_cameras=False,export_lights=False)
