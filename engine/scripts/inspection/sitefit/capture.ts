// SPDX-License-Identifier: MIT
// Reproduce the active, opaque WSP layers used by the client. Multi-floor support
// samples separately include attached GLBs, and never assume the highest roof is a road.
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor} from '../../../src/content/surface'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages'
import {flightInputs} from '../../../src/adapters/artSources'
import {courseMasks} from './courseMasks'
import {captureMetadata} from './flightSource'
import {spraysFor} from '../../../src/adapters/siteSprays'
import {plantingFor} from '../../../src/adapters/sitePlantings'
import {openGarageApron} from '../../../src/view/grounds/terrain'
import {fitPitch} from '../../../src/view/grounds/pitchFit'
import {trackBed} from '../../../src/view/botany/trackBed'
import {soilFans} from '../../../src/view/grounds/soilFans'
import {historyHall} from '../../../src/view/historyHall/fit'
import {adminSeams} from '../../../src/view/adminHall/seams'
import {runhuaEaves} from '../../../src/view/runhuaEaves'
import {seatInlays} from '../../../src/view/grounds/inlays'
import {channelBanks} from '../../../src/view/grounds/channel'
import {gradeOffsets} from './gradeOffsets'
import {trackCurb} from '../../../src/view/grounds/curb'
import {groundBackdrop} from '../../../src/view/groundBackdrop'
import {alignJoints} from '../../../src/view/joints'
import {drape,allowance} from '../../../src/view/botany/ground'
import {roadSurfaces} from '../../../src/view/roads'
import {seatTurf} from '../../../src/view/grounds/xiyuanTurf'
import {gradeFragment} from '../../../src/view/grounds/gradeFragment'
import {bedJiaosanTurf} from '../../../src/view/grounds/hs2Turf'
import {fitSongshan} from '../../../src/view/grounds/songshan'
import {settleGrade} from '../../../src/view/grounds/gradeJoins'
import {pavingUnder} from '../../../src/view/botany/paving'
import {openSync,writeFileSync,writeSync,closeSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const [out,...args]=process.argv.slice(2)
const [x0,z0,x1,z1,step=.5]=args.map(Number)
// Local authoring samples also apply the client's final road and athletics
// adjustments. Preserve the original pre-fit inputs for the campus compiler.
const author=args.includes('--authoring')
const courses=args.includes('--courses')
const plan=author&&args.includes('--relief-plan')
// For dry joins retain each rendered face's ordinal as well as its original
// source. The two differ for triangles born in a split or a wall return.
const seams=author&&(courses||args.includes('--seam-plan'))
assert(!courses||seams,'Use --authoring for a course survey')
assert(!(seams&&plan),'Choose one stage of the ground assembly')
if(author)assert(!args.includes('--source-road')&&!args.includes('--trial'))
const w=Math.ceil((x1-x0)/step),h=Math.ceil((z1-z0)/step)
assert.ok(out&&x1>x0&&z1>z0&&step>=.05&&w*h<3000000)
const d=compile(loadSources('campus'),'campus'),live=surfaceFor(d)!,atlas=d.atlas!
// Signed road edits address the original relief. Match the client's
// ordering, then project the local survey on the fitted triangles.
const survey=live.west?.survey??live
const substrate=args.includes('--substrate')
assert(!substrate||author&&!courses,'Compile in the pre-drape frame, review with the active client')
// Source-road panels and signed GLB strips are measured before WestGrade.
// The fitted client grid would reject their original shoulders as elevated decks.
const s=substrate||args.includes('--source-road')?survey:live
const overlay=args.includes('--source-road')?undefined:roadSurfaces(atlas,true,s)
// A mounted packet addresses the exact client ordinals, after the road,
// track and curb passes. Keep the pre-fit source tape unmodified.
const rendered=author||!!(overlay&&s.layers?.relief)
const hall=rendered&&!plan?historyHall(atlas.geometry.sha256):undefined
const admin=rendered&&!plan?adminSeams(atlas.geometry.sha256):undefined
const eaves=rendered&&!plan?runhuaEaves(atlas.geometry.sha256,s.layers):undefined
const pages=new SpatialPages(atlas,'.'),grove=plantingFor(atlas),boughs=grove&&spraysFor(atlas)
const masks=courses?courseMasks(atlas,s,d.entities,d.version):undefined
const plane=new Float32Array(w*h*5),tile=new Set<number>()
for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++){
  const x=x0+(i+.5)*step,z=z0+(j+.5)*step
  const info=s.describe([x,0,z])
  plane[k++]=s.height(x,z)
  plane[k++]=s.roadHeight(x,z)
  plane[k++]=+info.wet
  plane[k++]=info.roadCost??0
  plane[k++]=+(!!info.levels.some(l=>l.id.startsWith('surface.ground.')))
  tile.add(s.cell(x,z))
}
mkdirSync(out,{recursive:!author})
const {x,z,width,height,tile:stride,step:cell}=s.shape
const trial=args.includes('--trial')
assert(!trial||overlay,'A trial needs the assembled road projection')
const aerial=overlay&&(trial||x0===x&&z0===z&&x1===x+width&&z1===z+height)?flightInputs(d):undefined
if(aerial){
  writeFileSync(join(out,'fronts.bin'),aerial.cells)
  writeFileSync(join(out,'plantings.f32'),aerial.trees)
}
const meta=captureMetadata(d,[x0,z0,x1,z1],step,aerial,author,trial)
writeFileSync(join(out,'capture.json'),JSON.stringify(meta,null,2))
writeFileSync(join(out,'grid.f32'),new Uint8Array(plane.buffer))
if(author)writeFileSync(join(out,'road-grade.json'),JSON.stringify(gradeOffsets(s))+'\n',{flag:'wx'})
for(const [file,values] of [['survey.i16',s.grid],['forest.f32',s.trees],['water.u8',s.wet],['gaps.u8',s.gaps]] as const)
  writeFileSync(join(out,file),new Uint8Array(values.buffer,values.byteOffset,values.byteLength))
