// SPDX-License-Identifier: MIT
// QA_OUT=local/moves node --import tsx scripts/qa/motion-cost.ts [*.recording.json ...]
// Supply inputs from district-paths.ts or pathing.ts --record. For a CPU
// sample add --cpu-prof before --import. Run both trees serially, with
// identical inputs. These are 90 Hz simulation costs, not browser FPS.
// COMPARE=local/before/motion.json checks all input and output hashes.
// Pass --overlap alone to stress a dense collection of independent triggers.
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {basename} from 'node:path'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {ready} from '../../src/kernel/physics'
import {HZ,type Cmd,type Recording} from '../../src/kernel/protocol'
import {preflight} from '../../src/kernel/replay'
import {World} from '../../src/kernel/world'

await ready()
const overlap=process.argv[2]==='--overlap'
if(overlap)assert.equal(process.argv.length,3,'--overlap needs no recordings')
const def=overlap?compile([{file:'yard.json',data:{
  schema:1,id:'yard',map:'yard',title:'交叠触发区',spawn:'yard.spawn',entities:[
    {id:'yard.spawn',name:'起点',p:[2,.02,2],anchor:{target:[2,1,-2]}},
    {id:'yard.floor',name:'地面',p:[0,-.2,0],body:{mode:'fixed',shape:'box',size:[80,.4,80]}},
    ...Array.from({length:28},(_,i)=>({id:'yard.area'+i,name:'计分区',p:[0,1,.01*i],zone:{size:[28,4,30]}})),
    ...Array.from({length:24},(_,i)=>({id:'yard.box'+i,name:'木箱',p:[-10+i%6,.15,-2+Math.floor(i/6)],
      body:{mode:'dynamic',shape:'box',size:[.24,.24,.24],mass:2},grip:{reach:.68}}))
  ]
}}],'yard'):compile(loadSources('campus'),'campus')
const sha=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const out=process.env.QA_OUT??'local/motion-cost'
mkdirSync(out,{recursive:true})
const samples={single:[] as number[],dual:[] as number[],flight:[] as number[],ride:[] as number[],
  walk:[] as number[],other:[] as number[],cast:[] as number[],aim:[] as number[]}
const all:number[]=[]
function stats(rows:number[]){
  if(!rows.length)return
  rows.sort((a,b)=>a-b)
  return {ticks:rows.length,mean:rows.reduce((a,b)=>a+b)/rows.length,p50:rows[Math.floor(rows.length*.5)],
    p95:rows[Math.floor(rows.length*.95)],p99:rows[Math.floor(rows.length*.99)],max:rows.at(-1)}
}

// Follow the ordinary two-wall inputs of dual-wrist.mjs, alternating a
// single cast with simultaneous support. No state editing or fixed hit IDs.
function wrists(){
  const log:Recording={version:def.version,steps:[],ticks:0}
  const send=(offset:number,cmd:Cmd)=>log.steps.push({origin:'player',tick:log.ticks+offset,cmd})
  send(1,{type:'appearance',model:'human',reel:true})
  for(let i=0;i<16;i++){
    send(1,{type:'travel',id:'district.qilin40.entry'})
    send(31,{type:'look',yaw:-.96373,pitch:.9612})
    send(31,{type:'tether',op:'cast',hand:'left'})
    if(i%2){
      send(34,{type:'look',yaw:-2.00908,pitch:.9612})
      send(34,{type:'tether',op:'cast',hand:'right'})
    }
    send(36,{type:'look',yaw:-1.506,pitch:.655})
    send(86,{type:'tether',op:'release',hand:'left'})
    if(i%2)send(101,{type:'tether',op:'release',hand:'right'})
    log.ticks+=380
  }
  return log
}

function measure(name:string,input:Recording,wrist=false){
  preflight(def,input)
  const w=new World(def),events=[],path=new Float64Array(input.ticks*6)
  const zones=createHash('sha256')
  let i=0,peak=0,pending:unknown[]=[]
  try{
    if(input.base)w.load(input.base)
    for(let tick=1;tick<=input.ticks;tick++){
      let firing=false
      while(input.steps[i]?.tick===tick){
        const {cmd,origin}=input.steps[i++]
        w.request(cmd,origin)
        if(cmd.type==='tether'&&cmd.op==='cast')firing=true
      }
      const start=performance.now(),batch=w.step(),dt=performance.now()-start
      const a=w.actor
      const mode=a.tether?.other?'dual':a.tether?'single':a.flight?'flight':a.riding?'ride':
        a.motion.forward||a.motion.right?'walk':'other'
      samples[mode].push(dt)
      if(firing)samples.cast.push(dt)
      all.push(dt)
      if(wrist&&(a.flight||a.tether)&&!a.tether?.other&&tick%3===0){
        // A fixed 30 Hz probe of the same read-only ray queries, independent
        // of device frame rate. Do not charge guide work to the fixed step.
        const t=performance.now()
        w.lineTarget()
        samples.aim.push(performance.now()-t)
      }
      events.push(...batch)
      path.set(a.p,(tick-1)*6);path.set(a.v,(tick-1)*6+3)
      const {inside,settled,settling}=w.state
      peak=Math.max(peak,inside.length)
      pending.push([inside,settled,settling])
      if(pending.length===256||tick===input.ticks){
        zones.update(JSON.stringify(pending))
        pending=[]
      }
    }
    assert.equal(i,input.steps.length)
    assert.deepEqual(w.recording.steps,input.steps)
    assert(!events.some(e=>e.type==='actor.recovered'||e.type==='command.rejected'),name)
    if(overlap){
      assert.equal(events.filter(e=>e.type==='zone.entered').length,700)
      assert.equal(events.filter(e=>e.type==='zone.settled').length,672)
    }
    if(wrist){
      assert.equal(events.filter(e=>e.type==='tether.attached').length,24)
      const flights=events.filter(e=>e.type==='flight.landed')
      assert.equal(flights.length,16)
      assert.equal(flights.filter(e=>e.data?.paired).length,8)
    }
    return {name,ticks:input.ticks,events:events.length,peak,input:sha(input),record:sha(w.recording),
      activity:sha(events),zones:zones.digest('hex'),motion:createHash('sha256').update(path).digest('hex'),save:sha(w.save())}
  }finally{w.dispose()}
}

const warmup=new World(def)
try{warmup.advance(420)}finally{warmup.dispose()}
const runs=overlap?[measure('overlap',{version:def.version,ticks:360,steps:[]})]:[measure('wrists',wrists(),true)]
if(!overlap)for(const file of process.argv.slice(2))runs.push(measure(basename(file),JSON.parse(readFileSync(file,'utf8'))))
const digest=sha(runs),ms={all:stats(all),...Object.fromEntries(Object.entries(samples).map(([k,v])=>[k,stats(v)]))}
const report={node:process.version,version:def.version,HZ,digest,runs,ms}
writeFileSync(out+'/motion.json',JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify({digest,ms}))
if(process.env.COMPARE)assert.equal(digest,JSON.parse(readFileSync(process.env.COMPARE,'utf8')).digest,'recording or output changed')
