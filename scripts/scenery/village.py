"""Atoll's west shore. Author in metres, Blender +X faces the lagoon."""
from bake import Part, OUT, V, rgb, field, bpy
from math import sin,cos,pi,tau
from mathutils import Euler
import random,sys
mobile="--mobile" in sys.argv

rng=random.Random(243)
wood,paint,rock=[Part(n) for n in ('Cedar','Shutters','Headlands')]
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

loose=[]
def panel(material):
    p=Part(f"{material}_{len(loose)}")
    loose.append(p)
    return p

thatch=Part("Makuti")
def makuti(x,y):
    # Overlapping palm bundles draped from a short ridge, with a ragged hem.
    for side in (-1,1):
        for end in (False,True):
            def slope(u,v):
                r=.06+2.55*v
                a=(2*u-1)*r
                b=(2*u-1)*(r+.46)
                return V((x+a if end else x+side*r,y+side*(r+.46) if end else y+b,6.03-3.45*v+1.02*v*v))
            thatch.grid(8,10,lambda u,v:(slope(u,v),rgb(0x80502b)),False)
            for k in range(7):
                count=int((7+k*7)*(.58 if mobile else 1))
                for i in range(count):
                    tip=rng.uniform(.135,.192)
                    tint=rgb(rng.choice([0xe3aa64,0xa67444,0xd39851,0xffd383,0xba874b]))
                    def fringe(u,v):
                        t=.83*k/6+tip*v
                        return slope((i+u)/count,t)+V((0,0,.245-.115*v-.045*u*u+.028*sin(12*u))),tint*(.62+.32*v)
                    thatch.grid(3,2,fringe,False)
    pole((x,y,5.92),(x,y,6.66),.096,dark)
    pole((x,y-.58,6.21),(x,y+.58,6.21),.132,ochre)

# The game builds shelves, stock, surfboards and flags with their own physics.
def pendant(x,y,style):
    # Split cane pendant with binding hoops and an open shade.
    lamp=panel("Wicker")
    radius=[.18,.215,.16,.193][style]
    count=12 if mobile else 20
    def point(a,t):
        r=radius*(.29+.71*sin(pi*t*.72)**(.7+style*.38))
        return V((x+r*cos(a),y+r*sin(a),3.015-.374*t))
    pole((x,y,3.46),(x,y,3.01),.011,dark,lamp)
    for k in range(count):
        a=tau*k/count
        lamp.tube([(point(a+.32*i/8,i/8),.009) for i in range(9)],rgb(0xd38c46 if k%2 else 0xffca79),5)
    for t in (0,.12,.58,.91,1):
        lamp.tube([(point(i*tau/count,t),.011) for i in range(count+1)],rgb(0xf6b869),5)
    lamp.tube([(V((x,y,h)),r) for h,r in [(3.02,.025),(2.93,.035),(2.85,.068),(2.79,.053),(2.76,.001)]],rgb(0xffedb5),16)

