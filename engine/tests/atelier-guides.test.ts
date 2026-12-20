// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {basePortrait,looks} from '../src/content/portrait'
import {readCage} from '../src/view/atelier/cage'
import {coiffure} from '../src/view/atelier/hair'
import sweep from '../src/content/hairstyles/sweep.json'
import fringe from '../src/content/hairstyles/fringe.json'
import crop from '../src/content/hairstyles/crop.json'
import wave from '../src/content/hairstyles/wave.json'
import part from '../src/content/hairstyles/part.json'
import quiff from '../src/content/hairstyles/quiff.json'
import curtain from '../src/content/hairstyles/curtain.json'
import fade from '../src/content/hairstyles/fade.json'
import {metric} from '../src/view/atelier/combs'
import {cutLimits,drawCut,readCut,seatCap,taperHair} from '../src/view/atelier/guides'
import {groomPath} from '../src/view/atelier/tress'

type Point=[number,number,number]
const styles={sweep,fringe,crop,wave,part,quiff,curtain,fade}
function mesh(style:keyof typeof styles,fine:boolean){
  const points:Point[]=[]
  let triangles=0,locks=0
  const source=styles[style].source
  const trace=groomPath(source,fine,(q,[u,v])=>{
    if(!u&&!v)locks++
    assert.ok(q.every(Number.isFinite))
    return points.push(q)-1
  },(a,b)=>{
    assert.equal(a.length,b.length)
    triangles+=2*(a.length-1)
  })
  drawCut(style,metric(trace,source))
  return {points,triangles,locks}
}

for(const style of Object.keys(styles) as (keyof typeof styles)[])test('measured locks keep the '+style+' silhouette at both distances',()=>{
  const {id,source,stats}=readCut(styles[style])
  assert.equal(id,style)
  assert.equal(source,['crop','quiff','fade'].includes(style)?3:1)
  const near=mesh(style,true),far=mesh(style,false)
  assert.equal(near.locks,stats.locks)
  assert.equal(near.triangles,stats.fine)
  assert.equal(far.triangles,stats.coarse)
  assert.ok(far.locks>=near.locks*.85)
  assert.deepEqual(far,mesh(style,false))
  for(const {points} of [near,far]){
    // Standard head in mm. Keep the brows framed differently at either LOD.
    const brow=points.filter(([x,,z])=>Math.abs(x)<43&&z>5)
    const mid=Math.min(...brow.filter(([x])=>Math.abs(x)<23).map(p=>p[1]))
    assert.ok(brow.length&&brow.every(p=>p[1]>=12))
    assert.ok(Number.isFinite(mid))
    if(style==='curtain'){
      // The cleft stays open in the middle, both sides curve down to the brows.
      assert.ok(mid>26&&mid<36)
      for(const sign of [-1,1])assert.ok(brow.some(([x,y])=>sign*x>23&&y<30))
    }else if(['sweep','crop','quiff','fade'].includes(style))assert.ok(mid>34)
    else assert.ok(mid<24)
    const peak=Math.max(...points.map(p=>p[1]))
    if(style==='part'){
      const hook=brow.filter(([x,y])=>Math.abs(x)<16&&y<27)
      assert.ok(hook.length&&brow.every(([x,y])=>x<19||y>26))
    }
    if(style==='quiff')assert.ok(peak>140&&points.some(([,y,z])=>y>117&&z>36))
    if(style==='fade')assert.ok(peak<123&&mid>65)
    if(style==='crop'||style==='wave'){
      const crown=Math.max(...points.map(p=>p[1]))
      assert.ok(crown>130&&crown<145)
      // Keep locks from the crown to the nape, including over both back quarters.
      for(const y of [-48,-18,12,42,72]){
        for(const x of [-30,0,30]){
          assert.ok(points.some(p=>Math.abs(p[0]-x)<12&&Math.abs(p[1]-y)<11&&p[2]<-105),'empty area behind '+x+','+y)
        }
      }
    }
  }
  for(const elevation of [-45,-25,0,25,45])for(let i=0;i<8;i++){
    const t=elevation*Math.PI/180,d=i*Math.PI/4
    const u=Math.sin(d)*Math.cos(t),v=Math.sin(t),w=Math.cos(d)*Math.cos(t)
    const edge=(points:Point[])=>points.reduce((m,[x,y,z])=>Math.max(m,x*u+y*v+z*w),-Infinity)
    assert.ok(Math.abs(edge(near.points)-edge(far.points))<3.5,'contour moved at '+i*45+'°, '+elevation+'°')
  }
})

test('the fitted short cap leaves room for the rear layers without dropping onto the ears',()=>{
  const crew:Point=[0,0,-175],curl:Point=[0,0,-175],ear:Point=[71,0,-69],brow:Point=[0,0,33]
  seatCap('crop',crew)
  seatCap('wave',curl)
  seatCap('crop',ear)
  seatCap('wave',brow)
  assert.ok(crew[2]>curl[2]&&crew[2]<-150&&curl[2]>-170)
  assert.ok(ear[1]>4&&Math.abs(ear[0]-71)<1)
  assert.deepEqual(brow,[0,0,33])
})

