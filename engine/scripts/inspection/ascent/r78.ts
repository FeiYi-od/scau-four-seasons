// SPDX-License-Identifier: MIT
// scau-four-seasons@5aaecd1, src/districts/{taishan,south}/model.py.
// The ledger describes old source triangles. Its presence alone grants no
// permission to replace them. Require the signed removal in the mounted site.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import type {Vec} from '../../../src/content/schema'
import type {Renewal} from '../../../src/content/siteCuts'
import type {SurfaceData} from '../../../src/content/surface'
import type {flights} from './flights'
import ledger from './r78-retired.json'
import source from './r78-source.json'

type Group=keyof typeof source
type Course={
  id:string;zone:string;rows:number[];groups:Group[]
  kind:'platform'|'entrance'|'gallery';points:Vec[]
}
type Read=Parameters<typeof flights>[0]
const points:Record<string,Vec[]>={
  ts3: [[883.132,-7,540.438],[881.682,-6.78,540.438],[867.132,-0.88,540.438],[853.132,-0.88,540.438],[837.132,-0.88,540.438],[828.132,-0.88,540.438],[820.132,-1.208,540.438]],
  ts4e: [[883.61002,-7.38,504.52667],[881.57025,-7.148,504.49613],[876.6108,-5.802,504.42188],[875.42166,-5.802,505.02415]],
  ts4w: [[819.6017,-2.869,504.60351],[828.60069,-2.098,504.73823]],
  ts7w: [[887.10253,-7.077,541.17293],[895.10136,-6.75,541.30972]],
  ts8w: [[886.49266,-7.388,502.75874],[889.49213,-7.05,502.70211],[890.57577,-7.025,507.12244],[894.57506,-7.025,507.04692]],
  ts8n: [[917.1813,-8.505,485.97639],[917.25682,-7.835,489.97567],[917.31534,-7.339,493.07512],[917.338,-7.036,494.27491]],
  ts78: [[918.26557,-6.752,531.90443],[918.37159,-6.93,525.70534],[918.49128,-6.93,518.70636],[918.56823,-7.025,514.20702]],
  j6: [[-249.3075,-2.9594,392.05472],[-245.59293,-2.058,388.28828],[-241.0568,0.623,383.68882],[-234.56156,3.472,377.10289]],
  xyas: [[-601.63515,-0.408,336.20431],[-601.66754,-0.053,332.75446]],
  xyan: [[-601.82294,-1.05,316.20519],[-601.78491,-0.053,320.25501]],
}
function course(id:string,zone:string,rows:number[],kind:Course['kind'],groups:Group[]):Course{
  return {id,zone,rows,kind,groups,points:points[id]}
}
export const r78Routes=[
  course('ts3','泰山 3 栋 · 东阶穿天井至西街',[4,2],'gallery',['d3east','d3base','d3west']),
  // community():957 closes the east door. Only the eight outer risers and
  // landing belong to this approach. Do not materialise steps behind it.
  course('ts4e','泰山 4 栋 · 东街至下沉灰门前',[8],'entrance',['d4east']),
  course('ts4w','泰山 4 栋 · 西坡至社区中心门前',[6],'entrance',['d4west','d4base']),
  course('ts7w','泰山 7 栋 · 西侧坡道',[65],'entrance',['d7west','d7base']),
  course('ts8w','泰山 8 栋 · 西沿街坡道',[61],'entrance',['d8west','d8base']),
  course('ts8n','泰山 8 栋 · 北侧砖路至办公室门前',[64],'entrance',['north']),
  course('ts78','泰山 7 至 8 栋 · 停车平台',[68,62],'platform',['shared','d7base','d8base']),
  course('j6','第六教学大楼 · 西南两跑宽梯',[98],'platform',['teaching']),
  course('xyas','华农酸奶文化馆 · 南入口',[114],'entrance',['south']),
  course('xyan','华农酸奶文化馆 · 北入口',[115],'entrance',['entry'])
]
// All 13 candidates remain addressable. The fifth J6 door only overlaps
// elevated decoration, so its existing steps must remain mounted.
export const r78Candidates=ledger.items.map(item=>({
  row:item.row,site:item.site,plot:item.key,stationSha256:item.stationSha256,
  previous:'architecture-entry-'+item.index+'-'+item.key,
  course:r78Routes.find(r=>r.rows.includes(item.row))?.id??null,
  ...(item.row===102?{retain:'仅有上层装饰面，未核实同址替代楼梯。'}:{})
}))
export const r78Ledger=createHash('sha256').update(readFileSync(new URL('./r78-retired.json',import.meta.url))).digest('hex')
const support=(group:Group)=>'ascent-r78-'+group

