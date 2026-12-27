const obstacle = (kind: string, x: number, z: number, w: number, h: number, d: number) => ({
  kind,
  x,
  z,
  w,
  h,
  d,
})
export const depotBoxes = [
  obstacle('wall', -15, 7, 6, 8, 0.4),
  obstacle('wall', 0, 7, 12, 8, 0.4),
  obstacle('wall', 15, 7, 6, 8, 0.4),
  obstacle('van', 2, 14, 2.6, 2.55, 6),
  obstacle('crate', -10, 16, 3, 1.75, 3),
  obstacle('crate', 12, 14, 2, 1.8, 4),
  obstacle('rack', -8, -6, 3, 4, 10),
  obstacle('rack', 8, -6, 3, 4, 10),
  obstacle('crate', -1, -13, 4, 2.35, 2),
  obstacle('crate', 11, -17, 3, 1.7, 2),
  obstacle('crate', -10, -17, 3, 1.7, 2),
  obstacle('crate', -12, 2, 2, 1.4, 2),
  obstacle('crate', 12, 2, 2, 1.4, 2),
  obstacle('generator', 0, -5, 0.95, 1.2, 0.85),
  obstacle('forge', 0, -21, 2.6, 2.4, 1.6),
]
export const shops = [
  { x: -17.9, z: 0, yaw: Math.PI / 2, id: 'smg_mp5sd', price: 500, label: 'MP5-SD' },
  { x: 17.9, z: -12, yaw: -Math.PI / 2, id: 'rif_ak47', price: 1200, label: 'AK-47' },
  { x: 0, z: 7.3, yaw: 0, id: 'shot_nova', price: 750, label: 'Nova' },
  { x: -17.9, z: 15, yaw: Math.PI / 2, id: 'mach_m249', price: 1800, label: 'M249' },
  { x: 0, z: -20.2, yaw: 0, id: 'forge', price: 2000, label: 'Overdrive' },
]
