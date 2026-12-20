// SPDX-License-Identifier: MIT
import {compile} from '../src/content/compiler'
import type {Entity,Pack} from '../src/content/schema'

// A standalone pool and a platform. No host map, model IDs or renderer.
export function pool(round:boolean){
  const object:Entity={id:'load',name:'携带物',p:[0,round?.24:.32,3.53],
    grip:{reach:round?.46:.58},body:round?
      {mode:'dynamic',shape:'ball',radius:.122,mass:.6}:
      {mode:'dynamic',shape:'box',size:[.44,.4,.42],mass:36}}
  const data:Pack={schema:1,id:'pool',map:'pool',title:'泳池',spawn:'dock',entities:[
    {id:'dock',name:'起点',p:[0,.1,4],anchor:{target:[0,1.7,-4],travel:true}},
    {id:'platform',name:'平台',p:[0,-.1,5.25],body:{mode:'fixed',shape:'box',size:[10,.4,4]}},
    {id:'floor',name:'池底',p:[0,-3.15,0],body:{mode:'fixed',shape:'box',size:[36,.3,42]}},
    {id:'pool.water',name:'水',p:[0,0,0],water:{size:[28,32],depth:3}},object]}
  return compile([{file:'pool.json',data}],'pool')
}
export const move=(forward:number,vertical=0)=>({type:'move' as const,forward,right:0,vertical})
