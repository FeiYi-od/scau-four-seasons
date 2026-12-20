// SPDX-License-Identifier: MIT
import {mkdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {hash} from '../../../src/content/compiler'
import {trial,baseline} from './trial'
import {surfaceFor} from '../../../src/content/surface'
import type {RoadbedSpec} from '../../../src/content/roadbed'
import {clearance} from './clearance'
import {fit} from './fit'
import {edges} from './edges'
import {arcade} from './arcade'
import {treads} from './treads'
import {gate} from './gate'
import {aprons} from './aprons'
import {WaterField} from '../../../src/content/water'
import {survey,profile,tags,single,pavement,approach,substrate,turf} from './source'

const [raw,out]=process.argv.slice(2).map(v=>resolve(v))
mkdirSync(out)
const def=trial(out),s=surfaceFor(def)!,a=def.atlas!,h=s.shape
assert.ok(!s.layers?.roadbed,'Use the unmodified archive when computing a roadbed')
const roads=s.roads!,water=WaterField.for(def,s),info=tags(raw)
// R69 Teaching Block 2 approach. Follow the first OSM segment, from the
// fork to the next control point. No height is authored here.
const way=roads.meta.roads.find(r=>r[0]==='852603769.0')!
assert.ok(single(info.get(way[0])))
const [first,last]=way[4],dx=last[0]-first[0],dz=last[1]-first[1],length=Math.hypot(dx,dz)
const zone={x:(first[0]+last[0])/2,z:(first[1]+last[1])/2,r:length*.5+16}
const spur=roads.meta.roads.find(r=>r[0]==='693294862.0')!
const {edits,stats}=clearance(a,s,{...zone,r:Math.max(zone.r,Math.hypot(spur[4][1][0]-zone.x,spur[4][1][1]-zone.z)+12)},[way,spur])
const source=survey(a,raw,process.argv.includes('--gate')),sample=profile(source,zone,edits)
const forecourt=source.gate?gate(s,source):undefined
if(forecourt)edits.push(...forecourt.patches)
const spec:RoadbedSpec={schema:1,navigation:a.navigation!.sha256,grid:[],roots:[],render:edits}
const candidate=[]
const minI=Math.floor((zone.x-zone.r-h.x)/h.step),maxI=Math.ceil((zone.x+zone.r-h.x)/h.step)
const minJ=Math.floor((zone.z-zone.r-h.z)/h.step),maxJ=Math.ceil((zone.z+zone.r-h.z)/h.step)
function safe(i:number,j:number,x:number,z:number){
  if(!s.inBounds(x,z,h.step)||s.isWet(x,z)||water.at(x,z)||roads.bridge(x,z)||roads.nearDeck(x,z))return false
  if(s.levels(x,z).some(r=>!r.id.startsWith('surface.ground.')))return false
  for(const u of [-1,0])for(const v of [-1,0])if(s.omitted((j+u)*(s.cols-1)+i+v))return false
  return true
}
for(let j=minJ;j<=maxJ;j++)for(let i=minI;i<=maxI;i++){
  const x=h.x+i*h.step,z=h.z+j*h.step,k=j*s.cols+i
  const along=((x-first[0])*dx+(z-first[1])*dz)/length
  const across=((z-first[1])*dx-(x-first[0])*dz)/length
  if(along<0||along>length+way[2]/2||Math.abs(across)>way[2]*1.75)continue
  if(!safe(i,j,x,z))continue
  const hit=sample.at(x,z)
  if(!hit||![pavement,approach,substrate,turf].includes(hit.colour))continue
  const before=s.grid[k],after=Math.round(hit.top*100)
  if(Math.abs(after-before)<2||after-before< -35||after-before>165)continue
  candidate.push({k,x,z,before,after,measured:after,across,along,colour:hit.colour,address:hit.stamp})
}
const samples=candidate.filter(p=>p.colour===pavement&&p.address.sourceFace!==undefined&&
  p.after-p.before>=6&&Math.abs(p.across)<=way[2]/2+.5&&p.along<=length)
assert.ok(samples.length>50)
const witnesses=candidate.filter(p=>{
  const reach=p.colour===pavement||p.colour===substrate?3.1:p.colour===approach?6:8
  if(Math.abs(p.across)>way[2]/2+1&&p.colour!==turf&&p.colour!==substrate)return false
  return samples.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<=reach)
})
const fitStats=fit(s,witnesses,sample)
const fitted=s.grid.slice()
for(const p of witnesses){
  const rawHeight=sample.under.readFloatLE(4*p.k)-6.13
  assert.ok(Math.abs(rawHeight-p.before*.01)<.0051,'stale grade '+p.k)
  if(p.before!==p.after)spec.grid.push([p.k,p.before,p.after])
  fitted[p.k]=p.after
}
const detail=aprons(def,s,fitted,spec,water,source,info,process.argv.includes('--verges'))
const retired=process.argv.includes('--treads')?treads(def,s,raw,source,info,water,spec,fitted):undefined
// Root positions are not deduced from the canopy. Move only anchored trunks
// in the affected grid cells, retaining their authored root-to-ground offset.
for(let i=0;i<s.trees.length;i+=6){
  const x=s.trees[i],z=s.trees[i+2]
  const y=s.height(x,z),before=Math.round(s.trees[i+1]*100),dy=Math.round((detail.height(x,z)-y)*100)
  if(dy&&Math.abs(.01*before-y)<.12)spec.roots.push([i/6,before,before+dy])
}
const grade=(x:number,z:number,g:Int16Array)=>{
  const i=Math.floor((x-h.x)/h.step),j=Math.floor((z-h.z)/h.step),k=j*s.cols+i
  const [a,b,c,d]=[g[k],g[k+1],g[k+s.cols],g[k+s.cols+1]]
  return .01*Math.max(Math.hypot(a-b,a-c),Math.hypot(b-d,c-d))/h.step
}
const affected=new Set<string>()
let peak=0
for(const {x,z} of witnesses)for(const u of [x-h.step,x])for(const v of [z-h.step,z]){
  const slope=grade(u,v,fitted)
  peak=Math.max(peak,slope)
  assert.ok(slope<.68||slope<=grade(u,v,s.grid),'new steep seam '+[u,v,slope])
  affected.add(u+'/'+v)
}
const border=process.argv.includes('--edges')?edges(s,water,source,info,detail.height):undefined
if(border)spec.edges=border.refs
const bays=process.argv.includes('--arcade')?arcade(def,s,raw,source.pages):undefined
if(bays)spec.arcade=bays.spec
const head=Buffer.from(JSON.stringify({schema:1,name:'roadbed',geometry:a.geometry.sha256,contact:a.contact.sha256,
  supports:[...border?['roadbed-edge']:[],...bays?[bays.support]:[]],pages:[...border?.rows??[],...bays?.rows??[]],roadbed:spec}))