const rows=[...new Set([...tile].flatMap(x=>s.pages.get(x)??[]))]
const blocks:unknown[]=[]
const records=openSync(join(out,'active.bin'),'w')
for(const row of rows){
  const p=s.triangles(row)
  blocks.push([row.key,p.length/9,row.kind,!!row.support])
  writeSync(records,new Uint8Array(p.buffer,p.byteOffset,p.byteLength))
}
closeSync(records)
writeFileSync(join(out,'active.json'),JSON.stringify(blocks))
const colours=author?openSync(join(out,'corners.bin'),'wx'):undefined
// A terminal grade may collapse a triangle. Save the unfiltered ordinal
// separately from its Blender parent to pair both captures after that.
const paired=args.includes('--paired'),unseated=args.includes('--unseated')
assert(!unseated||courses,'Sample terminal join inputs in a course capture')
// Recompute the grass limits from the raised streets and walks without
// feeding yesterday's cuts back into the fit. Leave all other beds active.
const unbedded=args.includes('--unbedded')
assert(!unbedded||courses,'Sample Huashan turf inputs in a course capture')
assert(!paired||substrate&&!seams&&!plan,'Pair the mounted survey before the final grade')
const ordinal=plan||seams||paired?openSync(join(out,paired?'paired.u32':'ordinals.u32'),'wx'):undefined
const target=openSync(join(out,'visible.bin'),'w')
const catalogue:unknown[]=[],frames:unknown[]=[]
// A signed cut can hide the original survey face. Keep its source triangle
// separately for measurement. Never reinsert it in the visible or playable mesh.
const buried:unknown[]=[],cuts=new Map((substrate&&!plan&&!seams?s.layers?.fit?.spec.display??[]:[])
  .filter(row=>row.omit?.length).map(row=>[row.page+'/'+row.chunk,row]))
