import {swatReady} from './swat'
import {uniforms,trims,dyeIndex} from './uniforms'
export let style=0,uniform=0,trim=0
export const names=['Vector','S.W.A.T.','Eleonor','Dusk']
export function selectStyle(id:number,cloth=0,hardware=0){
  uniform=dyeIndex(cloth,uniforms)
  trim=dyeIndex(hardware,trims)
  style=[1,2,3].includes(id)?id:0
  if(style)void swatReady().catch(()=>{})
}
