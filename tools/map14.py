"""Convert Shuriken Studio PvP Battle Maps inside Angle Zero. Requires numpy & scipy."""
import base64,json,sys,zipfile
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation

def read(b):
    size=int.from_bytes(b[12:16],'little')
    j=json.loads(b[20:20+size])
    def get(a,dim):
        acc=j['accessors'][a]
        v=j['bufferViews'][acc['bufferView']]
        return np.frombuffer(b,{5123:'<u2',5125:'<u4',5126:'<f4'}[acc['componentType']],(1 if acc['type']=='SCALAR' else dim)*acc['count'],28+size+v.get('byteOffset',0)+acc.get('byteOffset',0)).reshape(-1,dim)
    def visit(i,parent):
        n=j['nodes'][i]
        m=np.eye(4)
        m[:3,:3]=Rotation.from_quat(n.get('rotation',[0,0,0,1])).as_matrix()*n.get('scale',1)
        m[:3,3]=n.get('translation',0)
        m=parent@m
        if 'mesh' in n:
            for p in j['meshes'][n['mesh']]['primitives']:
                pts=get(p['attributes']['POSITION'],3)@m[:3,:3].T + m[:3,3]
                mat=j['materials'][p['material']]
                yield n['name'],pts[get(p['indices'],3)],mat['pbrMetallicRoughness'].get('baseColorFactor',[1]*4)[:3]
        for c in n.get('children',[]):yield from visit(c,m)
    for i in j['scenes'][0]['nodes']:yield from visit(i,np.eye(4))

archive=zipfile.ZipFile(sys.argv[1] if len(sys.argv)>1 else '../upload/pvp-battle-maps.zip')
names=['city','jungle','snowy','desert','warehouse']
def load(name):
    f=next(f for f in archive.namelist() if f.endswith('.glb') and name in f)
    return list(read(archive.read(f)))
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
def split(t):
    xyz,idx=np.unique(np.round(t.reshape(-1,3),3),axis=0,return_inverse=True)

    idx=idx.reshape((-1,3))
    a=idx.ravel()
    b=np.roll(idx,1,axis=1).ravel()
    n,labels=connected_components(coo_matrix((np.ones(len(a)),(a,b)),shape=(len(xyz),)*2),directed=False)
    for k in range(n):
        p=xyz[labels==k]
        yield p.min(0),p.max(0)

