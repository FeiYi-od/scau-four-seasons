// SPDX-License-Identifier: MIT
import survey from '../../../content/venues/grounds.json'
import type {GroundsBox} from './shape'

type Parkway={
  way:string
  line:number[][]
  shoulder:{asphalt:number;kerb:number;tie:number}
}

// The textured ridge, arena apron, plantings and fixtures all use this
// same surveyed route. Geometry is small, so compile the static segments
// into the existing apron shader. No additional pass or data texture.
const route=(survey as {parkway?:Parkway}).parkway
const line=route?.line??[]
const segments=line.slice(1).map(([x,z],i)=>{
  const [a,b]=line[i],u=x-a,v=z-b
  return {a,b,u,v,inv:1/(u*u+v*v)}
})
export const shoulder=route?.shoulder??{asphalt:0,kerb:0,tie:0}
export function trailDistance(x:number,z:number){
  let d=Infinity
  for(const {a,b,u,v,inv} of segments){
    const t=Math.min(1,Math.max(0,((x-a)*u+(z-b)*v)*inv))
    d=Math.min(d,(x-a-u*t)**2+(z-b-v*t)**2)
  }
  return Math.sqrt(d)
}
export const parkwayShader=[
  'float trailDistance(vec2 q){',
  'float d=1e8;',
  ...segments.map(({a,b,u,v,inv})=>`{
    vec2 p=q-vec2(${a.toFixed(3)},${b.toFixed(3)});
    vec2 e=vec2(${u.toFixed(3)},${v.toFixed(3)});
    p-=e*clamp(dot(p,e)*${inv.toPrecision(10)},0.,1.);
    d=min(d,dot(p,p));
  }`),
  'return sqrt(d);}',
  `const float parkAsphalt=${shoulder.asphalt.toFixed(3)},parkKerb=${shoulder.kerb.toFixed(3)};`
].join('\n')

// Hedge segments follow their rail, including the return around the gate.
// Keep leaf tips outside the road edge even if a future artist lengthens a rail.
export function hedgeStations(boxes:GroundsBox[]){
  const clusters:{x:number;z:number;across:boolean}[]=[]
  for(const box of boxes){
    if(!/^fence-(north|east|west)(-return)?$/.test(box.id))continue
    const [x,,z]=box.center,[w,,d]=box.size,across=w>d
    const span=Math.max(w,d),n=Math.max(1,Math.floor(span/.72))
    for(let j=0;j<n;j++){
      const t=span*((j+.5)/n-.5)
      const u=across?x+t:x+(box.id.startsWith('fence-west')?-1.08:1.08)
      const v=across?z-1.03:z+t
      if(trailDistance(u,v)<shoulder.kerb+1.68||Math.abs(v-482.1-.0075*(u-97))<10.45)continue
      clusters.push({x:u,z:v,across})
    }
  }
  return clusters
}
