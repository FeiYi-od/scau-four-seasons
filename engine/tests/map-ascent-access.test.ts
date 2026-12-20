// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {searchAscent,validateAscent,type Access} from '../src/adapters/mapAscent'
import type {WorldDef} from '../src/content/schema'

const parcel='205503549',id='campus.plot.'+parcel
const version='a'.repeat(64),geometry='b'.repeat(64),layer='c'.repeat(64)
const d={version,atlas:{source:'revision',geometry:{sha256:geometry},layers:[{sha256:layer}]},
  entities:[{id,plot:{key:parcel}},{id:'other',plot:{key:'2'}}]} as unknown as WorldDef

function evidence():Access{
  const p={id,parcel,name:'教三',area:'west',source:'way',inventory:['W-1'],entries:['entrance'],
    routes:['jsrf'],roofFaces:2,planes:[],reason:'实测'}
  return {schema:1,version,geometry,revision:'revision',layers:[layer],
    plots:[p,{...p,id:'other',parcel:'2',name:'独立地块',inventory:[],routes:[],entries:[]}],
    routes:[{id:'jsrf',name:'教三西梯',plot:id,kind:'main-roof',origin:'game-addition',
      coverage:'every-tick',file:'jsrf-route.json',sha256:'d'.repeat(64),ticks:300,metres:14,
      start:[0,0,0],end:[1,1,1],points:[[0,0,0],[1,1,1]],support:'surface.architecture-roof-'+parcel+'.1.2'}]}
}

test('ascent evidence is paired to the exact world, geometry and installed layers',()=>{
  assert.deepEqual(validateAscent(d,evidence()),evidence())
  for(const change of [{version:geometry},{geometry:version},{revision:'old'},{layers:[]}]){
    assert.throws(()=>validateAscent(d,{...evidence(),...change}),/stale-ascent/)
  }
  const partial=evidence()
  partial.plots.pop()
  assert.throws(()=>validateAscent(d,partial),/incomplete-ascent/)
  const duplicate=evidence()
  duplicate.routes.push(duplicate.routes[0])
  assert.throws(()=>validateAscent(d,duplicate),/incomplete-ascent/)
})

test('an anchor, another parcel and an unrelated landing cannot stand in for roof evidence',()=>{
  const wrongPlot=evidence()
  wrongPlot.routes[0].plot='other'
  assert.throws(()=>validateAscent(d,wrongPlot),/invalid-ascent-plot/)
  const wrongDeck=evidence()
  wrongDeck.routes[0].support='surface.jsrf-deck.1.2'
  assert.throws(()=>validateAscent(d,wrongDeck),/invalid-roof-landing/)
  const wrongCourse=evidence()
  wrongCourse.routes[0].id=wrongCourse.plots[0].routes[0]='js'
  assert.throws(()=>validateAscent(d,wrongCourse),/invalid-roof-landing/)
})

test('ascent details are opt-in and paged queries pin evidence and filter',()=>{
  const index=validateAscent(d,evidence())
  assert.equal(searchAscent(undefined,{schema:1}).available,false)
  const page=searchAscent(index,{schema:1,limit:1})
  assert.ok(page.available&&page.cursor)
  assert.equal(page.rows[0].mainRoof,true)
  assert.equal('points' in page.rows[0].routes[0],false)
  const next=searchAscent(index,{schema:1,cursor:page.cursor})
  assert.ok(next.available&&!next.rows[0].mainRoof)
  for(const query of [{id:'W-1'},{query:'教三'},{id:'entrance'},{area:'west',kind:'main-roof'}]){
    const result=searchAscent(index,{schema:1,...query})
    assert.ok(result.available&&result.total===1&&result.rows[0].id===id)
  }
  const detail=searchAscent(index,{schema:1,route:'jsrf'})
  assert.ok(detail.available&&'points' in detail.rows[0].routes[0])
  const missing=searchAscent(index,{schema:1,kind:'unverified'})
  assert.ok(missing.available&&missing.rows[0].id==='other')
  assert.throws(()=>searchAscent(index,{schema:1,cursor:page.cursor,area:'west'}),/stale-cursor/)
  assert.throws(()=>searchAscent(index,{schema:1,limit:101}))
})

test('a through route links both verified plots without duplicating the replay or promoting a roof',()=>{
  const index=evidence()
  index.plots[1].routes=['jsrf']
  index.routes[0].entrances=[
    {site:'west',plot:id,row:68,stationSha256:geometry},{site:'east',plot:'other',row:62,stationSha256:version}]
  assert.throws(()=>validateAscent(d,index),/invalid-ascent-entrances/)
  index.routes[0].origin='restored'
  index.routes[0].kind='platform'
  const validated=validateAscent(d,index)
  const routes=searchAscent(validated,{schema:1,route:'jsrf'})
  assert.ok(routes.available&&routes.total===2&&routes.rows.every(r=>!r.mainRoof))
  for(const key of ['doorfinal.csv#62','east',version]){
    const found=searchAscent(validated,{schema:1,id:key})
    assert.ok(found.available&&found.total===1&&found.rows[0].id==='other')
  }
  index.plots[1].routes=[]
  assert.throws(()=>validateAscent(d,index),/invalid-ascent-entrances/)
})
