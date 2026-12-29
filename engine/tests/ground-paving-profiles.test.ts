// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {groundProjection,originalFace} from '../src/adapters/mapGroundProjection'
import {pickedRim,rimPanels} from '../src/adapters/mapGroundRims'
import {compile} from '../src/content/compiler'
import {GroundRims,rimReplacement,type RimBlock,type RimParent} from '../src/content/groundRims'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {gradeFragment} from '../src/view/grounds/gradeFragment'
import {finishRims} from '../src/view/grounds/groundRims'
import joins from '../src/view/grounds/gradeJoins.json'
import type {Fragment} from '../src/view/pageGeometry'

const world=compile(loadSources('campus'),'campus'),atlas=world.atlas!,live=surfaceFor(world)!
// Rims consume the survey frame. A copy of the live surface would still
// point to its unmodified west.survey and silently rebake installed cuts.
const s=live.west?.survey??live
const layer=s.layers!.relief!,edges=layer.groundEdges!,plan=layer.spec.groundEdges
assert(plan&&!Array.isArray(plan)&&plan.rims?.length)
const blocks=plan.rims
const recipe='tools/terrain_survey/paving_profiles.py#assemble'
const key='16ab5ab8b30be437',chunk=26
const a=[5570,-2301,5039],b=[5587,-2300,3741],c=[2199,-2466,3695]
const m=[3893,-2382,3718],d=[3893,-2383,3718]
const xyz=[...a,...b,...c],top=[...a,...b,...m,...a,...m,...c],lip=[...b,...m,...d]

function seal(row:RimBlock,...owners:number[]){
  let h=2166136261
  for(const b of Buffer.from(JSON.stringify(row.slice(0,7))))h=Math.imul(h^b,16777619)
  row[7]=[h>>>0,...owners]
  return row
}
function plain(row:RimBlock):RimBlock{
  const [page,k,f,n,before,q,commands,owners]=row
  const ids=new Set(owners?.slice(1))
  return [page,k,f,n,before,q,commands.filter(([,p])=>!ids.has(p))]
}
function using<T extends object>(base:T,fields:Partial<T>):T{return Object.create(base,Object.getOwnPropertyDescriptors(fields))}

test('Paving profiles / installed tapes and every earlier seven-item packet retain their reservations',()=>{
  const prior=blocks.map(plain).filter(r=>r[6].length)
  assert(prior.length>0)
  for(const rows of [prior,blocks]){
    const parsed:GroundRims=new GroundRims(rows,atlas.pages,plan.rimCourses)
    const total=new Map<string,number>()
    for(const r of rows){
      assert.equal(parsed.get(r[0],r[1]),r)
      const extra=r[6].reduce((n,row)=>n+2*Math.ceil(row[3].length/18),0)
      total.set(r[0],(total.get(r[0])??0)+extra)
    }
    for(const [page,count]of total)assert.equal(parsed.reserve(page),count)
  }
})

