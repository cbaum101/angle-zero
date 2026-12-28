import elfData from '../assets/elf17.json'
import elfURL from '../assets/elf17.webp'
// S.W.A.T. Operator - Remastered. Sketchfab Standard, attribution in the game credits.
// The source is an already posed, skinned operator without motion clips. The build
// tool bakes that authored grip as our bind pose and retains 15 skinning groups.
import * as T from 'three'
import data from '../assets/swat14/operator.json'
import bodyURL from '../assets/swat14/body.webp'
import headURL from '../assets/swat14/head.webp'
import gunURL from '../assets/swat14/gun.webp'

import bodyNormal from '../assets/swat14/body-normal.webp'
import headNormal from '../assets/swat14/head-normal.webp'
import gunNormal from '../assets/swat14/gun-normal.webp'

const v = () => new T.Vector3()
const joints = [6, 8, 10, 14, 15, 16, 43, 44, 45, 71, 72, 73, 77, 78, 79, 87] as const
const pos = joints.map((i) => v().fromArray(data.points[i]))
const restGun = new T.Quaternion().fromArray(data.gunrot).invert()
const shapes = new Map<string, T.BufferGeometry>()
function bytes(s: string) {
  const str = atob(s),
    out = new Uint8Array(str.length)
  for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i)
  return out
}
function geometry(name: 'elf' | 'body' | 'head' | 'gun') {
  if (shapes.has(name)) return shapes.get(name)!
  const [n, payload, index] = (name==='elf'?elfData:data[name]) as [number, string, string]
  const { buffer } = bytes(payload)
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.BufferAttribute(
      Float32Array.from(new Int16Array(buffer, 0, n * 3), (x) => x / 15000),
      3,
    ),
  )
  g.setAttribute(
    'uv',
    new T.BufferAttribute(
      Float32Array.from(new Int16Array(buffer, n * 6, n * 2), (x) => x / 28000),
      2,
    ),
  )
  g.setAttribute('normal', new T.BufferAttribute(new Int8Array(buffer, n * 10, n * 3), 3, true))
  if (name === 'body'||name==='elf') {
    g.setAttribute('skinIndex', new T.BufferAttribute(new Uint8Array(buffer, n * 13, n * 4), 4))
    g.setAttribute(
      'skinWeight',
      new T.BufferAttribute(
        Float32Array.from(new Uint8Array(buffer, n * 17, n * 4), (x) => x / 255),
        4,
      ),
    )
  }
  g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(index).buffer), 1))
  if(name==="elf"){g.deleteAttribute("normal");g.computeVertexNormals()}
  shapes.set(name, g)
  return g
}
let loaded: Promise<void> | undefined
const elfCloth=new T.MeshStandardMaterial({roughness:.85,side:T.DoubleSide,alphaTest:.46,emissive:0xffffff,emissiveIntensity:.22})
const twilight=elfCloth.clone()
twilight.color.setRGB(.56,.75,1.31)
const cloth = new T.MeshStandardMaterial({ roughness: 0.84 }),
  helmet = new T.MeshStandardMaterial({ roughness: 0.52, metalness: 0.21 }),
  gunmetal = new T.MeshStandardMaterial({ roughness: 0.52, metalness: 0.34 })
export function swatReady(): Promise<void> {
  if (!loaded) {
    const loader = new T.TextureLoader()
    const load = (m: T.MeshStandardMaterial, url: string, normal = false) =>
      new Promise<void>((resolve, reject) => {
        const tex = loader.load(url, () => resolve(), undefined, reject)
        tex.flipY = false
        tex.anisotropy = 4
        if (normal) m.normalMap = tex
        else {
          tex.colorSpace = T.SRGBColorSpace
          m.map = tex
        }
      })
    const pending = Promise.all([
      load(elfCloth,elfURL),
      load(cloth, bodyURL),
      load(helmet, headURL),
      load(gunmetal, gunURL),
      load(cloth, bodyNormal, true),
      load(helmet, headNormal, true),
      load(gunmetal, gunNormal, true),
    ])
    twilight.map=elfCloth.map;elfCloth.emissive.set(0x000000);twilight.emissive.set(0x000000)
    loaded=pending.then(()=>{})
  }
  return loaded
}
const a = v(),
  b = v(),
  c = v(),
  d = v(),
  axis = v(),
  joint = v(),
  goal = v(),
  pin = v(),
  hand = v()
