# Run from project root. Requires numpy, scipy, Pillow and original GLBs in ../upload.
import numpy as np,struct,json,glob
def read(f):
 global g,b
 h=open(f,'rb');h.seek(12);l,t=struct.unpack('II',h.read(8));g=json.loads(h.read(l));h.read(8);b=h.read()
def raw(i):
 v=g['bufferViews'][i];start=v.get('byteOffset',0);return b[start:start+v['byteLength']]
def acc(i):
 a=g['accessors'][i];return np.frombuffer(raw(a['bufferView']),{5126:'f',5125:'I',5123:'H',5121:'B'}[a['componentType']],count=a['count']*{'VEC3':3,'VEC2':2,'VEC4':4,'SCALAR':1}[a['type']],offset=a.get('byteOffset',0)).reshape(a['count'],-1)
pack='../upload/weapons_pack_lowpoly_pro.glb'
snip='../upload/sniper_animated.glb'
from PIL import Image,ImageDraw
def mesh(i):
 p=g['meshes'][i]['primitives'][0]
 return [acc(p['attributes'][k]) for k in ['POSITION','NORMAL','TEXCOORD_0']]+[acc(p['indices']).reshape(-1,3)]
ids=[0,1,2,3,4,6,8,9,11,16,17,18,19,20,21,22,23,24,28]
def components(v,t):
 from scipy.sparse import coo_matrix
 from scipy.sparse.csgraph import connected_components
 _,inverse=np.unique(v.round(4),axis=0,return_inverse=True)
 e=inverse.flatten()[t]
 _,labels=connected_components(coo_matrix((np.ones(len(e)*3),(e.flatten(),np.roll(e,1,axis=1).flatten())),shape=(e.max()+1,e.max()+1)),directed=False)
 return labels[e[:,0]]
import os,base64,io
from scipy.spatial.transform import Rotation as Rot,Slerp
# grip centre at -5cm, height of trigger, scale cm to m
grips=[(17,-2,.0095),(9,-5,.0095),(14,-6,.009),(22,-3,.009),(19,-3,.0095),(4.5,0,.009),(4,0,.0095),(-5,-4,.0088),(26,-6,.009),(20,-3,.009),(25,-6,.009),(13,0,.009),(7,-2,.009),(12,-5,.009),(12,-8,.0085),(17,-7,.0085),(4,0,.0105),(6,-6,.0078),(14,-8,.0085)]
magparts={0:[22],1:[11],2:[22,23],3:[10],4:[5],6:[15],8:[15,21],9:[11],17:[29],21:[19],22:[13],23:[9],24:[22],28:[20]}
out={}
os.makedirs("assets/fieldkit",exist_ok=True)
def save(i,v,n,u,t,part):
 used,idx=np.unique(t,return_inverse=True)
 data=np.zeros((len(used),13),dtype=np.uint8)
 for off,a,kind,mul in [(0,v,'<i2',10000),(6,n,'i1',127),(9,u,'<i2',8192)]:
  data[:,off:off+a.shape[1]*np.dtype(kind).itemsize]=(a[used]*mul).round().astype(kind).view('u1').reshape(len(used),-1)
 payload=data.tobytes()+idx.astype('<u2').tobytes()
 out.setdefault(i,[]).append([len(used),part,base64.b64encode(payload).decode()])
def tex(i,j,w):
 src=g['textures'][g['materials'][j]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']
 im=Image.open(io.BytesIO(raw(g['images'][src]['bufferView']))).convert('RGB')
 im.thumbnail((w,w),Image.Resampling.LANCZOS)
 im.save(f'assets/fieldkit/g{i}.webp','WEBP',quality=87)
read(pack)
for i,(x,y,k) in zip(ids,grips):
 v,n,u,t=mesh(i);labels=components(v,t)
 z=np.mean(v[v[:,0]<v[:,0].min()+.2,2])
 v=(v-[x,y,z])*k+[.035,-.005,0]
 mag=np.isin(labels,magparts.get(i,[]))
 slide=(labels==2)&(i in [6,8])
 for part,m in [('body',~(mag|slide)),('mag',mag),('slide',slide)]:
  if m.any():save(i,v,n,u,t[m],part)
 tex(i,i,768)
read(snip)
basis=np.array([[0,0,-1],[0,1,0],[1,0,0]])
def local(v):return v@basis.T
def pos(v):return local(v)*.0078+[.04,-.034,0]
for i,j,part in [(0,57,'body'),(1,59,'scope'),(2,61,'glass'),(5,67,'sleeve'),(6,69,'bolt'),(7,71,'release'),(8,73,'trigger'),(9,75,'mag')]:
 v,n,u,t=mesh(i)
 p=np.array(g['nodes'][j].get('translation',[0,0,0]))
 if i in [6,2]:p+=g['nodes'][67 if i==6 else 59]['translation']
 save(99,pos(v+p),local(n),u,t,part)
tex(99,0,1024)
frames=np.arange(116)
tracks={}
for c in g['animations'][0]['channels']:
 j=c['target']['node'];path=c['target']['path'];s=g['animations'][0]['samplers'][c['sampler']]
 if j not in [56,67,69,71,73,75]:continue
 t=acc(s['input']).flatten()*30;v=acc(s['output']);name=g['nodes'][j]['name']
 if path=='translation':
  samples=np.stack([np.interp(frames,t,d) for d in v.T],axis=1)
  result=local(samples-v[0])*.0078
 elif path=='rotation':
  result=local(Slerp(t,Rot.from_quat(v))(np.clip(frames,t.min(),t.max())).as_rotvec())
 else:continue
 if abs(result).max()>.0001:
  tracks[name+path[0]]=result.round(5).tolist()
  print(name,path,result.min(0),result.max(0))
with open('assets/fieldkit/geometry.json','w') as f:json.dump(out,f,separators=(',',':'))
with open('assets/fieldkit/motion.json','w') as f:json.dump(tracks,f,separators=(',',':'))
with open('assets/fieldkit/maps.ts','w') as f:
 for i in out:print(f"import g{i} from './g{i}.webp'",file=f)
 print("export const maps:Record<number,string>={"+','.join(f'{i}:g{i}' for i in out)+"}",file=f)
