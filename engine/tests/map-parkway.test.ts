// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {hedgeStations,trailDistance} from '../src/view/grounds/parkway'
import {roadSurfaces} from '../src/view/roads'
import {RoadOverlay} from '../src/view/roadOverlay'
import {alignJoints} from '../src/view/joints'
import survey from '../content/authoring/roads/arboretum.json'
import grounds from '../content/venues/grounds.json'
import streets from '../src/view/roadSurfaces.json'

test('parkway / all displaced trunks and hedge tips clear the same mapped route',()=>{
  const {way,line,shoulder}=survey
  assert.deepEqual(grounds.parkway,{way,line,shoulder})
  const boxes=new Map(grounds.boxes.map(b=>[b.id,b]))
  for(const {id}of survey.fixtures){
    const {center:[x,,z],size:[w,,d]}=boxes.get(id)!
    for(const u of [-.5,.5])for(let j=-10;j<=10;j++)
      assert.ok(trailDistance(x+w*u,z+d*j/20)>=survey.width/2+survey.clearance,id)
  }
  const hedge=hedgeStations(grounds.boxes)
  assert.ok(hedge.length>50)
  for(const {x,z}of hedge)assert.ok(trailDistance(x,z)>=shoulder.kerb+1.68)
})

test('parkway / overlapping, malformed or stale fragments cannot claim a road',()=>{
  const tri=[0,1,0,12,1,0,0,1,12],paint=[90,100,132,5]
  const original=Int16Array.from(tri),ink=Uint8Array.from([...paint,...paint,...paint])
  const row=[0,...tri,...paint,...tri],r={page:'p',chunk:0,frame:[1,0,0,0,.001],covers:[],marks:[],panels:[row]}
  const overlay=new RoadOverlay('a',{geometry:'a',chunks:[r]})
  const fit=()=>overlay.fit('p',0,[1,0,0,0,.001,0],original,ink)
  assert.equal(fit()?.extra,0)
  ink[11]++
  assert.throws(fit,/Stale road surface/)
  ink[11]--;original[1]++
  assert.throws(fit,/Stale road vertex/)
  for(const panels of [[row,row],[[...row,...tri]],[[...row,32768,...tri,...tri.slice(1)]]])
    assert.throws(()=>new RoadOverlay('a',{geometry:'a',chunks:[{...r,panels}]}))
})

function height(x:number,z:number,triangles:number[][]){
  for(const [ax,ay,az,bx,by,bz,cx,cy,cz] of triangles){
    const det=(bx-ax)*(cz-az)-(bz-az)*(cx-ax)
    if(Math.abs(det)<1e-8)continue
    const u=((x-ax)*(cz-az)-(z-az)*(cx-ax))/det,v=((z-az)*(bx-ax)-(x-ax)*(bz-az))/det
    if(u>=-.00001&&v>=-.00001&&u+v<=1.00001)return ay+u*(by-ay)+v*(cy-ay)
  }
  assert.fail('Uncovered road section at '+[x,z])
}

test('parkway / the actual west and east pages share grade, stripe relief and source addresses',()=>{
  const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,s=surfaceFor(def)!
  const overlay=roadSurfaces(atlas,false),pages=new SpatialPages(atlas,'.')
  const entry=streets.parcels.find(g=>g.id===survey.id)!
  const {chunks}=entry
  assert.equal(entry.way,survey.way)
  assert.deepEqual(s.roads!.meta.roads.find(r=>r[0]===survey.way)![4],survey.line)
  const stale=roadSurfaces({...atlas,layers:atlas.layers!.filter(q=>!survey.continuation.layers.includes(q.path))},false)
  const roads:number[][]=[],marks:number[][]=[]
  const budget=new Map<string,number>()
  for(const f of chunks){
    assert.equal(stale.reserve(f.page),0)
    const b=pages.blocks(pages.locate({page:f.page,chunk:f.chunk,sourceFace:0}))[f.chunk]
    const {position,ink,fragment,part}=b,[count,x,y,z,q]=part
    assert.ok(ink instanceof Uint8Array)
    s.layers?.elevation?.adjust(f.page,fragment,position)
    s.layers?.cuts?.render(f.page,f.chunk,fragment,position)
    s.layers?.roadbed?.render(f.page,f.chunk,fragment,position)
    alignJoints(s.shape.joins,position,x,y,z,q)
    s.layers?.fit?.render(f.page,f.chunk,fragment,position,ink)
    const fit=overlay.fit(f.page,f.chunk,part,position,ink)!
    budget.set(f.page,(budget.get(f.page)??0)+fit.extra)
    const addressed=new Set(f.panels.map(row=>row[0]))
    for(let i=0;i<count+fit.extra;i++){
      const src=i<count?i:fit.parents![Math.floor((i-count)/2)]
      if(i>=count)assert.ok(addressed.has(src))
      if(!addressed.has(src))continue
      const color=Buffer.from(fit.ink.slice(i*12,i*12+4)).toString('hex')
      assert.equal(color,Buffer.from(ink.slice(src*12,src*12+4)).toString('hex'))
      const points=Array.from(fit.position.slice(i*9,i*9+9),(v,j)=>[x,y,z][j%3]+v*q)
      if(color==='797b7705')roads.push(points)
      if(color==='e2dfa900')marks.push(points)
    }
  }
  for(const [page,n]of budget)assert.equal(overlay.reserve(page),n)
  assert.ok([...budget.values()].reduce((a,b)=>a+b,0)<1800)
  // Near and far LODs carry different sheets. A section fan which only
  // subdivides the border can still cut through the middle of a stripe.
  const [[x1,z1],[x0,z0]]=survey.line
  for(let i=0;i<=382;i++){
    const x=200.74+i*.05,centre=z0+(x-x0)*(z1-z0)/(x1-x0)
    const onStripe=[200.704,208.303,215.902].some(start=>x>start+.02&&x<start+2.96)
    for(const offset of [-2.95,-1.3,-.06,0,.06,1.3,2.95]){
      const z=centre+offset,h=height(x,z,roads)
      assert.ok(Math.abs(h-s.roadHeight(x,z))<.024,'Roadbed drift at '+[x,z])
      if(onStripe&&Math.abs(offset)<.07){
        const relief=height(x,z,marks)-h
        assert.ok(relief>.007&&relief<.024,'Marking intersects or floats at '+[x,z,relief])
      }
    }
  }
})
