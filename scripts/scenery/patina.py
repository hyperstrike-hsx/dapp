"""Generate registered weathering for the four mirrored masonry and reef tiles."""
from pathlib import Path
import tempfile, subprocess
from PIL import Image
import numpy as np

root=Path(__file__).resolve().parents[2]/"apps/web/public/scenery/surfaces"
n=2048
rng=np.random.default_rng(744)
def noise(h,w):
    return np.asarray(Image.fromarray(rng.standard_normal((h,w),dtype=np.float32)).resize((n,n),Image.Resampling.BICUBIC))
def save(name,channels,linear):
    data=Image.fromarray(np.uint8(255*np.clip(np.stack(channels,-1),0,1)))
    with tempfile.TemporaryDirectory() as work:
        for size,tag in [(1024,'-mobile'),(2048,'')]:
            path=Path(work)/'sheet.png'
            Image.merge(data.mode,[c.resize((size,size),Image.Resampling.LANCZOS) for c in data.split()]).save(path,compress_level=1)
            flags=['-linear'] if linear else []
            subprocess.run(['basisu','-ktx2',*flags,'-mipmap','-max_threads','4','-q','155','-comp_level','1','-file',str(path),'-output_file',str(root/(name+tag+'.ktx2'))],check=True)
y,x=np.indices((n,n),dtype=np.float32)/n
grain=noise(900,900)
pits=np.maximum(noise(308,308)-1.21,0)
for i,name in enumerate(('polyps','limestone','copper','ashlar')):
    img=Image.open(root/(name+'.webp')).convert('RGB').resize((n,n),Image.Resampling.LANCZOS)
    r,g,b=np.asarray(img,np.float32).transpose(2,0,1)/255
    l=.3*r+.6*g+.1*b
    metal=np.zeros_like(l)
    if name=='polyps':
        # Staggered corallites, a raised rim and radial septa surrounding a recessed cup.
        u=(x*58+.5*np.floor(y*62)+.15*noise(38,38))%1-.5
        v=(y*62+.12*noise(49,49))%1-.5
        d=np.hypot(u,v)
        lip=np.exp(-((d-.297)*13)**2)
        cup=np.exp(-(d*5)**2)
        ribs=np.cos(14*np.arctan2(v,u))*lip
        h=2.2*l+1.15*lip+.33*ribs-1.6*cup+.074*grain
        occ=.91-.43*cup+.09*lip
        rough=.56-.16*lip+.057*grain
    elif name=='limestone':
        h=6*l+.24*grain-1.46*pits+noise(68,68)
        occ=.78+.26*l-.27*pits
        rough=.9-.17*l+.05*grain
    elif name=='copper':
        oxide=np.clip((g-r)*3+.4+.08*noise(42,42),0,1)
        seam=np.maximum(1-np.abs((x*4+.5)%1-.5)*46,0)
        h=2.7*l+.076*noise(980,39)+oxide*grain*.12+seam*4
        metal=.94-.74*oxide
        rough=.33+.43*oxide+.03*grain
        occ=.89+.11*l-.08*oxide
    else:
        joint=np.clip((.46-l)*4,0,1)
        h=3*l-2*joint+.12*grain-.73*pits
        occ=.96-.29*joint-.16*pits
        rough=.73+.18*joint+.03*grain
    dy,dx=np.gradient(h)
    inv=.5/np.sqrt(1+dx*dx+dy*dy)
    # Piazza uses GLB UVs, the coast uses bottom-origin Three.js UVs.
    save(name+'-normal',[.5-dx*inv,.5+dy*inv*(1 if i<2 else -1),.5+inv],True)
    save(name+'-orm',[occ,rough,metal,np.clip((h+1)/6,0,1)],True)
    tint=(.8+.22*occ+.031*grain+.022*(h-3*l))
    save(name+'-colour',[r*tint,g*tint,b*tint],False)
