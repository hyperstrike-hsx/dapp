"""Model projecting stone string courses on the shared night district shell.
Preserve the 26-float shader layout (including per-corner interior lighting)."""
import bpy,bmesh,numpy as np,gzip
from pathlib import Path
root=Path(__file__).resolve().parents[2]
for variant in ['high','lite']:
    data=np.fromfile(root/f'output/district-{variant}.bin',dtype='<f4')
    blocks=[]
    cursor=0
    for group in range(8):
        n=int(data[cursor])
        cursor+=1
        faces=data[cursor:cursor+n*104].reshape(n,4,26)
        cursor+=n*104
        mesh=bpy.data.meshes.new('Storeys')
        pts=faces[:,:,:3].reshape(-1,3)
        mesh.from_pydata(pts.tolist(),[],np.arange(4*n).reshape(n,4).tolist())
        mesh.update()
        assert len(mesh.polygons)==n
        bm=bmesh.new()
        # Lipped spandrel courses align to whole floors on nearby flat façades.
        for poly in mesh.polygons:
            f=faces[poly.index]
            bay,height,kind=f[0,8:11]
            if kind not in [1,2,3] or height<1 or poly.center.length> (128 if variant=='high' else 85):continue
            if abs(poly.normal.y)>.01 or np.ptp(f[:,3:6],axis=0).max()>.01:continue
            a,b,c,d=[mesh.vertices[j].co.copy() for j in poly.vertices]
            if (b-a).length<5:continue
            for level in range(3,int((d.z-a.z)/height),4):
                z=d.z-level*height
                path=[(-.008,-.15),(.135,-.15),(.225,-.065),(.225,.028),(-.008,.028)]
                loops=[[bm.verts.new((v.x+poly.normal.x*r,v.y+poly.normal.y*r,z+h)) for r,h in path] for v in [a,b]]
                for i in range(len(path)-1):
                    bm.faces.new([loops[0][i],loops[0][i+1],loops[1][i+1],loops[1][i]])
        bm.normal_update()
        extra=np.zeros((len(bm.faces),4,26),dtype='<f4')
        for q,p in zip(extra,bm.faces):
            q[:,:3]=[v.co[:] for v in p.verts]
            q[:,3:6]=p.normal[:]
            q[:,6]=q[:,0]+q[:,2]
            q[:,7]=q[:,1]
            q[:,8:10]=1
            q[:,16]=.35
            q[:,19]=.55
            q[:,20:23]=[.28,.29,.31]
        bm.free()
        bpy.data.meshes.remove(mesh)
        blocks.extend([np.array([n+len(extra)],dtype='<f4'),faces,extra])
    assert (len(data)-cursor)%6==0
    blocks.append(data[cursor:])
    out=root/f'apps/web/public/scenery/district-{variant}.bin.gz'
    out.write_bytes(gzip.compress(b''.join(a.tobytes() for a in blocks),compresslevel=6,mtime=0))
