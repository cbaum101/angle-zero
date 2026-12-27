"""Adapt the uploaded elf to the shared 15-joint operator rig."""
exec(open('tools/swat17.py').read().split("read('../upload")[0])
import base64
read('../upload/Anime style Elf2.glb')
bind=np.linalg.inv(acc(g['skins'][0]['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1))[:,:3,3].astype(float)
rig=json.load(open('assets/swat14/operator.json'))
points=np.array(list(rig['points'].values()))
tags=np.ones(len(bind),dtype=int)
tags[:4]=0;tags[4:8]=[9,10,11,11];tags[8:12]=[12,13,14,14]
tags[15:29]=5;tags[15:17]=[3,4];tags[28]=3
tags[29:112]=2;tags[113:127]=8;tags[113:115]=[6,7];tags[126]=6
atlas=Image.new('RGBA',(2048,1024))
for i in range(7):
 im=Image.open(io.BytesIO(raw(g['images'][g['textures'][i]['source']]['bufferView']))).convert('RGBA')
 atlas.paste(im.resize((512,512),Image.Resampling.LANCZOS),((i%4)*512,(i//4)*512))
atlas.save('assets/elf17.webp',quality=91)
vs=[];fs=[];offset=0
for mesh in g['meshes']:
 p=mesh['primitives'][0];a=p['attributes'];i=p['material']
 if i==6:continue
 v,n,u,j,w=[acc(a[k]).astype(float) for k in ['POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0']]
 j=tags[j.astype(int)]
 # Shared silhouette adjustments for costume and skin.
 x,y,z=v.T.copy()
 v[:,0]*=1+.14*np.exp(-((y-1.04)/.116)**2)+.085*np.exp(-((y-1.42)/.1)**2)
 v[:,2]+=np.sign(z)*(.036*np.exp(-((y-1.04)/.113)**2)*(z<0)+.034*np.exp(-((y-1.425)/.092)**2)*(z>.02))*np.clip((.32-abs(x))/.15,0,1)
 old=v.copy();base=v.copy()
 # Bind the authored A-pose to the weapon's rest transform.
 for origin,target in [(15,3),(113,6)]:
  for k in range(3):
   weight=((j==target+k)*w).sum(1)
   axis=bind[origin+min(k,1)+1]-bind[origin+min(k,1)]
   dest=points[target+min(k,1)+1]-points[target+min(k,1)]
   axis/=np.linalg.norm(axis);dest/=np.linalg.norm(dest)
   rot=Rotation.align_vectors(dest[None],axis[None])[0]
   if k==2:
    # Fold fingers into the palm and rotate the wrist around the grip.
    axis=bind[origin+4]-bind[origin+2];axis/=np.linalg.norm(axis)
    handdir=np.array([.32,.91,-.12]) if origin==113 else np.array([-.91,.30,.15])
    rot=Rotation.align_vectors(handdir[None],axis[None])[0]
   new=points[target+k]+rot.apply(old-bind[origin+k])
   if k==2:new=points[target+k]+(new-points[target+k])*.69
   base+=weight[:,None]*(new-old)
 v=base
 u=(np.clip(u,.003,.997)+[i%4,i//4])/[4,2]
 vs.append(np.column_stack((v,n,u,j,w)))
 fs.append(acc(p['indices']).astype(int).ravel()+offset);offset+=len(v)
x=np.vstack(vs)
payload=b''.join(np.rint(x[:,lo:hi]*scale).astype(dtype).tobytes() for lo,hi,scale,dtype in [(0,3,15000,'<i2'),(6,8,28000,'<i2'),(3,6,127,'i1'),(8,12,1,'u1'),(12,16,255,'u1')])
with open('assets/elf17.json','w')as f:json.dump([len(x),base64.b64encode(payload).decode(),base64.b64encode(np.concatenate(fs).astype('<u2').tobytes()).decode()],f)
