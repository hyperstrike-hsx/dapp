"""Four native 4096 architectural sheets with isolated two-kilopixel cells."""
import numpy as np
from PIL import Image
from native import ROOT,SIZE,noise,maps,encode

PALETTES={
    'marine':[(156,147,111),(160,158,151),(213,198,171),(190,174,156)],
    'atelier':[(156,118,64),(143,143,141),(221,195,161),(159,91,44)],
    'industrial':[(209,197,182),(184,193,201),(212,209,204),(240,214,177)],
    'heritage':[(213,176,112),(173,169,164),(232,213,185),(211,155,91)]}

def cell(name,i,rng):
    n=SIZE//2
    field=noise(rng,n)
    y,x=np.indices((n,n),dtype=np.float32)/n
    dust=field(n)
    cloud=.55*field(5)+.28*field(18)+.17*field(64)
    pits=np.maximum(0,field(490)-1.5)
    patina=np.clip(cloud+.23*field(144)+.22*pits-.48,0,1)
    if i<2:
        # Drawn brass and sand cast ferrous alloy.
        stroke=field(1640,17) if not i else field(560)
        cuts=np.maximum(0,field(2010,6)-2.34)
        wear=patina*(.92 if name=='marine' else .51)
        h=.1*dust+.12*stroke-.35*cuts-.68*pits-.58*wear
        value=.99+.06*cloud+.038*stroke-.13*pits+.08*cuts
        rough=.32+.18*i+.1*stroke+.4*wear+.09*pits
        metal=.88-.14*i-.64*wear
        stain=(.21,.47,.42) if not i else (.44,.21,.096)
    elif i==2:
        # Veins and dissolution pits in honed stone.
        vein=np.exp(-np.abs(np.sin(18*x+6*y+2*field(6)+.28*field(54)+.08*field(302)))*23)
        h=.14*dust+.32*field(352)+cloud*2-1.13*pits-.52*vein
        value=.98+.081*cloud-.13*vein-.19*pits
        rough=.79+.08*cloud+.12*pits
        metal=np.zeros_like(x)
        wear=.19*patina
        stain=(.41,.33,.23)
    else:
        radius=np.hypot((x-.43)*.45,(y-.56)*2.8)
        knots=np.exp(-radius*9)
        rings=y*81+field(7,3)*.52+field(72,10)*.085+knots*13
        latewood=np.clip(np.sin(6.283*rings)-.38,0,1)
        fibre=field(1756,19)
        h=.21*fibre-.74*latewood+.07*dust-.68*knots
        value=1.03+.095*fibre-.245*latewood-.38*knots+.053*cloud
        rough=.58+.16*latewood+.046*fibre
        metal=np.zeros_like(x)
        stain=(.32,.24,.14)
        wear=.17*patina
    colour=[(value+.023*dust)*v/255*(1-wear)+wear*s for v,s in zip(PALETTES[name][i],stain)]
    return maps(colour,h,.97+np.minimum(h,0)*.112,rough,metal,.62+.16*h)

for seed,name in enumerate(PALETTES):
    rng=np.random.default_rng(815+seed)
    sheets=[Image.new(mode,(SIZE,SIZE)) for mode in ('RGB','RGB','RGBA')]
    for i in range(4):
        for sheet,tile in zip(sheets,cell(name,i,rng)):
            sheet.paste(tile,((i%2)*SIZE//2,(i//2)*SIZE//2))
    encode(ROOT/'details',name,sheets)
