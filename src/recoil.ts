import type { Gun } from './firearms.ts'

// Vertical impulse, horizontal impulse (milliradians), reversal period,
// phase, recovery per second. A fixed sequence makes counter-steering learnable.
export const patterns: Record<string, number[]> = {
  rif_ak47: [15, 13, 5.6, 0.18, 4.8],
  rif_m4a1: [11, 9, 4.3, -0.42, 5.7],
  rif_m4a1_s: [9, 7, 6.1, 0.36, 6.1],
  rif_galilar: [12, 12, 3.6, 0.21, 5.2],
  rif_famas: [10, 10, 3.1, -0.6, 5.8],
  rif_aug: [11, 7, 5.1, 0.55, 5.9],
  rif_sg556: [14, 11, 4.8, -0.29, 5],
  snip_awp: [74, 16, 4, 0.34, 4.2],
  snip_ssg08: [55, 11, 3, -0.49, 5.2],
  snip_scar20: [34, 9, 3.1, 0.8, 5.3],
  snip_g3sg1: [39, 12, 4.4, -0.58, 4.8],
  mach_m249: [16, 15, 6.7, 0.44, 4.9],
  mach_negev: [18, 16, 8, -0.32, 5.1],
  shot_nova: [42, 10, 3, 0.38, 5],
  shot_xm1014: [30, 13, 2.4, -0.7, 5.4],
  shot_mag7: [46, 14, 4, -0.45, 4.9],
  shot_sawedoff: [51, 17, 3, 0.73, 4.6],
  smg_mac10: [10, 12, 3, 0.3, 6.2],
  smg_mp9: [9, 9, 3.7, -0.48, 6.6],
  smg_mp5sd: [8, 6, 5.5, 0.25, 7],
  smg_mp7: [9, 7, 4.7, -0.25, 6.8],
  smg_ump45: [13, 10, 4.2, 0.65, 5.6],
  smg_p90: [8, 9, 6.3, -0.7, 6.4],
  smg_bizon: [9, 8, 7.2, 0.57, 6.7],
  pist_glock18: [17, 7, 3.2, 0.34, 7.8],
  pist_223: [19, 6, 4.7, -0.38, 7.5],
  pist_hkp2000: [20, 8, 3.9, 0.6, 7.3],
  pist_p250: [23, 8, 3.6, -0.71, 7],
  pist_elite: [18, 12, 1, 1.57, 7.6],
  pist_tec9: [24, 11, 2.8, 0.87, 6.5],
  pist_fiveseven: [21, 7, 4.5, 0.46, 7.1],
  pist_cz_75: [19, 13, 3.4, -0.28, 6],
  pist_deagle: [47, 14, 3, 0.63, 5.4],
  pist_revolver: [56, 18, 2, -0.56, 4.7],
}
export function impulse(g: Gun, i: number) {
  const [lift, width, period, phase] = patterns[g.id]
  const settle = g.id === 'mach_negev' ? Math.max(0.4, 1 - i * 0.043) : 1
  const ramp = g.automatic ? Math.min(i / 7, 1) : 0.3
  return [
    lift * (1 + ramp * 0.7 + 0.07 * Math.sin(i * 1.71)) * settle * 0.001,
    width * (0.32 + 0.68 * ramp) * Math.sin(phase + (i * Math.PI) / period) * settle * 0.001,
  ]
}
