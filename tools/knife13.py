import struct,json,glob,numpy as np
from scipy.spatial.transform import Rotation as R
def parse(f):
 global b,j,B
 b=open(f,'rb').read()
 length=struct.unpack('<I',b[12:16])[0]
 j=json.loads(b[20:20+length])
 B=b[28+length:]
def arr(i):
 a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];o=v.get('byteOffset',0)+a.get('byteOffset',0)
 z={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
 t={5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']]
 return np.ndarray((a['count'],z),dtype=t,buffer=B,offset=o,strides=(v.get('byteStride',np.dtype(t).itemsize*z),np.dtype(t).itemsize))
def channel(n,p='rotation'):
 a=j['animations'][0]
 for c in a['channels']:
  if c['target']==dict(node=n,path=p):
   s=a['samplers'][c['sampler']]
   return arr(s['input']).ravel(),arr(s['output'])
np.set_printoptions(precision=4,suppress=True)
parse(glob.glob('../upload/fps_butterfly_knife_1k.glb')[0])
p=j['meshes'][1]['primitives'][0];a=p['attributes']
pos=arr(a['POSITION']); k=arr(a['JOINTS_0'])[:,0]; w=arr(a['WEIGHTS_0'])[:,0]
bind=arr(j['skins'][1]['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
trans=(bind[0]@np.c_[pos,np.ones(len(pos))].T).T[:,:3]
# Run from project root with GLBs in ../upload. NumPy, Pillow and SciPy.
# BURNER, FPS butterfly knife (https://skfb.ly/ouzJx).
# DJMaesen, knife animated (https://skfb.ly/6UsAo). Both CC BY 4.0.
import io,base64
from PIL import Image
tri=arr(p['indices']).reshape(-1,3)
assert np.allclose(w,1) and not np.any(np.ptp(k[tri],axis=1))
v=j['bufferViews'][j['images'][1]['bufferView']];o=v['byteOffset']
im=Image.open(io.BytesIO(B[o:o+v['byteLength']])).convert('RGB')
tex=io.BytesIO();im.resize((512,512),Image.Resampling.LANCZOS).save(tex,format='WEBP',quality=87)
def encode(b):return base64.b64encode(b).decode()
data={'texture':encode(tex.getvalue()),'parts':[]}
def local(V):return V[:,[1,2,0]]*[-1,1,-1]
for idx in [1,2,5]:
 mask=(k==idx)|((idx==2)&(k==3))
 T=np.cumsum(mask)[tri[mask[tri[:,0]]]]-1
 P=local(pos[mask])*1.15
 P[:,0]-=.0091
 N=local(arr(a['NORMAL'])[mask]);uv=arr(a['TEXCOORD_0'])[mask]
 if idx==1:uv=(P[:,:2]+P[:,2,None]*[.36,.87])*6
 pack=np.c_[P*100000,N*32000,uv*16000]
 assert np.max(abs(pack))<32767
 data['parts'].append([encode(np.rint(pack).astype('<i2').tobytes()),encode(T.astype('<u2').tobytes())])
# Retarget local X-axis hinge angles to game Z. Keep one grip fixed.
for i,key in [(73,'held'),(76,'free')]:
 t,q=channel(i);d=R.from_quat(q)*R.from_quat(j['nodes'][i]['rotation']).inv()
 data[key]=np.interp(np.linspace(8.8,10.75,81),t,np.unwrap(d.as_rotvec()[:,0])).round(5).tolist()
parse('../upload/knife_animated.glb')
t,q=channel(55)
data['roll']=np.interp(np.linspace(2.65,4.05,85),t,(R.from_quat(q)*R.from_quat(q[0]).inv()).magnitude()).round(5).tolist()
with open('assets/knife13.json','w') as out:json.dump(data,out,separators=(',',':'))
