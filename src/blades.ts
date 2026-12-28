// Permanent save ids: the original three also index the twelve collectible cards.
export const bladeNames = [
  'M9 Bayonet', 'Karambit', 'Butterfly', 'Flip Knife', 'Gut Knife', 'Huntsman',
  'Falchion', 'Paracord', 'Shadow Daggers', 'Nomad', 'Stiletto', 'Talon', 'Ursus', 'Kukri',
] as const
// Arsenal slots 5–7 already belong to the AWP, glove and M4A1-S panels.
export const bladeSlot = (kind: number) => kind < 3 ? kind + 2 : kind + 5
export const bladeKind = (slot: number) => slot < 5 ? slot - 2 : slot - 5
export const daggerKind = 8

// Original edge stations in millimetres, ordered point to tang. Each triple
// sets the fore-aft position and the two boundaries of the sharpened profile.
const stations: number[][][] = [
  [[-153,13,13],[-126,17,1],[-92,21,-12],[-63,23,-16],[-11,19,-15],[7,14,-10]],
  [[-167,5,5],[-146,18,-12],[-138,14,-17],[-132,7,-20],[-127,18,-23],[-118,24,-26],[-85,29,-28],[-40,25,-22],[6,16,-13]],
  [[-205,22,22],[-170,23,-8],[-145,25,-26],[-116,18,-26],[-92,27,-26],[-54,26,-21],[-21,30,-19],[4,22,-18]],
  [[-161,2,2],[-149,14,-9],[-110,27,-18],[-76,26,-18],[-32,16,-16],[6,13,-11]],
  [[-192,1,1],[-146,21,-12],[-126,22,-18],[-47,21,-18],[-22,18,-14],[5,19,-14]],
  [[-119,0,0],[-70,18,-18],[-30,22,-22],[-19,15,-15],[0,11,-11],[12,10,-10]],
  [[-163,7,7],[-127,24,-15],[-96,26,-19],[-50,21,-19],[-21,17,-16],[5,16,-11]],
  [[-191,1,1],[-139,11,-9],[-54,12,-10],[-11,11,-10],[5,11,-10]],
  [[-140,-89,-89],[-136,-56,-70],[-125,-25,-50],[-101,3,-25],[-69,22,-11],[-29,29,-7],[5,20,-12]],
  [[-175,7,7],[-141,21,-19],[-128,21,-21],[-30,21,-21],[-15,17,-16],[4,13,-15]],
  [[-238,-42,-42],[-222,-14,-50],[-196,4,-54],[-160,22,-43],[-122,30,-23],[-80,27,-12],[-53,23,-10],[-19,19,-16],[6,16,-16]],
]
export function edgeStations(id: number) {
  return stations[id - 3].map(station => station.map(v=>v * .001))
}
