import {plantedPack} from './props20'
import * as T from 'three'
import type { Match } from './sim'

function marker(letter: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')!
  c.strokeStyle = c.fillStyle = '#ff9a41'
  c.lineWidth = 10
  c.beginPath()
  c.arc(256, 256, 248, 0, Math.PI * 2)
  c.setLineDash([64, 12])
  c.stroke()
  c.lineWidth = 3
  c.setLineDash([])
  c.beginPath()
  c.arc(256, 256, 226, 0, Math.PI * 2)
  c.stroke()
  c.font = '900 235px sans-serif'
  c.textAlign = 'center'
  c.fillText(letter, 256, 339)
  c.font = 'bold 32px sans-serif'
  c.fillText('S I T E', 256, 150)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const mesh = new T.Mesh(
    new T.PlaneGeometry(4, 4),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  )
  mesh.rotation.x = -Math.PI / 2
  return mesh
}
function create() {
  const root = new T.Group()
  const labels = [marker('A'), marker('B')]
  const pack = plantedPack()
  const indicator = new T.Mesh(new T.BoxGeometry(.059,.012,.026),new T.MeshStandardMaterial({color:0xff4411}))
  indicator.position.set(0,.185,0)
  pack.add(indicator)
  root.add(...labels, pack)
  return { root, labels, pack, indicator }
}
let fx: ReturnType<typeof create> | undefined
export function drawObjective(m: Match, world: T.Scene) {
  const o = m.objective
  if (!o) {
    fx?.root.removeFromParent()
    return
  }
  fx ??= create()
  const { root, labels, pack, indicator } = fx
  if (root.parent !== world) world.add(root)
  labels.forEach((p, i) => p.position.set(o.sites[i].x, (o.sites[i].y??0)+0.013, o.sites[i].z))
  const at = o.bomb ?? o.drop
  pack.visible = !!at
  if (!at) return
  pack.position.set(at.x, (at.y??0)+0.015, at.z)
  indicator.material.emissive.setHex(o.planted ? 0xff1900 : 0xffbb1c)
  indicator.material.emissiveIntensity = o.planted && m.clock % (0.25 + (m.clock > 10 ? 0.45 : 0)) < 0.13 ? 5 : 0.5
}
