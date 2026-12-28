import * as T from "three";
import type { Match } from "./sim";
import type { Cloud } from "./utility";

const batch = new T.Group();
const shells: T.Group[][] = [[], [], []];
const bursts: T.Mesh<T.SphereGeometry, T.MeshBasicMaterial>[] = [];
const sphere = new T.SphereGeometry(1, 24, 16);
function model(kind: number) {
  const root = new T.Group();
  const steel = new T.MeshStandardMaterial({
    color: 0x423f37,
    metalness: 0.55,
    roughness: 0.39,
  });
  const body = new T.MeshStandardMaterial({
    color: [0x405130, 0xadb8af, 0x272b2e][kind],
    roughness: 0.54,
  });
  const band = new T.MeshStandardMaterial({
    color: [0xfc9d29, 0xdb5930, 0xbed6db][kind],
    metalness: 0.32,
  });
  const shell = new T.Mesh(
    kind === 0 ? sphere : new T.CylinderGeometry(0.055, 0.055, 0.19, 12),
    body,
  );
  if (!kind) shell.scale.set(0.081, 0.093, 0.081);
  root.add(shell);
  for (const y of [-0.053, 0.053]) {
    const stripe = new T.Mesh(
      new T.CylinderGeometry(
        kind ? 0.057 : 0.07,
        kind ? 0.057 : 0.07,
        0.018,
        12,
      ),
      band,
    );
    stripe.position.y = y;
    root.add(stripe);
  }
  const cap = new T.Mesh(new T.CylinderGeometry(0.038, 0.042, 0.04, 10), steel);
  cap.position.y = 0.104;
  const pin = new T.Mesh(new T.TorusGeometry(0.034, 0.005, 5, 12), steel);
  pin.position.set(0.058, 0.108, 0);
  const lever = new T.Mesh(new T.BoxGeometry(0.023, 0.126, 0.028), steel);
  lever.position.set(-0.062, 0.069, 0);
  lever.rotation.z = -0.39;
  root.add(cap, pin, lever);
  batch.add(root);
  return root;
}
// Evaluate a continuous cloud along the camera ray. Shot paths are kept in
// world space so the windows stay in place as the shooter strafes.
const fragmentShader = `
varying vec3 p;
uniform vec3 centre;
uniform float age;
uniform vec4 holes[8];
uniform vec3 axes[8];
float hash(vec3 a){
 a=fract(a*.1031);a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
float noise3(vec3 v){
 vec3 i=floor(v);vec3 f=fract(v);f=f*f*(3.-2.*f);
 vec2 o=vec2(1.,0.);
 return mix(mix(mix(hash(i),hash(i+o.xyy),f.x),mix(hash(i+o.yxy),hash(i+o.xxy),f.x),f.y),
 mix(mix(hash(i+o.yyx),hash(i+o.xyx),f.x),mix(hash(i+o.yxx),hash(i+o.xxx),f.x),f.y),f.z);
}
void main(){
 vec3 ray=normalize(p-cameraPosition);
 vec3 offset=centre-cameraPosition;
 vec3 mid=cameraPosition+ray*max(0.,dot(ray,offset));
 vec3 at=mid-centre;
 at.y*=1.12;
 at.xz+=.14*vec2(sin(age*1.2+at.z*2.+at.y),cos(age*.91+at.x*2.));
 float f=noise3(at*1.35-vec3(age*.18,age*.41,0.));
 float grain=noise3(at*3.15+vec3(f,age*-.3,0.));
 float radius=(2.12+f*.62+grain*.32)*smoothstep(-.05,.5,age);
 float density=1.-smoothstep(radius-.48,radius,length(at));
 for(int i=0;i<8;i++){
   if(holes[i].w>0.){
     vec3 v=mid-holes[i].xyz;
     float d=length(v-axes[i]*dot(v,axes[i]));
     float cut=holes[i].w*(.22+grain*.14);
     density*=smoothstep(cut*.52,cut,d);
   }
 }
 if(density<.005)discard;
 vec3 color=mix(vec3(.26,.285,.31),vec3(.73,.77,.81),clamp(f*.54+grain*.26+at.y*.12+.08,0.,1.));
 gl_FragColor=vec4(color,density*smoothstep(0.,.85,10.-age));
}`;
const fogs: T.Mesh<T.SphereGeometry, T.ShaderMaterial | T.MeshBasicMaterial>[] =
  [];
function fog(gpu: boolean) {
  const mat = gpu
    ? new T.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        color: 0x838d92,
      })
    : new T.ShaderMaterial({
        vertexShader:
          "varying vec3 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}",
        fragmentShader,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
        uniforms: {
          centre: { value: new T.Vector3() },
          age: { value: 0 },
          holes: { value: Array.from({ length: 8 }, () => new T.Vector4()) },
          axes: { value: Array.from({ length: 8 }, () => new T.Vector3()) },
        },
      });
  const object = new T.Mesh(sphere, mat);
  batch.add(object);
  return object;
}
function paint(c: Cloud, i: number, m: Match, gpu: boolean) {
  const o = fogs[i] ?? (fogs[i] = fog(gpu)),
    mat = o.material;
  o.visible = true;
  o.position.set(c.x, c.y, c.z);
  const age = m.elapsed - c.birth;
  if (mat instanceof T.ShaderMaterial) {
    o.scale.setScalar(3);
    const u = mat.uniforms;
    u.age.value = age;
    u.centre.value.copy(o.position);
    for (let j = 0; j < 8; j++) {
      const h = c.cuts[j];
      const v = u.holes.value[j];
      if (!h) {
        v.w = 0;
        continue;
      }
      v.set(h.x, h.y, h.z, Math.min(1, Math.max(0, h.end - m.elapsed) * 2));
      u.axes.value[j].set(h.dx, h.dy, h.dz);
    }
  } else {
    o.scale.setScalar(Math.min(1, age * 2) * 2.4);
    mat.side = T.DoubleSide;
    mat.opacity = Math.min(0.99, 10 - age);
  }
}
const counts = [0, 0, 0];
export function drawUtility(
  m: Match,
  root: T.Group,
  gpu: boolean,
  prime = false,
) {
  const u = m.utility;
  if (!batch.parent) root.add(batch);
  if (prime && !fogs.length) fogs.push(fog(gpu));
  if (prime && !shells[0].length) shells[0].push(model(0));
  for (const c of batch.children) c.visible = false;
  counts.fill(0);
  for (const g of u.airborne) {
    const list = shells[g.kind],
      i = counts[g.kind]++;
    const o = list[i] ?? (list[i] = model(g.kind));
    o.position.set(g.x, g.y, g.z);
    o.rotation.set(10 * g.fuse, 5 * g.fuse, 2 * g.fuse);
    o.visible = true;
  }
  for (let i = 0; i < u.clouds.length; i++) paint(u.clouds[i], i, m, gpu);
  for (let i = 0; i < u.pops.length; i++) {
    const pop = u.pops[i];
    if (!bursts[i]) {
      bursts[i] = new T.Mesh(
        sphere,
        new T.MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
      );
      batch.add(bursts[i]);
    }
    const o = bursts[i];
    o.visible = true;
    o.position.set(pop.x, pop.y, pop.z);
    o.scale.setScalar(0.15 + (m.elapsed + 0.32 - pop.end) * 3.6);
    o.material.color.setHex(pop.kind ? 0xffffff : 0xff8a31);
    o.material.opacity = Math.max(0, pop.end - m.elapsed) * 3;
  }
}