test('Paving profiles / interleave native stone 214 with the signed half-mm teaching entrance',()=>{
  const prior=plain(edges.rims!.get(key,chunk)!)
  const mixed=structuredClone(prior)
  // Independently computed by the Python encoder, including the original
  // nine mixed cut/add commands. Source 214 is a uniform aeaa9900 stone.
  mixed[6].splice(7,0,[214,214,3782105445,[...top,...lip]])
  mixed[7]=[990132526,214]
  const pages=new SpatialPages(atlas,'.')
  const ref=pages.locate({page:key,chunk,sourceFace:214}),block=pages.blocks(ref)[chunk]
  const base=using(layer,{groundEdges:using(edges,{rims:undefined})})
  const input=using(s,{layers:using(s.layers!,{relief:base})})
  assert(block.ink instanceof Uint8Array)
  const {position:p,ink,parents}=groundProjection(atlas,input,ref.bounds)(
    chunk,block.fragment,block.part,block.position.slice(),block.ink.slice())
  const bake=(row:RimBlock)=>finishRims(row,block.fragment,block.part,p,ink,parents)
  assert.equal(p.length,prior[4]*9)
  const old=bake(prior),out=bake(mixed)
  const installed=groundProjection(atlas,live,ref.bounds)(
    chunk,block.fragment,block.part,block.position.slice(),block.ink.slice())
  const expected=bake(edges.rims!.get(key,chunk)!)
  assert.deepEqual(installed.position,expected.position)
  assert.deepEqual(installed.ink,expected.ink)
  assert.deepEqual(installed.parents,expected.parents)
  assert.deepEqual(Array.from(p.slice(214*9,215*9)),xyz)
  assert.deepEqual(Array.from(out.position.slice(214*9,215*9)),[...a,...a,...a])
  assert.equal(out.extra-old.extra,4)
  const start=prior[4]+prior[6].slice(0,7).reduce((n,row)=>n+2*Math.ceil(row[3].length/18),0)
  assert.deepEqual(Array.from(out.position.slice(9*start,9*(start+4))),[...top,...lip,...b,...b,...b])
  for(let i=0;i<4;i++)assert.equal(originalFace(start+i,prior[3],out.parents),214)
  const group=(row:RimBlock)=>rimPanels(using(layer,{groundEdges:using(edges,{
    rims:new GroundRims([row],atlas.pages)})}),block)!
  const original=group(prior),next=group(mixed)
  assert.equal(next.size,original.size+1)
  for(const [id,faces]of original)assert.deepEqual(next.get(id),faces)
  assert.equal(next.get(214)?.length,3)
  assert(next.get(214)!.every(f=>f.replacement&&f.source.recipe===recipe&&f.source.donor===214))
  // A valid outer seal cannot authorise changed legacy commands.
  const bad=structuredClone(mixed)
  bad[6][0][3][2]++
  assert.throws(()=>rimReplacement(seal(bad,214)),/Unverified teaching/)
  assert.throws(()=>rimReplacement(seal(structuredClone(mixed),206,214)),/teaching|profile/)
  assert.throws(()=>bake(mixed.slice(0,7) as RimBlock),/Unverified teaching/)
})

const source=(tag:number)=>[tag>>>24,tag>>>16&255,tag>>>8&255,tag&255]
const uniform=(tag:number)=>Array(3).fill(source(tag)).flat()
const blend=[...source(0xaeaa9964),...source(0xaeaa9966),...source(0xaeaa9967)]
const frame:Fragment=[2,-742,5,-74,.001,0]
const vertices=Int16Array.from([...xyz,...xyz])
const ink=Uint8Array.from([...blend,...blend])
const parse=(r:RimBlock)=>new GroundRims([r],atlas.pages)
function command(id:number,points=xyz,colour=blend,faces=[...top,...lip]):RimParent{
  const bytes=colour.every((x,i)=>x===colour[i%4])?4:12
  const h=[...points,...colour.slice(0,bytes),...faces].reduce((v,x)=>(31*v+x)|0,id)
  return [id,id,(h^0x50524631)>>>0,faces]
}
function profile(rows=[command(0),command(1)]){
  return seal([key,111,44,2,2,1000,rows],...rows.map(row=>row[0]))
}
function run(row:RimBlock,part=frame,p=vertices,paint=ink){return finishRims(row,44,part,p,paint)}

test('Paving profiles / only upward native road finishes, with granite weights reprojected',()=>{
  const row=profile()
  const result=run(row)
  assert.equal(parse(row).reserve(key),8)
  assert.deepEqual(Array.from(result.parents),[0,0,1,1])
  assert.deepEqual([27,31,35,39,43,47].map(i=>result.ink[i]),[100,102,103,100,103,103])
  for(const tag of [0x797b7705,0x74777505,0x72757505,0x77777305,0xb5ad9900,0xaa947a00,
    0xcfbfac00,0xaeaa9900,0xaeaa9964,0xaeaa9965,0xaeaa9966,0xaeaa9967]){
    const colour=uniform(tag)
    const out=run(profile([command(0,xyz,colour)]),frame,vertices,Uint8Array.from([...colour,...blend]))
    assert.deepEqual(Array.from(out.ink.slice(24,36)),colour)
  }
  for(const colour of [uniform(0x89936f09),uniform(0x797b7704),uniform(0xaeaa9968),
      [...blend.slice(0,8),...source(0xaeaa9900)],[...blend.slice(0,8),...source(0x74777505)]])
    assert.throws(()=>run(profile([command(0,xyz,colour)]),frame,vertices,Uint8Array.from([...colour,...blend])),/Stale/)
  for(const p of [[...c,...b,...a],lip])
    assert.throws(()=>run(profile([command(0,p)]),frame,Int16Array.from([...p,...xyz])),/Stale/)
  for(const faces of [[...c,...b,...a],lip,[...top,...a,...a,...a]])
    assert.throws(()=>parse(profile([command(0,xyz,blend,faces)])),/profile/)
  for(const unit of [500,1000,2000]){
    const r=profile()
    r[5]=unit
    run(seal(r,0,1),[2,-742,5,-74,unit/1e6,0])
  }
  for(const part of [[2,-742,5,-74,.0010001,0],[2,-742,5,-74,.001,1]] as Fragment[])
    assert.throws(()=>run(row,part),/Stale/)
})

