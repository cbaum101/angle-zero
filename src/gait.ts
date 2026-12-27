// Models face +Z after a half-turn relative to the view.
export class Gait {
  x=0
  z=0
  phase=0
  update(dt:number,yaw:number,vx:number,vz:number,ground=true){
    const speed=ground?Math.hypot(vx,vz):0
    const scale=speed>.04?1/Math.max(speed,4.5):0
    const k=1-Math.exp(-18*dt)
    const s=Math.sin(yaw),c=Math.cos(yaw)
    this.x+=((s*vz-c*vx)*scale-this.x)*k
    this.z+=(-(s*vx+c*vz)*scale-this.z)*k
    this.phase=(this.phase+dt*Math.min(18,3.25*speed))%(2*Math.PI)
  }
}
