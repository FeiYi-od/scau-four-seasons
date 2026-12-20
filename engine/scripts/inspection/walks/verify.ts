// SPDX-License-Identifier: MIT
// Compare a staged contact-only build to its source or verify the installed one.
// Never edit a recording or save to bypass a version check.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor} from '../../../src/content/surface'
import {dist} from '../../../src/kernel/math'
import {ready} from '../../../src/kernel/physics'
import type {Cmd} from '../../../src/kernel/protocol'
import {Playback} from '../../../src/kernel/replay'
import {World} from '../../../src/kernel/world'
import cases from './cases.json'
import original from './original.json'

await ready()
const root=process.argv[2]&&resolve(process.argv[2])
const map='campus',inputs=loadSources(map)
const def=compile(inputs,map,{root}),surface=surfaceFor(def)!
if(root){
  const old=compile(inputs,map),prior=surfaceFor(old)!
  const names=(s:typeof prior)=>{
    const offset=s.raw.length-s.shape.pages.reduce((n,r)=>n+18*r[3],0)
    let at=offset
    const parts=new Map([['terrain',s.raw.subarray(0,at)]])
    for(const row of s.shape.pages){
      const key=row.slice(0,3).join('/')
      assert(!parts.has(key))
      parts.set(key,s.raw.subarray(at,at+=18*row[3]))
    }
    return parts
  }
  assert.deepEqual({...prior.shape,pages:[]},{...surface.shape,pages:[]})
  const a=names(prior),b=names(surface)
  assert.deepEqual([...a.keys()],[...b.keys()].filter(key=>!key.endsWith('/wall-site')))
  assert.deepEqual([...b.keys()].filter(key=>key.endsWith('/wall-site')),['-35/-15/wall-site','-35/-14/wall-site'])
  assert.equal(b.get('-35/-15/wall-site')?.length,4*18)
  assert.equal(b.get('-35/-14/wall-site')?.length,59*18)
  const changed=[...a].filter(([k,body])=>!Buffer.from(body).equals(b.get(k)!)).map(([key])=>key)
  assert.deepEqual(changed,['-36/-14/floor','-36/-13/floor','-35/-15/floor','-35/-14/floor','-35/-13/floor'])
  assert.deepEqual({...def.atlas,triangles:0,contact:null},{...old.atlas,triangles:0,contact:null})
  const before=new World(old),after=new World(def)
  try{
    before.request({type:'travel',id:cases[0].place},'player')
    before.step()
    const save=before.save(),fresh=after.save()
    assert.equal(after.compatibility(save),'incompatible')
    assert.throws(()=>after.resume(save),/incompatible-save/)
    assert.throws(()=>after.load(save))
    assert.throws(()=>new Playback(after,before.recording),/version-conflict/)
    assert.deepEqual(after.save(),fresh)
    console.log('Rejected incompatible save and playback without mutation',old.version,'→',def.version,changed)
  }finally{before.dispose();after.dispose()}
}
for(const c of cases){
  const shot=original.rows.find(r=>r.name===c.name)!
  const [x,,z]=shot.foot,y=shot.faces[0].height
  const levels=surface.levels(x,z).filter(r=>r.id.startsWith('surface.floor.'))
  assert.equal(levels.length,1,JSON.stringify(levels))
  assert(Math.abs(levels[0].y-y)<(c.place.endsWith('.fan')?.082:.02),c.name+' original position')
  const w=new World(def),copy=new World(def),watch=new World(def)
  try{
    function advance(ticks:number,cmd?:Cmd){
      if(cmd)w.request(cmd,'agent')
      for(let i=0;i<ticks;i++){
        for(const e of w.step())assert(!/^(actor\.(recovered|landed)|command\.rejected)$/.test(e.type),JSON.stringify(e))
      }
    }
    advance(1)
    advance(4,{type:'cycle',pace:'paused'})
    advance(4,{type:'weather',mode:'clear',seconds:.1})
    advance(4,{type:'time',hour:15.5})
    advance(46,{type:'travel',id:c.place})
    advance(88,{type:'look',yaw:c.yaw*Math.PI/180,pitch:c.pitch})
    advance(shot.tick,{type:'move',forward:1,right:0,sprint:false,orient:'travel'})
    const snap=w.save()
    const sample=w.physics.support(w.actor.p,.16,.34)
    assert(sample&&w.actor.grounded&&sample.id.startsWith('surface.floor.'),c.name+' unsupported')
    assert(Math.abs(sample.y-w.actor.p[1])<.065)
    assert.equal(copy.resume(snap),'exact')
    assert.deepEqual(copy.actor.p,w.actor.p)
    const more=c.end-shot.tick
    for(let i=0;i<more;i++){
      advance(1);copy.step()
      assert.equal(copy.actor.grounded,w.actor.grounded,c.name+' restored grounding at '+(shot.tick+i+1))
      assert.deepEqual(copy.actor.p,w.actor.p,c.name+' restored position at '+(shot.tick+i+1))
    }
    assert(copy.actor.grounded&&!copy.actor.water,'checkpoint lost support')
    const playback=new Playback(watch,w.recording)
    playback.advance(playback.remaining)
    assert.deepEqual(w.actor.p,watch.actor.p)
    console.log(c.name,'at original XZ',levels[0].y,'source',y,'at tick',shot.tick,snap.state.actor.p,
      'restored end drift',dist(w.actor.p,copy.actor.p))
  }finally{w.dispose();copy.dispose();watch.dispose()}
}
