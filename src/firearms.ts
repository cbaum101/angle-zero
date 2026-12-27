// Original game tuning. No weapon script files were supplied.
export const classes = ['Rifles', 'Precision', 'Heavy', 'Shotguns', 'SMGs', 'Pistols'] as const
type Category = (typeof classes)[number]
export type Gun = {
  id: string
  name: string
  category: Category
  slot: number
  mag: number
  reserve: number
  interval: number
  damage: number
  reload: number
  speed: number
  kick: number
  automatic: boolean
}
type Row = [string, string, number, number, number, number, number, number, number, boolean?]
const rows: Record<Category, Row[]> = {
  Rifles: [
    ['rif_ak47', 'AK-47', 30, 90, 60 / 0.097, 26, 2.05, 5, 1],
    ['rif_m4a1', 'M4A4', 30, 90, 60 / 0.097, 26, 2.05, 5, 1],
    ['rif_m4a1_s', 'M4A1-S', 20, 80, 600, 31, 2.1, 5.03, 0.77],
    ['rif_galilar', 'Galil AR', 35, 90, 650, 29, 2.6, 4.87, 1.23],
    ['rif_famas', 'FAMAS', 25, 90, 675, 28, 2.4, 5.09, 0.94],
    ['rif_aug', 'AUG', 30, 90, 610, 30, 3.1, 4.92, 0.93],
    ['rif_sg556', 'SG 553', 30, 90, 550, 34, 2.65, 4.86, 1.18],
  ],
  Precision: [
    ['snip_awp', 'AWP', 5, 20, 60 / 1.28, 112, 2.85, 5.45, 1, false],
    ['snip_ssg08', 'SSG 08', 10, 90, 55, 84, 2.7, 5.63, 0.87, false],
    ['snip_scar20', 'SCAR-20', 20, 90, 240, 60, 2.9, 5.15, 0.59, false],
    ['snip_g3sg1', 'G3SG1', 20, 90, 235, 62, 3.3, 5.12, 0.64, false],
  ],
  Heavy: [
    ['mach_m249', 'M249', 100, 200, 740, 29, 5, 4.55, 1.5],
    ['mach_negev', 'Negev', 150, 300, 800, 26, 5.5, 4.22, 1.4],
  ],
  Shotguns: [
    ['shot_nova', 'Nova', 8, 32, 68, 94, 3.35, 5.24, 2.1, false],
    ['shot_xm1014', 'XM1014', 7, 32, 170, 58, 3.2, 5.1, 1.85],
    ['shot_mag7', 'MAG-7', 5, 32, 72, 95, 2.45, 5.19, 2.25, false],
    ['shot_sawedoff', 'Sawed-Off', 7, 32, 70, 97, 3.55, 5.34, 2.45, false],
  ],
  SMGs: [
    ['smg_mac10', 'MAC-10', 30, 100, 800, 23, 2.05, 5.78, 0.92],
    ['smg_mp9', 'MP9', 30, 120, 850, 21, 1.95, 5.83, 0.9],
    ['smg_mp5sd', 'MP5-SD', 30, 120, 750, 24, 2.3, 5.66, 0.71],
    ['smg_mp7', 'MP7', 30, 120, 745, 25, 2.55, 5.51, 0.82],
    ['smg_ump45', 'UMP-45', 25, 100, 600, 30, 2.33, 5.48, 1.04],
    ['smg_p90', 'P90', 50, 100, 840, 23, 3.1, 5.45, 0.93],
    ['smg_bizon', 'PP-Bizon', 64, 120, 740, 21, 2.7, 5.57, 0.81],
  ],
  Pistols: [
    ['pist_glock18', 'Glock-18', 20, 120, 400, 28, 1.7, 6, 0.79, false],
    ['pist_223', 'USP-S', 12, 24, 350, 35, 1.75, 6, 0.85, false],
    ['pist_hkp2000', 'P2000', 13, 52, 350, 34, 1.7, 6, 0.86, false],
    ['pist_p250', 'P250', 13, 26, 390, 36, 1.8, 6.02, 0.91, false],
    ['pist_elite', 'Dual Berettas', 30, 120, 510, 28, 3.35, 5.94, 1, false],
    ['pist_tec9', 'Tec-9', 18, 90, 440, 32, 2.17, 6.09, 1.18, false],
    ['pist_fiveseven', 'Five-SeveN', 20, 100, 390, 31, 1.91, 6.04, 0.86, false],
    ['pist_cz_75', 'CZ75-Auto', 12, 12, 600, 28, 2.63, 5.98, 1.42],
    ['pist_deagle', 'Desert Eagle', 7, 35, 265, 55, 2.12, 5.88, 1.82, false],
    ['pist_revolver', 'R8 Revolver', 8, 8, 92, 80, 2.45, 5.73, 2.1, false],
  ],
}
export const guns: Gun[] = classes.flatMap((category) =>
  rows[category].map(([id, name, mag, reserve, rpm, damage, reload, speed, kick, automatic = true]) => ({
    id,
    name,
    category,
    mag,
    reserve,
    interval: 60 / rpm,
    damage,
    reload,
    speed,
    kick,
    automatic,
    slot: +(category === 'Pistols'),
  })),
)

// Quick picks and the full wheel resolve to the same gun and magazine.
const getGun = (id: string) => guns.find((g) => g.id === id)!
export const primaries = ['rif_ak47', 'rif_m4a1', 'snip_awp', 'snip_awp'].map(getGun)
export const pistols = ['pist_223', 'pist_glock18'].map(getGun)
