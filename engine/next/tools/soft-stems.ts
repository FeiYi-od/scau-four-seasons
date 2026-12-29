// SPDX-License-Identifier: MIT
// Distinguish twigs from hard street furniture. The signed wall surface
// alone has no material channel, and also contains narrow metal fittings.
// Require a match to the rendered stem AND the surrounding leafy crown.
import {streetLeaves,streetWood} from '../../src/content/streetFoliage'
import {SpatialPages} from '../../src/adapters/mapGeometryPages'
import type {Atlas,SurfaceData} from '../../src/content/surface'
import {alignJoints} from '../../src/view/joints'
import type {BrushTable} from '../src/brush'

const leaves=new Set(streetLeaves)
const key=(x:number,z:number)=>Math.floor(x)*10000+Math.floor(z)
type Candidate={id:string;face:number;xyz:number[];x:number;y:number;z:number;branch:boolean;green:number}

export function softStems(meta:Atlas,surface:SurfaceData){
 // The signed wall and matching WSP stem share the original survey datum.
 // Regrading changes the ground beneath them, not those two triangles.
 // Match height in that frame and keep the live wall, wood and crown checks.
 const survey=surface.west?.survey??surface
 const buckets=new Map<number,Candidate[]>()
 for(const row of new Set([...surface.pages.values()].flat())){
   if(row.kind!=='wall-streets'||row.support)continue
   const p=surface.triangles(row)
   for(let j=0;j<p.length;j+=9){
     const xyz=Array.from(p.subarray(j,j+9))
     const top=Math.max(xyz[1],xyz[4],xyz[7]),height=top-Math.min(xyz[1],xyz[4],xyz[7])
     if(height<.35||height>1.05)continue
     const thin=[0,3,6].some(i=>{
       const b=(i+3)%9
       return Math.hypot(xyz[b]-xyz[i],xyz[b+1]-xyz[i+1],xyz[b+2]-xyz[i+2])<.026
     })
     if(!thin)continue
     const x=(xyz[0]+xyz[3]+xyz[6])/3,z=(xyz[2]+xyz[5]+xyz[8])/3
     const h=top-survey.height(x,z)
     if(h<-.05||h>1.36)continue
     // A lowered verge can leave a surveyed twig entirely above the
     // driving envelope. Test its lower tip against the live grade.
     if(survey!==surface&&top-height-surface.height(x,z)>1.36)continue
     const k=key(x,z),bucket=buckets.get(k)??[]
     bucket.push({id:row.key,face:j/9,xyz,x,y:top,z,branch:false,green:0})
     buckets.set(k,bucket)
   }
 }
 const pages=new SpatialPages(meta,'.')
 for(const ref of pages.near(0,0,Infinity)){
   if(ref.level!==2)continue
   const a=ref.bounds
   let relevant=false
   for(let x=Math.floor(a[4])-1;x<=a[7]+1&&!relevant;x++)
     for(let z=Math.floor(a[6])-1;z<=a[9]+1;z++)if(buckets.has(key(x,z))){relevant=true;break}
   if(!relevant)continue
   for(const b of pages.blocks(ref)){
     const [,x,y,z,h]=b.part
     if(!(b.ink instanceof Uint8Array))continue
     const v=b.position.slice(),ink=b.ink.slice(),layers=surface.layers
     layers?.elevation?.adjust(ref.page,b.fragment,v)
     layers?.cuts?.render(ref.page,b.chunk,b.fragment,v)
     layers?.roadbed?.render(ref.page,b.chunk,b.fragment,v)
     alignJoints(surface.shape.joins,v,x,y,z,h)
     layers?.fit?.render(ref.page,b.chunk,b.fragment,v,ink)
     surface.alignRoad?.(v,x,y,z,h)
     for(let i=0,c=0;i<v.length;i+=9,c+=12){
       if(ink[c+3]!==0)continue
       const colour=ink[c]*65536+ink[c+1]*256+ink[c+2]
       const stem=colour===streetWood
       if(!stem&&!leaves.has(colour))continue
       const px=x+h*(v[i]+v[i+3]+v[i+6])/3,pz=z+h*(v[i+2]+v[i+5]+v[i+8])/3
       const k=key(px,pz)
       for(let u=-1;u<=1;u++)for(let w=-1;w<=1;w++){
         const samples=buckets.get(k+10000*u+w)
         if(!samples)continue
         for(const s of samples){
           const d=(s.x-px)**2+(s.z-pz)**2
           if(!stem){
             if(s.green<12&&d<.32&&Math.abs(s.y-y-v[i+1]*h)<.95)s.green++
           }else if(!s.branch&&d<.002){
             // The collision exporter rounds to cm, then folds the
             // narrow edge onto the branch. Match all three corners.
             s.branch=s.xyz.every((p,n)=>Math.abs(p-[x,y,z][n%3]-v[i+n]*h)<.029)
           }
         }
       }
     }
   }
 }
 const out:BrushTable={}
 for(const bucket of buckets.values())for(const {id,face,xyz,branch,green} of bucket){
   if(branch&&green>=12)(out[id]??=[]).push([face,...xyz.map(n=>Math.round(n*100))])
 }
 for(const row of Object.values(out))row.sort((a,b)=>a[0]-b[0])
 return out
}
