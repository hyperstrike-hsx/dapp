"""Generate split palm thatch and limewashed, flaking board finishes in metre UVs."""
from native import SIZE, ROOT, maps, noise, encode
import numpy as np


def material(roof):
    field = noise(np.random.default_rng(108 if roof else 127), SIZE)
    y, x = np.indices((SIZE, SIZE), dtype='f') / SIZE
    dust = field(SIZE)
    if roof:
        # Overlapping courses with irregular ends and narrow, bowed leaflets.
        bent = x + field(6, 14)*.007 + field(18, 83)*.0008
        fringe = y*6 + field(7, 267)*.15 + field(13, 66)*.12
        pitch = fringe % 1
        stem = np.abs(np.sin(bent*720 + field(7, 128)*.64))
        fibre = field(9, 1240)*.46 + field(48, 320)*.28 + .16*dust
        cavity = np.exp(-pitch*10)
        value = .79 + .1*field(8, 201) + .088*fibre + .08*stem - .28*cavity
        height = pitch*2.7 + .64*stem + .36*fibre - .8*cavity
        color = [value+.075, value, value-.14]
        ao = .93-.4*cavity-.16*(1-stem)
        rough = .83+.06*fibre
    else:
        # Paint survives in the hollows. Flakes lift at the edges of exposed fibres.
        grain = field(1450, 27)*.62+field(510, 9)*.35
        worn = field(27, 8)+.53*field(194, 49)+.44*grain+.21*dust
        peel = np.clip((worn-1.11)*6,0,1)
        cracks = np.maximum(0,field(1710, 11)-1.74)
        lip = np.exp(-np.abs(worn-1.11)*7)
        height = .112*grain-.84*peel-.63*cracks+.18*lip+.046*dust
        value = .92-.16*peel-.25*cracks+.047*grain+.027*dust
        color = [value,value-.14*peel,value-.26*peel]
        ao = .98-.21*cracks-.22*lip
        rough = .49+.29*peel+.045*grain
    return maps(color,height,ao,rough,np.zeros_like(x),(height+2)/7)


for name in ['makuti','limewash']:
    encode(ROOT/'surfaces',name,material(name=='makuti'))
