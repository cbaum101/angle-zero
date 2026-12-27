import numpy as np,json,struct,sys,glob
f=open(glob.glob('../upload/Anime*')[0],'rb');f.seek(12);n=struct.unpack('<I',f.read(4))[0];f.read(4);d=json.loads(f.read(n));f.read(8);b=f.read()
def arr(i):
 a=d['accessors'][i];v=d['bufferViews'][a['bufferView']];return np.frombuffer(b,{5126:'f',5125:'I',5123:'H',5121:'B'}[a['componentType']],offset=v.get('byteOffset',0)+a.get('byteOffset',0),count=a['count']*{'VEC2':2,'VEC3':3,'VEC4':4,'SCALAR':1,'MAT4':16}[a['type']]).reshape(a['count'],-1)
for node in d['nodes']:
 if 'mesh' not in node or 'skin' not in node:continue
 sk=d['skins'][node['skin']];names=np.array([d['nodes'][k]['name'] for k in sk['joints']]);bind=np.linalg.inv(arr(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1))[:,:3,3]
 for p in d['meshes'][node['mesh']]['primitives']:
  a=p['attributes'];v=arr(a['POSITION']);w=arr(a['WEIGHTS_0']);j=arr(a['JOINTS_0']);ids=j[np.arange(len(j)),w.argmax(1)];hand=np.array([' L ' in x and any(z in x for z in ['Forearm','Hand','Finger'])for x in names])
  if node['name'] not in ('0000_charbody','0001_charbody'): continue
  for side in ['L','R']:
   pref='Bip001 '+side+' '
   def idx(k):return list(names).index(pref+k)
   def pt(k):return bind[idx(k)]
   def unit(x):return x/np.linalg.norm(x)
   root=pt('Hand');el=pt('Forearm');end=pt('Finger2')
   x=unit(end-root);y=unit(np.cross(x,pt('Finger1')-pt('Finger4')));z=np.cross(y,x)
   if side=='R':y=-y
   basis=np.array([x,y,z]).T
   u=(v-root)@basis*1000
   tris=arr(p['indices']).reshape(-1,3).astype(int)
   for group in ['Hand','Arm']:
    mask=np.array([name.startswith(pref) and ('Finger' in name or 'Hand' in name or 'Forearm' in name)for name in names])[ids]
    use=mask & ((u[:,0]>-26) if group=='Hand' else (u[:,0]<35))
    faces=tris[use[tris].all(1)];ix,ind=np.unique(faces,return_inverse=True)
    print(side,group,len(ix),len(faces))
    data=[]
    for i in ix:
     a,b1,c=u[i]
     if group=='Arm':
      r=unit(root-el);off=v[i]-el;t=off@r/np.linalg.norm(root-el);l=unit(np.cross(r,z));m=np.cross(l,r)
      data.append([off@l*1.23,np.clip(t,0,1),off@m*1.23]);continue
     # Sample longitudinal and radial coordinates relative to each phalanx.
     name=names[ids[i]].split()[-1]
     finger=int(name[6]) if name.startswith('Finger') else -1
     if finger<0 and a>99:
      finger=min(range(1,5),key=lambda k:abs(c-[0,20,0,-21,-40][k]))
     if finger<0:
      data.append([-1,a,b1,c]);continue
     k='Finger'+str(finger);origin=pt(k);axis=unit(pt(k+'1')-origin);delta=v[i]-origin;lat=unit(z-axis*(axis@z));inside=unit(np.cross(axis,lat))*(1 if side=='L' else -1)
     t=(delta@axis)*1000/[80,83,88,85,69][finger]
     data.append([finger,t,(delta@inside)*1000,(delta@lat)*1000])
    if 'out' not in globals():out={}
    old,faces=out.setdefault(side+group,[[],[]]);faces.extend((ind.flatten()+len(old)).tolist());old.extend(np.round(data,5).tolist())
with open('assets/elf.json','w') as f:json.dump(out,f,separators=(',',':'))
