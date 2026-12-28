// SPDX-License-Identifier: MIT
import type {ContactPage,SurfaceData} from './surface'

type PortalPlan={
  recipes?:string[]
  coarse:number[][]
  blocks:{page:string;chunk:number;fragment:number;size:number
    edits:[number,number[],number[],number[],number?][]}[]
}
const recipe='tools/terrain_survey/qilin_portal.py#fit'
const grid=[
  [771099,-1193,-1201],[772699,-1210,-1206],[772700,-1186,-1202],[772701,-1195,-1203],
  [774301,-1211,-1205],[774302,-1194,-1203],[775902,-1210,-1206],[775903,-1193,-1203]
]
// WSP coordinates in the original 1 mm frame at [456,-12,-168].
// The renderer uses four triangles across the lip, the contact archive
// uses only three. Preserve that topology and both lower bearings.
const edge:[number,number[],number[]][]=[
  [954,[-18600,126,-14300,-19950,-68,-18500,-18600,-454,-14300],[-32,-68,-454]],
  [957,[-21300,-444,-22700,-19950,-68,-18500,-19950,131,-18500],[-444,-68,-44]],
  [958,[-19950,-68,-18500,-18600,126,-14300,-19950,131,-18500],[-68,-32,-44]],
  [959,[-19950,131,-18500,-21300,136,-22700,-21300,-444,-22700],[-44,2,-444]]
]
const wall=[
  [43740,-1245,-18230,43740,-1187,-18230,43605,-1216,-18650],
  [43470,-1244,-19070,43605,-1187,-18650,43605,-1216,-18650],
  [43605,-1187,-18650,43470,-1186,-19070,43470,-1244,-19070]
]
const same=(a:number[],b:number[])=>a.length===b.length&&a.every((v,i)=>v===b[i])

/** Stage this single signed wall-ground page alongside the entrance
 * walls. The caller publishes the map only after all checks succeed. */
export function fitQilinPortal(s:Pick<SurfaceData,'cell'|'pages'|'triangles'>,plan:PortalPlan|undefined,changes:Map<ContactPage,Float32Array>){
  const index=plan?.recipes?.indexOf(recipe)??-1
  if(!plan||index<0)return
  const block=plan.blocks.find(b=>b.page==='ee2b5d48a328e41b'&&b.chunk===6)
  if(block?.fragment!==2803||block.size!==960||!grid.every(row=>plan.coarse.some(g=>same(row,g))))
    throw Error('Missing Qilin portal survey')
  for(const [face,old,top] of edge){
    const edit=block.edits.find(e=>e[0]===face)
    if(!edit||edit[4]!==index||!same(edit[1],[121,123,119,5])||!same(edit[2],old)||!same(edit[3],top))
      throw Error('Stale Qilin portal lip '+face)
  }
  const pages=s.pages.get(s.cell(436.05,-186.5))?.filter(p=>p.key==='surface.wall-ground.13.-6')
  const page=pages?.[0]
  if(!page||pages?.length!==1||page.kind!=='wall-ground'||page.layer||page.support||changes.has(page))
    throw Error('Missing Qilin portal wall')
  const data=s.triangles(page).slice()
  if(data.length!==43*9||wall.some((p,i)=>p.some((v,k)=>Math.round(data[(40+i)*9+k]*100)!==v)))
    throw Error('Stale Qilin portal wall')
  // Only four copies of the three original high corners. No new collider.
  const height=(i:number,j:number)=>Math.round((-12000+edge[i][2][j])/10)*.01
  data[40*9+4]=height(0,0)
  data[41*9+4]=data[42*9+1]=height(1,2)
  data[42*9+4]=height(3,1)
  changes.set(page,data)
}
