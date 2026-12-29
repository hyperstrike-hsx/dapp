"""Periodic material functions for beach shell hash, kawara and carved tracery stone."""
from pathlib import Path
import numpy as np
from PIL import Image
root=Path(__file__).resolve().parents[2]/'apps/web/public/textures'
n=2048
y,x=np.indices((n,n),dtype=np.float32)/n
rng=np.random.default_rng(763)
def noise(k):
    return np.asarray(Image.fromarray(rng.standard_normal((k,k),dtype=np.float32)).resize((n,n),Image.Resampling.BICUBIC))
def bake(name,colour,height,rough):
    dy,dx=np.gradient(height)
    inv=1/np.sqrt(1+dx*dx+dy*dy)
    for channel,values in [('diffuse',colour),('normal-gl',np.stack([.5-.5*dx*inv,.5+.5*dy*inv,.5+.5*inv],-1)),('roughness',rough)]:
        src=Image.fromarray(np.uint8(255*np.clip(values,0,1)))
        for suffix,size in [('2k',2048),('1k',1024),('512',512)]:
            folder=root/(name+'-'+suffix)
            folder.mkdir(exist_ok=True)
            src.resize((size,size),Image.Resampling.LANCZOS).save(folder/(channel+'.jpg'),quality=92,subsampling=0)
dust=noise(n)
grain=noise(640)
cloud=noise(12)
ripple=np.sin(np.pi*2*(y*19+.37*np.sin(x*12.566)+cloud*.09))
shells=np.maximum(0,noise(224)-1.75)
tone=.88+.021*cloud+.039*grain+.033*dust+.027*ripple
sand=np.stack((tone+.054,tone,tone-.09),-1)
sand+=shells[:,:,None]*np.array([.03,-.08,-.14])
bake('shell_sand',sand,.087*dust+.19*grain+1.15*shells+1.3*ripple,.86+.04*grain-.15*shells)
# Vertical roll tiles cover the butt joints. Rounded brows and recessed courses.
u=x*8%1
v=y*10%1
crest=np.sqrt(np.clip(1-((u-.5)/.14)**2,0,1))
lip=np.minimum(1,v*36)*np.minimum(1,(1-v)*36)
tile=.83+.03*cloud+.02*grain+.08*crest-.29*(1-lip)-.09*v
bake('kawara',np.stack((tile-.15,tile-.07,tile),-1),7*crest+lip*2.7+v*2+.05*dust,.42-.12*crest+.05*cloud+.07*(1-lip))
u=(6*x+np.floor(10*y)*.5)%1
edge=np.minimum(np.minimum(u,1-u),.63*np.minimum(v,1-v))
stone=np.clip((edge+.002*noise(92)-.004)*60,0,1)
pits=np.maximum(0,grain-1.6)
tone=.76+.038*cloud+.024*grain+.015*dust-.08*pits+.054*stone
bake('choir_ashlar',np.stack((tone+.06,tone,tone-.075),-1),3.7*stone+.16*grain+.82*noise(114)-.55*pits,.86-.12*stone+.038*dust)
