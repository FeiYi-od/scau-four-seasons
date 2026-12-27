// SPDX-License-Identifier: MIT
import type {ContactPage,ContactRow,SurfaceData} from './surface'
import type {Vec} from './schema'

// TS-006. Inner edges meet the original east.n.base and east.bridge.b4.f1.
// Stop at the east jamb of core1's landing and at the old Z 526.12 footing.
// Walk the outer perimeter clockwise. The slab noses overhang by 9–10 cm.
export type Point=[x:number,z:number]
const corner:Point=[804.664,496.48]
export const northApron:Point[]=[[772.38,496.59],[772.364,494.222],[804.65,494.03],corner]
export const eastApron:Point[]=[corner,[805.60,496.475],[805.78,526.14]]
export function hasEastLab(s:SurfaceData){
  return s.layers?.cuts?.sites.some(site=>site.asset==='eastlab'&&
    site.sha256==='691166d2421f93355c056e1486cab03186346dfc99afbb7b786cef9e89399196')
}

// Keep contact pages in the standard tile stream, even when the visual
// packets are unloaded. A panel joint must never become a wheel obstacle.
const faces=new WeakMap<ContactPage,Float32Array>()
export const plinthFaces=(row:ContactPage)=>faces.get(row)
export function mountEastLab(s:SurfaceData,attach:(bounds:ContactRow,row:ContactPage)=>void){
  if(!hasEastLab(s))return
  const place=(skirt:Point[],h:number,name:string,inside:Point[]=[])=>{
    const points:number[]=[]
    const at=(p:Point,y:number):Vec=>[p[0],y,p[1]]
    const path=skirt.concat(inside)
    for(let i=1;i<skirt.length;i++){
      const a=skirt[i-1],b=skirt[i]
      points.push(...at(a,h),...at(b,h),...at(a,-1.75),...at(b,h),...at(b,-1.75),...at(a,-1.75))
    }
    for(let i=2;i<path.length;i++)points.push(...at(path[0],h),...at(path[i],h),...at(path[i-1],h))
    const xs=path.map(p=>p[0]),zs=path.map(p=>p[1])
    const x=Math.min(...xs),z=Math.min(...zs),t=s.shape.tile
    const u=Math.floor(x/t),v=Math.floor(z/t),kind='eastlab-'+name
    const row:ContactPage={key:'surface.'+kind+'.'+u+'.'+v,kind,x:u*t,z:v*t,
      offset:0,length:points.length/9,support:true}
    faces.set(row,new Float32Array(points))
    attach([u,v,kind,row.length,x,z,Math.max(...xs),Math.max(...zs)],row)
  }
  place(northApron,2.020,'north')
  place(eastApron,2.015,'east',[[804.354,526.14],[804.178,496.48]])
}
