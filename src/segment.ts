import * as T from 'three'
// Match the bind-pose vector of each leg segment to its target, keeping the
// calf and padded thigh joined as the knee flexes. Units are millimeters.
const from = new T.Vector3(),
  to = new T.Vector3()
export function segment(
  mesh: T.Object3D,
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
  side: number,
  thigh: boolean,
) {
  const bindY = thigh ? -409 : -394
  const bindX = side * (thigh ? 53 : 36)
  const bindZ = thigh ? (side < 0 ? 105 : -22) : -83
  const sy = Math.max(
    0.5,
    Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - bindX * bindX - bindZ * bindZ)) / -bindY,
  )
  mesh.position.set(x, y, z)
  mesh.scale.y = sy
  mesh.quaternion.setFromUnitVectors(
    from.set(bindX, bindY * sy, bindZ).normalize(),
    to.set(dx, dy, dz).normalize(),
  )
}