def bake(i):
    tris=[];boxes=[];snow=[]
    base=[1.2,2,4.95,1,1][i]
    for name,pts,color in load(names[i]):
        if name.startswith(('SpawnGate','TempleDoor_','BuildingDoor','BuildingBackDoor','BalconyDoor')):continue
        pts[:,:,1]-=base
        if i>=3:pts[:,:,[0,2]]=pts[:,:,[2,0]]*[1,-1]
        pts*=0.4
        # Clear a continuous northern alley to the west fire escape.
        if name.startswith(('Alley_Pallet_1_', 'Alley_PalletTop_1', 'Alley_TrashBag_3')):continue
        # Cut the two gallery rails in front of the City ladder exits.
        if name in ('Bld_BalconyRail_Bal_11','Bld_BalconyRail_Bal_12','Block_FireEscapeRail_Post_3'):continue
        if name in ('Bld_BalconyRail_Top_0','Bld_BalconyRail_Mid_0'):
            pts[:,:,2]=np.maximum(-14.03,pts[:,:,2])
        if name in ('Block_FireEscapeRail_Mid_1','Block_FireEscapeRail_Top_1'):
            a=pts.copy()
            a[:,:,2]=np.minimum(-15.32,a[:,:,2])
            pts[:,:,2]=np.maximum(-14.28,pts[:,:,2])
            pts=np.concatenate([a,pts])
        if name.startswith(('Bld_Ladder_Rung','Block_Ladder_Rung')):
            if pts[:,:,1].min()>(5.72 if name.startswith('Bld_') else 5.52):continue
        if name=="Snow_Base":
            # Preserve every trench ramp, bank and wall in the same units as the rendered mesh.
            for tri in np.round(pts,3):
                if tri[:,1].min()>=-1.59:snow.append(tri.flatten().tolist())
        # Clear misplaced loose props from snow ramp entrances. Shift the actual
        # rendered props with their colliders, not just the physics proxies.
        # Both Paradise gate openings were sealed by the source crate stacks.
        if i==3 and name=="Props":
            q=pts.reshape(-1,3)
            q[(np.abs(q[:,0])<2)&(np.abs(q[:,2])>13.7)&(np.abs(q[:,2])<15.85),0]-=5.0
        if name=="Truck_Wheel_FL":pts[:,:,2]+=1.5
        if name=="Bld_InnerStairs":pts[:,:,2]=-8.8+(pts[:,:,2]+8.8)*.89
        if name=="Snow_Drifts":
            q=pts.reshape(-1,3)
            q[(q[:,0]<-11)&(q[:,2]>11)&(q[:,2]<14),0]-=2
        if i==2 and name=='Bunker_Trim':
            q=pts.reshape(-1,3)
            q[(q[:,0]>1.1)&(q[:,0]<3.4)&(np.abs(q[:,2])>3.4)&(np.abs(q[:,2])<4.99)&(q[:,1]<1.1),0]+=1.2
        if i==2 and name=='Rocks':
            q=pts.reshape(-1,3)
            q[(q[:,0]<-7)&(q[:,0]>-9)&(q[:,2]<-10.7)&(q[:,2]>-12),2]-=1.1
        if i==2 and name=='Props_Supplies':
            q=pts.reshape(-1,3)
            q[(q[:,0]>1.1)&(q[:,0]<4.3)&(q[:,2]>3.4)&(q[:,2]<5.8),0]+=1.5
        if i==2 and name=="Cover_Sandbags":
            q=pts.reshape(-1,3)
            q[(q[:,0]>7)&(np.abs(q[:,2])>12),0]-=1.8
            q[(q[:,0]<-7)&(np.abs(q[:,2])>12),0]+=1.0
            q[(np.abs(q[:,0])<1.2)&(np.abs(q[:,2])>6)&(np.abs(q[:,2])<7),0]-=1.7
        tris.append(np.concatenate([pts.reshape((-1,3)),np.broadcast_to(np.array(color),(pts.size//3,3))],axis=1))
        if name.startswith(("Bld_Ladder_","Block_Ladder_","Bld_InnerStairs","Bld_OuterStairs","Bld_StairRail","Bld_Wall_","Bld_Sill_N2",
                            "Temple_Stair","Temple_Tier","Catwalk_","Container_NW_Open","Container_SE_Open")):continue
        if name.startswith(("Fern","Vine","BigLeaf","TempleMoss","Trees_Nature")):continue
        if pts[:,:,1].max()<0.33 or pts[:,:,1].min()>1.8:continue
        # Separate adjoining walls linked by overhead roof panels. Keep entries open.
        if name in ('Warehouse_Shell','Buildings','Bunker_Shell','Perimeter_Wall','RadarHut_A_Body','RadarHut_B_Body'):
            pts=pts[(pts[:,:,1].min(1)<1.8)&(pts[:,:,1].max(1)>.25)]
            isolated=[]
            for k in [0,2]:
                wall=pts[np.ptp(pts[:,:,k],axis=1)<.005]
                for l,u in split(wall):
                    l[k]-=.08;u[k]+=.08
                    isolated.append((l,u))
        else: isolated=split(pts)
        for low,high in isolated:
            x,y,z=low
            w,dh,d=high-low
            h=high[1]
            if name=='Bunker_Trim' and 4.79<=abs(x+w/2)<=5.11 and 2<=abs(z+d/2)<=2.8 and w<=.31:continue
            if name=='Buildings' and abs(x+w/2+6.4)<.15 and abs(z+d/2)<.6:continue
            if name=='Buildings' and (z>=4.4 or z+d<=-4.4):continue
            if h<0.33 or y>1.8 or max(w,d)<.12 or min(w,d)<.045 or dh<.04:continue
            boxes.append((x,z,x+w,z+d,h,name))
    if i==2:Path('src/snow15.json').write_text(json.dumps(snow,separators=(',',':')))
    print(names[i],len(boxes))
    return np.vstack(tris),boxes

def simplify(b,w,d):
    # Preserve main cover, omit inset trim, consolidate abutting slabs and cladding.
    def area(r):return (r[2]-r[0])*(r[3]-r[1])
    out=[]
    for r in sorted(b,key=area,reverse=True):
        x,z,X,Z,h,name=r
        if x>=w or X<=-w or z>=d or Z<=-d:continue
        if name=='Pines' and area(r)>1:continue
        if h<.49 and area(r)<.35:continue
        if any(x>=a-.14 and z>=b-.14 and X<=A+.14 and Z<=B+.14 and h<=c+.16 for a,b,A,B,c in out):continue
        if area(r)<.028 and h<1.6:continue
        for k,(a,b,A,B,c) in enumerate(out):
            if abs(c-h)>.22:continue
            if (abs(a-x)+abs(A-X)<.35 and z<=B+.2 and b<=Z+.2) or (abs(b-z)+abs(B-Z)<.35 and x<=A+.2 and a<=X+.2):
                out[k]=(min(a,x),min(b,z),max(A,X),max(B,Z),max(c,h))
                break
        else:out.append(r[:5])
    return [[round(float(v),3) for v in ((x+X)/2,(z+Z)/2,X-x,Z-z,h)] for x,z,X,Z,h in out]

if __name__=='__main__':
    fields=[];geo=[]
    for i,(w,d) in enumerate([(19.6,19.6),(19.35,19.35),(19.45,19.45),(18.5,23.3),(18.7,21.5)]):
        t,b=bake(i)
        boxes=simplify(b,w,d)
        print(len(boxes))
        fields.append(dict(w=w,d=d,boxes=boxes))
        xyz=np.round(t[:,:3]*1000).astype('<i2')
        color=np.round(t[:,3:]*255).astype('u1')
        # Deduplicate vertex positions and colors. Normals derived per face at runtime.
        pts,indices=np.unique(np.column_stack([np.ascontiguousarray(xyz).view('u1'),color]),axis=0,return_inverse=True)
        assert len(pts)<65536
        geo.append([len(pts),base64.b64encode(pts.tobytes()+indices.astype('<u2').tobytes()).decode()])
    for name,data in [('pvp14Data',geo),('pvp14Cover',fields)]:
        Path('src/'+name+'.json').write_text(json.dumps(data,separators=(',',':')))