for idx,(y,color) in enumerate([(25,red),(12,teal),(-1,ochre),(-14,0x236599)]):
    x=-13.52
    # Deep shade under the eaves and a back bar of coloured bottles.
    box(wood,(x,y,3.51),(3.8,4.35,.1),dark)
    for j in range(11):
        box(wood,(x,y-2.24+j*.448,3.4),(4.38,.096,.14),0x935736)
    for j in range(2 if idx%2 else 3):
        pendant(x+.73,y+((j-.5)*1.12 if idx%2 else (j-1)*.79),idx)
    # Carved knee braces, painted trim and wrapped mooring posts.
    for sign in (-1,1):
        for k in range(3):
            pole((x+1.76,y+2.15*sign,2.52+k*.06),(x+1.76,y+2.15*sign,2.57+k*.06),.124,0xe9bc81)
        pole((x+1.76,y+2.15*sign,2.82),(x+1.76,y+1.51*sign,3.41),.057,ivory)
    for j in range(24):
        cy=y+(j-11.5)*.177
        box(paint,(x+1.87,cy,3.31),(.06,.099,.156),ivory if j%3 else color,(pi/4,0,0))
    # Fitted back-bar cabinetry and stools tucked under the serving hatch.
    box(wood,(x-1.42,y,1.23),(.61,3.54,.78),dark)
    for k in range(6):
        cy=y+(k-2.5)*.58
        box(wood,(x-1.095,cy,1.23),(.04,.553,.72),color)
        for l in range(6):
            box(wood,(x-1.06,cy,.975+l*.098),(.031,.467,.078),0xd59658,(0,.24,0))
        pole((x-1.069,cy+.246,1.35),(x-1.025,cy+.246,1.35),.021,ivory)
    for dy in [-1.22,.96]:
        stool=panel("Cedar")
        for a in [-1,1]:
            for b in [-1,1]:
                pole((x+.38+a*.19,y+dy+b*.19,.84),(x+.38+a*.127,y+dy+b*.127,1.32),.032,dark,stool)
        stool.tube([(V((x+.38,y+dy,h)),r) for h,r in [(1.32,.23),(1.39,.24),(1.4,.001)]],rgb(ivory),24)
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
            if k%4==0: cladding=panel("Cedar")
            box(cladding,(x-.37,y+side*1.95,.94+k*.195),(2.87,.074,.187),0xffd498)
        rail=panel("Shutters")
        for t in range(4):
            box(rail,(x+1.86,y+side*(.83+t*.38),1.31),(.067,.07,.94),ivory)
        box(rail,(x+1.86,y+side*1.48,1.82),(.16,1.47,.1),color)
        for j in range(2):
            pole((x+1.87,y+side*(.83+j*.56),.86),(x+1.87,y+side*(1.39-j*.56),1.75),.03,ivory,rail)
        # Recessed serving hatch with individual angled slats.
        for j in range(10):
            if j%5==0:
                rail=panel("Shutters")
                box(rail,(x+.93,y+side*1.49,1.91+j*.141),(.14,.81,.702),color)
            box(rail,(x+1.027,y+side*1.49,1.62+j*.141),(.085,.72,.127),ivory,(0,.38,0))
    for k in range(12):
        box(wood,(x-1.82,y,.95+k*.21),(.13,3.9,.2),0x997552)
    # Keep terrain and plant placement stable when replacing old bottle proxies.
    for i in range(9):
        rng.uniform(.14,.36)
        rng.choice([teal,red,ochre,ivory])
    for j in range(5):
        box(wood,(-11.12+.234*j,y,.73-.16*j),(.23,1.52,.14),ivory)
        for side in [-1,1]:
            box(wood,(-11.12+.234*j,y+side*.65,(.66-.16*j)/2),(.18,.09,.66-.16*j),dark)
    if idx==1:
        makuti(x,y)
    elif idx==2:
        # Ventilated clerestory. Small pitched roof on top of a flared skirt.
        for side in (-1,1):
            box(wood,(x+side*1.76,y,3.95),(2.39,5.76,.18),0x934129,(0,side*.4,0))
            for j in range(31):
                box(paint,(x+side*1.76,y+(j-15)*.188,4.06),(2.39,.05,.06),0xe7723a,(0,side*.4,0))
            for j in range(6):
                box(paint,(x+side*.78,y,4.42+.108*j),(.14,4.8,.084),ivory,(0,side*.42,0))
            box(wood,(x,y+side*2.39,4.61),(1.54,.085,.81),dark)
        roof(x,y,5.13,2.54,5.33,0xc05832)
    else:
        roof(x,y,3.82,4.65,5.25,color)
    if idx!=1:
        for side in (-1,1):
            box(wood,(x+2.251,y+side*1.24,2.977),(.637,.081,.099),dark,(0,.38,0))
        for i in range(14):
            if i%4==0: canopy=panel("Sailcloth")
            cy=y-2.1+i*.3
            def awning(u,v):
                return V((x+1+1.56*u,cy+.3*v,3.29-.54*u-.153*sin(pi*u))),rgb(color if i%2 else ivory)
            canopy.grid(10,1,awning,False)
            canopy.grid(10,1,lambda u,v:(V((x+2.56,cy+u*.3,2.75-v*(.09+.115*sin(pi*u)))),rgb(color if i%2 else ivory)),False)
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
leaf_rows=8 if mobile else 14
for x,y in [(-10.85,20.45),(-11.4,18.75),(-11.7,8.35),(-11.5,4.35),(-11.3,-5.35),(-11.4,-9.6),(-10.8,-18.45),(-7.55,-12),(-7.8,28.5)]:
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
                r=length*v**1.58
                d=w*(u*2-1)*sin(pi*v)**.54
                return root+V((r*cos(a)-d*sin(a),r*sin(a)+d*cos(a),height*(2.3*v-1.64*v*v)+abs(d)*.5)),c*(.21+.85*v)
            plants.grid(4,leaf_rows,blade,False)
