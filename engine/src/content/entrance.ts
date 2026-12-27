// SPDX-License-Identifier: MIT
import {retireDingyingSide} from './dingyingKerb'
import {retireSides,validateLay,type Lay,type Course} from './stoneCourse'
import type {ContactPage,ContactRow,Page,SurfaceData} from './surface'
import type {Vec} from './schema'
import {terraceKind,terraceSite,terraceTread,validateLectures} from './lectureSteps'
import {uuidKind,uuidSite,verifyYanshanPorch,yanshanKind} from './yanshanPorch'
import {courtGrade} from './teachingCourt'
import {retiredCourt} from './zhuyuanCourt'
import {mountedPitchBank,pitchBankNode} from './pitchBank'
import {restoredRoads} from './roadRecovery'
import type {RetiredSide} from './retiredSides'
import {fitEntranceWalls,type EntryWall} from './entranceWalls'

type Site={
  host:string;kind:string;source:string;fillCM?:number
  anchor:[page:string,chunk:number,fragment:number,face:number];count:number
}
type Stamp=[face:number,ink:number[],p:number[]]
type Edit=[...Stamp,vertices:number[],recipe?:number]
type Block={page:string;chunk:number;fragment:number;size:number;before:number
  edits:Edit[];course?:Lay;anchor?:Stamp;extension:number[][];ramp?:string;parents?:number[]}
export type Planter={address:Site['anchor'];mm:number[];y:number}
export type EntryPlan={
  previous:string
  recipes?:string[]
  courses?:Course[]
  sites:Site[]
  walls?:EntryWall[]
  coarse:[index:number,prior:number,value:number][]
  trees:{tree:number;before:Vec;target:[number,number];kind:string;planter?:Planter}[]
  blocks:Block[]
}
export const stairKind=(k:string)=>/^relief-steps-[0-9]{1,18}$/.test(k)||uuidKind(k)
export const stairId=(id:string)=>id.startsWith('surface.relief-steps-')
const ints=(a:number[],n:number,lo:number,hi:number)=>Array.isArray(a)&&a.length===n&&
  a.every(x=>Number.isSafeInteger(x)&&x>=lo&&x<=hi)
const word=(a:number[],n:number)=>ints(a,n,-32767,32767)
/** The visible soil is above a separate walking surface. Only accept a
 * surveyed flat triangle, with a full trunk clearance on all three edges.
 * No new walkable plane or height adjustment to the neighbouring path. */
export function planterSeat(soil:Planter,target:number[],pages:Map<string,Page>){
  if(!soil||!Array.isArray(soil.address)||soil.address.length!==4||
     !ints(soil.mm,9,-4000000,4000000)||!Number.isSafeInteger(soil.y)||
     !ints(target,2,-400000,400000))return false
  const [page,chunk,fragment,face]=soil.address,host=pages.get(page),p=soil.mm
  if(!host||!ints([chunk,fragment,face],3,0,host[3]-1)||fragment+face>=host[3])return false
  for(let i=0;i<9;i+=3){
    const j=(i+3)%9,dx=p[j]-p[i],dz=p[j+2]-p[i+2]
    const side=(target[0]*10-p[i])*dz-(target[1]*10-p[i+2])*dx
    if(p[i+1]!==soil.y||side<=0||side<275*Math.hypot(dx,dz))return false
  }
  return true
}

export const poyangKind='relief-steps-962341680'
export function poyangSite(s:Site){
  const {anchor:a}=s
  return s.kind===poyangKind&&s.host==='campus.landmark.poyang-bridge'&&
    s.source==='src/campus/landscape.py#deck'&&s.count===66&&s.fillCM===undefined&&
    Array.isArray(a)&&a.length===4&&a[0]==='bbabc238a88025e1'&&a[1]===1&&a[2]===250&&a[3]===710
}
export function zhiyuanSite(s:Site){
  const {anchor:a}=s
  return s.host==='campus.plot.205495147'&&s.kind==='relief-steps-205495147'&&
    s.source==='src/districts/taishan/zhiyuan.py#front'&&s.fillCM===undefined&&s.count===1152&&
    Array.isArray(a)&&a.length===4&&a[0]==='a33217810ff89a31'&&a[1]===20&&a[2]===3787&&a[3]===1338
}
const stamp=([face,ink,p]:Stamp|Edit,n:number)=>
  Number.isSafeInteger(face)&&face>=0&&face<n&&ints(ink,4,0,255)&&word(p,9)

/** A flight can straddle four physics tiles and reference a single WSP
 * fragment on a different lattice. Only the referenced centres and blocks
 * may change. Retired and live entrances must never share a support key. */
