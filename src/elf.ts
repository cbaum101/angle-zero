// Pose the original elf triangles in weapon space once, then animate via GPU morphs.
import * as T from 'three'
import data from '../assets/elf.json'
type Path=[number,number,number][]
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
function mesh(verts:number[],faces:number[],uv:number[]){
 const g=new T.BufferGeometry()
 g.setIndex(faces)
 g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(verts.length).fill(1),3))
 g.computeVertexNormals()
 return g
}
export function elfHand(right:boolean,paths:Path[],centers:Path){
 const [points,faces]=(right?data.RHand:data.LHand) as [number[][],number[]]
 const palm=new T.CatmullRomCurve3(centers.map(p=>vec(...p)))
 const lines=paths.map(path=>new T.CatmullRomCurve3(path.map(p=>vec(...p))))
 const lateral=lines[0].getPoint(0).sub(lines[3].getPoint(0)).normalize()
 const inward=lines[1].getTangent(0).cross(lateral).multiplyScalar(right?-1:1).normalize()
 const verts:number[]=[],uv:number[]=[]
 for(const [id,a,b,c] of points){
   let p:T.Vector3
   if(id===-1){
    const t=T.MathUtils.clamp((a+7)/115,0,1)
    const center=palm.getPoint(t*.68)
    const wide=lines[0].getPoint(0).lerp(lines[3].getPoint(0),.5)
    p=center.lerp(wide,t**4).addScaledVector(lateral,(c+7)*1.03).addScaledVector(inward,b*1.08)
    uv.push((.5+(c+6)/112)/3,.07+t*.85)
   }else{
    const curve=lines[id===0?4:id-1],t=T.MathUtils.clamp(id===0?(a-.24)/.93:a,0,1)
    const d=curve.getTangentAt(t)
    const width=(id===0?inward:lateral).clone().cross(d).cross(d).negate().normalize()
    const depth=d.clone().cross(width).multiplyScalar(right?-1:1)
    p=curve.getPointAt(t).addScaledVector(width,c*1.12).addScaledVector(depth,b*1.09)
    uv.push((1.5+c/32)/3,.03+t*.94)
   }
   verts.push(...p.multiplyScalar(.001).toArray())
 }
 return mesh(verts,faces,uv)
}
export function elfArm(left:boolean){
 const [points,faces]=(left?data.LArm:data.RArm) as [number[][],number[]]
 const uv=points.flatMap(([x,y,z])=>[(2.5+Math.atan2(z,x)/6.4)/3,y])
 return mesh(points.flat(),faces,uv)
}