# Glazed ceramic brazier with cast iron trivet and citrus prawn skewers.
grill=panel("Kiln")
origin=V((-8.24,9.6,0))
def turn(profile,c):
    grill.tube([(origin+V((0,0,h)),r) for h,r in profile],rgb(c),36)
turn([(.41,.01),(.41,.27),(.51,.34),(.68,.389),(.91,.42),(.91,.385),(.71,.34),(.63,.001)],0x126b6c)
turn([(.87,.421),(.92,.428),(.924,.376),(.89,.375)],0x202426)
turn([(.5,.343),(.54,.36)],0x252226)
turn([(.78,.001),(.78,.356)],0xf0430a)
for i in range(4):
    a=pi*.25+i*pi*.5
    def leg(r,h): return origin+V((r*cos(a),r*sin(a),h))
    pole(leg(.35,.52),leg(.47,.02),.031,0x211f20,grill)
    pole(leg(.39,.28),origin+V((0,0,.28)),.023,0xc3b9ab,grill)
    pole(leg(.47,.05),leg(.47,0),.05,dark,grill)
for i in range(54):
    a=i*2.4
    r=.32*(i/54)**.5
    box(grill,origin+V((r*cos(a),r*sin(a),.802)),(.07,.08,.063),rng.choice([0x4a3531,0x322827,0xfb7031]),(.25,.2,a))
for j in range(-10,11):
    w=(.396**2-(.037*j)**2)**.5
    pole(origin+V((.037*j,-w,.93)),origin+V((.037*j,w,.93)),.0065,0xaa9e92,grill)
for k in range(-2,3):
    pole(origin+V((-.36,k*.12,.97)),origin+V((.42,k*.12,.97)),.006,0xcb8b47,grill)
    for j in range(7):
        centre=origin+V(((j-3)*.075,k*.12,.976))
        tint=rgb([0xcb5425,0x779030,0xf09739,0xb32e0c][(j+2*k)%4])
        def skewer(u,v):
            angle=tau*u
            radius=sin(pi*v)**.47*(1+.11*sin(angle*3+j))
            p=V((.036*(v*2-1),.048*radius*cos(angle),.042*radius*sin(angle)))
            char=.29 if abs(v-.5)<.065 or field(centre*38+p*27)>.32 else 1
            return centre+p,tint*char*(.76+.22*sin(angle))
        grill.grid(8 if mobile else 12,6,skewer)

bpy.ops.wm.read_factory_settings(use_empty=True)
for part in [wood,paint,rock,plants,thatch,*loose]:
    obj=part.mesh(.54,8)
    m=obj.data
    uv=m.uv_layers.new(name='Metres')
    for f in m.polygons:
        if part in (wood,paint) or (part in loose and part!=grill and not part.name.startswith("Wicker")): f.use_smooth=False
        axis=max(range(3),key=lambda j:abs(f.normal[j]))
        for i in f.loop_indices:
            if part==plants:
                vertex=m.loops[i].vertex_index
                uv.data[i].uv=(vertex%5/4, (vertex//5%(leaf_rows+1))/leaf_rows)
                continue
            p=m.vertices[m.loops[i].vertex_index].co
            uv.data[i].uv=(p[1 if axis==0 else 0],p[1 if axis==2 else 2])
bpy.ops.export_scene.gltf(filepath=str(OUT/('west-shore-mobile.glb' if mobile else 'west-shore.glb')),export_format='GLB',export_materials='NONE',export_vertex_color='ACTIVE',export_animations=False,export_cameras=False,export_lights=False)