test('close fade follows the ear and nape at every head size and leaves loose locks undyed',()=>{
  const cap:Point[]=[[78,76,-51],[78,33,-51],[78,1,-51],[0,33,-157],[0,-26,-153],[0,61,13]]
  const loose:Point=[75,19,-49]
  const chart=[...cap.flatMap(p=>[...p,3]),...loose,4,...loose,5]
  let original:Float32Array|undefined
  for(const size of [1,.88,1.15]){
    const points=[...cap,loose,loose].flatMap(([x,y,z])=>[x*size,y*size,(z+74)*size-74])
    const v=new Float32Array(points.length/3)
    const normals=Float32Array.from([...cap,loose,loose].flatMap(()=>[0,1,0]))
    const before=normals.slice()
    taperHair(v,points,chart,size,normals)
    assert.deepEqual(normals.slice(0,12),before.slice(0,12))
    assert.deepEqual(normals.slice(15),before.slice(15))
    assert.ok(normals[13]<0&&normals[14]<-.8)
    for(const k of v.slice(0,cap.length))assert.ok(k>0&&k<=1)
    assert.ok(v[0]<.01&&v[1]>.3&&v[1]<.7&&v[2]>.97)
    assert.ok(v[3]<.01&&v[4]>.97&&v[5]<.01)
    assert.equal(v[6]+v[7],0)
    if(original)assert.deepEqual(v,original)
    else original=v
  }
})

test('the exposed nape follows the head into the neck in both detail tiers',()=>{
  const cage=readCage(Uint8Array.from(gunzipSync(readFileSync('public/models/atelier.bin.gz'))).buffer)
  for(const look of looks)for(const fine of [true,false])for(const headSize of [.88,1.15]){
    const g=coiffure({...basePortrait(look),style:'fade',headSize},fine,cage)
    const {position:p,normal:n,chart,cavity}=g.attributes
    let sampled=0
    for(let i=0;i<p.count&&chart.getW(i)===3;i++){
      if(cavity.getX(i)<.98||p.getY(i)/headSize>=-30||Math.abs(p.getX(i)/headSize)>16)continue
      if((p.getZ(i)+74)/headSize-74>=-92)continue
      const x=n.getX(i),y=n.getY(i),z=n.getZ(i)
      assert.ok(Math.abs(Math.hypot(x,y,z)-1)<1e-5)
      // The central lower rim faces back, with a gentle downward slope.
      assert.ok(z<-.76&&y<0&&y>-.61,[look,fine,headSize,i,x,y,z].join(' '))
      sampled++
    }
    assert.ok(sampled>=4)
    g.dispose()
  }
})

const lock={id:'arc',seed:2.3,bias:.3,pins:[[0,86,-36,3,2],[7,104,12,11,6],[22,74,37,9,5],[39,31,30,0,0]]}
const doc={schema:1,source:1,id:'new-part',unit:'mm',locks:[lock]}
test('the same 2.78 mm lock switches detail by plate scale and has a four-span fine edge',()=>{
  const narrow={...lock,pins:lock.pins.map(([x,y,z,w,d])=>[x,y,z,w?2.78:0,d])}
  const sample={...doc,locks:[narrow]}
  assert.deepEqual(readCut(sample,1).stats,{locks:1,fine:180,coarse:60})
  assert.throws(()=>readCut(sample,3),/标准头型/)
  assert.deepEqual(readCut({...sample,source:3},3).stats,{locks:1,fine:96,coarse:0})
})

test('new cuts can be validated once and drawn after the editing buffer changes',()=>{
  const draft=structuredClone(doc)
  const cut=readCut(draft)
  draft.locks[0].pins[0][0]=90
  draft.locks.push(lock)
  let n=0
  cut.draw((pins,seed,bias)=>{
    n++
    assert.deepEqual({pins,seed,bias},{pins:lock.pins,seed:lock.seed,bias:lock.bias})
    assert.ok(Object.isFrozen(pins)&&Object.isFrozen(pins[0]))
  })
  assert.equal(n,1)
  assert.deepEqual(cut.stats,{locks:1,fine:180,coarse:60})
})
test('cut documents reject unsupported data, duplicates and broken taper or spacing',()=>{
  let accessed=false
  const getter={get(){accessed=true;return 1},enumerable:true}
  const accessor=structuredClone(doc)
  Object.defineProperty(accessor.locks[0].pins[0],0,getter)
  assert.throws(()=>readCut(accessor))
  assert.throws(()=>readCut(Object.defineProperty({...doc},'schema',getter)))
  assert.equal(accessed,false)
  for(const patch of [{schema:2},{source:0},{unit:'px'},{id:'../new'},{url:'data:'},{locks:[]},
    {locks:[lock,lock]},{locks:Array(cutLimits.locks+1).fill(lock)}]){
    assert.throws(()=>readCut({...doc,...patch}))
  }
  for(const patch of [{seed:NaN},{bias:1.1},{extra:1},{pins:lock.pins.slice(1)},{pins:Array(cutLimits.pins+1).fill([])}]){
    assert.throws(()=>readCut({...doc,locks:[{...lock,...patch}]}))
  }
  for(const [i,p] of [[1,[7,104,12,11]],[1,[7,104,12,0,6]],[1,[0,86,-36,2,1]],
    [1,[7,104,-203,11,6]],[1,[7,104,Infinity,11,6]],[1,[7,104,12,30,6]],[3,[39,31,30,0,1]]] as const){
    const pins=structuredClone(lock.pins)
    pins[i]=[...p]
    assert.throws(()=>readCut({...doc,locks:[{...lock,pins}]}))
  }
})
test('each triangle budget is enforced before any geometry is allocated',()=>{
  // Ten spans per lock. Broad locks need two more sides in the distance.
  function dense(n:number,width:number){
    const pins=Array.from({length:11},(_,i)=>[i,90-i,-30+5*i,i===10?0:width,i===10?0:5])
    return readCut({...doc,locks:Array.from({length:n},(_,i)=>({...lock,id:'row-'+i,pins}))})
  }
  assert.equal(dense(40,9).stats.fine,24000)
  assert.throws(()=>dense(41,9),/三角面预算/)
  assert.equal(dense(39,12).stats.coarse,10920)
  assert.throws(()=>dense(40,12),/三角面预算/)
})
