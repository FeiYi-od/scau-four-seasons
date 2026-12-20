// SPDX-License-Identifier: MIT
// Compare warm fixed-step CPU, never conflate headless throughput with FPS.
// A feature test can point this file at a clean worktree by copying it there.
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {mkdirSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'

await ready()
const def=compile(loadSources('campus'),'campus')
const out=process.env.QA_OUT||'local/sim-cost'
mkdirSync(out,{recursive:true})
const rows=[]
for(const mode of ['plaza','onboard','court','water']){
  const w=new World(def)
  try{
    if(mode==='onboard'){
      w.advance(10);w.run({type:'summon',id:'fleet.blue'});w.run({type:'use'})
      w.advance(255);assert(w.actor.riding)
    }
    if(mode==='court'){
      w.run({type:'travel',id:'arena.point.court'});w.advance(15)
      const game=w.actions.find(e=>e.item)
      if(game)w.run({type:'action',id:game.id})
    }
    if(mode==='water')w.run({type:'travel',id:'campus.lake'})
    w.advance(290)
    const tick=w.state.tick,ms=[]
    for(let i=0;i<40;i++){
      const start=performance.now()
      w.advance(45)
      ms.push((performance.now()-start)/45)
    }
    ms.sort((a,b)=>a-b)
    const snapshot=JSON.stringify(w.save())
    const row={mode,units:w.rides.length,saveBytes:Buffer.byteLength(snapshot),steps:w.state.tick-tick,p50:ms[20],p95:ms[37],worst:ms.at(-1)}
    rows.push(row)
    console.log(JSON.stringify(row))
  }finally{w.dispose()}
}
writeFileSync(out+'/simulation.json',JSON.stringify({version:def.version,rows},null,2))
