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
for f in glob.glob('/tmp/azatlas/*.glb'):
 a=read(f.replace('azatlas','azprep'));b=read(f)
 print(os.path.basename(f),len(a),len(b),sum(len(e[0])//3 for e in a.values()))
 for k,(p,u) in a.items():
  q,v=b[k]
  if p.shape!=q.shape or not np.allclose(p,q,atol=1e-6): print('mismatch',k,p.shape,q.shape)
  assert np.all(np.isfinite(v)) and v.min()>-.00001 and v.max()<1.00001
