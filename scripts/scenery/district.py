"""4096px local finishes. Four independently synthesized fields per district."""
from native import ROOT,SIZE,noise
from PIL import Image
import numpy as np
from pathlib import Path
import tempfile,subprocess,sys

names=['lagoon','temple','forge','chapel','medina','uptown','transit','alpine']
def surface(k,i):
    n=SIZE//2
    field=noise(np.random.default_rng(763+101*k+i),n)
    y,x=np.indices((n,n),dtype='f')/n
    pores=field(620)
    dust=field(n)
    cloud=.65*field(12)+.33*field(57)+.2*field(144)
    pits=np.maximum(0,pores-1.42)
    if i==0: # local stone, from coarse speckled granite to fine honed terrazzo
        r=field([112,70,236,133,98,321,204,62][k])
        vein=np.exp(-abs(field(9,4+k)+.24*cloud+.05*r)*15)
        h=.6*cloud+.55*pores+.52*np.tanh(2*r)-1.9*pits
        h+= [1.32,-1,-.54,1.9,-1.23,1.5,-.35,1.31][k]*vein
        if k in (0,5,7):h+=.94*np.sign(r)*np.maximum(0,abs(r)-.75)
    if i==1: # sawn timber, silk grain, split bamboo and form board
        knot=np.hypot((x-.43)*2,y-.63)
        annual=x*(166+41*k)+field(9,21)*1.6+np.exp(-knot*9)*33
        h=.53*np.cos(annual)+.33*np.sin(annual*3)+.58*field(34,950)+.34*cloud
        h-=2*np.maximum(field(13,331)-1.36,0)
        if k==1:h-=2.2*np.exp(-abs(y-.6+field(2,20)*.004)*150)
    if i==2: # directional machining, salt and chipped coatings
        brush=field(1640,11+k*5)
        bloom=field(28)+.34*field(171)+.17*pores
        h=.55*pores+.73*brush-.85*pits
        h+=np.where(bloom>1.3,cloud-2.6*pits-.87,0)*[1.4,.85,1.62,.4,.77,.1,1,.44][k]
        if k in (3,5):h+=.48*np.cos(2300*np.hypot(x-.23,y-.65))
    if i==3: # cross woven fabrics, slub and raised twill
        a=np.sin(x*(560+114*k)+.52*field(18,135))
        b=np.sin(y*(650+97*k)+.54*field(122,13))
        h=a*b*1.35+.32*field(680,41)+.29*cloud+.36*np.cos((x-y)*161)
        if k%2==0:h+=.55*(a*a-b*b)
    return Image.fromarray(np.uint8(np.clip(128+h*29+dust*8,0,255)))

for sheet in sys.argv[1:] or names:
    atlas=Image.new('L',(SIZE,SIZE))
    for i in range(4):
        atlas.paste(surface(names.index(sheet),i),(i%2*2048,i//2*2048))
    out=ROOT/'grain'
    atlas.resize((1024,1024),Image.Resampling.LANCZOS).save(out/(sheet+'.webp'),quality=94)
    with tempfile.TemporaryDirectory() as work:
        path=Path(work)/'atlas.png'
        atlas.convert('RGB').save(path,compress_level=1)
        subprocess.run(['basisu','-ktx2','-linear','-mipmap','-q','175','-max_threads','5','-comp_level','1','-file',str(path),'-output_file',str(out/(sheet+'.ktx2'))],check=True)
