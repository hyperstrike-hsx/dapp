"""Generate native microrelief for the six shader sheets, in grain.ts order."""
import subprocess,tempfile
from pathlib import Path
from PIL import Image
import numpy as np
from native import ROOT,SIZE,noise

def cell(sheet,i):
    n=SIZE//2
    field=noise(np.random.default_rng(451+i+sum(map(ord,sheet))*11),n)
    y,x=np.indices((n,n),dtype='f')/n
    fine=field(n)
    cloud=.52*field(12)+.32*field(45)+.16*field(224)
    pock=np.maximum(0,field(490)-1.4)
    if sheet=='mineral':
        if i==0: relief=.72*field(780)+cloud-3*pock
        if i==1: relief=field(305,95)+.43*field(921)-1.8*pock
        if i==2: relief=.62*field(512)+.58*np.tanh(field(32,112)*3)-.73*pock
        if i==3: relief=1.45*np.exp(-abs(field(12)+cloud+x-y)*17)+.29*field(456)+.7*cloud
    elif sheet=='metal':
        if i==0: relief=field(1800,7)+.4*field(940,44)
        if i==1: relief=.83*field(788)+.28*field(311)
        if i==2: relief=field(584)+cloud-2.4*pock
        if i==3: relief=.53*field(1100,15)+.37*np.sin(3600*np.hypot(x-.24,y-.39))-.87*pock
    elif sheet=='organic':
        line=x*355+field(7,22)*2+field(48,170)*.16
        if i<2: relief=.65*np.sin(line)+.28*np.sin(line*3)+field(27,836)*.6-i*1.6*np.maximum(field(34,184)-1,0)
        if i==2: relief=.73*field(60,221)-2.5*np.exp(-abs(field(11,54)+.21*cloud)*6)
        if i==3: relief=.54*field(256)+1.4*np.maximum(0,np.cos(405*(y+.52*abs(x-.5))+.86*cloud))**8
    elif sheet=='soft':
        if i==0: relief=np.cos(x*1350+cloud)*np.cos(y*1200+cloud)*1.6+.38*field(45,998)
        if i==1: relief=.63*field(746,258)+.63*field(389,899)
        if i==2: relief=.83*np.tanh(abs(field(124))*4)-1.8*np.exp(-abs(field(130)+.15*cloud)*6)
        if i==3: relief=.32*field(400,1354)+.43*field(911,225)
    elif sheet=='ground':
        crystals=field([810,482,235,118][i])
        relief=.73*crystals+.38*field(698)+.37*cloud+[.83,.41,-1.34,-1.9][i]*pock
    else:
        relief=[.42,.25,.19,.16][i]*field([902,813,218,347][i])+[.4,.15,.23,.13][i]*cloud-[.85,.34,.49,.21][i]*pock
    return Image.fromarray(np.uint8(np.clip(128+26*relief+fine*(12 if i!=3 else 7),0,255)))

for sheet in ['mineral','metal','organic','soft','ground','manufactured']:
    atlas=Image.new("L",(SIZE,SIZE))
    for i in range(4):
        atlas.paste(cell(sheet,i),(i%2*2048,i//2*2048))
    out=ROOT/'grain'
    atlas.resize((1024,1024),Image.Resampling.LANCZOS).save(out/(sheet+'.webp'),quality=94)
    with tempfile.TemporaryDirectory() as work:
        path=Path(work)/'atlas.png'
        atlas.convert("RGB").save(path,compress_level=1)
        subprocess.run(["basisu","-ktx2","-linear","-mipmap","-q","180","-max_threads","5","-comp_level","1","-file",str(path),"-output_file",str(out/(sheet+".ktx2"))],check=True)
