// SPDX-License-Identifier: MIT
import {mountEastLab,plinthFaces} from './eastLabPlinth'
import {mountSongshan,songshanFaces,songshanFoundation} from './songshan'
import {StreetPosts,streetFaces} from './streetFixtures'
import {expandEntryTape} from './entryTape'
import {expandFanTape} from './fanTape'
import type {ContactLayers} from './contactLayers'
import type {Finishes} from './finishes'
import type {Cover} from './cover'
import {poyangKind,stairId} from './entrance'
import {entranceWall} from './entranceWalls'
import {shallowKerb,shoreId,vergeId,walkDeck} from './relief'
import {entryKerb,huashanPath} from './entryKerb'
import {roadProfile} from './roadProfile'
import {surveyedCrossing} from './roadCrossing'
import {surveyedLane} from './roadLane'
import {walkingRoutes} from './roadWalk'
import {stairPoints} from './roadStairs'
import {retiredCourtSlab,xiyuanWest} from './xiyuanWest'
import {linkFootways} from './hs2FootLinks'
import {seatBenchTree} from './hs2Rise45'
import {edgeKind} from './roadEdges'
import type {Roads} from './roads'
import type {WorldDef,Vec} from './schema'
export type FileRef={path:string;bytes:number;sha256:string}
export type Page=[number,number,number,number,number,number,number,number,number,number,number,string]
export type StockProjection={geometry:string;pages:string[];units:[
  id:string,p:number[],bakedP:number[],yaw:number,pitch:number,bakedAxis:number,bakedPitch:number,faces:number,spans:number[],bakedYaw?:number][]}
export type Atlas={schema:1;source:string;contact:FileRef;geometry:FileRef;textures:FileRef[];pages:Page[];stock?:StockProjection
  fragments?:Record<string,[chunk:number,first:number,count:number,host:string][]>
  totals:Record<string,number[]>;triangles:number;trees:number;navigation?:FileRef;cover?:FileRef;finishes?:FileRef;layers?:FileRef[]}
export type ContactPage={key:string;x:number;z:number;offset:number;length:number;kind:string;layer?:string;support?:boolean;first?:number}
// WestGrade retains a signed survey with the same ContactPage identities.
// Decoded vertices depend on which surface projects the page.
const supportFaces=new WeakMap<SurfaceData,WeakMap<ContactPage,Float32Array>>()
export type ContactRow=[number,number,string,number,number,number,number,number]
type Header={schema:1;joins?:[number,number,number,number][];x:number;z:number;width:number;height:number;tile:number;step:number;trees:number;pages:ContactRow[]}

export function unpack<T>(bytes:Uint8Array){
  const n=new DataView(bytes.buffer,bytes.byteOffset).getUint32(0,true)
  if(n>bytes.length-4||n>8e6)throw Error('Bad page header')
  const header=JSON.parse(new TextDecoder().decode(bytes.subarray(4,n+4)))
  let data=bytes.subarray(n+4)
  if(header?.fanTape!==undefined)data=expandFanTape(header,data)
  return {header:header as T,data:header?.entryTape===undefined?data:expandEntryTape(header,data)}
}

/** Immutable after compilation. Several independent headless worlds can share
 * the compressed contact table. Rapier colliders still belong to one world. */
