// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {isField,worldPoint,localPoint,axes} from '../src/content/pitch'
import {surfaceFor} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {look,plane,yawQ} from '../src/kernel/math'
import {SiteStream} from '../src/view/siteStream'
import {regionSources} from '../src/content/modelRegions'
import {Scene} from 'three'
import {modelRegions} from '../scripts/campus/model-regions'

const d=compile(loadSources('campus'),'campus'),field=d.entities.find(isField)!
const half=field.pitch.width*.5,quarter=field.pitch.length*.25
const local=(x:number,n:number,h:number)=>worldPoint(field,[x,h-field.p[1],-n])
const arrival='district.liuyiprops.arrival'
const spec=JSON.parse(gunzipSync(readFileSync('content/authoring/districts/yanshan-liuyiprops.json.gz')).toString())
const source=(name:string)=>spec.objects.filter((o:{id:string})=>o.id.startsWith('liuyiprops.'+name+'.'))

test('Liuyi fixtures use one streamed asset, no duplicate main pitch or scoring frame',()=>{
  const region=modelRegions(d)?.find(r=>r.asset==='liuyiprops')
  assert(region&&region.entity==='district.liuyiprops')
  assert.equal(spec.glbSHA256,region.sha256)
  const entries=regionSources(d,surfaceFor(d)!.layers!.regionSites,modelRegions(d)!)
  const stand=entries.find(e=>e.asset==='liuyi')!
  assert.equal(stand.source.fallback,false)
  const stream=new SiteStream({entries,load:async()=>{throw Error('lazy')}},new Scene(),async()=>()=>{},true,()=>{})
  assert.equal(stream.metrics.loads,0)
  assert.equal(d.entities.filter(isField).length,1)
  assert.equal(d.entities.filter(e=>e.tags?.includes('goal.frame')).length,6)
  assert(d.models.liuyiprops.bytes<200*1024)
  for(const name of ['side.north.west','side.north.east','side.south.west','side.south.east',
    'mini.west','mini.east','bars','sand','board','drain','fence','spare1','spare2','spare3','spare4',
    'light.east.north','light.east.south','light.west.north','light.west.south'])assert(source(name).length,name)
})

test('Both mini goals and all four side goals have free mouths, solid frames and real rear nets',async()=>{
  await ready()
  const w=new World(d,true),a=w.actor
  try{
    w.run({type:'travel',id:arrival})
    w.advance(20)
    assert(a.grounded&&plane(a.p,local(-15.75,59.5,-2.94))<.20,'north bend arrival '+a.p)
    for(const sign of [-1,1])for(const north of [-quarter,quarter,59.5]){
      const mini=north===59.5,goal=mini?19:half+.45,height=mini?2:2.05,depth=mini?1.10:1.45
      const at=(x:number,y:number=0,z:number=0)=>local(sign*(goal+x),north+z,(mini?-2.94:-2.89)+y)
      const start=at(-1.5,.06),end=at(.38)
      w.run({type:'visit',p:start,yaw:look(start,end)})
      w.advance(20)
      assert(plane(a.p,start)<.2,'approach '+a.p)
      const hit=(y:number,offset:number,to:number)=>w.physics.cast(at(-.90,y,offset),at(to,y,offset),.11,[],true)
      assert.equal(hit(1,0,.36),null,'invisible door at '+start)
      for(const side of [-1,1])assert(hit(1,side*(mini?1.5:2.5),.15)?.id.startsWith('surface.liuyiprops-frame.'))
      assert(hit(height,0,.1)?.id.startsWith('surface.liuyiprops-frame.'))
      const back=hit(1,0,depth+.3)
      assert(back?.id.startsWith('surface.liuyiprops-net.')&&Math.abs(back.distance-(.90+depth-.11))<.025,
        JSON.stringify({start,back}))
      // Enter and exit the physical opening without another transfer.
      for(const to of [end,start]){
        w.request({type:'look',yaw:look(a.p,to),pitch:-.12})
        w.request({type:'move',forward:1,right:0})
        for(let i=0;i<95&&plane(a.p,to)>.10;i++)w.step()
        w.request({type:'move',forward:0,right:0})
        w.advance(12)
        assert(a.grounded&&plane(a.p,to)<.20,'door '+[sign,north,to]+' at '+a.p)
      }
      const ball=field.pitch.ball
      w.physics.warp(ball,at(-.80,1),yawQ(0),axes([sign*13,0,0],field.yaw))
      let max=-Infinity
      for(let i=0;i<27;i++){
        w.step()
        max=Math.max(max,sign*localPoint(field,w.physics.p(ball))[0]-goal)
      }
      assert(max>depth-.18&&max<depth+.02,'net contact '+[north,sign,max,depth])
    }
  }finally{w.dispose()}
})

test('West barrier, lamp bases, sand and equipment touch the ground without closing a running lane',async()=>{
  await ready()
  const w=new World(d),s=surfaceFor(d)!
  try{
    for(const [x,n] of [[-49.8,-28],[-49.8,22],[55,22],[55,-34]]){
      const p=local(x,n,0)
      w.physics.ensure(p)
      const contact=w.physics.cast(local(x-1,n,-.6),local(x+1,n,-.6),.07,[],true)
      assert(contact?.id.startsWith('surface.liuyiprops-'),JSON.stringify({x,n,contact}))
    }
    for(const [x,n,kind] of [[47.30,30,'sand'],[47.30,23.20,'base'],[47.30,14.80,'base'],[-48.63,12,'grate']] as const){
      const [u,,v]=local(x,n,-3)
      assert(s.levels(u,v).some(l=>l.id.startsWith('surface.liuyiprops-'+kind+'.')),kind)
    }
    for(const n of [-39,-12,12,39]){
      const p=local(-45,n,-1.9)
      w.physics.ensure(p)
      const hit=w.physics.cast(p,local(-50,n,-1.9),.1,[],true)
      assert(hit?.id.startsWith('surface.liuyiprops-fence.')&&Math.abs(hit.distance-3.82)<.03,JSON.stringify({n,hit}))
    }
  }finally{w.dispose()}
})
