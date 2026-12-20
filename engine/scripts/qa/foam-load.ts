// SPDX-License-Identifier: MIT
// node --expose-gc --import tsx scripts/qa/foam-load.ts 40-long 40-short 37 --rounds=5
// node --import tsx scripts/qa/foam-load.ts 40-long --rounds=24 --json > run.json
// node --expose-gc --import tsx scripts/qa/foam-load.ts 37 37-trio --both-sides --rounds=24 --json
// Append --strafe to move between the two columns during each magazine.
// --follow-exit observes up to 24 s more if anyone is still walking out.
// Only the measured command loop counts. The 10 Hz geometry probes in
// foam-roster run outside World.step. Hidden = screened from all opponents,
// screened = one or more. A stall requires <18 cm progress in .75 s of intent.
// Each round includes reloading. Building 40 adds an unreloaded volley
// for the coast test. 37 stops firing if the real match ends first.
// ms measures World.step only. Slices are Rapier steps per 90 Hz tick.
// Original three modes run by default. Compare versions serially on the same machine.
import assert from 'node:assert/strict'
import {enterWorld} from '../../src/app/entry'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {capacity} from '../../src/content/loads'
import {delta,dot,forward,look,plane,right} from '../../src/kernel/math'
import {ready} from '../../src/kernel/physics'
import {HZ,type Cmd} from '../../src/kernel/protocol'
import {World} from '../../src/kernel/world'
import {coverNodes} from '../../src/systems/community/arrival'
import {trackRound} from './foam-roster'
import {feedOf} from '../../src/systems/hands'

const args=process.argv.slice(2),json=args.includes('--json')
const both=args.includes('--both-sides'),strafe=args.includes('--strafe')
const followExit=args.includes('--follow-exit')
const options=args.filter(a=>a.startsWith('--rounds='))
const rounds=Number(options[0]?.slice(9)??5)
assert(options.length<=1&&Number.isInteger(rounds)&&rounds>=1&&rounds<=100,'expected --rounds=1..100')
const modes=['40-long','40-short','37'],selected=args.filter(a=>!options.includes(a)&&!['--json','--both-sides','--strafe','--follow-exit'].includes(a))
assert(selected.every(m=>modes.includes(m)||m==='37-trio'),'choose 40-long, 40-short, 37 or 37-trio')
const matchMode=(mode:string)=>mode==='37'||mode==='37-trio'
await ready()
const def=compile(loadSources('campus'),'campus')
const foam=new Set(def.entities.filter(e=>e.tags?.includes('softRound')).map(e=>e.id))
const gap=17
const fmt=(v:number)=>Math.round(v*1000)/1000

function send(w:World,cmd:Cmd){
  const failure=w.run(cmd).find(e=>e.type==='command.rejected')
  assert(!failure,JSON.stringify({cmd,failure}))
}
function setup(w:World,mode:string,second:boolean){
  if(!matchMode(mode)){
    send(w,{type:'travel',id:'district.qilin40.entry'});w.advance(30)
    send(w,{type:'equip',id:mode==='40-short'?'kit.toy':'kit.wave'})
    // Tree on the path by the west entrance of building 40.
    send(w,{type:'look',yaw:look(w.actor.p,[808.8,-11.75,-293.8]),pitch:.045})
    send(w,{type:'aim',raised:true});w.advance(230)
    return
  }
  // Follow the host on foot and call the team from the first cover point.
  enterWorld(w,'dorm');w.advance(30)
  const court=w.society.games.get('town.round')!.scrimmage,flanks=coverNodes(court)
  const trio=mode==='37-trio'
  send(w,{type:'use'});send(w,trio?{type:'talk',id:court.host,choice:'extra'}:{type:'use'})
  for(let i=0;i<6*HZ&&w.state.social?.intro?.handoff;i++)w.step()
  for(let i=0;i<128;i++){
    const goal=w.society.objective()
    assert(goal,'lost the host before reaching cover')
    if(goal.phase==='signal')break
    const target=second&&goal.phase==='cover'?court.nodes[flanks[1]]:goal.target
    send(w,{type:'look',yaw:look(w.actor.p,target),pitch:.12})
    send(w,{type:'move',forward:goal.phase==='cover'?.48:.73,right:0})
    w.advance(5)
  }
  send(w,{type:'move',forward:0,right:0});w.advance(22)
  assert.equal(w.society.objective()?.phase,'signal')
  const cover=w.society.objective()!.node!
  if(both)assert.equal(cover,flanks[second?1:0],'wrong starting column')
  const face=(node:number,height:number,rise=0)=>{
    const t=court.nodes[node]
    send(w,{type:'look',yaw:look(w.actor.p,t),pitch:Math.atan2(t[1]+height-w.eye[1],plane(w.actor.p,t))+rise})
  }
  send(w,{type:'use'});face(3,1.38)
  let aimed=false
  for(let i=0;i<18*HZ&&!w.state.social?.match;i++){
    const partner=w.state.social?.intro?.partner
    if(!aimed&&partner&&w.state.tick-partner.tick>=44){face(21,1.45,.055);aimed=true}
    w.step()
  }
  assert(w.state.social?.match,'match did not start')
  assert.equal(w.state.social.match.slots.length,trio?6:4)
  if(!aimed)face(21,1.45,.055)
  send(w,{type:'aim',raised:true})
  const middle=court.spawns[0],other=flanks.find(n=>n!==cover)!
  const path=[middle,other,middle,cover]
  let leg=0
  function move(){
    const actor=w.actor,at=court.nodes[path[leg]]
    const d=plane(actor.p,at)
    if(d<.26)leg=(leg+1)%path.length
    const offset=delta(at,actor.p),speed=.64/Math.max(d,.38)
    w.request({type:'move',forward:dot(offset,forward(actor.yaw))*speed,right:dot(offset,right(actor.yaw))*speed})
  }
  return {cover,move}
}

