// Original vector cards. Crates use three projected planes sharing the same edges.
// In the reel each finish is drawn once into a local sprite, then instanced by <use>.
const marks = [
  'M-7 15C-20 8-15-1-9-8L-10 1Q-3-4-6-17C14-7 1 0 10-5L14-10Q22 8 5 15Q10 9 2 1Q3 9-4 8Z',
  'M-19-11H18L10-5H-8ZM-10-2H9L4 3H-2ZM-3 7L14-2L3 15Z',
  'M12-11A16 16 0 1 0 13 10A12 12 0 1 1 12-11M-20 6L19-7L9-1Z',
  'M-2-15H-10L-17-7V6L-7 15L-2 8L-11 1H-2ZM2-8L11-1H2V15H10L17 7V-6L7-15Z',
  'M-18 4L-6-12L-1-3L-8 5ZM-6 5L5-16L18 5H8L4-3L4 5ZM-12 8H10L-4 16Z',
  'M-16 14L0-16L16 14H9L0-3L-9 14ZM-5 14L0 4L5 14ZM-18-13L-9-8L-16-5ZM18-13L9-8L16-5Z',
  'M-13 11Q-24-15 13-15L-6-2H2L-10 7L18-9Q18 15-8 15L5 5Z',
  'M-19-14L-6-9L1-1L8-9L19-14L12 1L3 3L7 7L0 16L-7 7L-3 3L-12 1ZM-2-10L0-17L3-10L0-5Z',
  'M-19-10L-8-3L0-16L8-3L19-10L14 6H-14ZM-12 9H12L9 13H-9Z',
  'M0-19L5-5L19 0L5 5L0 19L-5 5L-19 0L-5-5ZM-14-14L-7-10L-10-7ZM14-14L7-10L10-7ZM14 14L7 10L10 7ZM-14 14L-7 10L-10 7Z',
  'M-16 10L0-17L16 10H9L0-5L-9 10ZM-5 4H5L1 11H-9Z',
]
const seq = (n: number, fn: (i: number) => string) => Array.from({ length: n }, (_, i) => fn(i)).join('')
const path = (fill: string, d: string, attrs = '') => `<path fill="${fill}" d="${d}" ${attrs}/>`
const gradient = (id: string, colors: string[], direction = 'x2="0" y2="1"') =>
  `<linearGradient id="${id}" ${direction}>${colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`
