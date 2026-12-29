"""Full, unatlased 4K PBR textures for weathered wood and sun-bleached sailcloth."""
from native import ROOT,SIZE,noise,maps,encode,np
def make(name):
    field=noise(np.random.default_rng(6015),SIZE)
    y,x=np.indices((SIZE,SIZE),dtype='f')/SIZE
    fine=field(SIZE)
    shade=field(17)*.034+field(94)*.026
    if name=='cedar':
        radial=y*537+field(21,9)*2.1+field(82,14)*.3
        for u,v in [(0.23,.41),(.84,.72),(.68,.1)]:
            distance=np.hypot((x-u)*.42,y-v)
            radial+=np.exp(-distance*37)*24
        grain=.52*np.cos(radial)+.39*np.sin(radial*3.1)+.26*field(1554,75)
        cracks=np.maximum(field(1682,18)-1.75,0)
        h=.31*grain-.64*cracks+.089*fine
        dye=shade+grain*.073+.032*fine-.18*cracks
        rgb=[.79+dye,.58+dye,.39+dye]
        rough=.68+.12*grain+.07*fine
        ao=1-.31*cracks
    else:
        a=np.sin(x*2060+field(20,103)*.8)
        b=np.sin(y*1860+field(106,17)*.59)
        h=.32*a*b+.08*fine+.07*field(28,718)
        dye=.43*shade+.14*h+.017*fine
        rgb=[.98+dye,.964+dye,.94+dye]
        rough=.85+.1*h
        ao=.956+.13*h
    return maps(rgb,h,ao,rough,np.zeros_like(h),.5+.41*h)
for name in ['cedar','sailcloth']:
    encode(ROOT/'surfaces',name,make(name))
