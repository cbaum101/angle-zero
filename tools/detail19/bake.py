import glob,json,struct,numpy as np,os
def read(f):
 b=open(f,'rb').read();l=struct.unpack_from('<I',b,12)[0];d=json.loads(b[20:20+l])
 def attr(i):
  a=d['accessors'][i];v=d['bufferViews'][a['bufferView']]
  return np.frombuffer(b,{5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']],offset=28+l+v.get('byteOffset',0)+a.get('byteOffset',0),count=a['count']*{'VEC3':3,'VEC2':2,'SCALAR':1}[a['type']]).reshape(a['count'],-1)
 out={}
 for n in d['nodes']:
  if 'mesh' not in n:continue
  m=d['meshes'][n['mesh']]['primitives'][0];p=attr(m['attributes']['POSITION']);i=attr(m['indices']).flatten() if 'indices' in m else np.arange(len(p))
  out[n['name']]=(p[i],attr(m['attributes']['TEXCOORD_0'])[i])
 return out
import subprocess as sp,base64
from pathlib import Path
out=Path('assets/detail19')
out.mkdir(exist_ok=True)
sp.run(['g++','-O3','-std=c++17','tools/detail19/surface.cpp','-o','/tmp/azsurface'],check=True)
ids=['rif_ak47','rif_m4a1','rif_m4a1_s','pist_glock18','pist_223']
for idx,id in enumerate(ids):
 a=read('/tmp/azprep/'+id+'.glb')
 uv=json.load(open('/tmp/azatlas/'+id+'.json'))
 raw=bytearray()
 if idx==1:raw.extend(sp.check_output('ffmpeg -loglevel error -i assets/m4-orm.webp -vf scale=1024:1024 -pix_fmt rgb24 -f rawvideo -'.split()))
 packed=[]
 for k in sorted(a,key=lambda k:int(k.split('_')[1])):
  pos,base=a[k]
  v=np.array(uv[k])
  assert len(pos)==len(v) and np.isfinite(v).all()
  packed.append(base64.b64encode(np.rint(v.clip(0,1)*65535).astype('<u2').tobytes()).decode())
  stream=np.zeros((len(pos)//3,22),dtype='<f4')
  stream[:,0].view('<i4')[:]=int(k.split('_')[1])
  stream[:,1:]=np.hstack([pos,base,v]).reshape(-1,21)
  raw.extend(stream.tobytes())
 (out/(id+'.json')).write_text(json.dumps(packed))
 rgb=sp.check_output(['/tmp/azsurface',str(idx)],input=raw)
 for size,q in [(4096,76),(1024,84)]:
  file=out/(id+str(size)+'.webp')
  sp.run(f'ffmpeg -y -loglevel error -f rawvideo -pix_fmt rgb24 -s 4096x4096 -i - -vf scale={size}:{size} -c:v libwebp -quality {q} -compression_level 3 {file}'.split(),input=rgb,check=True)
  print(file,file.stat().st_size,flush=True)
