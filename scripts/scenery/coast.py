"""Granite lagoon, timber beach furniture and the Matsuri hillside quarter."""
from bake import Part,OUT,rgb,polar,field,V
from math import sin,cos,tau,pi,sqrt
import bpy,random
rng=random.Random(822)
rand=rng.random
Z=V((0,0,1))
def export(name,parts):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for p in parts:
        obj=p.mesh(2.6,8) if name=="lagoon-islets" else p.mesh(.17,4)
        m=obj.data
        uv=m.uv_layers.new(name="Metres")
        for f in m.polygons:
            axis=max(range(3),key=lambda j:abs(f.normal[j]))
            for i in f.loop_indices:
                q=m.vertices[m.loops[i].vertex_index].co
                uv.data[i].uv=(q[1 if axis==0 else 0],q[1 if axis==2 else 2])
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',export_materials='NONE',export_vertex_color='ACTIVE',export_animations=False,export_cameras=False,export_lights=False)

def beam(part,a,b,r,c,sides=8):
    part.tube([(V(a),r),(V(b),r)],rgb(c),sides)

def signed(x,e):
    return abs(x)**e*(1 if x>=0 else -1)

def oval(part,c,sz,col,exp=1,tilt=0,steps=16):
    def at(u,v):
        b=pi*(v-.5)
        x=sz[0]*signed(cos(b)*cos(tau*u),exp)
        y=sz[1]*signed(cos(b)*sin(tau*u),exp)
        z=sz[2]*signed(sin(b),exp)
        return V(c)+V((x*cos(tilt)+z*sin(tilt),y,z*cos(tilt)-x*sin(tilt))),rgb(col)*(.78+.22*v)
    part.grid(steps,10,at)

# The back rests pivot on the rear rail. Welt piping and a bolster follow its incline.
chair=Part('Chaise')
wood=0xb36a37
linen=0xfff3d9
blue=0x147d84
for sign in (-1,1):
    y=sign*.361
    beam(chair,(-.84,y,.29),(1.04,y,.29),.045,wood)
    beam(chair,(-.34,y,.32),(-.935,y,.88),.035,wood)
    beam(chair,(-.75,y,.3),(-.8,y,.73),.019,0xcbaa70)
    for x in (-.68,.78):
        beam(chair,(x,y,.02),(x,y,.29),.044,wood)
        oval(chair,(x,y+sign*.042,.29),(.023,.011,.023),0xd6ac60)
    for x in ([-.34,.87] if sign==1 else []):
        beam(chair,(x,-.36,.29),(x,.36,.29),.026,wood)
    beam(chair,(-.33,y,.398),(1,y,.398),.009,blue)
    beam(chair,(-.34,y,.37),(-.93,y,.93),.009,blue)
for i in range(16):
    x=-.775+i*.115
    beam(chair,(x,-.35,.298),(x,.35,.298),.027,wood,6)
oval(chair,(.346,0,.4),(.676,.356,.072),linen,.29,steps=40)
oval(chair,(-.609,0,.673),(.408,.354,.068),linen,.29,.755,40)
oval(chair,(-.746,0,.923),(.137,.316,.079),blue,.52,.755,32)
for y in [-.246,-.21,.21,.246]:
    oval(chair,(-.746,y,.923),(.139,.009,.081),linen,.55,.755,24)

shade=Part('Parasol')
beam(shade,(0,0,0),(0,0,2.69),.042,wood,20)
for h,r in [(.024,.255),(.071,.17),(.134,.081),(1.76,.062),(2.62,.092)]:
    oval(shade,(0,0,h),(r,r,.054),0xd6ae6e,.5)
for i in range(12):
    a=tau*i/12
    def hem(u,t):
        b=a+tau*u/12
        h=2.57-.54*t**1.36-.064*t*sin(pi*u)
        return polar(b,1.58*t,h)
    col=rgb(blue if i%2 else linen)
    shade.grid(10,12,lambda u,v:(hem(u,v),col*(.91+.09*sin(pi*u))),False)
    shade.grid(12,2,lambda u,v:(hem(u,1)-Z*v*(.071+.098*sin(pi*u)),col*.81),False)
    shade.tube([(hem(j/12,1)-Z*(.071+.098*sin(pi*j/12)),.008) for j in range(13)],rgb(linen),5)
    shade.tube([(hem(0,j/12)-Z*.016,.013) for j in range(13)],rgb(wood),6)
    beam(shade,(0,0,1.77),hem(0,.48),.013,wood)