export class SurfaceData{
  readonly alignRoad?:ReturnType<typeof roadProfile>
  readonly west?:ReturnType<typeof xiyuanWest>
  readonly walkVia?:(from:Vec,to:Vec)=>Vec|{points:Vec[];preferred?:boolean}|undefined
  readonly grid:Int16Array
  // The original tree count stays in the signed header. Appended rows share
  // the same six-float layout, physics pages, canopy batches and shade grid.
  readonly trees:Float32Array
  readonly saplings:{site:string;asset:string;row:number;wash:number}[]=[]
  readonly pages=new Map<number,ContactPage[]>()
  readonly forest=new Map<number,number[]>()
  private roadPages?:Map<number,ContactPage[]>
  private replacedApron?:ContactPage
  readonly shape:Header
  readonly raw:Uint8Array
  readonly cols:number
  readonly rows:number
  private bridgePages?:Map<number,ContactPage[]>
  readonly wet:Uint8Array
  readonly gaps:Uint8Array
  constructor(bytes:Uint8Array,readonly roads?:Roads,readonly cover?:Cover,readonly finishes?:Pick<Finishes,'at'>,readonly layers?:ContactLayers){
    if(layers)this.finishes=layers.withFinishes(finishes)
    const {header:h,data}=unpack<Header>(bytes)
    this.shape=h;this.raw=data
    if(h.schema!==1||h.width<=0||h.height<=0||h.step<=0||h.tile%h.step||
      h.width*h.height/h.step**2>12e6||!(h.trees>=0&&h.trees<1e6)||h.pages.length>1e5)throw Error('Bad support grid')
    if(h.joins&&(!Array.isArray(h.joins)||h.joins.length>128||
      h.joins.some(q=>!Array.isArray(q)||q.length!==4||q.some(x=>!Number.isFinite(x))||Math.abs(q[1]-q[3])>10)))
      throw Error('Invalid terrain joint')
    const cols=this.cols=h.width/h.step+1,rows=this.rows=h.height/h.step+1,n=cols*rows
    const table=this.grid=new Int16Array(n)
    for(let j=0,k=0;j<rows;j++)for(let i=0;i<cols;i++,k++){
      table[k]=(i?table[k-1]:0)+(data[k]|data[k+n]<<8)
    }
    let offset=2*n
    this.wet=data.subarray(offset,offset+=Math.ceil(n/8))
    this.gaps=data.subarray(offset,offset+=Math.ceil((cols-1)*(rows-1)/8))
    const forest=this.trees=new Float32Array(h.trees*6)
    for(let i=0;i<h.trees;i++){
      for(let j=0;j<6;j++){
        const k=offset+i+2*j*h.trees,u=data[k]|(data[k+h.trees]<<8)
        forest[6*i+j]=(u<<16>>16)/(j===0||j===2?10:j===5?1:100)
      }
    }
    offset+=12*h.trees
    const original=offset
    const moves=layers?.relief?.spec.posts,posts=moves&&new StreetPosts(moves)
    const decode=(row:ContactPage)=>this.triangles(row)
    const attach=(bounds:ContactRow,row:ContactPage)=>{
      const [,,,,x0,z0,x1,z1]=posts?.bind(bounds,row,decode)??bounds
      for(let u=Math.floor(x0/h.tile);u<=Math.floor(x1/h.tile);u++){
        for(let v=Math.floor(z0/h.tile);v<=Math.floor(z1/h.tile);v++){
          const key=u*65536+v
          if(!this.pages.has(key))this.pages.set(key,[])
          this.pages.get(key)!.push(row)
          // Only decks qualify. The water field and sub-deck samples
          // remain live, including at the slanted edge of the road.
          const lakeWalk=row.kind==='hs2-east-bridge-deck'
          if(row.support&&(lakeWalk||row.layer&&(row.kind==='hsreal-bridge-deck'||
              row.kind===walkDeck||row.layer==='relief'&&row.kind===poyangKind))){
            const index=this.bridgePages??=new Map<number,ContactPage[]>()
            if(!index.has(key))index.set(key,[])
            index.get(key)!.push(row)
          }
          if((row.layer==='roadbed'&&row.kind===edgeKind||row.layer==='relief'&&(row.kind===walkDeck||row.kind==='relief-kerb'))&&row.support){
            const index=this.roadPages??=new Map<number,ContactPage[]>()
            if(!index.has(key))index.set(key,[])
            index.get(key)!.push(row)
          }
        }
      }
    }
    for(const page of h.pages){
      const [tx,tz,kind,count,x0,z0,x1,z1]=page
      if(!/^[a-zA-Z0-9_-]+$/.test(kind)||!Number.isSafeInteger(count)||count<1||count>1e6||
        Math.max(x1-x0,z1-z0)>1024)throw Error('Invalid contact range')
      const row:ContactPage={key:'surface.'+kind+'.'+tx+'.'+tz,x:tx*h.tile,z:tz*h.tile,kind,offset,length:count}
      if(layers?.elevation)row.first=(offset-original)/18
      attach(page,row)
      offset+=18*count
    }
    if(roads&&(roads.meta.cols!==h.width+1||roads.meta.rows!==h.height+1||roads.meta.x!==h.x||roads.meta.z!==h.z))throw Error('Road grid origin differs from ground')
    if(offset!==data.length)throw Error('Mismatched contact bytes')
    layers?.mountPlacements(this.grid,h.pages)
    layers?.roadbed?.mount(this.grid,this.trees,this)
    layers?.cuts?.projected(this.grid,forest,layers.roadbed?.file?.sha256)
    layers?.mount(h.tile,h.pages,attach)
    posts?.verify()
    layers?.fit?.mount(this)
    // Resolve all edits to the old survey *before* adding new rows. Existing
    // transplants and size changes must never index a later district's trees.
    const sites=layers?.cuts?.sites??[]
    const additions=sites.reduce((n,s)=>n+(s.saplings?.length??0),0)
    if(additions){
      if(h.trees+additions>=1e6)throw Error('Invalid forest size')
      const key=(x:number,z:number)=>Math.round(x*10)+'.'+Math.round(z*10)
      const occupied=new Set<string>()
      for(let i=0;i<forest.length;i+=6)occupied.add(key(forest[i],forest[i+2]))
      for(const {spec} of layers?.fit?.frontages??[])
        for(const [,x,,z] of spec.transplants??[])occupied.add(key(x/100,z/100))
      this.trees=new Float32Array(forest.length+6*additions)
      this.trees.set(forest)
      let i=forest.length
      for(const {site,asset,saplings} of sites)if(saplings)for(const [row,[x,y,z,w,h,code,wash]] of saplings.entries()){
        this.trees.set([x/100,y/100,z/100,w/100,h/100,code],i)
        const id=key(this.trees[i],this.trees[i+2])
        if(!this.inBounds(this.trees[i],this.trees[i+2])||occupied.has(id))throw Error('Invalid planting at '+site+': '+id)
        occupied.add(id)
        this.saplings.push({site,asset,row,wash:wash/100})
        i+=6
      }
    }
    if(layers?.viaduct)roads!.replaceDeck(layers.viaduct)
    this.alignRoad=roadProfile(this)
    layers?.relief?.mount(this)
    mountEastLab(this,attach)
    mountSongshan(this,attach)
    const project=this.project.bind(this)
    surveyedCrossing(this,project)
    surveyedLane(this,project)
    walkingRoutes(this,project)
    // Index the final tree positions after all authored transplants.
    for(let i=0;i<this.trees.length;i+=6){
      const key=this.cell(this.trees[i],this.trees[i+2])
      if(!this.forest.has(key))this.forest.set(key,[])
      this.forest.get(key)!.push(i)
    }
    this.west=xiyuanWest(this,attach)
    if(this.west?.court&&cover)this.cover=cover.withoutHorizontal(retiredCourtSlab)
    // During assembly, a query can see an attached WestGrade page before
    // its runtime triangles are available. Drop any cached raw decode.
    if(this.west){
      supportFaces.delete(this)
      // Validate the original flights before the grade, then bind the
      // active routes to the replacement court and the unchanged north stair.
      if(roads?.walk?.stairs){
        const stairs=stairPoints(this)
        if(!stairs)throw Error('Missing Huashan stair binding')
        roads.walk.stairs=stairs
      }
    }
    if(this.west?.court){
      // The signed relief apron sits up to 1.5 m above the rebuilt
      // 2/3 passage. Keep it in the pre-grade survey for save migration.
      const spec=layers?.relief?.spec,cell=this.cell(-1165,-307),pages=this.pages.get(cell)
      if(spec&&entryKerb(spec,huashanPath.id)&&pages?.some(p=>p.support&&p.kind==='hs2-inner-door1-deck-0')){
        this.replacedApron=pages.find(p=>p.layer==='relief'&&p.key===huashanPath.id)
        if(this.replacedApron)this.pages.set(cell,pages.filter(p=>p!==this.replacedApron))
      }
      seatBenchTree(this)
      this.walkVia=linkFootways(this)
    }
  }
  cell(x:number,z:number){return Math.floor(x/this.shape.tile)*65536+Math.floor(z/this.shape.tile)}
  omitted(k:number){return !!(this.gaps[k>>3]&(1<<(k&7)))}
  inBounds(x:number,z:number,margin=0){
    const h=this.shape
    return x>=h.x+margin&&x<h.x+h.width-margin&&z>=h.z+margin&&z<h.z+h.height-margin
  }
  isWet(x:number,z:number){
    if(!this.inBounds(x,z))return false
    const h=this.shape,i=Math.round((x-h.x)/h.step),j=Math.round((z-h.z)/h.step),k=j*this.cols+i
    if(!(this.wet[k>>3]&(1<<(k&7)))||this.roads?.bridge(x,z))return false
    // A diagonal footbridge crosses the corners of several two-metre lake
    // cells. Only its actual support triangles are dry, never the whole cell.
    const span=this.bridgePages?.get(this.cell(x,z))
    if(!span)return true
    let dry=false
    for(const row of span)this.project(row,x,z,()=>{dry=true})
    return !dry
  }
  height(x:number,z:number,g=this.grid,without?:ReadonlyMap<number,number>){
    const h=this.shape,c=this.cols
    const px=Math.max(0,Math.min(this.cols-1.000001,(x-h.x)/h.step))
    const pz=Math.max(0,Math.min(this.rows-1.000001,(z-h.z)/h.step))
    const i=px|0,j=pz|0,k=j*c+i,u=px-i,v=pz-j
    let a=g[k],b=g[k+1],e=g[k+c],f=g[k+c+1]
    // Earlier drawing passes are addressed by quantised corner values.
    // Undo later grades at the integer nodes. Subtracting two interpolated
    // floats can change rounding on a half step of the 2 mm WSP lattice.
    if(without){
      a-=without.get(k)??0;b-=without.get(k+1)??0
      e-=without.get(k+c)??0;f-=without.get(k+c+1)??0
    }
    return (a+(b-a)*u+(e-a)*v+
      Math.max(0,u+v-1)*(a-b-e+f)+(this.layers?.roadbed?.grade?.offset(k,u,v,without)??0))*.01
  }
  /** Restore can read the pre-entry face while retaining every earlier
   * street, cut and authored placement in the same signed contact row. */
  triangles(row:ContactPage,priorEntrance=false){
    const edge=this.west?.edges.get(row)
    if(edge)return edge.slice()
    const assembled=(priorEntrance?undefined:entranceWall(row))??plinthFaces(row)??songshanFaces(row)??streetFaces(row)??this.layers?.fit?.physical(row.key)
    if(assembled)return this.west?.contacts(row,assembled.slice())??assembled
    const raw=row.layer?this.layers!.data(row.key)!:this.raw,n=row.length,out=new Float32Array(n*9),at=row.offset
    for(let k=0;k<9;k++){
      const a=at+2*k*n,origin=k%3===0?row.x:k%3===2?row.z:0
      for(let j=0;j<n;j++){
        const v=raw[a+j]|raw[a+n+j]<<8
        out[j*9+k]=origin+(v<<16>>16)*.01
      }
    }
    if(row.first!==undefined)this.layers?.elevation?.contact.apply(row.first,out,.01)
    if(row.kind==='land'&&!row.layer)this.layers?.roadbed?.land(row.key,out)
    if(this.layers?.openings?.pages.has(row.key))return this.layers.openings.physical(row.key,out)
    const points=this.layers?.cuts?.physical(row.key,out)??out
    return this.west?.contacts(row,points)??points
  }
  private project(row:ContactPage,x:number,z:number,hit:(y:number,face:number)=>void){
    let cache=supportFaces.get(this)
    if(!cache){cache=new WeakMap();supportFaces.set(this,cache)}
    let v=cache.get(row)
    if(!v){v=this.triangles(row);cache.set(row,v)}
    for(let k=0;k<v.length;k+=9){
      const ax=v[k],az=v[k+2],bx=v[k+3],bz=v[k+5],cx=v[k+6],cz=v[k+8]
      if(x<Math.min(ax,bx,cx)||x>Math.max(ax,bx,cx)||z<Math.min(az,bz,cz)||z>Math.max(az,bz,cz))continue
      const area=(bx-ax)*(cz-az)-(cx-ax)*(bz-az)
      if(Math.abs(area)<1e-8)continue
      const u=((x-ax)*(cz-az)-(z-az)*(cx-ax))/area
      const w=((z-az)*(bx-ax)-(x-ax)*(bz-az))/area
      if(u< -1e-6||w< -1e-6||u+w>1.000001)continue
      const y=v[k+1]*(1-u-w)+v[k+4]*u+v[k+7]*w
      hit(y,k/9)
    }
  }
  /** Signed, clipped edges only. Do not expose a raised road above an
   * underpass, a wet sample or a site cut. Plain height stays the bed. */
  roadEdge(x:number,z:number,grade=this.height(x,z)){
    const rows=this.roadPages?.get(this.cell(x,z))
    if(!rows||!this.inBounds(x,z)||this.isWet(x,z)||this.roads?.bridge(x,z)||this.roads?.nearDeck(x,z))return
    const h=this.shape,i=Math.floor((x-h.x)/h.step),j=Math.floor((z-h.z)/h.step)
    if(this.omitted(j*(this.cols-1)+i))return
    let edge:{id:string;y:number;face:number}|undefined
    for(const row of rows){
      if(this.west&&row===this.replacedApron)continue
      this.project(row,x,z,(y,face)=>{
        if(y>(edge?.y??grade)&&y<grade+1.76)edge={id:row.key,y,face}
      })
    }
    return edge
  }
  roadHeight(x:number,z:number){
    const street=this.west?.pavement(x,z)
    if(street!==undefined)return street
    const crossing=this.roads?.survey?.(x,z)
    if(crossing)return crossing.y
    const grade=this.height(x,z)
    return this.roadPages?this.roadEdge(x,z,grade)?.y??grade:grade
  }
  /** Query authored walkable surfaces directly from the immutable archive.
   * Keep all vertical layers at a shared XZ. This decodes support triangles
   * only and never activates a Rapier tile or assumes a clear line of sight. */
  levels(x:number,z:number,clearance=1.76,priorShore=false){
    const hits:{id:string;y:number}[]=[]
    if(!this.inBounds(x,z))return hits
    const h=this.shape,i=Math.floor((x-h.x)/h.step),j=Math.floor((z-h.z)/h.step)
    if(!this.omitted(j*(this.cols-1)+i)){
      hits.push({id:'surface.ground.'+Math.floor(x/h.tile)+'.'+Math.floor(z/h.tile),y:this.height(x,z)})
    }
    for(const row of this.pages.get(this.cell(x,z))??[]){
      if(priorShore&&row.layer==='relief'&&shoreId(row.key))continue
      if(!row.support&&row.kind!=='floor'&&row.kind!=='deck'&&row.kind!=='land'&&row.kind!=='footing')continue
      this.project(row,x,z,y=>{
        const same=hits.find(s=>Math.abs(s.y-y)<.005)
        if(!same)hits.push({id:row.key,y})
        else if(same.id.startsWith('surface.ground.')&&
            (row.kind.startsWith('hs2-boulevard-deck-')||row.kind.startsWith('hs2-hall-deck')||
             row.kind.startsWith('hs2-teach-boulevard-deck'))){
          // At a flush tie-in the last five millimetres of taper still
          // belong to the road. Keep the top contact, with one level.
          same.id=row.key
          same.y=Math.max(same.y,y)
        }
        else if(same.id.startsWith('surface.ground.')&&same.y<y&&
            this.roads?.survey?.(x,z)?.id===row.key){
          same.id=row.key
          same.y=y
        }
      })
    }
    // Foundations are exposed in sunken courtyards but continue underneath
    // authored slabs. Report walkable air, never an extra level 12 cm below
    // a floor. A distinct upper gallery may still span the exposed bed.
    const hasKerb=hits.length>1&&hits.some(q=>q.id.startsWith('surface.relief-kerb.'))
    for(let i=hits.length-1;i>=0;i--){
      const bed=hits[i]
      // At 45 the bank is filled up to the new flight and grass bench.
      // No pedestrian layer remains underneath the new treads.
      if(x>=-996&&x<=-977&&z>=-408&&z<=-384&&
         (bed.id.startsWith('surface.ground.')||bed.id.startsWith('surface.hsreal-east-steps.'))&&
         hits.some(q=>q.y>bed.y&&q.id.startsWith('surface.hs2-rise45-'))){
        hits.splice(i,1)
        continue
      }
      // A filled approach replaces both the old stone path and the soil
      // below it. Do not offer the buried soil as a travel destination.
      if(this.replacedApron&&this.west&&bed.id.startsWith('surface.ground.')&&
         hits.some(q=>q.id.startsWith('surface.hs2-inner-door1-deck-')&&q.y>bed.y&&q.y-bed.y<.37)){
        hits.splice(i,1)
        continue
      }
      // The hospital forecourt is solid fill. Its retaining wall rises
      // more than one storey above the old cut on the downhill side.
      if(bed.id.startsWith('surface.ground.')&&hits.some(q=>q.y>bed.y&&
          q.id.startsWith('surface.hs2-vet-')&&q.id.includes('-deck'))){
        hits.splice(i,1)
        continue
      }
      // Where the rebuilt Huashan Road deck runs over the archived lower
      // paving at the depot approach, expose only the top roadway contact.
      if(bed.id.startsWith('surface.hsreal-lower-paving.')&&x> -960&&
         hits.some(q=>q.id.startsWith('surface.hs2-lab-road-')&&q.y>bed.y&&q.y-bed.y<.12)){
        hits.splice(i,1)
        continue
      }
      if(bed.id.startsWith('surface.ground.')&&hits.some(q=>q.y>bed.y&&songshanFoundation(q.id))){
        hits.splice(i,1)
        continue
      }
      if((bed.id.startsWith('surface.ground.')||bed.id.startsWith('surface.roadbed-edge.')||
          bed.id.startsWith('surface.xiyuan-shore.')||bed.id.startsWith('surface.relief-kerb.'))&&
          hits.some(q=>(q.id.startsWith('surface.xiyuan-approach.')||q.id.startsWith('surface.xiyuan-junction-'))&&
            q.y>=bed.y-.004&&q.y<bed.y+.37)){
        hits.splice(i,1)
        continue
      }
      // A clipped roadside top above the shore is the walkable grade.
      // Do not offer the buried bank as a second teleport destination.
      if(shoreId(bed.id)&&hits.some(q=>q.id===bed.id&&q.y>bed.y&&q.y-bed.y<.24)||
         hasKerb&&hits.some(q=>shallowKerb(bed.id,q.id,q.y-bed.y))){
        hits.splice(i,1)
        continue
      }
      if(vergeId(bed.id)&&hits.some(q=>q.id.startsWith('surface.ground.')&&q.y>bed.y)){
        hits.splice(i,1)
        continue
      }
      // A replacement bank can sit above both a buried shelf and the
      // source grid. Neither is a second floor inside a solid bank.
      if((bed.id.startsWith('surface.ground.')||bed.id.startsWith('surface.quay.')||
          bed.id.startsWith('surface.roadbed-edge.'))&&hits.some(q=>q.y>bed.y&&(shoreId(q.id)||q.id.startsWith('surface.eastlab-')))){
        hits.splice(i,1)
        continue
      }
      const ground=bed.id.startsWith('surface.ground.'),footing=bed.id.startsWith('surface.footing.')
      if((ground||footing)&&hits.some(q=>q.y>bed.y&&(
        (q.y<bed.y+clearance&&(footing||q.id.startsWith('surface.roadbed-edge.')||vergeId(q.id)||q.id.startsWith('surface.huashan-quay-deck.')||stairId(q.id)))||
        this.layers?.relief?.entries?.buries(q.id,q.y-bed.y)
      )))hits.splice(i,1)
    }
    return hits.sort((a,b)=>a.y-b.y)
  }
  describe(p:Vec){
    const x=p[0],z=p[2],bounds=this.inBounds(x,z,.54)
    const tile=this.cell(x,z),road=this.roads
    const k=bounds&&road?road.cell(x,z):-1,flags=road?.cost[k]??0
    return {bounds,tile,levels:this.levels(x,z),terrain:bounds?this.height(x,z):undefined,wet:bounds&&this.isWet(x,z),
      cell:k,roadCost:flags&63,walkCost:road?.walk?.cells.get(k)??(flags&63),
      pedestrian:!!(flags&128)||!!road?.walk?.cells.has(k),nearEdge:!!(flags&64),
      deck:bounds?road?.upper(x,z):undefined,bridge:bounds?road?.crossingAt(x,z):undefined,
      layers:[...new Set(this.pages.get(tile)?.map(r=>r.kind)??[])]}
  }
}
const surfaces=new WeakMap<WorldDef,SurfaceData>()
export function registerSurface(def:WorldDef,data:SurfaceData){surfaces.set(def,data)}
export function surfaceFor(def:WorldDef){
  const value=surfaces.get(def)
  if(def.atlas&&!value)throw Error('Load the matching contact archive before creating the world')
  return value
}
