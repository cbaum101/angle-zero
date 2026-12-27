import numpy as np,struct,json
def read(f):
 global g,b
 h=open(f,'rb');h.seek(12);l,t=struct.unpack('II',h.read(8));g=json.loads(h.read(l));h.read(8);b=h.read()
def raw(i):
 v=g['bufferViews'][i];start=v.get('byteOffset',0);return b[start:start+v['byteLength']]
def acc(i):
 a=g['accessors'][i];return np.frombuffer(raw(a['bufferView']),{5126:'f',5125:'I',5123:'H',5121:'B'}[a['componentType']],count=a['count']*{'MAT4':16,'VEC3':3,'VEC2':2,'VEC4':4,'SCALAR':1}[a['type']],offset=a.get('byteOffset',0)).reshape(a['count'],-1)
from scipy.spatial.transform import Rotation
from PIL import Image
import io
read('../upload/s.w.a.t._operator-_remastered.glb')
world={}
def walk(i,m):
 n=g['nodes'][i];r=np.eye(4)
 if 'matrix' in n:r=np.array(n['matrix']).reshape(4,4).T
 else:
  r[:3,:3]=Rotation.from_quat(n.get('rotation',[0,0,0,1])).as_matrix()@np.diag(n.get('scale',[1]*3))
  r[:3,3]=n.get('translation',[0]*3)
 world[i]=m@r
 for j in n.get('children',[]):walk(j,world[i])
walk(0,np.eye(4))
bones=np.array([world[k] for k in g['skins'][0]['joints']])@acc(169).reshape(-1,4,4).transpose(0,2,1)
def data(i):
 p=g['meshes'][i]['primitives'][0];a=p['attributes']
 v,n,u=[acc(a[k]) for k in ['POSITION','NORMAL','TEXCOORD_0']]
 t=acc(p['indices']).reshape(-1,3)
 if i<3:
  j,w=acc(a['JOINTS_0']),acc(a['WEIGHTS_0'])
  m=(bones[j]*w[:,:,None,None]).sum(1)
 else:
  m=np.broadcast_to(world[88+(i-3)*2],(len(v),4,4))
  j=np.zeros((len(v),4));w=j.copy()
 v=(m[:,:3,:3]@v[:,:,None]).squeeze(-1)+m[:,:3,3]
 n=(m[:,:3,:3]@n[:,:,None]).squeeze(-1)
 n/=np.maximum(.000001,np.linalg.norm(n,axis=1,keepdims=True))
 return v,n,u,t,j+5,w
import os,subprocess,tempfile,base64
folder='assets/swat14'
os.makedirs(folder,exist_ok=True)
def simplify(v,t,target):
 if target>=len(t):return t
 with tempfile.TemporaryDirectory() as d:
  v.astype('f').tofile(d+'/v')
  t.astype('I').tofile(d+'/t')
  subprocess.run(['node','--input-type=module','-e',"""
 import fs from 'node:fs'
 import {MeshoptSimplifier as s} from './node_modules/meshoptimizer/meshopt_simplifier.module.js'
 await s.ready
 const dir=process.argv[1]
 const read=name=>Uint8Array.from(fs.readFileSync(dir+'/'+name)).buffer
 const [t,e]=s.simplify(new Uint32Array(read('t')),new Float32Array(read('v')),3,Number(process.argv[2])*3,.04,[])
 fs.writeFileSync(dir+'/o',new Uint8Array(t.buffer,t.byteOffset,t.byteLength))
 """,d,str(target)],check=True)
  return np.fromfile(d+'/o','I').reshape(-1,3)
def b64(b):return base64.b64encode(b).decode()
def encode(ids,target,skin=False):
 vs=[];ts=[];count=0
 for i in ids:
  v,n,u,t,j,w=data(i)
  vs.append(np.column_stack((v,n,u,j,w)))
  ts.append(t.astype(int)+count)
  count+=len(v)
 x=np.vstack(vs);t=simplify(x[:,:3],np.vstack(ts),target)
 sel,t=np.unique(t,return_inverse=True);x=x[sel];print(ids[0],len(x),t.size//3)
 pos=np.rint(x[:,:3]*15000).astype('<i2')
 uv=np.rint(x[:,6:8]*28000).astype('<i2')
 norm=np.rint(x[:,3:6]*127).astype('i1')
 payload=pos.tobytes()+uv.tobytes()+norm.tobytes()
 if skin:
  # Collapse fingers onto the wrists, retaining original four-way blending.
  j=x[:,8:12].astype(int)
  tags=np.zeros(83,dtype='u1')
  for k,idx in enumerate([6,8,10,14,15,16,43,44,45,71,72,73,77,78,79]):
   tags[idx:]=k
  tags[13]=tags[42]=1
  tags[7]=1;tags[9]=2
  payload+=tags[j].tobytes()+np.rint(x[:,12:16]*255).astype('u1').tobytes()
 return [len(x),b64(payload),b64(t.astype('<u2').tobytes())]
out={'body':encode([0],12000,True),'head':encode([1],38600),'gun':encode(range(3,34),3200)}
out['points']={k:world[k][:3,3].round(6).tolist() for k in [6,8,10,14,15,16,43,44,45,71,72,73,77,78,79,87]}
out['gunrot']=Rotation.from_matrix(world[87][:3,:3]).as_quat().round(7).tolist()
def tex(i):
 return np.float32(Image.open(io.BytesIO(raw(g['images'][g['textures'][i]['source']]['bufferView']))).convert('RGB'))
for i,size,name in [(0,1024,'body'),(3,1024,'head'),(8,768,'gun')]:
 color=tex(i)*(.45+.55*tex(i+1)[:,:,:1]/255.)
 if not i:color*=1.35
 if i:color+=tex(i+2)*1.35
 im=Image.fromarray(np.uint8(np.clip(color,0,255)))
 im.thumbnail((size,size),Image.Resampling.LANCZOS)
 im.save(folder+'/'+name+'.webp',quality=96)
 normal=Image.fromarray(np.uint8(tex(i+(3 if i else 2))))
 normal.thumbnail((size,size),Image.Resampling.LANCZOS)
 normal.save(folder+'/'+name+'-normal.webp',quality=93)
with open(folder+'/operator.json','w') as h:json.dump(out,h,separators=(',',':'))
