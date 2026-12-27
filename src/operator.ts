import {swatReady} from './swat'
export let style=0
export const names=['Vector','S.W.A.T.','Eleonor','Dusk']
export function selectStyle(id:number){
  style=[1,2,3].includes(id)?id:0
  if(style)void swatReady().catch(()=>{})
}