const q = new T.Quaternion(),
  aim = new T.Quaternion(),
  euler = new T.Euler()
import {Gait} from './gait'
import {uniforms,trims,dyeIndex} from './uniforms'
export class Swat {
  private gait=new Gait()
  private clothId=-1
  private trimId=-1
  // Only clone materials on the first change. An opponent or a second
  // lineup model must never repaint the player's own cached mesh.
  colors(clothId=0,trimId=0){
    if(this.clothId===clothId && this.trimId===trimId)return
    if(this.clothId<0){
      this.body.material=this.body.material.clone()
      this.head.material=this.head.material.clone()
      this.gun.material=this.gun.material.clone()
    }
    this.clothId=dyeIndex(clothId,uniforms)
    this.trimId=dyeIndex(trimId,trims)
    const fabric=new T.Color(uniforms[this.clothId][1])
    const accent=new T.Color(trims[this.trimId][1])
    this.body.material.color.copy(this.style===3?twilight.color:cloth.color).multiply(fabric)
    this.head.material.color.copy(accent)
    this.gun.material.color.copy(accent)
  }
  lowerBody(){
    const geo=this.body.geometry.clone(), idx=geo.index!, y=geo.getAttribute('position')
    const kept:number[]=[]
    for(let i=0;i<idx.count;i+=3){
      const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2)
      if(Math.max(y.getY(a),y.getY(b),y.getY(c))<.96)kept.push(a,b,c)
    }
    // Place hips behind the camera while retaining the ankle anchors.
    for(let i=0;i<y.count;i++){
      const t=T.MathUtils.smoothstep(y.getY(i),.18,.92)
      y.setZ(i,y.getZ(i)-.39*t)
    }
    geo.setIndex(kept)
    geo.computeVertexNormals()
    const belt=new T.Mesh(new T.CapsuleGeometry(.145,.245,5,12),new T.MeshStandardMaterial({
      color:[0,0x242732,0x582e27,0x342b50][this.style],roughness:.9
    }))
    belt.rotation.z=Math.PI/2
    belt.position.set(0,.92,-.38)
    this.frame.add(belt)
    this.body.geometry=geo
    this.head.visible=this.gun.visible=false
    return this
  }
  root = new T.Group()
  private frame = new T.Group()
  private bones = pos.slice(0, 15).map(() => new T.Bone())
  private body = new T.SkinnedMesh(geometry('body'), cloth)
  private head = new T.Mesh(geometry('head'), helmet)
  private gun = new T.Mesh(geometry('gun'), gunmetal)
  constructor(readonly style=1) {
    if(style>1){
      this.body.geometry=geometry('elf')
      this.body.material=style===3?twilight:elfCloth
      this.head.visible=false
    }
    void swatReady().catch(() => {})
    this.root.add(this.frame)
    this.frame.scale.setScalar(0.978)
    this.frame.add(...this.bones, this.body, this.head, this.gun)
    this.body.bind(
      new T.Skeleton(
        this.bones,
        this.bones.map(() => new T.Matrix4()),
      ),
      new T.Matrix4(),
    )
    this.body.normalizeSkinWeights()
    this.body.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0.09), 1.26)
    this.body.castShadow = this.head.castShadow = this.gun.castShadow = true
    this.rest()
  }
  rest() {
    this.frame.position.set(0, 0.007, 0)
    for (const o of [...this.bones, this.head, this.gun]) {
      o.position.set(0, 0, 0)
      o.quaternion.identity()
    }
  }
  private pivot(i: number, target: T.Vector3, rot: T.Quaternion) {
    const bone = this.bones[i]
    bone.quaternion.copy(rot)
    bone.position.copy(target).sub(d.copy(pos[i]).applyQuaternion(rot))
  }
  // Two-link IK with a stable elbow/knee pole. All targets are in model space.
  private reach(i: number, target: T.Vector3, px: number, py: number, pz: number) {
    const start = pos[i],
      p = pos[i + 1],
      end = pos[i + 2]
    const upper = start.distanceTo(p),
      lower = p.distanceTo(end)
    const distance = T.MathUtils.clamp(
      start.distanceTo(target),
      Math.abs(upper - lower) + 0.001,
      upper + lower - 0.001,
    )
    const along = (distance * distance + upper * upper - lower * lower) / (2 * distance)
    axis.subVectors(target, start).normalize()
    c.set(px, py, pz)
    c.addScaledVector(axis, -c.dot(axis)).normalize()
    joint
      .copy(start)
      .addScaledVector(axis, along)
      .addScaledVector(c, Math.sqrt(Math.max(0, upper * upper - along * along)))
    this.pivot(
      i,
      start,
      q.setFromUnitVectors(a.subVectors(p, start).normalize(), b.subVectors(joint, start).normalize()),
    )
    this.pivot(
      i + 1,
      joint,
      q.setFromUnitVectors(a.subVectors(end, p).normalize(), b.subVectors(target, joint).normalize()),
    )
  }
  update(time: number, speed: number, pitch: number, recoil: number, duck: number, motion?:{dt:number,yaw:number,vx:number,vz:number}) {
    const run = Math.min(1, Math.abs(speed) / 5.2),
      sink = 0.34 * T.MathUtils.clamp(duck, 0, 1)
    if(motion)this.gait.update(motion.dt,motion.yaw,motion.vx,motion.vz)
    const phase = motion?this.gait.phase:time*11.2
    const step = Math.sin(phase) * run
    const drop = sink + 0.032 * run + 0.021 * Math.abs(step) + 0.002 * (1 + Math.cos(time * 3))
    this.frame.position.set(step * 0.015, 0.007 - 0.978 * drop, 0)
    const up = T.MathUtils.clamp(pitch, -0.8, 0.8)
    this.pivot(2, pos[2], q.setFromEuler(euler.set(-up * 0.72, -0.1, 0)))
    this.head.position.copy(this.bones[2].position)
    this.head.quaternion.copy(q)
    const angle = up * 0.84 + 0.067 * recoil
    aim.setFromEuler(euler.set(-angle, 0.115, 0, 'YXZ'))
    pin.set(0, 0, 0.268 - 0.055 * recoil).applyQuaternion(aim)
    pin.add(a.set(-0.146, 1.458, 0.111))
    aim.multiply(restGun)
    this.gun.quaternion.copy(aim)
    this.gun.position.copy(pin).sub(a.copy(pos[15]).applyQuaternion(aim))
    for (let side = 0; side < 2; side++) {
      const i = 3 + 3 * side,
        sign = side === 0 ? 1 : -1
      hand
        .subVectors(pos[i + 2], pos[15])
        .applyQuaternion(aim)
        .add(pin)
      this.reach(i, hand, sign * 0.45, -1, -0.18)
      this.pivot(i + 2, hand, aim)
      const leg = i + 6
      goal.copy(pos[leg + 2])
      const flight = Math.max(0,sign*Math.cos(phase))
      const lift = flight * flight * run * (1 - .38*duck)
      goal.y += drop + .136*lift
      goal.z += sign*(motion?Math.sin(phase)*this.gait.z*.21:step*.269)
      if(motion)goal.x+=sign*Math.sin(phase)*this.gait.x*.105
      this.reach(leg, goal, 0.26 * sign, 0, 1)
      // Roll from heel to toe only while airborne, then flatten at contact.
      this.pivot(leg + 2, goal, q.setFromEuler(euler.set(
        .31*lift*Math.sin(phase)*sign,
        motion ? .21*this.gait.x*lift : 0, 0,
      )))
    }
  }
}
