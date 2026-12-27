import photos from '../assets/survey.json'
import { titles } from './expedition'
const routes = [
  [
    'Palace   /   Connector   /   B Apartments',
    'Mirage hides a square layout inside a town. From Mid, Connector leads toward A while Catwalk leads toward B.',
  ],
]
export function survey(i: number) {
  const [route, fact] = routes[i]
  return (
    '<div class="azSurvey" style="background-image:linear-gradient(0deg,#05111ff5,transparent 69%),url(' +
    photos[i] +
    ')"><section><small>MAP LAB &nbsp; / &nbsp; 0' +
    (i + 1) +
    ' &nbsp; · &nbsp; ' +
    'SOLO · V RESET · N NEXT SPAWN' +
    '</small><h2>' +
    titles[i] +
    '</h2><strong>' +
    route +
    '</strong></section></div><div class="surveyFoot"><div><small>FIELD NOTE</small><p>' +
    fact +
    '</p></div><button class="primary" id="enterRoute" disabled>Loading…</button></div>'
  )
}
