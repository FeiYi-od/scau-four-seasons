// SPDX-License-Identifier: MIT
// node --import tsx scripts/campus/district-paths.ts [--write] [district.weststand.north ...]
// Follow the map team's X/Z surveys with the real character controller. A
// vertical ray alone can snap to the storey under a spiral stair or bridge.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Pack,Vec} from '../../src/content/schema'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {clamp,delta,dist,look,plane,vadd} from '../../src/kernel/math'

type Stop=string|[number,number]
type Walk={from:string;via:Stop[];require?:string[]}
const output='content/packs/campus.district.paths.json'
const inputs=loadSources('campus').filter(e=>e.file!==output)
const def=compile(inputs,'campus')
const anchors=new Map(def.entities.filter(e=>e.anchor?.travel).map(e=>[e.id,e.p]))
const at=(key:Stop):Vec=>{
  if(typeof key!=='string')return [key[0],0,key[1]]
  const p=anchors.get(key)
  assert(p,'missing travel stop '+key)
  return p
}
const surveys:Record<string,Walk>={}
for(const group of ['central','parks','taishan']){
  const file='scripts/inspection/districts/'+group+'.json'
  for(const [key,value] of Object.entries(JSON.parse(readFileSync(file,'utf8')) as Record<string,Walk>)){
    assert(!Object.hasOwn(surveys,key),'duplicate survey '+key)
    surveys[key]=value
  }
}

const lines=new Map<string,{via:Stop[];site:string;require:string[]}>()
function branch(via:Stop[],require:string[]=[],group?:string){
  const id=via.at(-1)
  assert(typeof id==='string'&&!lines.has(id)&&via.length>=2,JSON.stringify(via))
  const site=group??id.slice(0,id.lastIndexOf('.'))
  lines.set(id,{via,site,require})
}
function through(route:string,require=surveys[route].require){
  const {from,via}=surveys[route]
  const n=via.findIndex(p=>typeof p==='string')
  assert(n>=0,route)
  branch([...(lines.get(from)?.via??[from]),...via.slice(0,n+1)],require)
}
for(const route of ['archives','archiveStairs','gym','hotel','wing','info','arc','huarui','poyang',
  'pool','stand','maker','northgate','eastwall','huijing'])through(route)
const line=(id:string)=>lines.get('district.'+id)!.via
branch([...line('maker18.door'),'district.maker18.lobby'],['maker18-floor'])

// Synthetic starts are street points, not new teleport destinations. Record
// the dry approach first, turning back on foot from an existing landmark.
// Separate access groups must not share a prefix across unrelated streets.
branch([[-522,98],'district.dingying.gable'])
branch([[-398.65,306],[-398.65,309.2],'district.ruyuan.entry'],['ruyuan-terrace'])
branch([[-404,383],[-402,383.73],'district.ruyuan.boardwalk'],['ruyuan-bridge'],'district.ruyuan.boardwalk')
branch([[-320,434],'district.poyang.south'],['poyang-pier'],'district.poyang.south')
branch([[-382,475],'district.ruting.west'],['ruting-walk'])
// The pavilion tiles only begin after leaving the bridge for the interior.
through('ruting',['ruting-walk'])
const bridge=surveys.ruting.via,entry='district.ruting.entry',inside='district.ruting.inside'
const i=bridge.indexOf(entry),j=bridge.indexOf(inside),k=bridge.findIndex((q,n)=>n>j&&plane(at(q),at(entry))<.05)
assert(i>=0&&j>i&&k>j&&bridge.at(-1)==='district.ruting.east')
branch([...line('ruting.entry'),...bridge.slice(i+1,j+1)],surveys.ruting.require)
branch([...line('ruting.entry'),...bridge.slice(k+1)],['ruting-walk'])

// The two pools are swimmable. Keep the foot route on the west apron,
// then cross the dry transverse strip to the main pool's starting blocks.
const west:Stop[]=[...line('eastpool.deck'),[702.5,432.2]]
const strip:Stop[]=[...west,[702.48,411.39]]
branch([...west,'district.eastpool.hall'],['eastpool-floor'])
branch([...strip,'district.eastpool.small'],['eastpool-floor'])
branch([...strip,'district.eastpool.start'],['eastpool-floor'])

// The north outdoor stair is a separate entrance. Its final turn fits a
// pedestrian between the columns but leaves no clearance for a front wheel.
branch([[569,308],[569,304],'district.weststand.north'],[],'district.weststand.north')

// Group landings by street entrance. A bridge can connect different
// buildings while opposite stairs in the same block have separate roots.
const q:Record<string,Walk>=JSON.parse(readFileSync('scripts/inspection/districts/qilin.json','utf8'))
function climb({from,via,require}:Walk,turns=via){
  const prefix=lines.get(from)?.via??[from]
  const entry=prefix[0]
  assert(typeof entry==='string')
  branch([...prefix,...turns],require,entry)
}
// Branch at the east landing before climbing the tower. Use the same
// first flight for the roof and the elevated bridge across to No. 32.
const tower=q.tower.via
climb(q.tower,[...tower.slice(0,2),'district.qilin31.bridge'])
climb({from:'district.qilin31.bridge',via:[[980.68,-104.02],'district.qilin31.gallery'],require:['qilin31-floor']})
climb(q.tower)
climb(q.roof,[...tower.slice(0,-1),...q.roof.via.slice(tower.length-1)])
climb(q.inter)
climb(q.north32)
climb(q.east35)
climb({from:q.court.from,via:[[979.78,-201.85],'district.qilin35.gallery'],require:['qilin35-floor']})
climb(q.court)
climb(q.west36)
// The survey visits two short side arms on its way to No. 40. Keep
// their destinations, but do not retrace them when continuing south.
const arc=q.arc.via
climb({...q.arc,require:['qilin37-foot','qilin37-floor']},arc.slice(0,4))
climb({...q.arc,require:['qilin37-foot','qilin37-floor']},[...arc.slice(0,2),arc[5],arc[6]])
climb(q.arc,[...arc.slice(0,2),arc[5],...arc.slice(8)])