const svg = (h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="0 0 280 ${h}" style="stroke:none;fill:none;width:100%;height:100%;pointer-events:none">${body}</svg>`
const metal = ['#e9f4ff', '#626d7b', '#272b33', '#151a22', '#454a55', '#161922']
let serial = 0
export function crate(index: number, color: string): string {
  const id = 'azcrate' + ++serial + '_'
  const ink = /^#[0-9a-f]{6}$/i.test(color) ? color : '#ff9236'
  const tint = (v: number) =>
    '#' +
    seq(3, (i) => {
      const c = parseInt(ink.slice(1 + 2 * i, 3 + 2 * i), 16)
      return Math.round(c + (v > 0 ? 255 - c : c) * v)
        .toString(16)
        .padStart(2, '0')
    })
  const f = (key: string) => 'url(#' + id + key + ')'
  const definitions =
    gradient(id + 'front', [tint(-0.45), ink, tint(-0.18), tint(-0.46)], 'x1="0" y1="0" x2=".6" y2="1"') +
    gradient(id + 'side', [tint(-0.63), tint(-0.37), tint(-0.56), tint(-0.72)], 'x2="1" y2=".65"') +
    gradient(id + 'lid', [tint(0.65), ink, tint(0.26)], 'x2=".65" y2=".7"') +
    gradient(id + 'rib', [tint(-0.5), tint(0.48), ink, tint(-0.32), tint(-0.68)], '') +
    gradient(id + 'steel', metal) +
    gradient(id + 'clasp', ['#19222f', '#535e6d', '#0a1015', '#374354', '#161820'], '') +
    gradient(id + 'badge', ['#364252', '#0b1018', '#19242f'], 'x2=".5" y2="1"') +
    `<radialGradient id="${id}shade"><stop stop-color="#02050a" stop-opacity=".94"/><stop offset="1" stop-opacity="0"/></radialGradient>`
  const clasp = `<path fill="#070b13" d="M0 0H19V33L15 37H4L0 33Z"/>
    <rect x="1" y="1" width="17" height="33" rx="2" fill="${f('clasp')}"/>
    <path fill="${f('steel')}" d="M2 3H17V10H2ZM3 13H16V31H3Z"/>
    <path fill="#a7bfd0" d="M4 12H15V13H4ZM5 29H14V30H5Z"/>
    <path fill="${ink}" d="M7 18H12V25H7Z"/>`
  const bumper = `<path fill="${f('rib')}" d="M0 0H13V19H0ZM0 25H13V90H0Z"/>
    <path fill="#0a1018" d="M0 0H14V13H0ZM0 78H14V92H0Z"/>
    <path fill="${f('steel')}" d="M1 0H14V5H1ZM1 78H14V83H1Z"/>
    <path fill="#82909f" d="M5 7H8V10H5ZM5 86H8V89H5Z"/>`
  const body = (side: boolean) => {
    const w = side ? 80 : 160
    return `<rect width="${w}" height="92" fill="${f(side ? 'side' : 'front')}"/>
      <path fill="#0b111a" d="M0 19H${w}V26H0ZM0 88H${w}V92H0Z"/>
      <path fill="#fff" opacity=".58" d="M0 0H${w}V2H0ZM0 26H${w}V27H0Z"/>
      <path fill="#000" opacity=".36" d="M0 15H${w}V20H0ZM0 85H${w}V89H0Z"/>
      ${[0, w - 13].map((x) => `<g transform="translate(${x} 0)">${bumper}</g>`).join('')}`
  }
  const plate = `<g transform="translate(80 55)">
    <path fill="#030713" opacity=".4" d="M0-29L28-13V20L0 35L-28 20V-13Z"/>
    <path fill="${f('badge')}" stroke="${tint(0.42)}" d="M0-31L27-16V16L0 31L-27 16V-16Z"/>
    <path fill="none" stroke="${ink}" d="M0-26L23-13V13L0 26L-23 13V-13Z"/>
    ${path(tint(0.69), marks[index] || marks[10])}</g>`
  const stripe =
    index % 2 === 0
      ? 'M14 70L46 38H57L14 81ZM104 71L146 29V40L116 71ZM119 71L146 44V47L122 71Z'
      : 'M14 54L41 81H53L14 42ZM14 58L37 81H33L14 62ZM108 34L146 72V61L119 34Z'
  return svg(
    180,
    `<defs>${definitions}</defs>
    <ellipse cx="142" cy="144" rx="140" ry="33" fill="${f('shade')}"/>
    <path fill="#03060a" opacity=".68" d="M16 136L179 170L266 130L118 105Z"/>
    <g transform="matrix(1 .1625 0 1 20 46)">
      ${body(false)}${path('#141821', stripe, 'opacity=".8"')}
      <path fill="${f('rib')}" d="M42 25H49V87H42ZM111 25H118V87H111Z"/>
      <path stroke="#fff" opacity=".42" d="M14 83H40M120 83H146"/>
      ${plate}
      <g transform="translate(21 5)">${clasp}</g><g transform="translate(120 5)">${clasp}</g>
      <rect x="121" y="73" width="21" height="8" fill="#e8e5da"/>
      <path stroke="#15161c" d="M123 77H140" stroke-width="5" stroke-dasharray="1 1 3 1 1 2"/>
      <path stroke="#111620" stroke-width="5" d="M17 9H145" stroke-dasharray="3 2" opacity=".36"/>
    </g>
    <g transform="matrix(1 -.4625 0 1 180 72)">
      ${body(true)}
      <path fill="#0d141c" d="M18 37H62V68H18Z"/>
      <path fill="${f('steel')}" d="M16 40H64V63H55V49H25V63H16Z"/>
      <path fill="${tint(-0.64)}" d="M27 53H53V65H27Z"/>
      <path stroke="${ink}" stroke-width="4" d="M19 76H61" stroke-dasharray="5 3"/>
      <rect width="80" height="92" fill="#030b14" opacity=".23"/>
    </g>
    <g transform="matrix(1 .1625 1 -.4625 20 46)">
      <rect width="160" height="80" fill="${f('lid')}"/>
      <rect x="6" y="6" width="148" height="68" rx="5" stroke="${tint(-0.38)}"/>
      ${[12, 26, 40, 109, 123, 137].map((x) => `<path fill="${f('rib')}" d="M${x} 9h11v62h-11Z"/>`).join('')}
      <rect x="55" y="12" width="50" height="53" rx="6" fill="${tint(-0.44)}"/>
      <path fill="#0c131b" d="M56 18H69V60H56ZM91 18H104V60H91Z"/>
      <path fill="${f('steel')}" d="M59 25H101V49H94V39H66V49H59Z"/>
      <path fill="#121b26" d="M0 0H14V16H0ZM146 0H160V16H146ZM0 64H14V80H0ZM146 64H160V80H146Z"/>
      <path stroke="#fff" stroke-width="2.5" d="M14 1H146M12 79H146" opacity=".74"/>
    </g>`,
  )
}
const paintPacks = [
  ['#24120e', '#bd4215', '#ff8b37', '#ffedbb'],
  ['#101928', '#daf6ff', '#07c0e3', '#668fa9'],
  ['#490730', '#ee157d', '#32ffe3', '#fff3fc'],
  ['#1e1f20', '#625c52', '#ffcf03', '#fff7ae'],
  ['#290715', '#ae0826', '#ff2741', '#fffbef'],
  ['#090e2b', '#2f2d78', '#f3b54b', '#ffecb2'],
]
const jewels = [
  ['#160f50', '#7730fb', '#eb7dff', '#cdffff'],
  ['#480520', '#eb0736', '#ff7061', '#ffe4b9'],
  ['#032835', '#00ba7f', '#81ffc3', '#edffd6'],
  ['#0c1052', '#1d58f5', '#24d2ff', '#d6faff'],
]
function printPattern(n: number, key: string) {
  const [shadow, panel, accent, lace] = paintPacks[n]
  const patterns = [
    path(shadow, 'M0 8L19 0L36 9V22L19 30L0 23ZM36 22L53 14L72 22V28H36Z') +
      path(accent, 'M0 22L35 7L31 13L72 0L26 21L30 16L0 27Z'),
    path(shadow, 'M0 5L31 28L42 8L60 26H0ZM58 0L72 16V0Z') +
      path(accent, 'M2 0L12 19L33 7L19 22L72 11V0L61 8L26 1L11 11Z'),
    path(shadow, 'M0 3H24V6H0ZM5 12H46V21H56V24H5ZM47 0H61V16H47Z') +
      path(accent, 'M22 0L25 8L37 6L30 13L34 23L21 15L12 24L14 14L5 8L18 9ZM47 20H72V24H47Z') +
      path(lace, 'M39 6H60V10H39ZM52 17H71V19H52ZM0 20H8V22H0Z'),
    path(shadow, 'M0 0H20L0 24ZM19 28L44 0H56L33 28Z') +
      path(accent, 'M6 28L29 0H38L15 28H6ZM36 28L61 0H72V10L55 28Z') +
      path(lace, 'M60 28L72 15V22L66 28Z'),
    '<path fill="none" stroke="' +
      shadow +
      '" stroke-width="4" d="M0 9H18L25 2H60L67 9H72M0 26H30L43 15H72"/><path fill="none" stroke="' +
      accent +
      '" stroke-width="5" d="M0 17H22L30 9L34 24L39 4L46 17H72"/><path stroke="' +
      lace +
      '" fill="none" d="M0 17H22L30 9L34 24L39 4L46 17H72"/>',
    path(shadow, 'M0 19Q18 1 36 15T72 19V28H0ZM2 0H54L48 6H0Z') +
      '<path fill="none" stroke="' +
      accent +
      '" stroke-width="2.5" d="M0 19Q18 1 36 15T72 19M0 24Q18 6 36 20T72 24"/>' +
      path(lace, 'M48 1L50 8L57 10L50 12L48 18L46 12L40 10L46 8Z'),
  ]
  return `<pattern id="${key}print" width="72" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(-8) scale(.72)"><rect width="72" height="28" fill="${panel}"/>${patterns[n]}</pattern>`
}
// Preview a universal finish on a different weapon for each collection card.
// These shapes are only illustrations. The finish still equips on any gun.
function firearm(id: number, k: string, accent: string) {
  const steel = 'url(#' + k + 'steel)'
  const paint = 'url(#' + k + 'print)'
  const edge = '#0a101b'
  const shell = (d: string) => path(paint, d, 'stroke="' + edge + '" stroke-width="1.4"')
  const steelwork = (d: string) => path(steel, d, 'stroke="' + edge + '"')
  const groove = (d: string, width = 2, ink = edge) =>
    '<path fill="none" stroke="' + ink + '" stroke-width="' + width + '" d="' + d + '"/>'
  const light = (d: string) => groove(d, 1, '#e7faff')
  const pins = (...positions: [number, number][]) =>
    positions.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="${steel}" stroke="${edge}"/>`).join('')
  const ribs = (x: number, y: number, count: number, spacing: number, length: number, slant = 0) =>
    seq(count, (i) => groove(`M${x + spacing * i} ${y}l${slant} ${length}`, 3))
  const guard = (x: number, y: number) => `<g transform="translate(${x} ${y})">
    ${groove('M0 0L6 14H24L29 0', 3, '#65778d')}${groove('M16 0Q10 9 19 10', 3)}</g>`
  const tilt = (body: string, angle = -12) => `<g transform="rotate(${angle} 140 68)">${body}</g>`
  switch (id) {
    case 1: // Polar Static, precision rifle
      return tilt(
        steelwork('M117 53H258V63H117ZM245 50H273V66H245ZM6 49H18V91H6ZM107 73H134V98H107Z') +
          shell('M13 49H25L39 53H157L169 60V73H139L135 79H103L100 73H76L70 78L65 97H49L51 76L45 72L14 89Z') +
          path(edge, 'M16 64H40L20 76H16ZM112 80H129V94H112Z') +
          guard(73, 73) +
          steelwork('M28 45H58L63 52H28ZM65 45H131V54H65ZM74 31H85V46H74ZM112 31H123V46H112Z') +
          steelwork('M45 22H69L75 26H118L136 18H152V40H136L118 34H75L69 38H45ZM89 19H102V27H89Z') +
          path(
            edge,
            'M49 22H56V38H49ZM65 22H69V38H65ZM75 24H84V37H75ZM112 24H121V37H112ZM141 18H145V40H141ZM72 54H116V61H72Z',
          ) +
          path(accent, 'M149 20H152V38H149ZM85 47H120V50H85ZM217 54H222V62H217Z') +
          steelwork('M71 53H109V57H78L70 65H66ZM143 73H152L177 101L175 105L148 82L140 104H135Z') +
          '<circle cx="66" cy="64" r="5" fill="' +
          steel +
          '" stroke="' +
          edge +
          '"/>' +
          '<circle cx="96" cy="30" r="7" fill="' +
          steel +
          '" stroke="' +
          edge +
          '"/>' +
          ribs(251, 53, 4, 5, 9, -2) +
          ribs(121, 63, 7, 5, 6) +
          light('M15 50H25M36 54H65M47 23H62M122 25L136 19H148M170 54H244M111 78H132') +
          pins([45, 62], [60, 86], [96, 30], [157, 66]),
        -10,
      )
    case 2: // Pink Noise, heavy sidearm
      return tilt(
        steelwork('M54 31H211L221 39V59H54ZM56 26H74V33H56ZM193 24H205V32H193ZM47 44L56 50V36H47Z') +
          groove('M110 63L111 88H152Q162 88 160 64', 6, '#4b5264') +
          groove('M132 67Q126 81 141 82', 5) +
          shell('M51 32H205L214 40V54H51ZM45 56H211V67H120L106 77L93 117H52L70 73L65 66H45Z') +
          steelwork('M58 80L66 73H103L86 116H47ZM43 115H97V122H41ZM153 33H184V43H153Z') +
          shell('M66 79H95L82 110H53Z') +
          path(edge, 'M53 49H211V54H53ZM162 62H211V67H162ZM79 57H100V63H79Z') +
          ribs(63, 35, 6, 5, 15, -5) +
          ribs(190, 37, 3, 5, 13, -4) +
          groove('M106 59H135M59 118H86', 3, accent) +
          light('M53 33H151M155 33H184M82 48H211M53 56H209M68 78H94M48 115H94') +
          pins([70, 60], [115, 61], [73, 84], [77, 105]),
        -10,
      )
    case 3: // Solar Rift, pump shotgun
      return tilt(
        steelwork('M78 46H273V56H78ZM104 56H253V67H104ZM256 42H262V48H256ZM8 50H15V94H8Z') +
          guard(85, 68) +
          shell('M15 50H46L51 54H80V69L57 71L14 94ZM78 46H137V71H78ZM143 51H212L221 58V73H139V57Z') +
          steelwork('M90 50H128V60H90ZM137 52H145V73H137ZM216 54H223V72H216ZM235 47H244V66H235Z') +
          path(edge, 'M16 85L56 66L79 64V69L57 71L16 92ZM79 67H137V72H79Z') +
          ribs(150, 54, 9, 7, 16, -3) +
          seq(
            5,
            (i) =>
              `<g transform="translate(${24 + i * 9} 51) rotate(7)">${steelwork('M0 0H7V22H0Z')}${path(accent, 'M0 0H7V5H0Z')}</g>`,
          ) +
          light('M15 50H44M79 46H137M145 51H212M138 47H234M224 57H235M245 47H272') +
          pins([83, 58], [132, 57], [103, 64]),
      )
    case 4: // Blood Circuit, compact SMG
      return tilt(
        groove('M12 84L65 65H89M12 94V44H86', 8, '#354153') +
          light('M12 41H84M14 80L63 62') +
          steelwork('M6 38H18V95H6ZM200 45H259V59H200ZM231 42H263V62H231ZM75 36H98V51H75ZM179 34H207V49H179Z') +
          guard(112, 66) +
          shell(
            'M72 39H194L207 47V72H168L163 81H135L131 70H112L102 103H81L91 73H72ZM137 79H161L176 118L151 122ZM193 45H228V65H193Z',
          ) +
          steelwork('M99 40V24H133L140 40ZM82 44H167V53H82ZM149 120L176 115L180 122L151 127Z') +
          path(edge, 'M104 38V28H128L132 38ZM82 70H111L106 81H90ZM145 79L156 113L149 114L139 79ZM193 58H227V65H193Z') +
          ribs(198, 47, 6, 5, 11) +
          ribs(240, 45, 5, 5, 14, -4) +
          groove('M108 29H119M84 49H110M148 83L159 110', 3, accent) +
          light('M73 40H96M135 40H193M197 46H226M234 43H261M91 74L84 100M161 82L174 114') +
          pins([79, 61], [118, 62], [178, 49], [154, 72]),
      )
    case 5: // Night Tide, suppressed carbine
      return tilt(
        steelwork('M28 47H81V58H28ZM162 48H230V56H162ZM200 42H274V62H200ZM94 65L83 101L68 97L77 65Z') +
          guard(88, 66) +
          shell('M9 42H55V57L40 58L9 88ZM67 40H139V70H107L102 65H68ZM111 70H136L154 104L132 112ZM140 39H185V65H140Z') +
          steelwork('M4 41H11V88H4ZM65 42V23H111L126 42ZM178 39L186 23H191V49H178ZM126 110L153 100L156 106L131 116Z') +
          path(edge, 'M77 30H107L114 39H77ZM75 46H120V54H75ZM14 75L19 57H33ZM112 70H136L139 77H117Z') +
          ribs(146, 41, 7, 5, 22) +
          ribs(203, 43, 3, 4, 18) +
          ribs(117, 76, 3, 6, 26, 13) +
          groove('M64 59H107M214 45H219V60M258 43V61', 3, accent) +
          light('M10 43H53M68 24H110M68 41H134M139 40H179M215 43H273M190 49H199M95 46H118') +
          pins([25, 50], [78, 61], [129, 59], [89, 32]),
      )
    default:
      return gun(k, accent)
  }
}
function gun(k: string, accent: string) {
  return `<g transform="translate(5 5) rotate(-13 140 65)">
    <path fill="url(#${k}steel)" d="M183 45H255V55H183ZM242 43H272V57H242ZM210 39L220 32V28H225V46H210ZM163 38H218V42H163Z"/>
    <path stroke="#141b25" stroke-width="4" d="M245 51H271" stroke-dasharray="3 3"/>
    <path fill="url(#${k}steel)" d="M38 43H76V57H38ZM79 52V34L87 30H104V45ZM127 43V29H151L165 35H184L192 44ZM80 59L73 92L86 97L99 66Z"/>
    <path fill="none" stroke="#7a889e" stroke-width="3" d="M87 61L91 75H116L120 59"/>
    <path fill="none" stroke="#151a22" stroke-width="4" d="M107 58Q88 72 109 73"/>
    <path fill="url(#${k}print)" stroke="#0b101c" d="M6 39H62V56L20 77L8 81ZM66 36H150V62H138Q135 86 157 100L140 114Q108 96 108 62H66ZM149 38H201V60H149Z"/>
    <path fill="#0a0c19" opacity=".65" d="M8 77L53 55H17ZM66 54H150V62H66ZM149 51H201V59H149ZM108 62H138V72L110 69ZM80 38H119V46H80Z"/>
    <path fill="#131622" d="M5 38H12V81H5ZM60 39H66V57H60ZM146 35H151V62H146ZM198 36H203V62H198ZM137 112L156 98L160 103L141 117Z"/>
    <path fill="none" stroke="#0c121d" stroke-width="3" opacity=".68" d="M116 69Q117 92 142 107M122 69Q123 90 147 102M129 69Q129 87 151 98"/>
    <path fill="none" stroke="#e3f0ff" d="M11 39H62M66 36H150M152 38H198M207 45H242M80 53H130"/>
    <path stroke="#161925" stroke-width="5" d="M74 34H147M154 44H194" stroke-dasharray="4 3"/>
    <path stroke="${accent}" stroke-width="3" d="M17 62H29M79 48H129M154 59H195M209 52H224"/>
    <path stroke="#d4dde7" stroke-width="4" d="M72 43H77M113 45H119M141 43H144"/>
  </g>`
}
// Match the embroidered racing patches on the in-game textile atlas.
const patches = [
  'M207 247L282 163L261 211L305 185L228 272L246 222Z',
  'M256 158L303 212L256 271L209 212Z M256 189L230 212L256 242L282 212Z',
  'M256 155L268 201L308 190L275 223L290 262L256 239L219 267L235 222L201 198L246 201Z',
  'M210 222L250 169H277L233 222ZM236 252L280 200H304L265 252Z',
  'M203 214H236L252 180L267 230L278 206H308V222H288L263 264L249 217L243 230H203Z',
  'M204 209Q225 170 257 205T308 198Q292 250 254 220T204 209ZM204 238Q225 199 257 234T308 227Q292 279 254 249T204 238Z',
]
function gloves(k: string, n: number) {
  const [shadow, panel, accent, lace] = paintPacks[n]
  const hand = `<path fill="url(#${k}print)" stroke="#070d17" stroke-width="3" d="M8 12L62 8L75 49L89 71Q93 87 79 87L59 70L16 72L3 42Z"/>
   <path fill="url(#${k}steel)" d="M4 5H65L68 27L5 26Z"/>
   <path fill="${panel}" stroke="${accent}" d="M1 6H56V22H1Z"/>
   <path fill="${lace}" d="M9 10H32L27 16H5Z"/>
   <path fill="${shadow}" stroke="${accent}" d="M34 25L54 35L53 55L34 66L16 55L15 35Z"/>
   <g transform="translate(34 45) scale(.26) translate(-256 -218)">${path(n === 1 ? panel : lace, patches[n])}</g>
   <path fill="none" stroke="${accent}" stroke-width="5" d="M6 30L10 58M59 31L64 53L83 74"/>
   ${seq(
     4,
     (i) => `<g transform="translate(${5 + 16 * i} ${i === 0 ? 57 : 62}) rotate(${12 - i * 4})">
      <rect width="17" height="${[42, 50, 53, 49][i]}" rx="8" fill="url(#${k}steel)" stroke="#0b0d17"/>
      <rect x="1" y="1" width="14" height="19" rx="6" fill="${i === 0 || i === 3 ? panel : accent}"/>
      <path stroke="${lace}" stroke-width="2" d="M4 7H12"/>
      <rect x="1" y="23" width="14" height="${[15, 22, 25, 19][i]}" rx="6" fill="url(#${k}print)"/>
      <path stroke="#fff" opacity=".49" d="M3 25V35M3 6V15"/>
    </g>`,
   )}
   <path fill="#000" opacity=".45" d="M0 22H68V27H0ZM70 52L87 74L85 84L66 60Z"/>`
  return `<g id="${k}glove">${hand}</g>`
}
function knife(k: string, n: number, p: string[]) {
  const gem = 'url(#' + k + 'gem)',
    steel = 'url(#' + k + 'steel)'
  const screw = (x: number, y: number, r = 4) =>
    `<circle cx="${x}" cy="${y}" fill="${steel}" stroke="#ffe8ac" r="${r}"/>`
  const blade = [
    'M10 64L87 47H157V84Q79 93 10 64Z',
    'M34 125Q33 21 137 14L146 58Q82 52 34 125Z',
    'M12 48Q34 44 64 49T132 48L151 50V79Q140 83 126 78Q48 94 12 48Z',
  ][n]
  const handles = [
    `${path('#0a1023', 'M44 62L119 57L132 62L119 66H44ZM142 45L145 45L140 84H137Z')}
    <path stroke="#151829" stroke-width="7" d="M85 48H133" stroke-dasharray="3 3"/>
    <path stroke="#ffffff" opacity=".7" d="M48 64H118"/>
    <circle cx="158" cy="32" r="11" stroke="#aebaca" stroke-width="5"/>
    <path fill="${steel}" d="M153 41H163V96H153ZM162 51H267V82H162Z"/>
    <path stroke="#121822" stroke-width="31" d="M170 67H250" stroke-dasharray="4 5"/>
    <path stroke="#e9b972" stroke-width="4" d="M166 52V82M250 52V82"/>${screw(259, 67)}`,
    `<path fill="${steel}" d="M130 12Q179-1 230 34L221 64Q202 49 186 54Q161 44 151 55L127 68Z"/>
    <path stroke="#0a0f17" stroke-width="34" d="M146 32Q177 18 218 50" stroke-dasharray="4 13"/>
    <path stroke="#b5ccf3" stroke-width="3" d="M144 16Q179 7 223 36" stroke-dasharray="12 5"/>
    <circle cx="239" cy="62" r="22" stroke="#242732" stroke-width="10"/>
    <circle cx="239" cy="62" r="26" stroke="${gem}" stroke-width="4"/>
    <circle cx="239" cy="62" r="18" stroke="#e9b972" stroke-width="2"/>${screw(140, 34)}${screw(217, 47)}`,
    seq(
      2,
      (i) => `<g transform="translate(140 65) scale(1 ${i === 0 ? 1 : -1})">
      <path fill="${steel}" d="M-5 1L121 3L128 5V19L110 23L-6 17Z"/>
      <path fill="${gem}" d="M9 4L108 7V19L9 14Z"/>
      <path stroke="#0c1324" stroke-width="10" d="M14 9L106 13" stroke-dasharray="5 7"/>
      ${screw(0, 9, 6)}${screw(118, 11, 4)}
    </g>`,
    ),
  ]
  return `<g transform="rotate(${n === 1 ? 0 : -18} 140 68)">
   ${path(gem, blade, 'stroke="' + p[3] + '" stroke-width=".8"')}
   <clipPath id="${k}edge">${path('white', blade)}</clipPath>
   <g clip-path="url(#${k}edge)">
    <path fill="${p[3]}" opacity=".62" d="M10 72L58 65Q93 44 129 42Q82 54 61 66L70 68L46 77L57 70ZM65 40L89 30L79 40L109 30L82 49ZM80 86Q111 65 147 63L110 74Z"/>
    <path fill="${p[0]}" opacity=".52" d="M36 97L80 38L30 83ZM40 56Q71 38 108 64T160 53L146 77Q119 79 89 58T40 56Z"/>
    <path stroke="white" opacity=".65" fill="none" stroke-width="5" d="${blade}"/>
   </g>
   ${handles[n]}</g>`
}
function draw(id: number, key: string) {
  const p = id >= 12 ? jewels[id % 4] : paintPacks[id % 6]
  const finish =
    id >= 12
      ? gradient(key + 'gem', [p[1], p[0], p[2], p[1], p[0], p[1], p[3]], 'x2=".83" y2=".55"')
      : printPattern(id % 6, key)
  const defs = finish + gradient(key + 'steel', metal) + (id >= 6 && id < 12 ? gloves(key, id % 6) : '')
  const art =
    id < 6
      ? firearm(id, key, p[2])
      : id >= 12
        ? knife(key, Math.floor((id - 12) / 4), p)
        : `<use href="#${key}glove" transform="translate(219 8) scale(-1 1) rotate(-24 36 56)"/><use href="#${key}glove" transform="translate(61 9) rotate(24 36 56)"/>`
  return `<defs>${defs}</defs>${art}`
}
export function loot(id: number): string {
  if (!Number.isInteger(id) || id < 0 || id >= 24) return ''
  const key = 'azloot' + id + '_'
  if (typeof document === 'undefined' || !document.body) return svg(136, draw(id, key + ++serial + '_'))
  if (!document.getElementById(key)) {
    let sprites = document.querySelector<SVGSVGElement>('#az-loot-sprites')
    if (!sprites) {
      sprites = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      sprites.id = 'az-loot-sprites'
      sprites.setAttribute('aria-hidden', 'true')
      sprites.setAttribute('style', 'position:absolute;width:0;height:0;pointer-events:none;stroke:none;fill:none')
      document.body.append(sprites)
    }
    sprites.insertAdjacentHTML('beforeend', `<g id="${key}">${draw(id, key)}</g>`)
  }
  return svg(136, `<use href="#${key}"/>`)
}