export class Entrances{
  readonly sites=new Map<string,Site>()
  readonly retiredSides=new Map<string,RetiredSide>()
  readonly retiredWalls=new Map<string,ContactPage>()
  readonly heights=new Map<number,number>()
  private roadRecipes?:Set<number>
  private roadNodes?:Set<number>
  /** Only grid cells the recorded sole could touch. Skipping the adjacent
   * cell loses people standing over a seam with an unchanged centre ray. */
  nearRoad(s:SurfaceData,x:number,z:number,r:number){
    if(!this.roadNodes?.size||!s.inBounds(x,z,r))return false
    const {x:x0,z:z0,step}=s.shape
    const xmax=Math.floor((x+r-x0)/step)+1,zmax=Math.floor((z+r-z0)/step)+1
    for(let i=Math.floor((z-r-z0)/step);i<=zmax;i++)
      for(let j=Math.floor((x-r-x0)/step);j<=xmax;j++)
        if(this.roadNodes.has(i*s.cols+j))return true
    return false
  }
  road(recipe:number|undefined){return recipe!==undefined&&this.roadRecipes?.has(recipe)}
  private pages=new Map<string,Map<number,Block>>()
  private totals=new Map<string,number>()
  constructor(readonly spec:EntryPlan,tiles:Page[],contacts:ContactRow[]){
    if(!spec||!/^[a-f0-9]{64}$/.test(spec.previous)||!Array.isArray(spec.sites)||
       !spec.sites.length||spec.sites.length>128||!Array.isArray(spec.blocks)||spec.blocks.length>512||
       !Array.isArray(spec.coarse)||spec.coarse.length>4096||!Array.isArray(spec.trees)||spec.trees.length>128)
      throw Error('Invalid entrance catalogue')
    const {recipes}=spec
    if(recipes!==undefined&&(!Array.isArray(recipes)||!recipes.length||recipes.length>256||
        new Set(recipes).size!==recipes.length||recipes.some(r=>typeof r!=='string'||r.length>180||
          !/^(?:src\/(?:seasons|campus|districts)|tools\/terrain_survey)\/(?:[a-z0-9_]+\/)*[a-z0-9_]+\.py#[a-z0-9_]+$/.test(r))))
      throw Error('Invalid ground recipes')
    const pages=new Map(tiles.map(row=>[row[11],row]))
    for(const site of spec.sites){
      const {kind,host,source,anchor,count}=site
      if(site.fillCM!==undefined&&(!Number.isInteger(site.fillCM)||site.fillCM<1||site.fillCM>1200)||
          !stairKind(kind)||kind===poyangKind&&!poyangSite(site)||this.sites.has(kind)||!/^campus\.(plot|landmark)\.[a-z0-9_-]+$/.test(host)||
          (uuidKind(kind)?!uuidSite(site):kind==='relief-steps-205495147'?!zhiyuanSite(site):
           !/^src\/(?:campus|seasons)\/(?:[a-z0-9_]+\/)*[a-z0-9_]+\.py#[a-z0-9_]+$/.test(source))||
          !Array.isArray(anchor)||anchor.length!==4||!Number.isSafeInteger(count)||count<1||count>2048||
          (kind===terraceKind?!terraceSite(site):
            host.startsWith('campus.plot.')&&kind!=='relief-steps-'+host.slice('campus.plot.'.length)))
        throw Error('Invalid stair provenance')
      const [page,chunk,fragment,face]=anchor,box=pages.get(page)
      if(!box||!ints([chunk,fragment,face],3,0,box[3]-1)||fragment+face>=box[3]||
          contacts.filter(c=>c[2]===kind).reduce((sum,c)=>sum+c[3],0)!==count)
        throw Error('Missing stair host '+host)
      this.sites.set(kind,site)
    }
    if(contacts.some(c=>!this.sites.has(c[2])))throw Error('Unclaimed entrance page')
    for(const tree of spec.trees)if(tree?.planter!==undefined&&!planterSeat(tree.planter,tree.target,pages))
      throw Error('Invalid planter support')
    const used=new Set<number>()
    if(spec.courses!==undefined&&(!Array.isArray(spec.courses)||spec.courses.length>64))
      throw Error('Invalid course index')
    let total=0
    for(const b of spec.blocks){
      const {page,chunk,fragment,size,before,edits,extension,anchor}=b,box=pages.get(page)
      if(!box||!ints([chunk,fragment,size,before],4,0,box[3]*4)||size<1||chunk>=box[3]||
          fragment+size>box[3]||before<size||!Array.isArray(edits)||edits.length>before||
          !Array.isArray(extension)||!edits.length&&!extension.length&&!b.course||extension.length%2||
          extension.length>4096||(total+=edits.length+extension.length)>64000)
        throw Error('Invalid entrance block')
      if(b.course!==undefined){
        if(!spec.courses||box[0]<1||box[0]>2||size!==before||edits.length||b.ramp)
          throw Error('Mixed stone layout')
        validateLay(b.course,size,spec.courses)
        used.add(b.course.batch)
      }
      if(b.ramp!==undefined&&!this.sites.get(b.ramp)?.fillCM)throw Error('Unknown ramp host')
      let prev=-1
      for(const q of edits){
        if(!Array.isArray(q)||q.length!==(recipes?5:4)||
            (recipes&&!ints([q[4]!],1,0,recipes.length-1))||!stamp(q,before)||q[0]<=prev||
            (!word(q[3],3)&&!word(q[3],9)))
          throw Error('Invalid stair vertices')
        prev=q[0]
      }
      if(extension.length){
        const band=b.parents?1:0
        if(b.parents&&!ints(b.parents,extension.length/2,0,size-1))throw Error('Invalid paving parents')
        if(box[0]!==band||!anchor||!stamp(anchor,size)||extension.some(a=>!Array.isArray(a)||a.length!==13||
           !word(a.slice(0,9),9)||!ints(a.slice(9),4,0,255)))throw Error('Invalid entrance paving')
        this.totals.set(page,this.reserve(page)+extension.length)
      }
      if(!this.pages.has(page))this.pages.set(page,new Map())
      const parts=this.pages.get(page)!
      if(parts.has(chunk))throw Error('Repeated entrance fragment')
      parts.set(chunk,b)
    }
    verifyYanshanPorch(spec)
    validateLectures(spec)
    if(spec.courses&&used.size!==spec.courses.length)throw Error('Unlinked stone contact')
  }
  /** Solid plinths may be taller than the player's eye. Only a surface
   * over this stair's footprint can replace its buried terrain level. */
  buries(id:string,dy:number){
    if(!(dy>0)||!stairId(id))return false
    const site=this.sites.get(id.slice(8,id.indexOf('.',8)))
    return site?.fillCM!==undefined&&dy*100<=site.fillCM
  }
  reserve(page:string){return this.totals.get(page)??0}
  at(page:string,chunk:number){return this.pages.get(page)?.get(chunk)}
  edit(page:string,chunk:number,face:number){
    const edits=this.at(page,chunk)?.edits
    if(!edits)return
    let lo=0,hi=edits.length
    while(lo<hi){const mid=(lo+hi)>>>1;if(edits[mid][0]<face)lo=mid+1;else hi=mid}
    if(edits[lo]?.[0]===face)return edits[lo]
  }
  /** Rigidly fitted parts, including children of a handrail, belong to
   * their entrance. Levelling soil must never claim it as a building. */
  owner(page:string,chunk:number,face:number){
    if(terraceTread(page,chunk,face))return this.sites.get(terraceKind)?.host
    const item=this.edit(page,chunk,face)
    if(item?.[4]===undefined)return
    const recipe=this.spec.recipes?.[item[4]]
    if(item[3].length!==9){
      const porch=this.sites.get(yanshanKind)
      return porch&&recipe===porch.source?porch.host:undefined
    }
    const sites=this.spec.sites.filter(s=>s.source===recipe)
    if(sites.length===1)return sites[0].host
  }
  /** The first sample is the assembled grade, not the survey alone. */
  mount(s:SurfaceData,d:Int16Array,prior:Map<number,number>){
    fitEntranceWalls(s,this.sites,this.spec.walls,this.spec,this.retiredSides)
    const backed=new Set(this.spec.walls?.flatMap(([, ,items])=>items.map(([,owner])=>owner)))
    for(const b of this.spec.blocks)if(b.ramp&&!backed.has(b.ramp))throw Error('Unpaired ramp cut')
    const c=s.cols,grid=s.grid
    const bank=mountedPitchBank(s,this.spec)
    const east=this.sites.get('relief-steps-205381523')
    const terrace=east?.source==='src/campus/terrain743/terrace743.py#bed_under'&&
      east.host==='campus.plot.205381523'&&east.anchor.join('/')==='595642edea0d8482/3/1862/234'
    const zhuyuan=retiredCourt(s,this.spec)
    const roads=restoredRoads(s,this.spec)
    let last=-1
    for(const row of this.spec.coarse){
      if(!Array.isArray(row)||row.length!==3||!row.every(Number.isSafeInteger))
        throw Error('Invalid entry grade')
      const [k,old,next]=row,i=Math.floor(k/c),cell=k-i
      if(k<=last||k<=c||k>=grid.length-c||!(k%c)||k%c===c-1||
         old!==grid[k]+d[k]||old===next||Math.abs(next)>32767||
         (Math.abs(next-old)>80&&!roads.nodes.has(k)&&!zhuyuan?.has(k)&&!(terrace&&courtGrade(s,k,old,next))&&!(bank&&pitchBankNode(k,old,next)))||
         prior.has(k)||(s.wet[k>>3]&(1<<(k&7)))||s.omitted(cell)||s.omitted(cell-1)||
         s.omitted(cell-c)||s.omitted(cell-c+1))throw Error('Stale entrance grade '+k)
      this.heights.set(k,next-old)
      prior.set(k,next-old)
      last=k
    }
    for(const item of this.spec.trees)if(!this.sites.has(item.kind))
      throw Error('Unbound stair planting')
    if(this.spec.courses)retireSides(s,this.spec.courses,this.sites,this.retiredWalls)
    retireDingyingSide(s,this.retiredWalls)
    this.roadRecipes=roads.recipes
    this.roadNodes=roads.nodes
  }
}