test('Paving profiles / reject a missing tag, stale frame, forged owners or child donors',()=>{
  const row=profile()
  for(const k of [1,2,3,4,5] as const){
    const moved=profile()
    moved[k]+=k===5?1000:2
    assert.throws(()=>rimReplacement(moved),/profile/)
  }
  for(const change of [0,1,2,4,5,8]){
    const p=vertices.slice()
    p[change]++
    assert.throws(()=>run(row,frame,p),/Stale/)
  }
  const paint=ink.slice()
  paint[7]--
  assert.throws(()=>run(row,frame,vertices,paint),/Stale/)
  for(const ids of [[],[-1],[1,0],[0,0],[0,1,2],[.5],[2]])assert.throws(()=>parse(seal(profile(),...ids)),/profile/)
  const coarse=profile()
  coarse[5]=4000
  assert.throws(()=>parse(seal(coarse,0,1)),/profile/)
  const orphan=profile([command(0)])
  assert.throws(()=>parse(seal(orphan,1)),/profile/)
  const child=profile()
  child[4]=4
  child[6].push([2,0,1,top])
  assert.throws(()=>parse(seal(child,0,1)),/profile/)
  const changed=profile()
  changed[6][1][3][1]++
  assert.throws(()=>parse(changed),/profile/)
  assert.throws(()=>run(seal(changed,0,1)),/Stale/)
  assert.throws(()=>run(row.slice(0,7) as RimBlock),/Stale/)
  assert.throws(()=>run(seal(profile(),0)),/Stale/)
  const untagged=profile()
  untagged[6][0][2]=(untagged[6][0][2]^0x50524631)>>>0
  assert.throws(()=>run(seal(untagged,0,1)),/Stale/)
  assert.throws(()=>parse(profile([command(1),command(0)])),/command/)
  assert.throws(()=>parse(profile([command(0),command(0)])),/command/)
})

// Integer half-mm coordinates in [x,z,y] order. An edge contact is not
// overlap. For two convex triangles, a separating edge exists exactly when
// their interiors do not meet. This catches a duplicate plus an equal hole.
type Point=[number,number,number]
type Face=[Point,Point,Point]
const side=(a:Point,b:Point,c:Point)=>(b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1])
function separate(t:Face,u:Face){
  return t.some((a,i)=>u.every(p=>side(a,t[(i+1)%3],p)<=0))
}
const overlap=(t:Face,u:Face)=>!separate(t,u)&&!separate(u,t)
function samePlane([a,b,c]:Face,t:Face){
  const n=side(a,b,c)
  return t.every(p=>(p[2]-a[2])*n===(b[2]-a[2])*side(a,p,c)+(c[2]-a[2])*side(a,b,p))
}
function face(p:Int16Array,i:number,part:Fragment):Face{
  const q=part[4]*2000
  const point=(j:number):Point=>[part[1]*2000+p[j]*q,part[3]*2000+p[j+2]*q,part[2]*2000+p[j+1]*q]
  const start=i*9
  return [point(start),point(start+3),point(start+6)]
}

