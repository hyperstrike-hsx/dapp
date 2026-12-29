"""Native 4K mirrored coastal and architectural finishes."""
import numpy as np
from native import ROOT,SIZE,noise,maps,encode

def tile(name,seed):
    rng=np.random.default_rng(seed)
    field=noise(rng,SIZE)
    y,x=np.indices((SIZE,SIZE),dtype=np.float32)/SIZE
    grain=field(SIZE)
    pits=np.maximum(field(712)-1.21,0)
    cloud=.47*field(6)+.29*field(21)+.16*field(82)+.08*field(326)
    metal=np.zeros_like(x)
    if name=='polyps':
        u=(x*58+.5*np.floor(y*62)+.15*field(38))%1-.5
        v=(y*62+.12*field(49))%1-.5
        d=np.hypot(u,v)
        lip=np.exp(-((d-.297)*13)**2)
        cup=np.exp(-(d*5)**2)
        ribs=np.cos(24*np.arctan2(v,u))*lip
        h=2.2*lip+.66*ribs-3.2*cup+.074*grain
        occ=.91-.43*cup+.09*lip
        rough=.56-.16*lip+.057*grain
        tone=.67+.1*cloud+.15*lip-.32*cup+.081*ribs+.038*grain
        rgb=[tone+.088,tone-.021,tone-.104]
    elif name=='granite':
        # Quartz veins, patches of pink feldspar, biotite flecks and rain channels.
        streaks=field(8,96)+field(27,235)*.4
        quartz=np.exp(-np.abs(3*field(8)+cloud+.09*field(153))*9)
        mica=np.clip(1.7*field(1580)-1.75,0,1)
        feldspar=np.clip(field(309)*.78+.22*grain,0,1)
        h=2*cloud+.28*streaks+.19*grain+.34*feldspar-.25*mica+.16*quartz
        tone=.76+.13*cloud+.031*streaks+.051*grain-.28*mica+.16*quartz
        rgb=[tone+.058*feldspar,tone-.028*feldspar,tone-.082*feldspar-.025]
        occ=.95-.11*mica+.05*cloud
        rough=.7+.07*grain-.16*quartz-.14*mica
    elif name=='limestone':
        seam=np.sin(y*63+field(7,3)*2.1+field(120)*.13)
        h=.21*grain-1.82*pits+cloud*4+.58*seam+field(117)
        tone=.58+.17*cloud+.036*grain-.23*pits+.046*seam
        rgb=[tone+.042,tone-.013,tone-.066]
        occ=.88+.16*cloud-.27*pits
        rough=.81+.08*cloud+.05*grain
    elif name=='copper':
        oxide=np.clip(cloud+.18*field(38,512)+.14*field(416)+.017,0,1)
        seam=np.maximum(1-np.abs((x*4+.5)%1-.5)*46,0)
        h=1.35+.076*field(1980,39)+oxide*grain*.12+seam*4
        metal=.94-.74*oxide
        rough=.33+.43*oxide+.03*grain
        occ=.89+.11*seam-.08*oxide
        tone=.66+.047*grain+.076*cloud+.088*seam
        rgb=[tone-.47*oxide,tone*.58+.16*oxide,tone*.36+.23*oxide]
    else:
        row=np.floor(y*10)
        u=(x*6+.5*row)%1
        v=y*10%1
        edge=np.minimum(np.minimum(u,1-u),.61*np.minimum(v,1-v))
        joint=np.clip((.026-edge+.005*field(196)+.002*grain)*79,0,1)
        var=rng.normal(0,.045,(10,7)).astype('f')[row.astype(int),np.floor(x*6+.5*(row%2)).astype(int)]
        h=3+cloud*.86-3.6*joint+.12*grain-.73*pits
        occ=.96-.29*joint-.16*pits
        rough=.73+.18*joint+.03*grain
        tone=.76+var+.072*cloud+.03*grain-.23*joint-.13*pits
        rgb=[tone+.04,tone-.02,tone-.094]
    return maps(rgb,h,occ,rough,metal,(h+2)/7)

import sys
for i,name in enumerate(('polyps','limestone','copper','ashlar','granite')):
    if len(sys.argv)>1 and name not in sys.argv[1:]: continue
    encode(ROOT/'surfaces',name,tile(name,744+i))
