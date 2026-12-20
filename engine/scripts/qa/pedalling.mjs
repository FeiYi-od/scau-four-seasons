// SPDX-License-Identifier: MIT
// Ordinary keys and phone buttons. Only the side-on camera is for review.
import assert from 'node:assert/strict'
import {film} from './film.mjs'
const angle=Number(process.env.ANGLE??1.53),id='fleet.cycle'
await film(angle>0?'pedals-right':'pedals-left',{task:async({p,progress,sample,frames})=>{
  p.setDefaultTimeout(7500)
  const key=p.keyboard
  const observe=(n=sample,action='踩踏')=>progress(n,action,{angle,radius:2.65,height:.035})
  await progress(10,'广场',null,false)
  await key.press('p')
  for(const action of ['garage','unit:'+id,'summon:'+id])
    await p.locator('#modal [data-action="'+action+'"]').first().click()
  await progress(28,'召车',null,false)
  await key.press('e')
  await p.mouse.move(-18,-18)
  await p.evaluate(()=>document.activeElement?.blur())
  for(let i=0;i<400;i+=sample){
    const row=await observe(sample,'跨上车座')
    if(row.actor.riding===id&&!row.actor.transition)break
  }
  const start=await observe(sample,'扶把')
  assert.equal(start.actor.riding,id)
  await key.down('w')
  for(let i=0;i<392;i+=sample)await observe()
  await key.up('w')
  const stop=frames.at(-1).vehicles[id]
  for(let i=0;i<73;i+=sample)await observe(sample,'滑行')
  await key.down('Space')
  for(let i=0;i<118;i+=sample)await observe(sample,'落脚')
  await key.up('Space')
  assert.equal(frames.at(-1).vehicles[id].crank,stop.crank)
  assert(Math.abs(frames.at(-1).vehicles[id].speed)<.001)
  await key.press('e')
  for(let i=0;i<280;i+=sample){
    const row=await observe(sample,'下车')
    if(!row.actor.riding&&!row.actor.transition)break
  }
  assert(!frames.at(-1).actor.riding)
  const paired=frames.filter(f=>f.cranks&&f.actor.riding&&!f.actor.transition&&f.vehicles[id].support<.001)
  assert(paired.length*sample>315)
  const contacts=paired.flatMap(f=>f.cranks)
  const gap=Math.max(...contacts.map(c=>c.gap))
  const tilt=Math.max(...contacts.map(c=>Math.abs(1-c.flat)))
  const stats={samples:contacts.length,gap,tilt,metres:stop.odometer,turns:-stop.crank/(2*Math.PI),speed:stop.speed}
  console.log(stats)
  assert(gap<.006&&tilt>.031&&tilt<.07&&stats.turns>2.75,JSON.stringify(stats))
  return stats
}})