// Group vertical returns by their infinite supporting line, not just by
// endpoint pair. Different subdivisions of one edge must not double a lip.
function returnDiagram(){
  const walls=new Map<string,{tag:string;face:Face}[]>()
  const gcd=(a:number,b:number):number=>b?gcd(b,a%b):a
  return (t:Face,tag:string,prior=false)=>{
    const a=t[0],b=t.find(p=>p[0]!==a[0]||p[1]!==a[1])
    if(!b){assert(prior,tag);return}
    const dx=b[0]-a[0],dz=b[1]-a[1]
    const step=gcd(Math.abs(dx),Math.abs(dz))*Math.sign(dx||dz)
    const line=[dx/step,dz/step,(dx*a[1]-dz*a[0])/step].join('/')
    const old=walls.get(line)
    if(prior&&!old)return
    const u=t.map(p=>[p[dx?0:1],p[2],0]) as Face
    if(!side(...u)){assert(prior,tag);return}
    if(side(...u)<0)u.reverse()
    for(const r of old??[])assert(!overlap(r.face,u),'Overlapping returns '+tag+' and '+r.tag)
    if(!prior)walls.set(line,[...(old??[]),{tag,face:u}])
  }
}

test('Paving profiles / distinguish seams from double coverage, even with different edge divisions',()=>{
  const l:Face=[[0,0,0],[0,10,0],[10,0,0]],r:Face=[[10,0,0],[0,10,0],[10,10,0]]
  assert(!overlap(l,r))
  assert(overlap(l,l))
  assert(samePlane(l,r))
  assert(!samePlane(l,[r[0],r[1],[10,10,1]]))
  const wall=returnDiagram()
  wall([[0,0,0],[10,0,0],[10,0,-10]],'A')
  wall([[0,0,0],[0,0,-10],[10,0,-10]],'B')
  assert.throws(()=>wall([[5,0,-1],[9,0,-1],[9,0,-9]],'C'),/Overlapping/)
})

// Engineering 33 straddles two native resolutions on the slope towards
// the pool. Only Y changes. A shared half-mm corner on the finer side
// is seated on the adjacent 2 mm page after the change of road grade.
function poolRim([page,chunk]:RimBlock){
  if(page==='0cbe0eeb08a75987'&&chunk===51)return 'fine'
  if(page==='47e72438f3984a44'&&chunk===11)return 'coarse'
}
type Bed=ReturnType<ReturnType<typeof groundProjection>>
function poolBed(r:RimBlock,fragment:number,part:Fragment,signed:Bed,bed:Bed){
  const fine=poolRim(r)==='fine'
  const [,ox,,oz,q]=part
  assert.equal(fragment,fine?5221:9370)
  assert.deepEqual(part.slice(0,5),fine?[532,-1363,3,-72,.0005]:[3216,-1383,12,-73,.002])
  const owners=new Set(r[6].map(cmd=>cmd[1])),position=bed.position.slice()
  const joined=joins.rows.filter(row=>row.page===r[0]&&row.chunk===r[1])
  assert.equal(joined.length,fine?1:0)
  const welds=new Set<number>(),seen=new Set<string>()
  if(fine){
    const [row]=joined
    assert.equal(row.fragment,fragment)
    assert.deepEqual(row.frame,part.slice(0,5))
    assert.deepEqual(row.fans,[])
    for(const [k,id,x,y,z,paint,to] of row.corners){
      assert.equal(originalFace(Math.floor(k/3),part[0],signed.parents),id)
      assert.equal(paint,0xb5ad9900)
      assert.deepEqual([...bed.ink.slice(4*k,4*k+4)],source(paint))
      assert.deepEqual([...position.slice(3*k,3*k+3)],[x,y,z])
      assert(!welds.has(k)&&y!==to&&Math.abs(y-to)<=2)
      const original=signed.position[3*k+1]
      assert(original%4===0)
      const dy=live.west!.delta(ox+x*q,oz+z*q)
      assert.equal(y,original+Math.round(dy/q))
      assert.equal(to,original+4*Math.round(dy/.002))
      position[3*k+1]=to
      welds.add(k)
      seen.add([x,y,z].join(','))
    }
    assert.deepEqual([welds.size,seen.size],[137,39])
  }
  const parents=new Set<number>()
  let moved=0,seated=0
  for(let k=0;k<signed.position.length/3;k++){
    const id=originalFace(Math.floor(k/3),part[0],signed.parents)
    if(!owners.has(id))continue
    const i=3*k,x=ox+q*signed.position[i],z=oz+q*signed.position[i+2]
    const delta=live.west!.delta(x,z)
    assert(Math.abs(delta-(live.height(x,z)-s.height(x,z)))<1e-9)
    assert.equal(position[i],signed.position[i])
    assert.equal(position[i+2],signed.position[i+2])
    assert.equal(bed.position[i+1],signed.position[i+1]+Math.round(delta/q))
    if(delta){
      assert(x>=-1368.8&&x<=-1360.8&&z>=-96&&z<=-60.2)
      assert(delta>=-.600001&&delta<=-.079999)
      parents.add(id)
      moved++
      if(welds.has(k))seated++
    }
  }
  assert.deepEqual([parents.size,moved,seated],fine?[24,1362,134]:[17,1395,0])
  return {...bed,position}
}

