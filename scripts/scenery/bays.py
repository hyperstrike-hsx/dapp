"""Recessed panels, slab returns, posts and outriggers for the range shells.
Unit envelopes are preserved at both mounting planes. +Y up, +Z front.
"""
import bpy,bmesh,json
from math import cos,sin,pi
from pathlib import Path
out=Path(__file__).resolve().parents[2]/'apps/web/src/range/bays.json'
parts={}

def store(name,points,faces):
    m=bpy.data.meshes.new(name)
    m.from_pydata(points,[],faces)
    assert not m.validate(),name
    body=bmesh.new()
    body.from_mesh(m)
    bmesh.ops.recalc_face_normals(body,faces=list(body.faces))
    assert all(e.is_manifold for e in body.edges)
    bmesh.ops.triangulate(body,faces=list(body.faces))
    body.to_mesh(m)
    body.free()
    parts[name]=[[round(k*100000) for v in m.vertices for k in v.co],
                 [j for f in m.polygons for j in f.vertices]]
    bpy.data.meshes.remove(m)

# Each panel has an unbroken rim, a shadow cut, a bevel and a raised field.
# Top and bottom corners can have different shoulder cuts.
def bay(name,span,top,foot,steps):
    p=[];faces=[]
    for side in (-1,1):
        for i,(setback,depth) in enumerate([(0,.5),*steps]):
            x=.5-span*setback
            y=.5-setback
            a=len(p)
            p.extend((u,v,side*depth) for u,v in [
                (-x+foot,-y),(x-foot,-y),(x,-y+foot),(x,y-top),
                (x-top,y),(-x+top,y),(-x,y-top),(-x,-y+foot)])
            prev=a-8 if i else 0
            if a:
                for j in range(8):
                    k=(j+1)%8
                    faces.append((prev+j,prev+k,a+k,a+j))
        faces.append(tuple(range(a,a+8)))
    store(name,p,faces)

rebate=[(.035,.5),(.04,.31),(.051,.31),(.054,.45),(.075,.45),(.087,.24),(.103,.24),(.11,.34)]
bronze=[(.021,.5),(.024,.27),(.032,.27),(.037,.46),(.049,.46),(.053,.43),(.062,.44),(.078,.24),(.091,.24),(.098,.39)]
wood=[(.05,.5),(.067,.27),(.087,.27),(.095,.38),(.106,.38),(.113,.31)]
stone=[(.044,.5),(.056,.41),(.058,.33),(.081,.33),(.091,.21),(.119,.21),(.136,.38)]
# Rolled rim, shadow groove, inner gasket and flush display mounting plane.
bezel=[(.011,.5),(.016,.44),(.019,.30),(.023,.30),(.026,.45),(.031,.47),(.036,.5)]
bay('display',.55,.037,.026,bezel)
bay('switch',.4,.076,.076,bezel)
bay('backplane',.31,.026,.008,[(.012,.5),(.017,.32),(.023,.32),(.029,.48),(.032,.5)])
bay('marquee',.15,.095,.044,[(.018,.5),(.032,.26),(.045,.26),(.058,.49),(.071,.49),(.078,.39)])
bay('hatch',.82,.112,.071,rebate)
bay('rail',.7,.054,.054,rebate)
bay('coffer',.86,.015,.015,bronze)
bay('linenfold',.87,.036,.014,wood)
bay('cartouche',.94,.135,.048,stone)
bay('ashlar',.67,.022,.022,stone)
bay('shoji',.57,.013,.013,wood)
bay('brass',.75,.064,.043,bronze)

# Full-height posts, with a plinth, lower collar and stepped capital.
def shaft(name,section,levels):
    n=len(section)
    p=[];f=[tuple(range(n))]
    for y,r in levels:
        a=len(p)
        p.extend((x*r,y-.5,z*r) for x,z in section)
        if a:
            for j in range(n):
                b=(j+1)%n
                f.append((a+j,a+b,a+b-n,a+j-n))
    f.append(tuple(range(a,a+n)))
    store(name,p,f)

