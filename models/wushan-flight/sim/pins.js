// SPDX-License-Identifier: MIT
import * as T from 'three'
import {sites} from './campus.js'
const pins=sites.map(([name,x,z])=>{
  const el=document.createElement('div')
  el.className='landmark'
  el.textContent=name
  el.hidden=true
  document.getElementById('hud').append(el)
  return {p:new T.Vector3(x,32,z),el,name}
})
export function labels(camera,enabled,seat){
 if(!enabled){for(const {el} of pins)el.hidden=true;return}
 const c=new T.Vector3(),boxes=[]
 camera.updateMatrixWorld(true)
 for(const {p,el} of pins){
   const distance=p.distanceTo(camera.position)
   if(distance>1050){el.hidden=true;continue}
   c.copy(p).project(camera)
   const x=(c.x+1)*innerWidth/2,y=(1-c.y)*innerHeight/2
   const tight=innerWidth<=790
   const roof=tight?132:innerWidth<=1200?158:100
   if(c.z>1||c.z<0||x<80||x>innerWidth-80||y<roof||y>innerHeight-(tight?130:116)
    ||(x<(tight?165:265)&&y>innerHeight-260)||(x>innerWidth-185&&y>innerHeight-210)
    ||(seat==='pilot'&&y>innerHeight*.47)||(seat==='cabin')
    ||(seat==='out'&&Math.abs(x-innerWidth*.5)<innerWidth*.246&&Math.abs(y-innerHeight*.5)<innerHeight*.154)
    ||boxes.some(b=>Math.abs(x-b.x)<122&&Math.abs(y-b.y)<49)){el.hidden=true;continue}
   boxes.push({x,y});el.hidden=false
   el.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px) translate(-50%,-100%)'
   el.style.opacity=Math.max(.5,Math.min(1,(1100-distance)/250))
 }
}