// A finished street and an adjacent verge can share a WSP block. Build the
// expected display independently of the runtime grader. Only these two
// surveyed patches may differ, and neither may touch a paving owner.
function projectedBed(r:RimBlock,fragment:number,part:Fragment,
    bed:ReturnType<ReturnType<typeof groundProjection>>){
  const [page,chunk]=r
  const seven=page==='45b12c1284970227'&&chunk===20
  const gym=page==='468c68157665a5e9'&&chunk===19
  if(!seven&&!gym)return bed
  const rows=joins.rows.filter(row=>row.page===page&&row.chunk===chunk)
  assert.equal(rows.length,1)
  const [row]=rows
  assert.equal(fragment,seven?10817:9671)
  assert.equal(row.fragment,fragment)
  assert.deepEqual(row.frame,part.slice(0,5))
  const owners=new Set(r[6].map(cmd=>cmd[1]))
  const replaceable=(face:number,id:number)=>{
    assert(face>=0&&face<part[0]&&face===id&&!owners.has(id))
    if(seven)assert(id<1284&&(id<79||id>81))
  }
  const position=bed.position.slice()
  const points=new Map<string,number>(),corners=new Set<number>()
  for(const [k,id,x,y,z,paint,height] of row.corners){
    replaceable(Math.floor(k/3),id)
    assert.equal(paint,0x99b76104)
    assert.deepEqual([...bed.ink.slice(k*4,k*4+4)],source(paint))
    assert.deepEqual([...bed.position.slice(k*3,k*3+3)],[x,y,z])
    assert(height<y&&y-height<=(seven?86:40))
    const key=[x,y,z].join(',')
    if(points.has(key))assert.equal(height,points.get(key))
    points.set(key,height)
    assert(!corners.has(k))
    corners.add(k)
    position[k*3+1]=height
  }
  assert.equal(corners.size,seven?102:304)
  assert.equal(points.size,seven?25:50)
  if(seven){
    assert.deepEqual(row.fans,[])
    return {...bed,position}
  }
  // The training hall reuses two stone backing faces. Only the first splits;
  // its two appended triangles share the original picking address and colour.
  assert.deepEqual(row.fans.map(f=>[f[0],f.length]),[[348,39],[350,21]])
  for(const [face,id,paint,...xyz] of row.fans){
    replaceable(face,id)
    assert.equal(paint,0xaeaa9900)
    assert.deepEqual([...bed.ink.slice(12*face,12*face+12)],Array(3).fill(source(paint)).flat())
    assert.deepEqual([...position.slice(9*face,9*face+9)],xyz.slice(0,9))
    position.set(xyz.slice(9,18),face*9)
  }
  const stone=bed.ink.slice(12*348,12*349)
  return {position:new Int16Array([...position,...row.fans[0].slice(21)]),
    ink:new Uint8Array([...bed.ink,...stone,...stone]),
    parents:new Uint32Array([...(bed.parents??[]),348])}
}

