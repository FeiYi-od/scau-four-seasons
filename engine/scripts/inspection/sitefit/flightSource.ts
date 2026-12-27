// SPDX-License-Identifier: MIT
// The installer compares the ordered capture. Recreate that same small
// header during a build so an old plate cannot follow a new relief layer
// merely because the WSP, base contacts and output checksums still match.
import {readFileSync} from 'node:fs'
import {isDeepStrictEqual as equal} from 'node:util'
import {flightInputs,staticModels} from '../../../src/adapters/artSources'
import {hash} from '../../../src/content/compiler'
import type {WorldDef} from '../../../src/content/schema'
import {surfaceFor} from '../../../src/content/surface'

export function captureMetadata(d:WorldDef,rect:number[],step:number,
  aerial?:ReturnType<typeof flightInputs>,author=false,trial=false){
  const s=surfaceFor(d)!,atlas=d.atlas!
  const {x,z,width,height,tile:stride,step:cell}=s.shape
  const w=Math.ceil((rect[2]-rect[0])/step),h=Math.ceil((rect[3]-rect[1])/step)
  return {authoringWorld:author?d.version:undefined,projection:trial?undefined:aerial?.signature,
    trialProjection:trial?aerial?.signature:undefined,trialWorld:trial?d.version:undefined,treeCount:aerial?.count,
    frame:{x,z,width,height,stride,cell,cols:s.cols,rows:s.rows},navigation:atlas.navigation?.sha256,
    geometry:atlas.geometry.sha256,source:atlas.source,contact:atlas.contact.sha256,layers:atlas.layers,
    rect,step,w,h,format:1}
}

type Digests=Record<string,string>
type Provenance={schema:number;geometry:string;contact:string;source:string;box:number[];scale:number
  layers:Digests;models:Digests;projection:Digests;inputs:Digests;code:Digests}
type Catalogue={schema:number;source:Provenance;pair?:string
  tiles:{box:number[];file:string;places:string[];bytes:number;sha256:string}[]}
const raster=['fixed.py','flight_detail.py','flight_inputs.py','grade_models.py','huijing_pits.py','overflight.cpp','overflight.py','section.py']
const bytes=(a:ArrayBufferView)=>hash(Buffer.from(a.buffer,a.byteOffset,a.byteLength))

/** No re-rasterization. A changed projection or stale shared input invalidates
 * the whole presentation pair. It does not change the simulation key. */
export function staleFlight(d:WorldDef,plate:Provenance&{sha256:string},near?:Catalogue):string|undefined{
  const atlas=d.atlas!,s=surfaceFor(d)!
  const {x,z,width,height}=s.shape,rect=[x,z,x+width,z+height]
  if(plate.schema!==1||plate.source!==atlas.source||plate.geometry!==atlas.geometry.sha256||
     plate.contact!==atlas.contact.sha256||!equal(plate.box,rect))return 'map'
  const layers=Object.fromEntries((atlas.layers??[]).map(f=>[f.path,f.sha256]))
  if(!equal(plate.layers,layers))return 'layers'
  if(!equal(plate.models,Object.fromEntries(staticModels(d).map(([key,m])=>[key,m.sha256]))))return 'models'
  const aerial=flightInputs(d)
  if(!equal(plate.projection,aerial.signature))return 'projection'
  const meta=captureMetadata(d,rect,8,aerial)
  if(plate.inputs?.['scene/capture.json']!==hash(JSON.stringify(meta,null,2)))return 'ordered capture'
  const inputs:Digests={
    'scene/survey.i16':bytes(s.grid),'scene/water.u8':bytes(s.wet),'scene/forest.f32':bytes(s.trees),
    'scene/fronts.bin':aerial.signature.fronts,'scene/plantings.f32':aerial.signature.plantings
  }
  for(const [key,value] of Object.entries(inputs))if(plate.inputs[key]!==value)return key
  for(const key of ['fixed.json','scene/visible.bin'])if(!/^[a-f0-9]{64}$/.test(plate.inputs[key]))return key
  for(const file of raster){
    const source=readFileSync(new URL(file,import.meta.url))
    if(plate.code?.[file]!==hash(source))return file
  }
  if(near===undefined)return
  if(!near||near.schema!==1||!near.source||!Array.isArray(near.tiles))return 'sectors'
  for(const key of ['schema','source','geometry','contact','box','layers','models','projection','inputs','code'] as const)
    if(!equal(near.source[key],plate[key]))return 'sectors.'+key
  const anchors=new Map(d.entities.filter(e=>e.anchor).map(e=>[e.id,e.p]))
  const names=new Set<string>()
  for(const tile of near.tiles){
    if(names.has(tile.file)||!Array.isArray(tile.places)||!tile.places.length||
       !Array.isArray(tile.box)||tile.box.length!==4||!tile.box.every(Number.isSafeInteger))return 'sector directory'
    const [u,v,right,far]=tile.box
    if(tile.file!=='sector-'+u+'-'+v+'.bin.gz'||u<x||v<z||right>rect[2]||far>rect[3])return 'sector frame'
    names.add(tile.file)
    for(const id of tile.places){
      const p=anchors.get(id)
      if(!p||Math.min(p[0]-u,p[2]-v,right-p[0],far-p[2])<102)return 'sector destination '+id
      anchors.delete(id)
    }
  }
  if(anchors.size)return 'missing destination '+anchors.keys().next().value
  // An old tile and its matching receipt row can pass both individual
  // file checks. Bind the ordered directory to the actual overview.
  if(s.layers?.relief?.entries||near.pair!==undefined){
    const rows=near.tiles.map(t=>[t.file,t.box,t.places,t.bytes,t.sha256])
    const pair=hash(JSON.stringify([plate.sha256,plate.scale,near.source.scale,
      plate.inputs['scene/capture.json'],plate.inputs['scene/visible.bin'],rows]))
    if(near.pair!==pair)return 'sector pair'
  }
}
