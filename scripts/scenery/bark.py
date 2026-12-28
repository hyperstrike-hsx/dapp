"""Generate tileable, vertically fissured bark. Height and pigment share coordinates."""
from pathlib import Path
import numpy as np
from PIL import Image


def bake(directory: Path, size=1024):
    rng = np.random.default_rng(16)
    y, x = np.indices((size, size), dtype=np.float32)/size

    def noise(w, h, u=x, v=y):
        table = rng.uniform(-1, 1, (h, w)).astype('f')
        a, b = np.floor(u*w).astype(int), np.floor(v*h).astype(int)
        s, t = u*w-a, v*h-b
        s, t = s*s*(3-2*s), t*t*(3-2*t)
        p = table[b%h, a%w]*(1-s)+table[b%h, (a+1)%w]*s
        q = table[(b+1)%h, a%w]*(1-s)+table[(b+1)%h, (a+1)%w]*s
        return p+(q-p)*t

    u = x+.023*noise(4,4)+.007*noise(14,11)+.0016*noise(73,41)+.00085*noise(183,125)
    fissures = abs(noise(34,7,u))
    grain = abs(noise(98,17,u))
    pores = noise(400,265)
    lichen = noise(9,8)+noise(22,31)*.42+noise(72,81)*.28+pores*.21
    moss = np.clip((lichen-.42)*2.8,0,1)
    fibers = np.sqrt(fissures)+.27*grain+.08*pores+.11*noise(230,56,u)
    height = fibers*(1-.38*moss)+moss*.42
    dx,dy = [np.roll(height,1,k)-np.roll(height,-1,k) for k in (1,0)]
    n = np.stack((dx,-dy,np.ones_like(dx)*.54),axis=-1)
    n /= np.linalg.norm(n,axis=-1,keepdims=True)
    tint = np.array([207,181,154])+moss[:,:,None]*[-66,12,-73]
    color = tint*(.41+fibers*.76+.22*noise(7,3,u)+.12*pores)[:,:,None]
    for name,pixels in [('bark',color),('bark-normal',(n+1)*127.5)]:
        Image.fromarray(pixels.clip(0,255).astype('uint8')).save(directory/(name+'.webp'),quality=92)


if __name__ == '__main__':
    bake(Path(__file__).resolve().parents[2]/"apps/web/public/scenery")