test('Paving profiles / every installed cut partitions its own bed exactly with disjoint returns',t=>{
  const active=blocks.filter(row=>row[7])
  const mount=(rows:RimBlock[])=>using(s,{layers:using(s.layers!,{relief:using(layer,{
    groundEdges:using(edges,{rims:new GroundRims(rows,atlas.pages)})})})})
  const before=mount(blocks.map(plain).filter(r=>r[6].length))
  let after=s
  if(!active.length){
    // Before the new layers ship, run the full projection on the actual
    // research path. Split granite 62 at its BC midpoint over a dry cell.
    const trial=plain(edges.rims!.get('7a7c7765cff82b16',11)!)
    const a=[-5950,-3707,7550],b=[-8000,-3783,8350],c=[-7000,-3798,8400]
    const v=[-8000,-3776,8350],w=[-7000,-3791,8400],m=[-7500,-3782,8375],d=[-7500,-3791,8375]
    const paint=[...source(0xaeaa9964),...source(0xaeaa9964),...source(0xaeaa9966)]
    const patch=[a,v,m,a,m,w, v,a,b, v,b,m,m,b,d, m,d,w,w,d,c, w,c,a].flat()
    trial[6].unshift(command(62,[...a,...b,...c],paint,patch))
    active.push(seal(trial,62))
    after=mount(active)
  }
  const reader=new SpatialPages(atlas,'.'),owners:{tag:string;source:Face;tops:Face[];min:number;max:number}[]=[]
  const wall=returnDiagram(),priorWalls:{tag:string;face:Face}[]=[]
  const remaining=new Set(active)
  let vertices=0,skirts=0,belowBefore=0,belowAfter=0
  for(const page of new Set(active.map(r=>r[0]))){
    const targets=new Map(active.filter(r=>r[0]===page).map(r=>[r[1],r]))
    const ref=reader.locate({page,chunk:Math.min(...targets.keys()),sourceFace:0})
    const old=groundProjection(atlas,before,ref.bounds),current=groundProjection(atlas,after,ref.bounds)
    // Keep the pre-release synthetic trial separate from the installed world.
    const render=after===s?groundProjection(atlas,live,ref.bounds):undefined
    for(const block of reader.blocks(ref)){
      const {chunk,fragment,part,position,ink}=block
      if(part[5]||!(ink instanceof Uint8Array))continue
      const pre=old(chunk,fragment,part,position.slice(),ink.slice())
      const now=current(chunk,fragment,part,position.slice(),ink.slice())
      const terminal=render?.(chunk,fragment,part,position.slice(),ink.slice())
      const r=targets.get(chunk)
      if(!r)continue
      const pool=poolRim(r)
      if(terminal){
        // Survey cuts precede the film pass. Grade only a copy so the
        // independent rim checks below still use the signed survey.
        const graded={...now,position:now.position.slice(),ink:now.ink.slice()}
        gradeFragment(live.west,part,ref.bounds[0],graded.position,graded.ink)
        const expected=pool?poolBed(r,fragment,part,now,graded):projectedBed(r,fragment,part,graded)
        // Neither the local rise nor a neighbouring lawn may repaint a donor or a child.
        const reserved=new Set(r[6].map(cmd=>cmd[1]))
        for(let i=0;i<now.position.length/9;i++){
          if(!reserved.has(originalFace(i,part[0],now.parents)))continue
          // The two pool blocks have their own XYZ checks against the changed contact bed above.
          if(!pool)assert.deepEqual(expected.position.slice(i*9,i*9+9),now.position.slice(i*9,i*9+9),page+'/'+chunk+' protected corners '+i)
          assert.deepEqual(expected.ink.slice(i*12,i*12+12),now.ink.slice(i*12,i*12+12),page+'/'+chunk+' protected colour '+i)
        }
        assert.deepEqual(terminal.position,expected.position,page+'/'+chunk+' rendered corners')
        assert.deepEqual(terminal.ink,expected.ink,page+'/'+chunk+' rendered colour')
        assert.deepEqual(terminal.parents,expected.parents,page+'/'+chunk+' pick addresses')
      }
      remaining.delete(r)
      const panels=rimPanels(after.layers!.relief,block)!,ids=new Set(r[7]!.slice(1))
      for(const [id,prior]of rimPanels(before.layers!.relief,block)??[]){
        const kept=panels.get(id)!
        assert.equal(kept.length,prior.length)
        for(const [i,f]of prior.entries()){
          assert.equal(!!kept[i].replacement,!!f.replacement)
          assert.deepEqual(kept[i].source,f.source)
        }
      }
      for(let i=0;i<pre.position.length/9;i++){
        const tri=face(pre.position,i,part)
        if(!side(...tri))priorWalls.push({tag:page+'/'+chunk+'/'+i,face:tri})
      }
      let next=r[4]
      for(const [at,id,stamp,patch]of r[6]){
        const first=next
        next+=2*Math.ceil(patch.length/18)
        if(!ids.has(id))continue
        const tag=page+'/'+chunk+'/'+id,source=face(pre.position,id,part),area=side(...source)
        assert(at===id&&id<part[0]&&area>0,tag)
        const retired=face(now.position,id,part)
        assert.deepEqual(retired,[source[0],source[0],source[0]],tag)
        const tops:Face[]=[],list=panels.get(id)!
        assert.equal(list.length,patch.length/9,tag)
        for(let i=first;i<next;i++){
          assert.equal(originalFace(i,part[0],now.parents),id,tag)
          const j=i-first,tri=face(now.position,i,part)
          if(j===list.length){assert.deepEqual(tri,[tri[0],tri[0],tri[0]],tag);continue}
          const r=list[j],trace=r.source
          assert(r.replacement&&trace.recipe===recipe&&trace.donor===id&&trace.stamp===stamp&&
            trace.index===j&&trace.asset===layer.file.path&&trace.sha256===layer.file.sha256,tag)
          assert.equal(pickedRim(block,list,tri.map(([x,z,y])=>[x/2000,y/2000,z/2000])),j,tag)
          const upright=side(...tri)===0
          for(const [k,p]of tri.entries()){
            const weights=[side(p,source[1],source[2]),side(source[0],p,source[2]),side(source[0],source[1],p)]
            assert(weights.every(w=>w>=0),tag+' crosses parent')
            if(!upright){
              // Match the original survey's dry, non-omitted contact cell.
              // The outer transition deliberately fades into the old grade.
              const x=p[0]/2000,z=p[1]/2000,h=s.shape
              const cell=Math.floor((x-h.x)/h.step)+Math.floor((z-h.z)/h.step)*(s.cols-1)
              assert(s.inBounds(x,z)&&!s.omitted(cell)&&!s.isWet(x,z),tag+' no ground bed')
              const y=weights.reduce((sum,w,l)=>sum+w*source[l][2],0)/area
              const bed=s.height(x,z)*2000
              if(terminal){
                if(pool)assert(Math.abs(live.height(x,z)-s.height(x,z)-live.west!.delta(x,z))<1e-9,tag+' live contact')
                else assert.equal(live.height(x,z)*2000,bed,tag+' live contact')
              }
              assert(p[2]>=y-1e-6&&p[2]-y<=500+1e-6&&y-bed<=160+1e-6,tag+' unsafe grade')
              belowBefore=Math.max(belowBefore,bed-y)
              belowAfter=Math.max(belowAfter,bed-p[2])
            }
            const start=12*id,dest=12*i+4*k
            for(let l=0;l<3;l++)assert.equal(now.ink[dest+l],pre.ink[start+l],tag)
            const alpha=weights.reduce((v,w,n)=>v+w*pre.ink[start+4*n+3],0)
            assert.equal(now.ink[dest+3],Math.round(alpha/area),tag)
            vertices++
          }
          if(upright){
            assert(source.some((a,i)=>tri.every(p=>side(a,source[(i+1)%3],p)===0)),tag+' interior return')
            wall(tri,tag)
            skirts++
          }else{
            assert(side(...tri)>0&&!tops.some(q=>overlap(q,tri)),tag+' overlaps itself')
            tops.push(tri)
          }
        }
        assert.equal(tops.reduce((sum,q)=>sum+side(...q),0),area,tag+' changed footprint')
        const x=source.map(p=>p[0])
        owners.push({tag,source,tops,min:Math.min(...x),max:Math.max(...x)})
      }
      assert.equal(next,now.position.length/9)
    }
  }
  assert(!remaining.size&&owners.length>0)
  for(const t of priorWalls)wall(t.face,t.tag,true)
  // Exact partition of each donor also preserves intersections with all
  // untouched pages. Report pre-existing projected intersections separately
  // and forbid turning a separated pair of original beds into doubled tops.
  const already:string[]=[]
  owners.sort((a,b)=>a.min-b.min)
  for(const [i,a]of owners.entries())for(let j=i+1;j<owners.length&&owners[j].min<a.max;j++){
    const b=owners[j]
    if(!overlap(a.source,b.source))continue
    const pair=a.tag+' & '+b.tag,flat=samePlane(a.source,b.source)
    already.push(pair+(flat?' coplanar':' projected'))
    if(!flat)assert(!a.tops.some(p=>b.tops.some(q=>overlap(p,q)&&samePlane(p,q))),'New doubled tops '+pair)
  }
  t.diagnostic('Checked '+owners.length+' sources, '+vertices+' colour samples and '+skirts+' verticals')
  t.diagnostic('Maximum vertex depth below bed from '+(belowBefore/2).toFixed(2)+' to '+(belowAfter/2).toFixed(2)+' mm')
  if(already.length)t.diagnostic('Pre-existing overlaps ('+already.length+'): '+already.join(', '))
})

