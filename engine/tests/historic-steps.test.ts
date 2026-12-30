// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {geometryReader} from '../src/adapters/mapGeometry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {traverse} from '../scripts/inspection/entries/replay'

// The three SITES frames in src/campus/landmarks/landmarks.py. At the
// museum, the outer lanes end at the pilasters, one tread before the grille.
const sites=[
  {key:'360701428',page:'c4d17d1313187fe9',chunk:10,first:858,step:8,count:9,
    x:-780.9024,north:313.1,yaw:5.5001,approach:14.1,threshold:3.45,lanes:[-2,2,-3.65,3.65,-1.2,1.2,0]},
  {key:'3749349564',page:'df90bca4c170f936',chunk:4,first:193,step:8,count:6,
    x:-1014.92,north:-81.19,yaw:4.15,approach:5.4,threshold:0,lanes:[0,-.47,.47]},
  {key:'205503560',page:'63af8dde86fdf726',chunk:7,first:561,step:4,count:5,
    x:-681.03628,north:-18.81989,yaw:-2.023029,approach:25.76,threshold:22.78,lanes:[0,-.8,.8,-1.6,1.6]},
]
const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!,read=geometryReader(def)
function stair(key:string,x:number,z:number){
  const hit=s.levels(x,z).find(l=>l.id.startsWith('surface.relief-steps-'+key+'.'))
  assert(hit,'missing tread at '+[key,x,z].join(' '))
  return hit
}

test('tread centres follow the mounted stone surfaces, including the slanted pavilion',()=>{
  for(const {key,page,chunk,first,count,step,yaw} of sites){
    let previous=Infinity
    for(let i=0;i<count;i++){
      const sourceFace=first+i*step
      const r=read({schema:1,face:{page,chunk,sourceFace},limit:1})
      assert(r.available&&r.selected)
      assert.notEqual(r.selected.placement?.status,'retired')
      const [a,,c]=r.selected.structural?.triangle??r.selected.triangle
      const y=(a[1]+c[1])*.5
      assert(previous-y>.12&&(!i||previous-y<.18),'changed rise at '+[key,sourceFace])
      previous=y
      // The observatory has a real sloped divider down the centre.
      for(const offset of key==='360701428'?[-2,2]:[0]){
        const x=(a[0]+c[0])*.5+offset*Math.cos(yaw*Math.PI/180)
        const z=(a[2]+c[2])*.5-offset*Math.sin(yaw*Math.PI/180)
        const gap=stair(key,x,z).y-y
        assert(Math.abs(gap)<.012,'detached support '+[key,sourceFace,gap])
      }
    }
  }
})

test('walk from the lawn or paving to each threshold and back with the original walls intact',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    for(const {key,x,north,yaw,approach,threshold,lanes} of sites){
      const c=Math.cos(yaw*Math.PI/180),r=Math.sin(yaw*Math.PI/180)
      for(const lane of lanes){
        const point=(d:number):Vec=>[x+lane*c+d*r,0,-north-lane*r+d*c]
        const from=point(approach),to=point(key==='205503560'&&Math.abs(lane)>1?23.10:threshold)
        from[1]=s.height(from[0],from[2])
        const hit=stair(key,to[0],to[2])
        to[1]=hit.y
        const walk=traverse(w,from,to,true)
        const id=key+' lane '+lane+' '+walk.stage+' '+(walk.error??'')
        assert.equal(walk.stage,'complete',id)
        assert.equal(walk.landing?.support,hit.id,id)
        assert(Math.abs(walk.landing.p[1]-hit.y)<.045,id)
        assert.match(walk.end.support??'',/^surface\.ground\./,id)
        assert(Math.abs(walk.end.p[1]-from[1])<.045,id)
        assert.equal(walk.air,0,id)
        assert(walk.peak<.08&&walk.rise<.06,id)
        const occupied=walk.frames!.map(a=>a.support===hit.id)
        const start=occupied.indexOf(true),last=occupied.lastIndexOf(true)
        assert(start>0&&last>start&&last<occupied.length-1,id)
        assert(occupied.slice(start,last+1).every(Boolean),'lost step contact '+id)
        if(key!=='3749349564'){
          const past=point(threshold-2)
          past[1]=hit.y
          const wall=w.physics.traceWalk(to,past,['player'])
          assert.match(wall?.id??'',/^surface\.wall-(built|fine)\./,'missing façade '+id)
        }
      }
    }
  }finally{w.dispose()}
})
