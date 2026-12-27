// SPDX-License-Identifier: MIT
// Huashan yard 607c9aa6 / 5c6bef44, beside the lower arcade of Xiyuan.
// The scooter frames and their handlebars are separate native GLB nodes.
// Both follow the same seven rigid transforms before spatial partitioning.
import type {Group,Mesh} from 'three'
import {courtReturn} from './xiyuanCourtWells'

const carName='hsyard-parcel-0'
const frameName='hsyard-ten-0'
const trimName='hsyard-delivery-0'
const collisionKey='surface.hsreal-east-rail.-35.-13'
const floor=-2.873
const centres=[
  [-1114.140000,-409.930000,-2.827350],
  [-1113.331658,-409.981805,-2.823749],
  [-1112.523317,-410.033609,-2.814407],
  [-1111.714975,-410.085414,-2.802331],
  [-1110.906633,-410.137218,-2.780725],
  [-1110.098292,-410.189023,-2.755338],
  [-1109.289950,-410.240828,-2.719995],
] as const
// First wheel-pair centre, then rotation in world XZ relative to the donor.
// The two ranks at the stairs face opposite ways. The shorter return sits
// between the tree wells, leaving a through aisle in front of the arcade.
const ranks=[
  [-1135.93,-411.32,0],
  [-1129.01,-414.46,Math.PI],
  courtReturn,
  [-1151.42,-411.01,.09],
  [-1144.08,-414.06,Math.PI+.058],
  [-1161.43,-411.17,.139],
] as const
const car=[-1181.40,-410.57,0] as const
const frameEnds=[908,1822,2732,3671,4617,5531,6474]
const trimEnds=[242,484,742,996,1244,1496,1758]
function rigid(to:readonly [number,number,number],x:number,z:number,tire:number){
  const c=Math.cos(to[2]),s=Math.sin(to[2])
  return {c,s,x:to[0]-c*x+s*z,z:to[1]-s*x-c*z,y:floor-tire}
}
const hatch=rigid(car,-1119,-409.99,-2.82)
const bikes=ranks.map(row=>centres.map(p=>rigid(row,centres[0][0],centres[0][1],p[2])))
// One of the original single scooters is parked by the tiled stair toe.
// Slot 6 has its own box, independent of the two triples. Share its pose
// between both visible parts and the matching contact geometry.
bikes[5][6]=rigid([-1126.25,-415.66,Math.PI],...centres[6])
type Page={key:string;length:number}
type Yard<T extends Page>={cell(x:number,z:number):number;pages:Map<number,T[]>;triangles(r:T):Float32Array}
type Place=(id:string,xyz:number[],support?:boolean)=>void

// Call during WestGrade construction, after defining place(). The 48 faces
// are four complete boxes. The first three belong to groups of 3, 3, 1.
// Keep the first three grouped boxes on the arcade tile. The detached
// 12-triangle hatchback goes into its own tile on the western forecourt.
export function standContacts<T extends Page>(data:Yard<T>,edges:Map<T,Float32Array>,place:Place){
  const slot=data.pages.get(data.cell(-1119,-410))?.find(r=>r.key===collisionKey)
  if(!slot||slot.length!==48||!data.pages.get(data.cell(-1148,-412))?.includes(slot))return false
  const src=data.triangles(slot)
  if(src.length!==432)return false
  const old=data.cell(-1119,-410),arcade=data.cell(-1148,-412)
  const primary={...slot,length:36}
  data.pages.set(old,data.pages.get(old)!.filter(r=>r!==slot))
  data.pages.set(arcade,data.pages.get(arcade)!.map(r=>r===slot?primary:r))
  for(let row=0;row<ranks.length;row++){
    const points=src.slice(0,row===0?432:324)
    for(let i=0;i<points.length;i+=3){
      const box=Math.floor(i/108),m=box===3?hatch:bikes[row][box*3]
      const x=points[i],z=points[i+2]
      points[i]=m.c*x-m.s*z+m.x
      points[i+1]+=m.y
      points[i+2]=m.s*x+m.c*z+m.z
    }
    if(row===0){
      edges.set(primary,points.slice(0,324))
      place('xiyuan-arcade-car',Array.from(points.slice(324)))
    }else if(row===5){
      place('xiyuan-rank-5',Array.from(points.slice(0,216)))
      place('xiyuan-toe-bike',Array.from(points.slice(216)))
    }else place('xiyuan-rank-'+row,Array.from(points))
  }
  return true
}

const finished=new WeakSet<Group>()
// Invoke before gradeFurnishings traverses the site. Clone whole indexed
// objects from the pristine donor. Original materials and UVs are retained.
export function standVisuals(root:Group){
  if(finished.has(root))return
  const frame=root.getObjectByName(frameName) as Mesh|undefined
  if(!frame?.isMesh)return
  const trim=root.getObjectByName(trimName) as Mesh|undefined
  const parked=root.getObjectByName(carName) as Mesh|undefined
  if(!trim?.isMesh||!parked?.isMesh)return
  const valid=(o:Mesh,n:number,faces:number)=>
    !!o.parent&&o.geometry.getAttribute('position')?.count===n&&o.geometry.index?.count===faces*3
  if(!valid(frame,6474,3108)||!valid(trim,1758,840)||!valid(parked,636,366))return
  const fit=(o:Mesh,row:number,ends?:number[])=>{
    const g=o.geometry,p=g.getAttribute('position'),n=g.getAttribute('normal')
    let bike=0
    for(let i=0;i<p.count;i++){
      if(ends&&i===ends[bike])bike++
      const m=ends?bikes[row][bike]:hatch,x=p.getX(i),z=p.getZ(i)
      p.setXYZ(i,m.c*x-m.s*z+m.x,p.getY(i)+m.y,m.s*x+m.c*z+m.z)
      if(n&&row){
        const u=n.getX(i),v=n.getZ(i)
        n.setXYZ(i,m.c*u-m.s*v,n.getY(i),m.s*u+m.c*v)
      }
    }
    p.needsUpdate=true
    if(n&&row)n.needsUpdate=true
    g.computeBoundingBox()
    g.computeBoundingSphere()
  }
  for(const [source,ends] of [[frame,frameEnds],[trim,trimEnds]] as const){
    for(let r=1;r<ranks.length;r++){
      const copy=source.clone(false)
      copy.name=source.name+'-xiyuan-'+r
      copy.geometry=source.geometry.clone()
      fit(copy,r,ends)
      source.parent!.add(copy)
    }
    fit(source,0,ends)
  }
  fit(parked,0)
  finished.add(root)
}