test('Engineering 33 / both distant meshes bury the retired kerb below the F0794 concrete',()=>{
  const reader=new SpatialPages(atlas,'.'),x=-1366.614,z=-78.711
  const seen:number[]=[]
  for(const [page,chunk,band,indices] of [
    ['0cbe0eeb08a75987',51,1,[1228,1234,1235,1237]],
    ['a83caca92bc1d033',12,2,[498,501,503]]
  ] as const){
    const ref=reader.locate({page,chunk,sourceFace:0})
    assert.equal(ref.bounds[0],band)
    const project=groundProjection(atlas,live,ref.bounds)
    for(const b of reader.blocks(ref)){
      const [,ox,oy,oz,q,material]=b.part
      if(material||!(b.ink instanceof Uint8Array))continue
      const {position:p,ink}=project(b.chunk,b.fragment,b.part,b.position.slice(),b.ink.slice())
      if(b.chunk!==chunk)continue
      for(const k of indices){
        assert.deepEqual([ox+q*p[k*3],oz+q*p[k*3+2]],[x,z])
        assert.deepEqual([...ink.slice(4*k,4*k+4)],[126,119,106,41])
        seen.push(oy+q*p[k*3+1])
      }
    }
  }
  assert.equal(seen.length,7)
  assert.equal(new Set(seen).size,1)
  assert(Math.abs(seen[0]-live.height(x,z)+.095)<.00026)
  assert(live.roadHeight(x,z)>seen[0]+.15)
})