export('lagoon-club',[chair,shade])

# Keep the landing channel open. A low sand spit extends away from each
# windward rock cluster. The same surface supplies rooted foliage coordinates.
import json
from pathlib import Path
from mathutils.bvhtree import BVHTree
island_rng=random.Random(440)
roll=island_rng.random
rock=Part('Granite')
sand=Part('ShellSand')
roots={'datePalm':[], 'fanPalm':[], 'shrub':[]}
for x,y,w,d,h,angle in [(39,62,18,10,9,-.64),(74,30,18,10,14,.58),(49,-4,14,9,10,1.24),(37,-47,16,8,6,.22),(11,52,9,6,4,.72)]:
    def site(dx,dy,z):
        return V((x+dx*cos(angle)-dy*sin(angle),y+dx*sin(angle)+dy*cos(angle),z))
    def beach(u,v):
        a=-tau*u
        t=v*(1+.1*sin(3*a+x)+.044*sin(7*a)+.02*sin(17*a))
        p=site(w*t*cos(a),d*t*sin(a)+d*.18*t*t*cos(2*a),0)
        p.z=1.07+(1-v**2)*(.96+.61*cos(a)*v)+.23*field(p*.52)-.79*v**12
        wet=min(1,max(0,(p.z-.76)*3.2))
        return p,rgb(0xffefd4)*(.55+.45*wet)
    sand.grid(96,19,beach)
    rubble=[]
    # Uneven granite tors, with rounded exfoliation, dark vertical runoff,
    # an undercut tidal notch and warm sun-bleached upper faces.
    for i in range(25):
        a=i*2.399
        t=.16+.72*(i/24)**.6
        dx=w*(.29+.76*t*cos(a))
        dy=d*(t*sin(a)-.14)
        r=(.95+roll()*.5)*(1-t*.76)*min(w*.34,5.3)
        high=(.66+.6*roll())*h*(1-t**1.35)+.92
        if i>=17:
            dx=w*(-.72+.34*roll())
            dy=d*(-.56+.86*roll())
            r=.6+roll()*1.19
            high=1.15+r*roll()*1.61
        center=site(dx,dy,.31)
        rubble.append((center,r))
        tilt=roll()-.44
        phase=roll()*tau
        def granite(u,v):
            a=u*tau
            q=V((cos(a),sin(a),v))
            wear=field(q*2.5+center)
            fissure=abs(field(V((q.x*4,q.y*4,v*.74))+center))
            groove=max(0,1-6*fissure)**2
            z=high*(1-cos(pi*.5*v)**1.56)
            k=r*max(0,1-(z/high)**2.4)**.38
            k*=1+.074*wear+.08*sin(3*a+phase)-.069*groove-.091*max(0,1-abs(z-.65)*2)
            p=center+V((k*signed(q.x,.78)+v*tilt*r,k*signed(q.y,.78)*.84,z))
            runoff=min(1,.14+.77*groove+.23*wear+.14*sin(9*a+phase)+max(0,1.57-p.z+.37*wear))
            c=rgb(0xffefd9).lerp(rgb(0x534e49),max(0,runoff))
            return p,c*(.76+.31*v+.09*q.y)
        rock.grid(40 if i<9 else 22,24 if i<9 else 12,granite)
    used=[]
    for species,count,space in [('datePalm',9,2.7),('fanPalm',10,1.7),('shrub',53,.88)]:
        for i in range(count):
            for attempt in range(80):
                u=roll()
                p,_=beach(u,.29+roll()*.51)
                if p.z<1.28 or any((p.xy-c.xy).length<r*.96+.24 for c,r in rubble): continue
                if any((p.xy-c.xy).length<space for c in used): continue
                used.append(p)
                k=(1.03+roll()*1.12 if species=='shrub' else .5+roll()*.52)
                roots[species].append([round(f,3) for f in (p.x,p.z-.14,-p.y,angle-tau*u,k,roll()*.31)])
                break
