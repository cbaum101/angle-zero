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

// Origin is at the foot of the machine, front is local +Z.
export const perks = [
  {
    id: 'jug',
    label: 'Jugger-Nog',
    price: 2500,
    x: -13,
    z: -20.86,
    yaw: 0,
    tint: 0xd94333,
    effect: '+150 health',
  },
  {
    id: 'speed',
    label: 'Speed Cola',
    price: 3000,
    x: -5,
    z: -20.86,
    yaw: 0,
    tint: 0x23ae71,
    effect: 'Reload and rebuild 50% faster',
  },
  {
    id: 'tap',
    label: 'Double Tap',
    price: 2000,
    x: 5,
    z: -20.86,
    yaw: 0,
    tint: 0xe98a22,
    effect: 'Two projectiles · +33% fire rate',
  },
  {
    id: 'revive',
    label: 'Quick Revive',
    price: 500,
    x: 13,
    z: -20.86,
    yaw: 0,
    tint: 0x37bdea,
    effect: 'Self-revive',
  },
]
export const mystery = { id: 'box', label: 'Mystery Box', price: 950, x: 0, z: 20.42, yaw: Math.PI }
shops.push(...perks, mystery)
depotBoxes.push(
  ...perks.map((p) => obstacle('soda', p.x, p.z - 0.5, 1.22, 2.36, 1)),
  obstacle('box', 0, 21.04, 2.74, 1.03, 1.24),
)

export const survivalSites = ['Depot 17', 'Last Broadcast', 'Signal Vault']
export const survivalScenes = [4, 14, 15]
const shared = depotBoxes.filter((b) => ['generator', 'forge', 'soda', 'box'].includes(b.kind))
export const survivalGeometry = [
  depotBoxes,
  [
    ...shared,
    // Mock homes along a divided avenue. Keep a loop through both
    // backyards and a completely separate cross-street behind the bus.
    obstacle('house', -9, -7.6, 8, 5.9, 8),
    obstacle('house', 9, -7.6, 8, 5.9, 8),
    obstacle('bus', -1, 10, 10.4, 3.2, 2.7),
    obstacle('bus', 11, 13, 7, 3.2, 2.7),
    obstacle('crate', -12, 14, 3, 1.4, 3),
    obstacle('crate', 9, 2, 2.2, 1.9, 1.8),
    obstacle('crate', -11, 2, 2.2, 1.9, 1.8),
    obstacle('crate', 0, -13.5, 3, 1.7, 2),
  ],
  [
    ...shared,
    // Excavated shelter. Broken concrete blast walls form switchbacks
    // around the generator, with gaps leading to the rear service loop.
    ...[-1, 1].flatMap((side) => [
      obstacle('concrete', side * 8, -13, 8, 5, 0.86),
      obstacle('concrete', side * 7, -7, 0.93, 5, 6.6),
      obstacle('concrete', side * 10, 4, 0.85, 5, 8),
      obstacle('concrete', side * 9, 13.2, 9.2, 5, 0.98),
      obstacle('crate', side * 13, -6, 3, 1.26, 2.8),
      obstacle('crate', side * 4, 7, 2.5, 1.4, 2),
    ]),
    obstacle('concrete', 0, 10, 4, 5, 0.86),
    obstacle('crate', 0, -14, 3, 1.7, 2),
  ],
]
// The southern wall outlines move to the front of the bus and blast wall.
export function shopsAt(site: number) {
  if (!site) return shops
  return shops.map((s) => (s.id === 'shot_nova' ? { ...s, z: site === 1 ? 11.45 : 10.51 } : s))
}