test('Engineering 33 / the same apron meets both western lips without retiring the street below',()=>{
  const reader=new SpatialPages(atlas,'.')
  function get(page:string,chunk:number,id:number){
    const ref=reader.locate({page,chunk,sourceFace:id})
    for(const block of reader.blocks(ref)){
      if(block.chunk!==chunk)continue
      const panels=rimPanels(layer,block)!.get(id)!
      return panels.map((r,i)=>{
        if(id===492){
          assert(!r.replacement)
          assert.equal(r.source.recipe,i<16?'tools/terrain_survey/ground_rims.py#compile_rims':
            'tools/terrain_survey/paving_fillets.py#attach')
        }
        return face(Int16Array.from(r.position),r.offset/9,block.part)
      })
    }
    assert.fail('Missing Engineering 33 street')
  }
  const deck=get('47e72438f3984a44',11,492)
  const strips=deck.slice(16,-2)
  assert(deck.slice(-2).every(t=>side(...t)===0))
  const near=[...deck.slice(0,16),...get('47e72438f3984a44',11,551),
    ...get('0cbe0eeb08a75987',51,21)].filter(t=>side(...t)>0)
  assert.equal(strips.length,20)
  const border=new Set(near.flat().map(String))
  // A single new station butts against the existing vertical cap, less
  // than one native step below its top. All others are exact shared XYZ.
  const tip:Point=[-1361750*2,-70450*2,2028*2]
  const [start,end]=[[-1361770,-70862,2040],[-1361500,-65300,1904]].map(p=>p.map(x=>x*2)as Point)
  assert(border.has(String(start))&&border.has(String(end)))
  assert.equal(side(start,end,tip),0)
  const clearance=start[2]+(end[2]-start[2])*(tip[0]-start[0])/(end[0]-start[0])-tip[2]
  assert(clearance>=0&&clearance<4)
  border.add(String(tip))
  assert.equal(new Set(strips.flat().map(String)).size,22)
  let area=0
  for(const t of strips){
    assert(side(...t)>0&&t.every(p=>border.has(String(p))))
    assert(!near.some(q=>overlap(t,q)))
    area+=side(...t)
    near.push(t)
  }
  assert.equal(area/8,221464+9800) // signed half-millimetre units to mm²
})