def square(c):
    return [(-.5+c,-.5),(.5-c,-.5),(.5,-.5+c),(.5,.5-c),(.5-c,.5),(-.5+c,.5),(-.5,.5-c),(-.5,-.5+c)]
shaft('pier',square(.086),[(0,1),(.064,1),(.076,.91),(.101,.91),(.109,.85),(.869,.85),(.888,.93),(.899,.93),(.907,.87),(.931,1),(1,1)])
shaft('jamb',square(.045),[(0,1),(.041,1),(.05,.91),(.062,1),(.94,1),(.949,.9),(.96,1),(1,1)])
shaft('shrine',[(cos(i*pi/16),sin(i*pi/16)) for i in range(32)],[(0,1),(.038,1),(.045,.975),(.054,1),(.934,.951),(.94,.99),(.963,.99),(.972,.96),(1,.96)])
shaft('brace',square(.13),[(0,1),(.065,1),(.077,.91),(.923,.91),(.935,1),(1,1)])
# Rolled aluminium shutters. A closed section includes the end caps so it
# also reads correctly from below when drawn up against the window head.
def sweep(name,path,count,point):
    p=[];f=[];n=len(path)
    for i in range(count+1):
        a=len(p)
        p.extend(point(i/count,x,y) for x,y in path)
        if a:
            for j in range(n):
                b=(j+1)%n
                f.append((a+j,a+b,a+b-n,a+j-n))
    f+=[tuple(range(n)),tuple(range(a,a+n))]
    store(name,p,f)

# Slip-cast concrete with a relieved toe, drip line and rounded crown.
half=[(.287,0),(.305,.012),(.305,.082),(.298,.102),(.178,.306),(.165,.338),
      (.114,.904),(.108,.91),(.108,.922),(.113,.928),(.106,1.005),
      (.094,1.032),(.078,1.047),(.065,1.05)]
sweep("barrier",half+[(-x,y) for x,y in reversed(half)],1,lambda t,x,y:(t-.5,y,x))
# Cast iron frame. A closed run around the aperture leaves the animated
# fire visible, with two beads and a recessed channel behind the bolt heads.
def firebox():
    points=[];faces=[]
    levels=[(1.405,1.155,-.12),(1.445,1.195,-.078),(1.445,1.195,.078),
            (1.43,1.18,.104),(1.405,1.155,.12),(1.375,1.125,.12),
            (1.36,1.11,.104),(1.35,1.10,.10),(1.335,1.085,.114),
            (1.247,.997,.114),(1.226,.976,.078),(1.198,.948,.078),
            (1.18,.93,.12),(1.158,.908,.12),(1.10,.79,.055),(1.10,.79,-.12)]
    for x,y,z in levels:
        points.extend((a*2*x,b*2*y,z) for a,b in square(.041))
    for j in range(len(points)):
        k=j-j%8+(j+1)%8
        faces.append((j,k,(k+8)%len(points),(j+8)%len(points)))
    store('firebox',points,faces)
firebox()
shaft('flue',[(.30*cos(j*pi/16),.30*sin(j*pi/16)) for j in range(32)],
      [(0,1),(.025,1),(.036,.96),(.039,1),(.478,1),(.482,1.05),
       (.493,1.05),(.497,1),(.954,1),(.96,1.06),(.978,1.06),(.982,1),(1,1)])
bay("kiln",.96,.053,.021,[(.023,.5),(.027,.37),(.045,.37),(.062,.5)])
bay("array",.28,.018,.018,[(.009,.5),(.013,.41),(.017,.41),(.025,.46)])
sweep("slat",[(-.5,-.5),(-.49,.04),(-.29,.34),(0,.5),(.29,.34),(.49,.04),(.5,-.5),(.28,-.14),(0,0),(-.28,-.14)],1,lambda t,x,y:(x,y,t-.5))
screen=[(-.5,-.5)]
for i in range(32):
    for x,y in [(.5,0),(.5,.8),(.28,.92),(.28,1)]:
        screen.append((x,(i+y)/32-.5))
