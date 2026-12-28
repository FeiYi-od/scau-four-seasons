// SPDX-License-Identifier: MIT
import {poyangKind,poyangSite} from './entrance'
import type {Roads} from './roads'
import type {SurfaceData,ContactPage} from './surface'

export type Sample=(row:ContactPage,x:number,z:number,hit:(y:number,face:number)=>void)=>void
const slab='relief-steps-205495144',host='campus.landmark.yuquan-bridge'
const way='205495144.0',page='50be594b8b6b083f'
const sleeves=[
  ['relief-steps-188246586',604,28],
  ['relief-steps-855268106',311,32]
] as const

// Same eight-metre boundaries as scripts/campus/navigation.py:corridor_costs.
// A successful local route is not enough: long approaches use this table to
// estimate distance. Retain every unrelated portal in the installed survey.
export function updateCosts(g:Roads,changes:Map<number,number>,walking=false){
  const ports=walking?new Uint8Array(g.portals):g.portals
  const {cols,rows}=g.meta,w=(cols-1)/8,h=(rows-1)/8
  const borders=new Set<number>()
  for(const [k,cost] of changes){
    const x=k%cols,z=Math.floor(k/cols),u=Math.floor(x/8),v=Math.floor(z/8)
    if(x%8===0&&u>0)borders.add((v*w+u)*2)
    if(x%8===7&&u+1<w)borders.add((v*w+u+1)*2)
    if(z%8===0&&v>0)borders.add((v*w+u)*2+1)
    if(z%8===7&&v+1<h)borders.add(((v+1)*w+u)*2+1)
    if(!walking)g.cost[k]=cost
  }
  const price=(k:number)=>((changes.get(k)??g.cost[k])&63)||255
  for(const j of borders){
    const edge=j>>1,org=8*((edge%w)+Math.floor(edge/w)*cols)
    const along=j&1?1:cols,across=j&1?cols:1
    let best=255
    for(let k=org;k<org+8*along;k+=along)best=Math.min(best,Math.max(price(k),price(k-across)))
    ports[j]=best
  }
  return ports
}

/** Bind the road to its actual support. The underlying wet cells, shore,
 * floor levels and movement rules remain independent of the routing grid. */
function yuquan(s:SurfaceData,project:Sample){
  const g=s.roads,sites=s.layers?.relief?.entries?.sites,site=sites?.get(slab)
  if(!g||!sites||!site)return
  const axis=g.meta.roads.find(w=>w[0]===way)
  if(s.layers?.roadbed?.spec.navigation!=='7d68f7bccc605239c4c990b42240f300e2a6eee16757534102873a6aa8c32ef0'||
     site.host!==host||site.count!==48||site.anchor.join('/')!==page+'/9/5006/679'||
     site.source!=='src/campus/terrain743/decks.py#path_deck'||!axis||axis[2]!==7.2||
     axis[3]!=='residential'||axis[4].join('/')!=='-441.51,-196.61/-439.07,-236.77')
    throw Error('Stale Yuquan crossing')
  const deck=new Set([slab])
  for(const [key,face,count] of sleeves){
    const step=sites.get(key)
    if(!step)continue
    if(step.host!==host||step.count!==count||step.source!=='src/campus/terrain743/roads74.py#road'||
       step.anchor.join('/')!==page+'/9/5006/'+face)throw Error('Stale Yuquan approach')
    deck.add(key)
  }
  if(deck.size===2)throw Error('Incomplete Yuquan approaches')
  const [a,b]=axis[4],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz)
  const rows=new Map<number,ContactPage[]>()
  // Compact index of the actual signed triangles, including slabs straddling
  // a tile. Never infer a deck from a road name or the topmost roof.
  for(const [k,group] of s.pages){
    const parts=group.filter(r=>r.layer==='relief'&&r.support&&deck.has(r.kind))
    if(parts.length)rows.set(k,parts)
  }
  const projected=(x:number,z:number)=>{
    if(x<a[0]-7||x>b[0]+7||z<b[1]-4||z>a[1]+4)return
    const parts=rows.get(s.cell(x,z))
    if(!parts)return
    let result:{id:string;y:number;way:string}|undefined
    for(const row of parts)project(row,x,z,y=>{
      if(!result||result.y<y)result={id:row.key,y,way}
    })
    return result
  }
  // The original 2 m height field treats the rising deck as a bank. It
  // erased a transverse row on the old 1 m grid. Require all four corners of
  // each restored cell to lie on this same dry, continuous carriageway.
  const changes=new Map<number,number>()
  const margin=(Math.abs(dx)+Math.abs(dz))*.5/length
  const corners=[-.5,.5]
  for(let z=Math.ceil(b[1]);z<=a[1];z++)for(let x=Math.floor(a[0]-4);x<=b[0]+4;x++){
    const across=Math.abs((x-a[0])*dz-(z-a[1])*dx)/length
    if(across+margin>axis[2]/2)continue
    const k=g.cell(x,z)
    if(k<0||!g.cost[k]||g.cost[k]&128)continue
    const mid=projected(x,z)
    if(!mid||!mid.id.startsWith('surface.'+slab+'.')||s.isWet(x,z))continue
    let whole=true
    for(const u of corners)for(const v of corners){
      const hit=projected(x+u,z+v)
      if(!hit||Math.abs(hit.y-mid.y)>.1||s.isWet(x+u,z+v))whole=false
    }
    // Reprice the rest of the same dry strip too. Keeping bank slopes
    // on the still-open neighbours makes the route zigzag between holes.
    const price=across<=.75?10:12
    if(whole&&price!==g.cost[k])changes.set(k,price)
  }
  if(!changes.size)throw Error('Missing Yuquan road connection')
  updateCosts(g,changes)
  g.survey=projected
}

/** The Poyang carriageway already had a connected road grid before
 * landscape.py's slate became a separate support. Only bind the height.
 * The roadbed and wet cells continue under the two projecting shoulders. */
export function surveyedPoyang(s:SurfaceData,project:Sample){
  const g=s.roads,site=s.layers?.relief?.entries?.sites.get(poyangKind)
  if(!g||!site)return
  const way='962341680.0',axis=g.meta.roads.find(w=>w[0]===way)
  if(!poyangSite(site)||!axis||axis[2]!==7.2||axis[3]!=='residential'||
     axis[4].join('/')!=='-373.43,302.18/-321.55,302.41')throw Error('Stale Poyang crossing')

  // The two end cells cover the full span. The same contact page can
  // straddle the shared tile boundary and appear in both lists.
  const parts=new Set<ContactPage>()
  for(const [x,z]of axis[4])for(const row of s.pages.get(s.cell(x,z))??[]){
    if(row.layer==='relief'&&row.support&&row.kind===poyangKind)parts.add(row)
  }
  const rows=[...parts]
  if(rows.reduce((n,r)=>n+r.length,0)!==site.count)throw Error('Incomplete Poyang deck')
  const previous=g.survey
  g.survey=(x,z)=>{
    // Broad phase only. Exact support triangles determine both oblique
    // ends and shoulders, never the lane width or a highest nearby floor.
    if(x>=-374&&x<=-321&&z>=297&&z<=307){
      let hit:{id:string;y:number;way:string}|undefined
      for(const row of rows)project(row,x,z,y=>{
        if(!hit||y>hit.y)hit={id:row.key,y,way}
      })
      if(hit)return hit
    }
    return previous?.(x,z)
  }
}

export function surveyedCrossing(s:SurfaceData,project:Sample){
  yuquan(s,project)
  surveyedPoyang(s,project)
}
