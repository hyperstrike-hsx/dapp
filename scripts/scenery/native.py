"""Native surface synthesis. No image inputs. Work in final texels, then reduce
the complete channels for the phone and initial WebP preview."""
from pathlib import Path
from PIL import Image
import numpy as np
import subprocess, tempfile

ROOT=Path(__file__).resolve().parents[2]/"apps/web/public/scenery"
SIZE=4096


def noise(rng,n):
    # Independent random lattices, not samples of a source picture.
    def field(rows,cols=None):
        data=rng.standard_normal((rows,cols or rows), dtype=np.float32)
        if data.shape==(n,n):
            return data
        return np.asarray(Image.fromarray(data).resize((n,n),Image.Resampling.BICUBIC))
    return field


def maps(rgb,h,ao,rough,metal,height):
    dy,dx=np.gradient(h)
    scale=.5/np.sqrt(1+dx*dx+dy*dy)
    def image(*channels):
        return Image.merge('RGBA' if len(channels)==4 else 'RGB',[
            Image.fromarray(np.uint8(255*np.clip(c,0,1))) for c in channels])
    return image(*rgb),image(.5-dx*scale,.5-dy*scale,.5+scale),image(ao,rough,metal,height)


def encode(folder,name,images):
    colour,normal,orm=images
    assert all(im.size==(SIZE,SIZE) for im in images)
    colour.resize((1024,1024),Image.Resampling.LANCZOS).save(folder/(name+'.webp'),quality=92)
    with tempfile.TemporaryDirectory() as work:
        for img,field in [(colour,'colour'),(normal,'normal'),(orm,'orm')]:
            for n,tag in [(1024,'-mobile'),(SIZE,'')]:
                path=Path(work)/'sheet.png'
                # Alpha stores height. Never premultiply the other three channels.
                layer=img if n==SIZE else Image.merge(img.mode,[c.resize((n,n),Image.Resampling.LANCZOS) for c in img.split()])
                layer.save(path,compress_level=1)
                flags=[] if field=='colour' else ['-linear']
                subprocess.run(['basisu','-ktx2',*flags,'-mipmap','-max_threads','5','-q','145','-comp_level','1','-file',str(path),'-output_file',str(folder/(name+'-'+field+tag+'.ktx2'))],check=True)
