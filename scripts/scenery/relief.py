"""Bake registered tangent normals and occlusion/roughness/metal for architectural quadrant sheets.
Run with the scenery Python environment and basisu 1.16.3 on PATH.
"""
from pathlib import Path
import tempfile, subprocess
import numpy as np
from PIL import Image

root=Path(__file__).resolve().parents[2]/'apps/web/public/scenery/details'
for seed,name in enumerate(('marine','atelier','industrial','heritage')):
    rng=np.random.default_rng(seed+429)
    atlas=Image.open(root/(name+'.webp')).convert('RGB')
    n=2048
    normal=Image.new('RGB',(2*n,2*n))
    orm=Image.new('RGBA',normal.size)
    colour=normal.copy()
    for i in range(4):
        x,y=i%2,i//2
        w,h=atlas.size
        patch=atlas.crop((x*w//2,y*h//2,(x+1)*w//2,(y+1)*h//2))
        sample=patch.resize((n,n),Image.Resampling.LANCZOS)
        tone=np.asarray(sample.convert('L'),np.float32)/255
        def grain(a,b):
            return np.asarray(Image.fromarray(rng.standard_normal((a,b),dtype=np.float32)).resize((n,n),Image.Resampling.BICUBIC))
        # Rolled metal, pits in casting, aggregate, long wood fibres.
        fine=grain(*[(840,36),(440,440),(768,768),(64,920)][i])
        relief=tone*[2,4,10,5][i]+grain(108,108)*[.07,.15,.55,.16][i]+fine*[.12,.15,.32,.21][i]
        # Colour and height share the casting pits, tooling and grain in the normal.
        detail=fine*[.027,.049,.061,.052][i]+grain(n,n)*.012
        base=np.asarray(sample,np.float32)*(1+detail[:,:,None])
        colour.paste(Image.fromarray(np.clip(base,0,255).astype('uint8')),(x*n,y*n))
        height=relief/[2,4,10,5][i]
        dy,dx=np.gradient(relief)
        inv=1/np.sqrt(1+dx*dx+dy*dy)
        occ=1-np.maximum(0,.72-tone)*[.12,.22,.46,.32][i]
        rough=[.39,.53,.9,.68][i]+(.5-tone)*.24+fine*.027
        for img,planes in [(normal,(.5-.5*dx*inv,.5-.5*dy*inv,.5+.5*inv)),(orm,(occ,rough,np.full_like(tone,[.81,.58,.025,.025][i]),height))]:
            img.paste(Image.fromarray((np.clip(np.stack(planes,axis=-1),0,1)*255).astype('uint8')),(x*n,y*n))
    with tempfile.TemporaryDirectory() as work:
        for img,suffix in [(colour,'colour'),(normal,'normal'),(orm,'orm')]:
            for size,tag in [(1024,'-mobile'),(4096,'')]:
                path=Path(work)/'sheet.png'
                layer=img
                if size!=img.width:
                    # Resize each data channel independently, never premultiply by height.
                    layer=Image.merge(img.mode,[c.resize((size,size),Image.Resampling.LANCZOS) for c in img.split()])
                layer.save(path,compress_level=1)
                flags=[] if suffix=='colour' else ['-linear']
                subprocess.run(['basisu','-ktx2',*flags,'-mipmap','-max_threads','4','-q','135','-comp_level','1','-file',str(path),'-output_file',str(root/(name+'-'+suffix+tag+'.ktx2'))],check=True)