function activity(w:World){
  const p=w.physics
  let active=0,loose=0,awake=0
  for(const id of p.dynamic){
    const body=p.object(id)
    if(!body.isEnabled())continue
    const live=!body.isSleeping()
    if(live)active++
    if(foam.has(id)){loose++;if(live)awake++}
  }
  return {active,loose,awake,stored:p.stored.size}
}
function stats(samples:number[]){
  const sorted=samples.slice().sort((a,b)=>a-b)
  const total=samples.reduce((s,n)=>s+n,0)
  const percentile=(q:number)=>fmt(sorted[Math.ceil(q*sorted.length)-1])
  return {total:fmt(total),mean:fmt(total/samples.length),p95:percentile(.95),p99:percentile(.99),max:fmt(sorted.at(-1)!)}
}

// A long contiguous spike matters more than an isolated slow tick. This
// window is measured in simulated time and includes neither setup nor GPU.
function pressure(ms:number[]){
  const budget=1000/HZ,windowTicks=Math.min(HZ,ms.length)
  let span=0,worst=0,at=0,run=0,longest=0,half=0
  for(let i=0;i<ms.length;i++){
    if(ms[i]>budget*.5)half++
    run=ms[i]>budget?run+1:0
    longest=Math.max(run,longest)
    span+=ms[i]-(ms[i-windowTicks]??0)
    if(span>worst){worst=span;at=Math.max(0,i-windowTicks+1)}
  }
  return {windowTicks,worstAtOffset:at,worstMeanMs:fmt(worst/windowTicks),overHalfBudget:half,longestOverBudget:longest}
}

function run(mode:string,second=false){
  const w=new World(def),p=w.physics
  try{
    const entry=setup(w,mode,second)
    const id=w.actor.held!
    assert(id,'missing toy')
    const item=w.defs.get(id)!,size=capacity(item),reload=feedOf(item).ticks+2,empty=gap*size
    assert(size>0,'expected a loaded toy')
    const tracking=entry?trackRound(w,w.state.social!.match!,item):undefined
    const start={...entry&&{cover:entry.cover,strafe},tick:w.state.tick,at:[...w.actor.p],yaw:w.actor.yaw,pitch:w.actor.pitch,id,size,reload}
    function measure(phase:string,ticks:number,input?:(i:number)=>void){
      const ms:number[]=[],slices:number[]=[]
      const before=activity(w),peak={...before},at=w.state.tick
      let after=before,shots=0,npc=0,tags=0,events=0,impacts=0,reloads=0
      for(let i=0;i<ticks;i++){
        const moving=!!entry&&strafe&&phase.startsWith('mag-')
        if(moving&&i%6===0)entry.move()
        input?.(i)
        const t=performance.now(),batch=w.step()
        ms.push(performance.now()-t)
        slices.push(p.contactSteps)
        tracking?.observe(batch,moving)
        events+=batch.length
        for(const e of batch){
          if(e.type==='toy.launched')shots++
          if(e.type==='scrimmage.launched')npc++
          if(e.type==='toy.reloaded')reloads++
          if(e.type==='scrimmage.tagged')tags++
          if(e.type==='body.impact'&&(foam.has(e.subject)||foam.has(e.target??'')))impacts++
          if(e.type==='command.rejected')assert.fail(JSON.stringify(e))
        }
        after=activity(w)
        for(const key of ['active','loose','awake','stored'] as const)peak[key]=Math.max(peak[key],after[key])
        if(entry&&phase.startsWith('mag-')&&!w.state.social?.match)break
        if(phase==='depart'&&!w.state.social?.transit)break
      }
      globalThis.gc?.()
      const mem=process.memoryUsage()
      const row={phase,at,ticks:ms.length,shots,npc,launched:shots+npc,reloads,
        recovered:before.loose+shots+npc-after.loose,tags,impacts,events,ms:stats(ms),slices:stats(slices),
        overBudget:ms.filter(v=>v>1000/HZ).length,before,peak,after,bodies:p.world.bodies.len(),colliders:p.world.colliders.len(),
        heapMiB:fmt(mem.heapUsed/1048576),rssMiB:fmt(mem.rss/1048576)}
      return {row,ms,slices}
    }
    const clock=performance.now()
    const phases=[measure('baseline',3*HZ)]
    const fire=(i:number)=>{
      if(i<empty&&i%gap===0)w.request({type:'activate'})
      if(i===empty)w.request({type:'reload'})
    }
    for(let i=1;i<=rounds;i++){
      if(entry&&!w.state.social?.match)break
      const round=measure('mag-'+i,empty+reload,fire)
      if(round.row.ticks===empty+reload){
        assert.equal(round.row.shots,size,'incomplete magazine')
        assert.equal(round.row.reloads,1,'did not reload')
      }
      phases.push(round)
    }
    const magazines=phases.slice(1)
    assert(magazines.some(f=>f.row.shots),'no shots measured')
    if(entry){
      phases.push(measure('player-stop',480,i=>{if(!i&&strafe)w.request({type:'move',forward:0,right:0})}))
      if(w.state.social?.match)phases.push(measure('exit',1,()=>{w.request({type:'cancel'})}))
      phases.push(measure('all-stop',8*HZ))
      if(followExit&&w.state.social?.transit)phases.push(measure('depart',24*HZ))
    }else{
      // Leave a final magazine on the pavement, then physically restock it.
      phases.push(measure('empty',empty,fire),measure('settle',3*HZ),measure('rolling',8*HZ),
        measure('quiet',4*HZ),measure('refill',reload,i=>{if(!i)w.request({type:'reload'})}),measure('cleared',3*HZ))
      assert.equal(phases.at(-1)!.row.after.loose,phases[0].row.before.loose,'rounds left after reload')
    }
    // Includes between-tick sampling and any explicit GC, unlike per-tick ms.
    const elapsedMs=fmt(performance.now()-clock)
    function summary(list:typeof phases){
      const sum=(key:'shots'|'npc'|'launched'|'recovered'|'reloads'|'impacts'|'events'|'tags'|'ticks'|'overBudget')=>list.reduce((s,f)=>s+f.row[key],0)
      const samples=list.flatMap(f=>f.ms)
      return {ticks:sum('ticks'),shots:sum('shots'),npc:sum('npc'),launched:sum('launched'),recovered:sum('recovered'),
        reloads:sum('reloads'),impacts:sum('impacts'),tags:sum('tags'),events:sum('events'),overBudget:sum('overBudget'),
        ms:stats(samples),pressure:pressure(samples),slices:stats(list.flatMap(f=>f.slices))}
    }
    return {mode,start,...tracking&&{match:tracking.report()},elapsedMs,magazines:summary(magazines),total:summary(phases),phases:phases.map(f=>f.row)}
  }finally{w.dispose()}
}

