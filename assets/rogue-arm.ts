import * as T from 'three'
export function rogue(){
const g=new T.CylinderGeometry(.043,.068,1,24,24).translate(0,.5,0)
const v=g.getAttribute('position')
for(let i=0;i<v.count;i++){const s=1+.025*Math.sin(v.getY(i)*53+v.getX(i)*25);v.setX(i,v.getX(i)*s);v.setZ(i,v.getZ(i)*s)}
g.computeVertexNormals()
return new T.Mesh(g,new T.MeshStandardMaterial({color:0x655542,roughness:.88}))
}