const n=Buffer.alloc(4);n.writeUInt32LE(head.length)
const packet=gzipSync(Buffer.concat([n,head,...border?.parts??[],...bays?.parts??[]]),{level:9})
const ref={path:'campus/roadbed.bin.gz',sha256:hash(packet),bytes:packet.length}
const atlas=baseline()
atlas.layers=[...atlas.layers??[],ref]
const summary={way:way.slice(0,4),segment:[first,last],samples:samples.length,grid:spec.grid.length,
  roots:spec.roots.length,primaryCells:affected.size,primaryPeakSlope:peak,ref,clearance:stats,fit:fitStats,aprons:detail.summary,excluded:detail.excluded}
const proof={source:a.source,geometry:a.geometry.sha256,contact:a.contact.sha256,summary,
  original:sample.proof,retired,arcade:bays?.proof,edges:border?.proof,forecourt:forecourt?.proof,aprons:detail.proof,compensated:detail.compensated,rim:detail.rim,entrances:detail.entrances,rejects:detail.rejects,witnesses,roots:spec.roots}
writeFileSync(join(out,'roadbed.bin.gz'),packet)
for(const [file,data] of [['atlas',atlas],['proof',proof],['ref',ref]])
  writeFileSync(join(out,file+'.json'),JSON.stringify(data)+'\n')
console.log(JSON.stringify(summary))