screen.append((-.5,.5))
sweep("screen",screen,1,lambda t,x,y:(-x,y,t-.5))

# Corrugations follow the fall of the pitched roof. The lower surface and
# the folded hem share the same pitch as the outer metal sheet.
sheet=[]
for i in range(28):
    for x,y in [(0,.02),(.12,.18),(.23,.5),(.39,.5),(.51,.21),(.68,.02)]:
        sheet.append(((i+x)/28-.5,y))
sheet.append((.5,.02))
sheet += [(x,y-.52) for x,y in reversed(sheet)]
sweep("roofSheet",sheet,1,lambda t,x,y:(t-.5,y,x))
# Gothic window order. A central roll and two small fillets follow the
# tangents of the pointed arch from spring line to keystone.
def arch(t,x,y):
    rise=1.28*t-.28*t*t
    z=-1+.06*t+.94*t*t
    a,b=1.28-.56*t,.06+1.88*t
    length=(a*a+b*b)**.5
    return (x,rise-y*b/length,z+y*a/length)
sweep("ogive",[(cos(j*pi/12)*(.057+.009*cos(j*pi/3)),sin(j*pi/12)*(.057+.009*cos(j*pi/3))) for j in range(24)],20,arch)
shaft("fluted",[(cos(j*pi/20)*(.115+.012*cos(j*pi/2)),sin(j*pi/20)*(.115+.012*cos(j*pi/2))) for j in range(40)],[(0,1),(.025,1),(.032,.88),(.042,.88),(.054,.81),(.933,.81),(.945,.9),(.961,.9),(.966,1),(1,1)])

# Longitudinal mouldings. Both ends close inside the mounting envelope.
# Coordinates below describe one half of the section, bottom to top.
sections={
    'bullnose':[(.46,-.5),(.495,-.4),(.5,-.29),(.5,.22),(.489,.36),(.46,.46),(.41,.5)],
    'stringer':[(.46,-.5),(.5,-.38),(.5,-.2),(.42,-.16),(.42,.18),(.5,.22),(.5,.44),(.46,.5)],
    'dripEdge':[(.46,-.5),(.5,-.44),(.5,-.31),(.39,-.27),(.39,.23),(.49,.29),(.5,.42),(.46,.5)],
    'sill':[(.34,-.5),(.38,-.46),(.38,-.23),(.46,-.12),(.48,.07),(.5,.1),(.5,.41),(.45,.5)],
    'threshold':[(.475,-.5),(.5,-.4),(.5,.4),(.475,.5)],
}
for name,half in sections.items():
    sweep(name,half+[(-x,y) for x,y in reversed(half)],1,lambda t,x,y:(t-.5,y,x))
# Chamfered, rebated intermediate upright sections for railings and crosslights.
shaft('divider',square(.095),[(0,1),(.09,1),(.11,.87),(.89,.87),(.91,1),(1,1)])
shaft('mullion',square(.105),[(0,1),(1,1)])
# Boardwalk runs and roof slabs have a full planar bearing surface.
sweep('deck',[(-.5,-.5),(.5,-.5),(.5,.31),(.492,.5),(-.492,.5),(-.5,.31)],1,lambda t,x,y:(t-.5,y,x))

# Eased masonry with a common ten-centimetre reference radius. Keep a
# one-segment cut for compact devices and a second arris for hero blocks.
for n,name in [(1,'block'),(2,'dressed')]:
    bm=bmesh.new()
    bmesh.ops.create_cube(bm,size=1)
    bmesh.ops.bevel(bm,geom=list(bm.edges),offset=.1,segments=n,profile=.5,affect='EDGES')
    bm.verts.index_update()
    store(name,[tuple(v.co) for v in bm.verts],[[v.index for v in f.verts] for f in bm.faces])
    bm.free()

out.write_text(json.dumps(parts,separators=(',',':'))+'\n')
