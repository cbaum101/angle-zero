// Stable IDs for profile saves and the optional tail of the peer handshake.
// Color multiplication preserves the original texture, wear and normal map.
export const uniforms = [
  ['Issued', '#ffffff'],
  ['Glacial', '#a6dfff'],
  ['Copper', '#ffb58c'],
  ['Reed', '#b9deb1'],
  ['Lilac', '#dec1ff'],
  ['Ember', '#ff96ad'],
  ['Slate', '#a9afc1'],
]
export const trims = [
  ['Graphite', '#ffffff'],
  ['Brass', '#ffbc60'],
  ['Cobalt', '#73b8ff'],
  ['Jade', '#71ffc1'],
  ['Crimson', '#ff646b'],
]
export function dyeIndex(id: unknown, list: string[][]) {
  return typeof id === 'number' && Number.isInteger(id) && id >= 0 && id < list.length ? id : 0
}