const report={version:def.version,node:process.version,hz:HZ,gap,rounds,gc:!!globalThis.gc,
  runs:(selected.length?selected:modes).flatMap(mode=>both&&matchMode(mode)?[run(mode),run(mode,true)]:[run(mode)])}
if(json)console.log(JSON.stringify(report,null,2))
else{
  console.log('campus',report.version,'node',report.node,'Hz',HZ,'GC',report.gc)
  for(const {mode,start,elapsedMs,magazines,total,phases,match} of report.runs){
    console.log(mode,start.id,'at',start.at.map(fmt),'elapsed ms',elapsedMs)
    if(match){
      console.log('cover',start.cover,'score',match.score,'result',match.reason,'sample every',match.sampleEvery,'ticks')
      console.log('exit ticks',match.exit.elapsed,'remaining',match.exit.remaining.map(r=>r.id))
      console.log('id\tteam\tstance\tmetres\tsteps\tshots\treloads\tjumps\ttags\ttagged\tcoverTicks\thidden/screened/samples\tstalls\tlongestHold')
      for(const r of match.players)console.log([r.id,r.team,r.stance,r.metres,r.steps,r.shots,r.reloads,r.jumps,r.tags,
        r.tagged,r.coverTicks,[r.hidden,r.screened,r.samples].join('/'),r.stalls,r.longestHold].join('\t'))
    }
    console.log('phase\tticks\tplayer\tnpc\trecovered\tslices\tsliceAvg\tsliceP95\tms\tmsAvg\tmsP95\tlate\tloosePeak/End\tawakePeak/End\tactiveEnd\tstoredEnd\tevents\theapMiB')
    for(const f of phases)console.log([f.phase,f.ticks,f.shots,f.npc,f.recovered,f.slices.total,f.slices.mean,f.slices.p95,
      f.ms.total,f.ms.mean,f.ms.p95,f.overBudget,f.peak.loose+'/'+f.after.loose,f.peak.awake+'/'+f.after.awake,
      f.after.active,f.after.stored,f.events,f.heapMiB].join('\t'))
    for(const [label,row] of Object.entries({magazines,total}))
      console.log(label,row.launched,'shots ('+row.shots+' player, '+row.npc+' NPC),',row.recovered,'recovered,',
        row.slices.total,'slices over',row.ticks,'ticks, mean',row.slices.mean,'p95',row.slices.p95,
        '| step ms total',row.ms.total,'mean',row.ms.mean,'p95',row.ms.p95,'p99',row.ms.p99,
        'worst window ms/tick',row.pressure.worstMeanMs,'late',row.overBudget,'longest late streak',row.pressure.longestOverBudget)
  }
}