for(const ref of pages.near((x0+x1)/2,(z0+z1)/2,Math.max(x1-x0,z1-z0)/2)){
  const band=ref.bounds[0],key=ref.page
  let budget=allowance(ref.bounds[3])
  for(const b of pages.blocks(ref)){
    const {chunk,fragment,part}=b,[size,ox,oy,oz,q,material]=part
    if(material!==0||!(b.ink instanceof Uint8Array))continue
    let position:Int16Array=b.position.slice(),ink:Uint8Array=b.ink.slice()
    openGarageApron(key,chunk,part,position)
    s.layers?.elevation?.adjust(key,fragment,position)
    s.layers?.cuts?.render(key,chunk,fragment,position)
    s.layers?.roadbed?.render(key,chunk,fragment,position)
    alignJoints(s.shape.joins,position,ox,oy,oz,q)
    const retired=cuts.get(key+'/'+chunk)
    if(retired&&band===0)for(const [a,n] of retired.omit!)for(let i=a;i<a+n;i++){
      const kind=ink[i*12+3]
      if(kind!==4&&kind!==7&&kind!==8)continue
      const xyz=Array.from(position.subarray(i*9,i*9+9),(v,j)=>Math.fround(part[1+j%3]+v*q))
      buried.push([key,chunk,fragment,i,kind,xyz])
    }
    s.layers?.fit?.render(key,chunk,fragment,position,ink)
    fitPitch(key,chunk,part,position,ink)
    let parents:Uint32Array|undefined
    if(band===0){
      overlay?.stitch(key,chunk,part,position)
      if(rendered)s.alignRoad?.(position,ox,oy,oz,q)
      const relief=s.layers?.relief,box=ref.bounds
      if(relief?.touches(box[4],box[6],box[7],box[9]))relief.render(survey,position,ink,ox,oy,oz,q)
      const backdrop=groundBackdrop(key,chunk,part,position,ink)
      const covered=pavingUnder(atlas,key,chunk)
      const fit=backdrop??drape(survey,position,ink,ox,oy,oz,q,budget,s.layers?.roadbed?.protect(key,chunk,covered)??covered)
      if(!backdrop)budget-=fit.added
      if(rendered){
        const final=trackBed(key,chunk,part,fit)
        position=final.position;ink=final.ink;parents=final.parents
      }else if(fit.added){
        position=fit.position.slice()
        ink=fit.ink.slice()
        parents=fit.parents
      }else position.set(fit.position.subarray(0,position.length))
    }
    if(rendered){
      const rim=trackCurb(key,chunk,part,position,ink,parents)
      if(rim){position=rim.position;ink=rim.ink;parents=rim.parents}
    }
    const panels=overlay?.fit(key,chunk,part,position,ink,parents)
    if(panels){position=panels.position;ink=panels.ink;parents=panels.parents}
    if(rendered&&!plan&&(band<=1||s.layers?.relief?.entries?.at(key,chunk))){
      const fine=soilFans(survey,key,chunk,fragment,part,position,ink,parents)
      if(fine){position=fine.position;ink=fine.ink;parents=fine.parents}
    }
    const joined=position.length/9
    const cover=hall?.fit(key,chunk,part,position,ink,parents)
    if(cover){position=cover.position;ink=cover.ink;parents=cover.parents}
    const cap=eaves?.fit(key,chunk,fragment,part,position,ink,parents)
    if(cap){position=cap.position;ink=cap.ink;parents=cap.parents}
    admin?.(key,chunk,part,position)
    if(rendered&&!plan)seatInlays(atlas,key,chunk,fragment,part,position,ink)
    if(rendered&&!plan&&band===0){
      const bank=channelBanks(atlas,key,chunk,fragment,part,position,ink,parents)
      if(bank){position=bank.position;ink=bank.ink;parents=bank.parents}
    }
    const turf=rendered&&!plan?seatTurf(atlas,grove,key,chunk,part,position,ink):undefined
    if(rendered&&!plan){
      gradeFragment(s.west,part,band,position,ink,!unbedded)
      const seated=unseated?undefined:settleGrade(atlas,s,key,chunk,fragment,part,position,ink,parents)
      if(seated){position=seated.position;ink=seated.ink;parents=seated.parents}
      if(!unbedded&&s.west?.court)bedJiaosanTurf(key,chunk,fragment,part,position,ink,band)
      const campus=fitSongshan(atlas,s,key,chunk,part,position,ink,parents)
      if(campus){position=campus.position;ink=campus.ink;parents=campus.parents}
    }
    const n=position.length/9,index=grove?.indices(key,chunk,size,n-size)
    // The second-stage planting index is applied later in the renderer.
    // Do not silently export a page the browser would refuse to mount.
    if(rendered&&!plan&&parents&&(index||boughs?.mask.indices(key,chunk,size,n-size)))
      throw Error('Overlapping site detail and planting masks '+key+'/'+chunk)
    masks?.add(key,chunk,band,part,position,ink,index,index?undefined:boughs?.mask.indices(key,chunk,size,n-size),turf)
    const data=Buffer.allocUnsafe(n*44),paint=author?Buffer.allocUnsafe(n*12):undefined
    const ids=ordinal!==undefined?Buffer.allocUnsafe(n*4):undefined
    let cursor=0
    for(let j=0;j<(index?index.length/3:n);j++){
      const i=index?index[j*3]/3:j
      const p=position.subarray(9*i,9*i+9)
      if(ox+Math.min(p[0],p[3],p[6])*q>x1||ox+Math.max(p[0],p[3],p[6])*q<x0||
         oz+Math.min(p[2],p[5],p[8])*q>z1||oz+Math.max(p[2],p[5],p[8])*q<z0)continue
      if(p[0]===p[3]&&p[1]===p[4]&&p[2]===p[5])continue
      const source=i<size?i:parents![Math.floor((i-size)/2)]
      ids?.writeUInt32LE(i,cursor/11)
      data.writeUInt32LE(source,cursor);data.set(ink.subarray(i*12,i*12+4),cursor+4)
      for(let a=0;a<9;a++)data.writeFloatLE(p[a]*q+part[1+a%3],cursor+8+4*a)
      paint?.set(ink.subarray(i*12,i*12+12),cursor/44*12)
      cursor+=44
    }
    if(!cursor)continue
    catalogue.push([key,chunk,band,fragment,size,cursor/44])
    // Seam recipes address the pre-finish block. A course may also
    // transfer terminal grade children, using their unfiltered ordinals.
    frames.push(plan||seams?[size,ox,oy,oz,q,seams&&!courses?joined:n,
      !!index||!!(seams&&boughs?.mask.indices(key,chunk,size,n-size))]:[size,ox,oy,oz,q])
    if(ordinal!==undefined&&ids)writeFileSync(ordinal,ids.subarray(0,cursor/11))
    if(paint&&colours!==undefined)writeFileSync(colours,paint.subarray(0,cursor/44*12))
    writeFileSync(target,data.subarray(0,cursor))
  }
}
closeSync(target)
if(cuts.size)writeFileSync(join(out,'buried-soil.json'),JSON.stringify({layer:s.layers!.fit!.file,buried}),{flag:'wx'})
if(ordinal!==undefined)closeSync(ordinal)
if(colours!==undefined)closeSync(colours)
writeFileSync(join(out,'visible.json'),JSON.stringify(catalogue))
writeFileSync(join(out,'fragment-frames.json'),JSON.stringify({geometry:atlas.geometry.sha256,native:!overlay,frames,
  pages:courses?atlas.pages:seams?atlas.pages.filter(p=>p[0]<=1):undefined}))
if(masks)writeFileSync(join(out,'masks.json'),JSON.stringify(masks.data),{flag:'wx'})
console.log(w,h,'samples;',rows.length,'physics blocks;',catalogue.length,'scene blocks')