# Keep low scrambling scrub on rock shelves, away from exposed summits.
# The sun shadow camera covers the playable shore only. Bake its direction
# into the distant islands so the tidal boulders cast onto the bright sand.
bvh=BVHTree.FromPolygons(rock.points,rock.faces)
sun=V((-.72,-.34,1)).normalized()
for part in (sand,rock):
    for p,c in zip(part.points,part.paint):
        if bvh.ray_cast(p+.045*sun,sun,20)[0] is not None:
            c*=.53
for c in rock.points[::43]:
    p,n,_,_=bvh.ray_cast(V((c.x,c.y,20)),-Z,22)
    if p is None or n.z<.58 or p.z<2.8 or p.z>8.5 or field(p*.27)<-.12: continue
    if any((p.x-x)**2+(p.y+z)**2<1.38 for x,y,z,*_ in roots['shrub']):continue
    roots['shrub'].append([round(f,3) for f in (p.x,p.z-.34,-p.y,roll()*tau,1+roll()*1.04,.1)])
export("lagoon-islets",[rock,sand])
(Path(__file__).resolve().parents[2]/'apps/web/src/range/maps/isletRoots.json').write_text(json.dumps(roots,separators=(',',':'))+'\n')
print({k:len(v) for k,v in roots.items()})

# Stepped machiya rows. Each site has a clear plot and a facade facing the ravine.
rng=random.Random(942)
town=Part('Town')
lamps=Part('Shoji')
for side in [-1,1]:
    for row in range(3):
        for j in range(9):
            x=side*(32+row*9)
            y=(j-4)*8+10+row%2*4
            base=-3+row*4.9+1.6*sin(j*1.76)
            width=4.5+rand()*1.4
            floors=2 if rand()<.57 else 1
            def slab(p,u,v,z,w,d,h,col):
                a=len(p.points)
                for k in (0,1):
                    for i,l in [(-1,-1),(1,-1),(1,1),(-1,1)]:
                        p.points.append(V((x+u+i*w/2,y+v+l*d/2,base+z+k*h)))
                        p.paint.append(rgb(col)*(.78+.18*k))
                for i in range(4):
                    b=a+i;c=a+(i+1)%4
                    p.faces.append((b,c,c+4,b+4))
                p.faces.append(tuple(range(a+4,a+8)))
            slab(town,0,0,-18,8.94,7.99,18,0x514256)
            for level in range(floors):
                z=level*3
                slab(town,0,0,z,4.8,width,3,0xe3b085 if j%2 else 0xbb8460)
                for k in range(5):
                    slab(town,-side*2.46,width*(k/4-.5),z,.17,.14,3,0x541e1a)
                for k in range(4):
                    v=width*(k/4-.375)
                    slab(lamps,-side*2.435,v,z+.67,.06,width*.22,1.61,rng.choice([0xffba57,0xff8844,0x553237]))
                    slab(town,-side*2.49,v,z+1.42,.09,width*.213,.067,0x50201a)
                    slab(town,-side*2.49,v,z+.68,.09,.056,1.6,0x50201a)
                for dz in (.18,2.4,2.7):
                    slab(town,-side*2.56,0,z+dz,.36,width+.4,.16,0x8c3325)
                slab(town,-side*2.42,0,z+2.87,1.52,width+1,.15,0x272440)
            def tile(u,v):
                a=2*u-1;b=2*v-1
                h=3*floors+.24+1.98*(1-abs(a))**1.37+.53*b**6+.083*cos(40*pi*v)
                return V((x+3.45*a,y+(width*.5+.76)*b,base+h)),rgb(0x474161)*(.8+.24*cos(40*pi*v))
            town.grid(8,40,tile,False)
            for k in range(2):
                v=(2*k-1)*width*.36
                beam(town,(x-side*3,y+v,base),(x-side*3,y+v,base+2.83),.09,0x95291b)
                oval(lamps,(x-side*3,y+v*.54,base+2.35),(.19,.19,.34),0xff6327,steps=8)
export('lantern-quarter',[town,lamps])
