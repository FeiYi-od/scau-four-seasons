// SPDX-License-Identifier: MIT
// Confirm only complete, continuous crossings on a fresh, unmodified World.
// No page preloading, pose changes or checkpoint injections during walks.
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import type {WorldDef} from '../../../src/content/schema'
import {World} from '../../../src/kernel/world'
import type {Fact} from '../../../src/kernel/events'
import {Playback} from '../../../src/kernel/replay'
import {HEIGHT,HZ,RADIUS} from '../../../src/kernel/protocol'
import {ready} from '../../../src/kernel/physics'
import {piercing} from '../../qa/support-audit'
import {Rays,provenance,type Observation} from '../../qa/support-pages'
import {Section} from '../../qa/support-section'
import {config,type Tap} from '../../qa/support-tracks'
import {barriers,local,plane,type Result,type Site} from './audit'

type Walk={name:string;start:string;input:[number,number][];sprint?:boolean}
const record=(def:WorldDef,walk:Walk)=>{
  const w=new World(def),samples:Tap[]=[],events:Fact[]=[]
  try{
    function advance(n:number){
      for(let i=0;i<n;i++){
        for(const e of w.step()){
          if(/^(actor\.(blocked|landed|recovered)|command\.rejected|water\.(entered|exited))$/.test(e.type))events.push(e)
          if(/^(actor\.recovered|command\.rejected)$/.test(e.type))throw Error(walk.name+' '+e.type+' @'+e.tick)
        }
        const a=w.actor,s=w.physics.support(a.p,.34,.42)
        samples.push({part:'feet',tick:w.state.tick,p:[...a.p],support:s?.id,y:s?.y,
          wet:a.water?true:undefined,air:!a.grounded||undefined})
      }
    }
    w.request({type:'travel',id:walk.start})
    advance(walk.sprint?35:36)
    for(const [deg,n] of walk.input){
      w.request({type:'look',yaw:deg*Math.PI/180,pitch:walk.sprint?-.085:-.045})
      if(walk.sprint)advance(10)
      w.request({type:'move',forward:1,right:0,sprint:!!walk.sprint})
      advance(n)
      w.request({type:'move',forward:0,right:0})
      advance(32)
    }
    advance(200)
    const review=new World(def)
    try{
      const replay=new Playback(review,w.recording)
      for(const q of samples){
        replay.advance(1)
        const actor=review.actor
        if(q.tick!==review.state.tick||actor.grounded===!!q.air||q.p.some((x,i)=>actor.p[i]!==x))
          throw Error('Replay differs at '+walk.name+' tick '+q.tick)
      }
    }finally{review.dispose()}
    return {samples,events,recording:w.recording}
  }finally{w.dispose()}
}

export function prove(row:Result,samples:Tap[]){
  if(row.stage!=='candidate'||row.visual.length!==4)return
  const {panel}=row,{length,coords}=plane(panel),section=new Section(samples)
  for(const {vertices,source} of row.visual){
    const [x,y,z,b,c,d,e,f,g]=vertices
    section.project(x,y,z,b,c,d,e,f,g,()=>source)
  }
  const face=(s:string)=>row.visual.findIndex(v=>v.source===s)
  const hits=section.hits.sort((a,b)=>a.tick-b.tick||a.fraction-b.fraction)
  const margin=RADIUS+.10,beyond=RADIUS+panel.thickness/2
  for(let i=1;i<hits.length;i++){
    const entry=hits[i-1],exit=hits[i]
    if((face(entry.source)>>1)===(face(exit.source)>>1)||exit.tick-entry.tick>HZ/3)continue
    const [a,u]=coords(entry.at),[b,v]=coords(exit.at),side=Math.sign(u)
    if(u*v>=0||Math.abs(Math.abs(u-v)-panel.thickness)>.012)continue
    if(Math.min(a,b,length-a,length-b)<margin)continue
    const probe=row.clear.find(c=>c.side===side&&Math.abs(c.station-a)<.4&&Math.abs(entry.at[1]-HEIGHT/2-c.y)<.15)
    if(!probe)continue
    const prior=samples.findIndex(t=>t.tick===entry.tick)
    const after=samples.findIndex(t=>t.tick===exit.tick)
    let l=prior-1,r=after
    while(l>=0&&prior-l<40&&side*coords(samples[l].p)[1]<beyond)l--
    while(r<samples.length&&r-after<40&&side*coords(samples[r].p)[1]>-beyond)r++
    if(l<0||r>=samples.length||prior-l>=40||r-after>=40||samples[l].air)continue
    const segment=samples.slice(l,r+1)
    if(segment.some((q,j)=>{
      const prev=segment[j-1],[s,d]=coords(q.p)
      if(q.wet||s<margin||s>length-margin)return true
      if(!prev)return false
      return q.tick!==prev.tick+1||(d-coords(prev.p)[1])*side>.002||
        Math.hypot(q.p[0]-prev.p[0],q.p[2]-prev.p[2])>.08||Math.abs(q.p[1]-prev.p[1])>.15
    }))continue
    const lost=samples.slice(prior,r+16).find(t=>t.air)
    const land=lost&&samples.find(t=>t.tick>lost.tick&&!t.air)
    return {entry,exit,side,probe,station:a,edge:Math.min(a,b,length-a,length-b),
      before:samples[l],beyond:samples[r],lost,land,airTicks:land&&lost?land.tick-lost.tick:0}
  }
}

