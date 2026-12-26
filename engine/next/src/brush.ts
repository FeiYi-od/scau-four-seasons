// SPDX-License-Identifier: MIT
// A branch cut is specific to one contact face. Matching IDs alone would
// also erase railings if a future campus revision changed the page order.
import type {SurfaceData} from '../../src/content/surface'
export type BrushTable=Record<string,number[][]>
const key=(x:number,z:number)=>Math.floor(x/2)*10000+Math.floor(z/2)
type Stem={x:number;y:number;z:number}
const radius=.62

export class Brush{
 readonly walls=new Map<string,Float32Array>()
 private bins=new Map<number,Stem[]>()
 private plots:{x0:number;x1:number;z0:number;z1:number}[]=[]
 constructor(data:SurfaceData,table:BrushTable){
   const needed=new Set(Object.keys(table))
   for(const group of data.pages.values())for(const page of group){
     if(!needed.has(page.key))continue
     if(page.kind!=='wall-streets'||page.support)throw Error('Expected street edge '+page.key)
     const p=data.triangles(page),rows=table[page.key]
     const plot={x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity}
     this.plots.push(plot)
     let last=-1
     for(const row of rows){
       const id=row[0],i=id*9
       if(!Number.isInteger(id)||id<=last||i+9>p.length||row.length!==10||
          row.slice(1).some((value,j)=>value!==Math.round(p[i+j]*100)))
         throw Error('Rebuild changed street edge '+page.key)
       last=id
       const x=(p[i]+p[i+3]+p[i+6])/3,z=(p[i+2]+p[i+5]+p[i+8])/3
       plot.x0=Math.min(plot.x0,x);plot.x1=Math.max(plot.x1,x)
       plot.z0=Math.min(plot.z0,z);plot.z1=Math.max(plot.z1,z)
       const stem={x,z,y:Math.max(p[i+1],p[i+4],p[i+7])}
       for(let a=Math.floor((x-radius)/2);a<=Math.floor((x+radius)/2);a++)
         for(let b=Math.floor((z-radius)/2);b<=Math.floor((z+radius)/2);b++){
           const k=a*10000+b,bin=this.bins.get(k)??[]
           bin.push(stem)
           this.bins.set(k,bin)
         }
     }
     const hard=new Float32Array(p.length-rows.length*9)
     let from=0,to=0
     for(const [id] of rows){
       hard.set(p.subarray(from,id*9),to)
       to+=id*9-from
       from=id*9+9
     }
     hard.set(p.subarray(from),to)
     this.walls.set(page.key,hard)
     needed.delete(page.key)
   }
   if(needed.size)throw Error('Missing street edge '+[...needed][0])
 }
 nearby(x:number,z:number,r:number){
   for(const p of this.plots)if(x+r>=p.x0&&x-r<=p.x1&&z+r>=p.z0&&z-r<=p.z1)return true
   return false
 }
 // One resistance per tyre, independent of tessellation density. Ignore
 // foliage on other levels and never pin the car at low or zero speed.
 resistance(x:number,y:number,z:number,speed:number){
   const stems=this.bins.get(key(x,z))
   if(!stems)return 0
   let weight=0
   for(const p of stems){
     if(p.y<y-.04||p.y>y+1.5)continue
     const d=(p.x-x)**2+(p.z-z)**2
     weight=Math.max(weight,1-d/(radius*radius))
   }
   return weight*Math.min(1.65,.21*Math.abs(speed))
 }
}