// Explicit lookup for geometric QA. A hit on a different floor below the
// same XZ must never count as the tread we intend the avatar to stand on.
export function r78Addresses(){
  const pages=new Map<string,Map<number,string>>()
  for(const [group,plan] of Object.entries(source))for(const block of plan.blocks){
    const [page,chunk,spans]=block as [string,number,number[]]
    const key=page+'/'+chunk
    if(!pages.has(key))pages.set(key,new Map())
    const entries=pages.get(key)!
    for(let k=0;k<spans.length;k+=2)for(let i=spans[k];i<spans[k]+spans[k+1];i++){
      if(entries.has(i))throw Error('r78-overlapping-source '+key+'/'+i)
      entries.set(i,group)
    }
  }
  return pages
}

export function r78Courses(surface:SurfaceData){
  const kinds=new Set<string>()
  for(const pages of surface.pages.values())for(const p of pages)if(p.kind.startsWith('ascent-r78-')&&p.support)kinds.add(p.kind)
  return r78Routes.filter(c=>c.groups.every(g=>kinds.has(support(g))))
}
export function checkR78Walk(id:string,trace:readonly (readonly unknown[])[]){
  const c=r78Routes.find(c=>c.id===id)
  if(!c)return
  const pages=new Set(trace.map(row=>String(row[5]).split('.')[1]))
  if(!pages.has(support(c.groups[0]))||(id==='ts3'&&!pages.has(support('d3west'))))
    throw Error('missing-r78-treads '+id)
}

export function r78Flights(face:Read,renewal:Renewal|undefined,pages:SurfaceData['pages']){
  if(!renewal)return
  if(renewal.geometry!==ledger.geometry||renewal.contact!==ledger.contact||renewal.ledger!==r78Ledger)
    throw Error('r78-source-mismatch')
  const active=new Set<number>(),kinds=new Set<string>()
  for(const list of pages.values())for(const p of list)if(p.kind.startsWith('architecture-entry-'))kinds.add(p.kind)
  for(const e of renewal.entries){
    const c=r78Candidates.find(c=>c.row===e.row)
    if(!c?.course||active.has(e.row)||c.site!==e.site||c.stationSha256!==e.stationSha256||kinds.has(c.previous))
      throw Error('r78-retirement-mismatch '+e.row)
    active.add(e.row)
  }
  const routes=r78Routes.filter(c=>c.rows.some(r=>active.has(r)))
  if(routes.some(c=>c.rows.some(r=>!active.has(r))))throw Error('r78-incomplete-course')
  const groups=Array.from(new Set(routes.flatMap(c=>c.groups)))
  const faces:ReturnType<Read>['face'][]=[]
  const used=new Set<string>()
  for(const group of groups){
    const plan=source[group],first=faces.length
    const materials:Record<string,number>={...plan.materials}
    for(const block of plan.blocks){
      const [page,chunk,spans]=block as [string,number,number[]]
      for(let k=0;k<spans.length;k+=2)for(let i=spans[k];i<spans[k]+spans[k+1];i++){
        const key=[page,chunk,i].join('/')
        if(renewal.render.some(b=>b.page===page&&b.chunk===chunk&&b.drop.some(([a,n])=>i>=a&&i<a+n)))
          throw Error('r78-overlapping-tread '+key)
        const hit=face(page,chunk,i,'r78-'+group),[a,b,c]=hit.face.triangle
        const area=((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]))/2
        if(used.has(key)||!(area>.04)||!(materials[hit.red]>0))throw Error('r78-invalid-tread '+key)
        used.add(key)
        materials[hit.red]--
        faces.push(hit.face)
      }
    }
    if(faces.length-first!==plan.count||Object.values(materials).some(n=>n!==0))throw Error('r78-count '+group)
  }
  const evidence={ledger:r78Ledger,source:'scau-four-seasons@5aaecd1',groups,
    input:groups.map(group=>({group,...source[group]})),count:faces.length,
    candidates:r78Candidates.map(c=>({...c,mounted:active.has(c.row)})),routes}
  return {faces,supports:groups.map(support),evidence}
}