function aggregate(rows:Result[],confirmed:Set<string>){
  const table:Record<string,Record<string,number>>={}
  for(const row of rows){
    const status=confirmed.has(row.id)?'confirmed':row.stage
    for(const key of [row.site,row.site+'/'+row.panel.family]){
      const bucket=table[key]??={}
      bucket[status]=(bucket[status]??0)+1
    }
  }
  return table
}

async function run(){
  await ready()
  process.env.QA_OUT??='local/inspection/walls'
  const {map,def,out}=config()
  const save=(name:string,data:unknown)=>writeFileSync(resolve(out,name+'.json'),JSON.stringify(data)+'\n')
  const {version,source,rows}:{version:string;source:string;rows:Result[]}=JSON.parse(readFileSync(resolve(out,'audit.json'),'utf8'))
  const {sites}:{sites:Site[]}=JSON.parse(readFileSync(resolve(out,'source.json'),'utf8'))
  if(def.version!==version||def.atlas?.source!==source)throw Error('Re-run the matching audit first')
  const plans:Walk[]=JSON.parse(readFileSync(new URL('./walks.json',import.meta.url),'utf8'))
  const confirmed=new Set<string>(),walks=[]
  for(const plan of plans){
    const {name,start}=plan,{recording,samples,events}=record(def,plan)
    save(name+'.recording',recording)
    save(name+'.samples',samples)
    const proofs=[]
    for(const row of rows){
      const proof=prove(row,samples)
      if(!proof)continue
      const {lost,land}=proof,faces=[]
      if(lost&&land){
        const taps:Observation[]=samples.filter(t=>t.tick>=lost.tick-1&&t.tick<=land.tick).map(q=>({...q,faces:[]}))
        new Rays(def,taps,false).read()
        for(let i=1;i<taps.length;i++)for(const f of piercing(taps[i-1],taps[i])){
          faces.push({tick:taps[i].tick,y:f.y,area:f.area,kind:f.kind,source:provenance(def.atlas!.pages[f.page],f)})
        }
      }
      const {id,panel}=row,site=sites.find(s=>s.id===row.site)!
      const {nav:{placement,floors}}=site
      const at=local(plane(panel).point(proof.station,0),placement)
      const layer=floors[proof.probe.floor]
      const walls=barriers(at,layer[1]+HEIGHT/2,site)
      const nav={at,layer,nearest:walls.slice(0,3),touching:walls.filter(w=>w.gap<=0).map(w=>w.index)}
      confirmed.add(id)
      proofs.push({id,node:panel.node,family:panel.family,mesh:panel.mesh,
        extractToPacket:panel.faces.map(a=>a.slice(0,3)),render:row.visual.map(f=>f.source),...proof,nav,faces})
    }
    walks.push({name,start,ticks:recording.ticks,proofs,events,end:samples.at(-1)})
    console.log(name,recording.ticks,proofs.map(p=>[p.id,p.entry.tick,p.exit.tick,p.airTicks,p.faces.length]),
      events.filter(e=>e.type==='actor.blocked').map(e=>e.target).slice(0,3))
  }
  const report={map,version,source,hz:HZ,totals:aggregate(rows,confirmed),walks,
    candidates:rows.filter(r=>r.stage==='candidate'&&!confirmed.has(r.id)).map(r=>r.id)}
  save('report',report)
  console.log(sites.map(s=>[s.id,report.totals[s.id]]))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await run()
