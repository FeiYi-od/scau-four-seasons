// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {traverse} from '../scripts/inspection/entries/replay'
import {skins} from '../scripts/inspection/entries/skins'
import {readSpatialAsset} from '../src/content/compileAtlas'
import {compile} from '../src/content/compiler'
import {zhiyuanSite} from '../src/content/entrance'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor,unpack} from '../src/content/surface'
import {glassDigest,glassKind,validateZhiyuanGlass} from '../src/content/zhiyuanGlass'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
const kind='relief-steps-205495147',step='surface.'+kind+'.'
const levels=(x:number,z:number)=>s.levels(x,z).filter(q=>q.id.startsWith(step))
const lanes=[0,-1.27,1.27,-.47,.47]

test('TS-007 / both generations of stonework, 28 risers and the lower floor agree with the mounted WSP',()=>{
  const site=s.layers!.relief!.entries!.sites.get(kind)
  assert(site&&zhiyuanSite(site))
  assert(!zhiyuanSite({...site,source:'src/districts/taishan/zhiyuan.py#other'}))
  assert(!zhiyuanSite({...site,anchor:[site.anchor[0],20,3787,1337]}))
  assert(!zhiyuanSite({...site,count:site.count-1}))
  assert(!zhiyuanSite({...site,fillCM:500}))
  const skin=skins([741,428,794,448],-3.2,2.5)
  function check(x:number,z:number,ink:number,y:number,tolerance=.007){
    const stone=skin(x,z,c=>c===ink,y+.12)
    const hits=levels(x,z)
    const msg=JSON.stringify({x,z,stone,y,hits})
    assert(Math.abs(stone-y)<.007,msg)
    assert(hits.some(q=>Math.abs(q.y-stone)<tolerance),msg)
  }
  for(const d of lanes){
    const z=444.04+d
    for(let j=0;j<28;j++){
      const x=j<13?749.94+j*.28:j===13?754.04:754.78+(j-14)*.28
      check(x,z,0xc4c6c100,-2.382+(j+1)*4.728/28,.052)
    }
    check(759.6,z,0xc4c6c100,2.346)
    check(754.04,z,0xa09c9100,-2.382)
    check(757.3,z,0xc5c5ba00,-2.44)
    assert.equal(levels(754.04,z).length,2)
    assert.equal(levels(750.22,z).length,1)
    assert(!s.levels(752.55,z).some(q=>q.id.startsWith('surface.ground.')),'buried floor below low steps')
    for(const x of [742.965,743.195,743.425,743.655]){
      const nose=skin(x,430.32+d,c=>c===0x85847d00)
      assert(levels(x,430.32+d).some(h=>Math.abs(h.y-nose)<.012),'exposed kerb '+[x,d,nose])
    }
    check(750.21,430.32+d,0xa09c9100,-2.382)
  }
  for(const x of [756.12,762,765.8,792])check(x,430.32,0xb6b1a300,-2.144)
  check(754.35,430.32,0x825f5500,-2.27,.012)
  check(755.35,430.32,0x825f5500,-2.148,.012)
  assert.equal(levels(742.43,430.32).length,0,'leave the travel stop and approach road intact')
})

test('TS-007 / enter from the west, climb via the planter gap and return under the landing',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    function walk(from:Vec,to:Vec,via:Vec[]=[]){
      const path=traverse(w,from,to,true,via)
      const reason=JSON.stringify([from,to,path.error,path.end,path.blockedBy])
      assert.equal(path.stage,'complete',reason)
      assert.deepEqual(path.blockedBy,[],reason)
      assert.equal(path.air,0,reason)
      assert(path.rise<.06&&path.landing?.support?.startsWith(step),reason)
      return path
    }
    const start=w.position('campus.cafe'),top:Vec=[759.58,2.346,444.04]
    for(const d of lanes){
      const z=430.32+d,x=Math.abs(d)<1?765.8:753
      walk([start[0],s.height(start[0],z),z],[x,x===753?-2.382:-2.144,z])
      const t=444.04+d
      const path=walk([748.86,-2.27,t],[759.64,2.346,t])
      assert(path.frames!.every(f=>f.support?.startsWith(step)))
    }
    walk(start,top,[[750.45,-2.38,430.32],[750.45,-2.38,434.7],[747.86,-2.12,434.7],[747.86,-2.08,444.04]])
    walk([745.29,-2.17,444.04],top)
    walk([757.3,-2.44,444.04],[754.1,-2.38,444.04])
    for(const [from,to] of [
      [[757.3,-2.44,444.04],[751.4,-2.38,444.04]],
      [[745.28,-2.5,430.32],[745.21,-2.3,436.09]]
    ] as [Vec,Vec][]){
      const wall=traverse(w,from,to)
      assert.equal(wall.error,'blocked')
      assert(wall.end.grounded&&wall.blockedBy.some(h=>h.id.startsWith('surface.wall-urban.')))
    }
  }finally{w.dispose()}
})

test('TS-007 / only the two glass skins at the upper landing add non-bearing contacts',async()=>{
  const layer=s.layers!.relief!
  const {header:h,data}=unpack<Parameters<typeof validateZhiyuanGlass>[0]>(gunzipSync(readSpatialAsset(layer.file)))
  validateZhiyuanGlass(h,data)
  assert.throws(()=>validateZhiyuanGlass({...h,supports:[...h.supports,glassKind]},data),/Unbound/)
  assert.throws(()=>validateZhiyuanGlass({...h,pages:h.pages.filter(r=>r[2]!==glassKind)},data),/Missing/)
  let at=0
  for(const row of h.pages){
    const end=at+18*row[3]
    if(row[2]===glassKind){
      assert.equal(createHash('sha256').update(data.subarray(at,end)).digest('hex'),glassDigest(row))
      assert.throws(()=>validateZhiyuanGlass({...h,pages:[...h.pages,row]},data),/Unknown/)
      const changed=new Uint8Array(data.subarray(0,end))
      changed[end-1]^=1
      assert.throws(()=>validateZhiyuanGlass(h,changed),/Stale/)
    }
    at=end
  }
  await ready()
  const w=new World(def,true)
  try{
    const wall='surface.'+glassKind+'.23.13'
    const impact=traverse(w,[748.86,-2.27,444.04],[761.54,2.346,444.04])
    assert.equal(impact.error,'blocked')
    assert.equal(impact.air,0)
    assert.deepEqual(impact.blockedBy.map(h=>h.id),[wall])
    assert(impact.end.grounded&&Math.abs(impact.end.p[0]-759.88)<.025)
    assert(impact.end.support?.startsWith(step))
    for(const d of [-2.2,...lanes,2.2]){
      const z=444.04+d
      const hit=w.physics.traceWalk([759.55,2.346,z],[760.82,2.346,z],['player'])
      assert.equal(hit?.id,wall,'closed glass at '+z)
      assert(!s.levels(760.18,z).some(q=>q.id===wall))
    }
    const save=w.save()
    assert.equal(w.resume(save),'exact')
    w.request({type:'move',forward:0,right:0})
    w.advance(48)
    assert(w.actor.grounded&&w.actor.p[0]<760&&Math.abs(w.actor.p[1]-2.346)<.04)
  }finally{w.dispose()}
})
