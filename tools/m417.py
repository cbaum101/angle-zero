import zipfile,sys,base64,json,struct,io
import numpy as np
from PIL import Image
with zipfile.ZipFile(sys.argv[1]) as z:h=io.BytesIO(z.read('source/M4A4.glb'))
h.seek(12);l,t=struct.unpack('II',h.read(8));g=json.loads(h.read(l));h.read(8);b=h.read()
def raw(i):
 v=g['bufferViews'][i];start=v.get('byteOffset',0);return b[start:start+v['byteLength']]
def acc(i):
 a=g['accessors'][i];return np.frombuffer(raw(a['bufferView']),{5126:'f',5125:'I',5123:'H',5121:'B'}[a['componentType']]).reshape(a['count'],-1)
p=g['meshes'][0]['primitives'][0];a=p['attributes']
v,n,u,j=[acc(a[k]) for k in ['POSITION','NORMAL','TEXCOORD_0','JOINTS_0']]
t=acc(p['indices']).reshape(-1,3)
v=v[:,[2,1,0]]*[-1,1,1]+[.427,-.262,0]
n=n[:,[2,1,0]]*[-1,1,1]
out=[]
for name,isMag in [('body',False),('mag',True)]:
 f=t[(j[t[:,0],0]==1)==isMag]
 ix,idx=np.unique(f,return_inverse=True)
 packed=np.empty(len(ix),dtype=[('v','<i2',3),('n','i1',3),('u','<i2',2)])
 packed['v']=np.rint(v[ix]*10000);packed['n']=np.rint(n[ix]*127);packed['u']=np.rint(u[ix]*8192)
 out.append([len(ix),name,base64.b64encode(packed.tobytes()+idx.astype('<u2').tobytes()).decode()])
 print(name,len(ix),len(f),v[ix].min(0),v[ix].max(0))
with open('assets/m417.json','w') as dest:json.dump(out,dest)
for i,name,size in [(2,'color',1536),(0,'normal',1024),(1,'orm',768)]:
 im=Image.open(io.BytesIO(raw(g['images'][g['textures'][i]['source']]['bufferView']))).convert('RGB')
 im.thumbnail((size,size),Image.Resampling.LANCZOS)
 im.save('assets/m4-'+name+'.webp',quality=92)