// Keep every surveyed turn. Between them approximate the 3D foot trace to
// 11.2 cm. Sub-step vertical dips must not become separate turns requiring
// the player to stop on the seam between two successive treads.
function bends(samples:Vec[],out:Vec[],lo:number,hi:number){
  const a=samples[lo],b=samples[hi],d=delta(b,a),length2=dist(a,b)**2
  let peak=.112,split=-1
  for(let i=lo+1;i<hi;i++){
    const s=delta(samples[i],a)
    const t=length2?clamp((s[0]*d[0]+s[1]*d[1]+s[2]*d[2])/length2,0,1):0
    const gap=dist(vadd(a,d,t),samples[i])
    if(gap>peak){peak=gap;split=i}
  }
  if(split<0)return
  bends(samples,out,lo,split)
  out.push(samples[split])
  bends(samples,out,split,hi)
}

const mm=(x:number)=>Math.round(x*1000)/1000
function capture(id:string,via:Stop[],require:string[]){
  const w=new World(def),a=w.actor,points:Vec[]=[],samples:Vec[]=[],hits=new Set<string>()
  const origin=via.find((key):key is string=>typeof key==='string')!
  function advance(n:number){
    for(let i=0;i<n;i++){
      const prev:Vec=[...a.p]
      for(const e of w.step())
        assert(!['actor.recovered','actor.travelled','command.rejected'].includes(e.type),JSON.stringify(e))
      assert(a.grounded&&!a.water?.swimming&&dist(prev,a.p)<.32,id+' lost contact at '+a.p)
    }
    samples.push(a.p.map(mm) as Vec)
    const floor=w.physics.support(a.p)
    if(floor)hits.add(floor.id)
  }
  try{
    assert(w.run({type:'travel',id:origin}).some(e=>e.type==='actor.travelled'),origin)
    w.advance(42)
    assert(a.grounded&&dist(a.p,at(origin))<.2,origin)
    for(const [index,key] of via.entries()){
      const target=at(key),begin=samples.length-1
      let best=Infinity,stall=0
      for(let i=0;;i++){
        const gap=plane(a.p,target)
        if(gap<.083)break
        if(gap<best-.005){best=gap;stall=0}
        if(++stall>24||i>1600)throw Error('stalled '+JSON.stringify({id,at:a.p,target,on:w.physics.support(a.p)}))
        w.request({type:'look',yaw:look(a.p,target),pitch:-.12},'agent')
        w.request({type:'move',forward:clamp(gap*1.8,.18,1),right:0},'agent')
        advance(3)
      }
      if(index===0||typeof key==='string'){
        w.request({type:'move',forward:0,right:0},'agent')
        advance(22)
        assert(typeof key!=='string'||dist(a.p,target)<.2,'wrong floor '+key)
      }
      const end=samples.length-1
      assert(end>begin,'overlapping turns at '+id+' #'+index)
      samples[end]=typeof key==='string'?target:[key[0],mm(a.p[1]),key[1]]
      if(index>0)bends(samples,points,begin,end)
      points.push(samples[end])
    }
    for(const part of require)assert([...hits].some(k=>k.includes(part)),id+' missed '+part)
    return points
  }finally{w.dispose()}
}

await ready()
const paths:NonNullable<Pack['paths']>=[]
// When different teams survey independent sites, touching one access must
// not replace the other sites' captured bends after a contact archive update.
const selected=process.argv.slice(2).filter(id=>id!=='--write')
for(const id of selected)assert(lines.has(id),'unknown destination '+id)
const prior:Pack|undefined=selected.length?JSON.parse(readFileSync(output,'utf8')):undefined
for(const p of prior?.paths??[])assert(p.destination&&lines.has(p.destination),'unregistered route '+p.id)
for(const [destination,{via,require,site}] of lines){
  if(prior&&!selected.includes(destination)){
    const old=prior.paths?.find(p=>p.destination===destination)
    assert(old,'missing prior survey '+destination)
    paths.push(old)
    continue
  }
  const points=capture(destination,via,require)
  paths.push({id:'walk.'+destination,site,destination,walkOnly:true,points})
}
const pack:Pack={schema:1,id:'campus.district.paths',map:'campus',title:'中心区、湖岸、泰山与启林南步行通道',
  requires:['campus.central','campus.districts','campus.taishan','campus.qilin'],entities:[],paths}
compile([...inputs,{file:output,data:pack}],'campus')
const data=JSON.stringify(pack).replace(JSON.stringify(paths),'[\n  '+paths.map(p=>JSON.stringify(p)).join(',\n  ')+'\n]')+'\n'
if(process.argv.includes('--write'))writeFileSync(output,data)
else assert(data===readFileSync(output,'utf8'),'survey changed, inspect the new routes before using --write')
console.log(output,paths.length,'routes',paths.reduce((sum,p)=>sum+p.points.length,0),'points')
