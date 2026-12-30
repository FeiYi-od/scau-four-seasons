// SPDX-License-Identifier: GPL-3.0-only
import {streamCanvas} from './fixtures/streamCanvas'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import test from 'node:test'
import * as T from 'three'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {groundProjection,originalFace} from '../src/adapters/mapGroundProjection'
import {vergeNormals} from '../src/view/grounds/verge'
import {roadCells} from '../scripts/campus/roadCells'
import {LandingPages} from '../src/view/landingPages'
import {roadCourses} from '../src/view/grounds/roadCourses'
import {transferredFace} from '../src/view/sourceRanges'
import {pick} from '../src/view/pick'
import type {View} from '../src/view/scene'
import type {World} from '../src/kernel/world'
import {Sky} from '../src/view/sky'
import {StreetLights} from '../src/view/lighting/street'
import {Precipitation} from '../src/view/precipitation'

const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,s=surfaceFor(def)!
const pages=new SpatialPages(atlas,'.'),files=new Map<string,ArrayBuffer>()
const plan=roadCells(def,raw=>{
  const id='campus/courses.'+files.size+'.gz'
  files.set(id,new Uint8Array(raw).buffer)
  return id
})!
const load=async(path:string)=>files.get(path)!
const courses=roadCourses(atlas,s,plan,load)!
const material=new T.MeshBasicMaterial({side:T.DoubleSide})

test('Fitted page envelopes include real shore vertices without weakening native ownership',()=>{
  assert(plan.bounds?.length)
  const shore=[
    ['eae1f3c59df19bc3',-7.11],
    ['7997b193e9d3e16b',-7.331],
  ] as const
  for(const [key,low] of shore){
    const row=atlas.pages.find(p=>p[11]===key)!
    const native=new T.Box3(new T.Vector3(row[4],row[5],row[6]),new T.Vector3(row[7],row[8],row[9]))
    const box=courses.enclose(key,native.clone())
    assert.equal(native.min.y,-7)
    assert(Math.abs(box.min.y-low)<1e-7)
    assert(box.containsBox(native))
    const ref=pages.locate({page:key,chunk:0,sourceFace:0})
    const project=groundProjection(atlas,s,ref.bounds)
    let bottom=Infinity
    for(const [i,b] of pages.blocks(ref).entries()){
      if(!(b.ink instanceof Uint8Array))continue
      const {part,fragment}=b
      const {position:p}=project(i,fragment,part,b.position.slice(),b.ink.slice())
      for(let j=0;j<p.length;j+=9){
        if(p[j]===p[j+3]&&p[j+1]===p[j+4]&&p[j+2]===p[j+5])continue
        bottom=Math.min(bottom,part[2]+part[4]*Math.min(p[j+1],p[j+4],p[j+7]))
      }
    }
    assert(Math.abs(bottom-box.min.y)<1e-7,key+' must reach its registered lower limit')
  }
  const base=plan.bounds[0],id=base[0],row=atlas.pages[id]
  const below=base.slice();below[1]=row[4]*2000+1
  for(const bounds of [[[]],[[atlas.pages.length,...base.slice(1)]],[below],[base,base],
    [[...base.slice(0,-1),Infinity]],[[id+.25,...base.slice(1)]]])
    assert.throws(()=>roadCourses(atlas,s,{...plan,bounds},load),/Invalid fitted page extent/)
  const probe=new T.Box3(new T.Vector3(-4,-48,-8),new T.Vector3(5,89,9))
  const empty=roadCourses(atlas,s,{...plan,bounds:[]},load)!
  assert(empty.enclose(row[11],probe.clone()).equals(probe))
})

function key(page:string,k:number,first:number,face:number,p:number[],ink:ArrayLike<number>){
  return [page,k,first,face,...p,...Array.from(ink)].join('/')
}

test('The all-distance road bed is the exact fine geometry, counted and painted once even when split',async t=>{
  assert(courses,'Rebuild distant courses from the installed terrain')
  assert.equal(roadCourses({...atlas,geometry:{...atlas.geometry,sha256:'other'}},s,plan,load),undefined)
  const source=new Map<string,number>()
  const stale:string[]=[]
  let donors=0,blocks=0,near=0,far=0,triangles=0,parts=0,checked=false
  const v=new T.Vector3()
  for(const row of atlas.pages){
    const page=row[11],retire=row[0]&&courses.donor(page,await courses.load(page))
    if(!retire)continue
    donors++
    assert(row[0]>0)
    assert.equal(courses.reserve(page),0)
    const ref=pages.locate({page,chunk:0,sourceFace:0})
    const project=groundProjection(atlas,s,row)
    for(const b of pages.blocks(ref)){
      if(b.part[5]||!(b.ink instanceof Uint8Array))continue
      const {chunk,part,fragment}=b,[n,x,y,z,q]=part
      const {position,ink,parents}=project(chunk,fragment,part,b.position.slice(),b.ink.slice())
      const before=position.slice()
      // A single grade change can affect several pages. Check the rest of
      // the campus before failing, but never compare a partially retired block.
      blocks++
      try{
        retire(chunk,fragment,part,position,ink,parents)
      }catch(error){
        if(!(error instanceof Error)||!error.message.startsWith('Stale road '))throw error
        stale.push(`${page}/${chunk} (fragment ${fragment}) — ${error.message}`)
        continue
      }
      for(let a=0;a<position.length;a+=9){
        let changed=false
        for(let i=a;i<a+9;i++)if(position[i]!==before[i])changed=true
        if(!changed)continue
        const o=a/9,id=originalFace(o,n,parents)
        assert.equal(q,.0005)
        const input=before.slice(a,a+9)
        for(let j=0;j<9;j++)assert.equal(position[a+j],input[j%3])
        const paint=ink.slice(o*12,o*12+12)
        if(s.layers?.fit?.palette)vergeNormals(s,input,paint,x,y,z,q)
        const points=Array.from(input,(at,j)=>at+2000*[x,y,z][j%3])
        const tag=key(page,chunk,fragment,id,points,paint)
        source.set(tag,(source.get(tag)??0)+1)
        if(!checked){
          const wrong=before.slice()
          wrong[a]++
          assert.throws(()=>retire(chunk,fragment,part,wrong,ink,parents),/Stale road corner/)
          checked=true
        }
        if(row[0]===1)near++
        else far++
      }
    }
  }
  t.diagnostic(`Checked ${blocks} blocks across ${donors} road donors in ${atlas.pages.length} pages`)
  if(stale.length)assert.fail([
    `${stale.length} stale road blocks. Run scripts/inspection/sitefit/bake_courses.py --write in engine/ and recheck.`,
    ...stale
  ].join('\n'))
  assert(checked&&near>190000&&far>=100)
  for(const row of atlas.pages){
    const page=row[11],n=courses.reserve(page)
    if(!n)continue
    assert.equal(row[0],0)
    assert.equal(courses.donor(page),undefined)
    const piece=courses.attach(page,material,await courses.load(page))!
    const {mesh,count,box,bytes}=piece,geometry=mesh.geometry
    assert.equal(n,count)
    assert.equal(geometry.index!.count,3*count)
    const native=new T.Box3(new T.Vector3(row[4],row[5],row[6]),new T.Vector3(row[7],row[8],row[9]))
    // Native horizontal ownership stays strict. Vertical culling also
    // includes the actual shoreline/athletic field fitted to this page.
    assert(box.min.x>=native.min.x-1e-7&&box.min.z>=native.min.z-1e-7)
    assert(box.max.x<=native.max.x+1e-7&&box.max.z<=native.max.z+1e-7)
    assert(courses.enclose(page,native).expandByScalar(1e-7).containsBox(box))
    assert(bytes<=54*count)
    const pos=geometry.getAttribute('position'),paint=geometry.getAttribute('ink')
    for(let i=0;i<count;i++){
      const {page,chunk,fragment,sourceFace}=transferredFace(geometry,i)!
      const points:number[]=[]
      for(let j=3*i;j<3*i+3;j++){
        assert.equal(geometry.index!.getX(j),j)
        points.push(...v.fromBufferAttribute(pos,j).applyMatrix4(mesh.matrix).multiplyScalar(2000).toArray().map(Math.round))
      }
      const tag=key(page,chunk,fragment,sourceFace,points,paint.array.subarray(i*12,i*12+12))
      const left=source.get(tag)
      assert(left,tag)
      if(left===1)source.delete(tag)
      else source.set(tag,left-1)
    }
    geometry.dispose()
    triangles+=count
    parts++
  }
  assert.equal(triangles,near+far)
  t.diagnostic(`Matched ${triangles} fine road triangles to ${parts} distant pages`)
  assert.equal(source.size,0)
  assert(parts>0&&parts<=atlas.pages.filter(r=>r[0]===0).length)
})

test('After evicting fine neighbours, the road can still be picked on the original WSP face',async()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1.6,.0005,240)
  const w={def,state:{tick:0},defs:new Map()}
  const view={w,bindings:new Map(),player:{root:new T.Group()},scene,camera} as unknown as View
  // From the large worn course on the east side down to tiny L2 corners.
  const targets=new Set(['dccf771100d7ad9e/63/5','484dcf895e21d87b/14/0','7cfcd3a6517a0d38/1/0'])
  for(const row of atlas.pages){
    if(row[0])continue
    const piece=courses.attach(row[11],material,await courses.load(row[11]))
    if(!piece)continue
    const {mesh,count}=piece,g=mesh.geometry
    mesh.visible=true
    scene.add(mesh)
    scene.updateMatrixWorld(true)
    for(let i=0;i<count;i++){
      const tag=transferredFace(g,i)!,id=[tag.page,tag.chunk,tag.sourceFace].join('/')
      if(!targets.has(id))continue
      const tri=new T.Triangle().setFromAttributeAndIndices(g.getAttribute('position'),3*i,3*i+1,3*i+2)
      const target=tri.getMidpoint(new T.Vector3()).applyMatrix4(mesh.matrixWorld)
      camera.position.copy(target).add(new T.Vector3(.001,1.6,.02))
      camera.lookAt(target);camera.updateMatrixWorld()
      const hit=pick(view,.5,.5).hits[0]?.tile
      assert.deepEqual([hit?.page,hit?.chunk,hit?.sourceFace,hit?.fragment],
        [tag.page,tag.chunk,tag.sourceFace,tag.fragment])
      targets.delete(id)
    }
    scene.remove(mesh)
    g.dispose()
  }
  assert.deepEqual([...targets],[])
})


test('Far strips share a bounded cache, reject truncated data and retry cleanly',async()=>{
  const group=plan.packets.find(p=>p.rows.length>=3)!
  const keys=group.rows.map(r=>atlas.pages[r[0]][11])
  let requests=0
  const trial=roadCourses(atlas,s,plan,async path=>{
    requests++
    return requests===1?new ArrayBuffer(2):load(path)
  })!
  assert.equal(requests,0)
  await assert.rejects(trial.load(keys[0])!,/Mismatched/)
  for(const page of keys)assert((await trial.load(page))?.length)
  assert.equal(requests,2)
  for(const row of atlas.pages)if(!row[0])await trial.load(row[11])
  assert(trial.cacheBytes<=1048576)
  assert(!trial.retained(atlas.pages.findIndex(p=>p[11]==='dfff048d3d0f1d71')))
})

test('Travel waits for the original and transferred surfaces and shares the packet across the landing',async()=>{
  const region=plan.packets.find(p=>p.rows.length>=3)!
  const hosts=region.rows.map(([key])=>atlas.pages[key][11])
  const donors=[...new Set(region.rows.flatMap(r=>r.slice(3)))].map(i=>atlas.pages[i][11])
  const keys=[...hosts,...donors]
  for(const page of keys)assert(courses.paths(page).includes(region.path))
  const packets=keys.flatMap(page=>courses.paths(page))
  const paths=[...keys,...packets]
  const request=async(key:string)=>files.get(key)??new ArrayBuffer(12)
  const broken=new LandingPages(paths,async key=>{
    if(key===region.path)throw Error('Missing course packet')
    return request(key)
  })
  await broken.settled
  assert.equal(broken.state,'failed')
  assert.equal(broken.take(keys[0]),undefined)
  const reads:string[]=[]
  const ready=new LandingPages(paths,key=>{reads.push(key);return request(key)})
  assert.equal(ready.shared(region.path),undefined)
  await ready.settled
  assert.equal(ready.state,'ready')
  assert.equal(reads.length,new Set(paths).size)
  const trial=roadCourses(atlas,s,plan,async key=>{
    const raw=ready.shared(key)
    assert(raw,'no additional download after landing')
    return raw
  })!
  await Promise.all(keys.map(page=>trial.load(page)))
  assert.equal(ready.shared(region.path),files.get(region.path))
  ready.release()
  assert.equal(ready.shared(region.path),undefined)
})

test('A shared course 404 cannot strand Yuquan North hosts after a successful retry',async t=>{
  // Exercise the real WSP queue, transfer packets and HTTP reload. A missing
  // packet first enters through (0,-5) just ahead of its (0,-6) neighbour.
  const packet=plan.packets.find(r=>r.rows.some(([i])=>atlas.pages[i][11]==='787554388844a398'))!
  const hosts=['cf5a2af8654481d1','787554388844a398']
  assert(hosts.every(h=>courses.paths(h).includes(packet.path)))
  const compressed=new Map([...files].map(([k,v])=>[k,gzipSync(new Uint8Array(v),{level:1})]))
  const manifest={schema:1,player:'player',maps:{campus:{courses:plan}},files:Object.fromEntries([
    ...atlas.pages.map(p=>['campus/pages/'+p[11]+'.gz',{bytes:p[10],sha256:p[11]}]),
    ...atlas.textures.map(f=>[f.path.replace('.gz','.'+f.sha256.slice(0,12)+'.gz'),f]),
    ...Array.from(compressed,([k,v])=>[k,{bytes:v.length,sha256:createHash('sha256').update(v).digest('hex')}])
  ])}
  const storage=new Map<string,Buffer>()
  function native(path:string){
    const ref=pages.locate({page:path.slice('campus/pages/'.length,-3),chunk:0,sourceFace:0})
    return Buffer.concat(pages.ranges(ref).map(r=>{
      if(!storage.has(r.file))storage.set(r.file,readFileSync('public/'+r.file))
      return storage.get(r.file)!.subarray(r.offset,r.offset+r.bytes)
    }))
  }
  let now=0,until=0
  const probes:number[]=[]
  const env={window:{},location:{search:'?gateFit=0&sitePlanting=0&fixtureShadows=0',hash:''},
    __GLB__:false,__SPATIAL__:true,scheduler:{yield:()=>new Promise<void>(resolve=>setImmediate(resolve))},
    document:{getElementById:(id:string)=>id==='wushan-build'?{textContent:JSON.stringify(manifest)}:undefined,
      createElement:streamCanvas},createImageBitmap:async()=>({}),
    fetch:async(url:string)=>{
      const path=url.slice(2)
      if(path===packet.path){
        probes.push(now)
        if(now<until)return new Response(null,{status:404})
      }
      const raw=compressed.get(path)??(path.startsWith('campus/pages/')?native(path):
        readFileSync('public/'+path.replace(/\.[a-f0-9]{12}\.gz$/,'.gz')))
      return new Response(new Uint8Array(raw))
    }}
  for(const [name,value]of Object.entries(env)){
    const old=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else Reflect.deleteProperty(globalThis,name)})
  }
  t.mock.method(performance,'now',()=>now)
  const {Landscape}=await import('../src/view/campus')
  for(const persistent of [false,true]){
    probes.length=now=0
    until=persistent?Infinity:740
    const scene=new T.Scene(),sky=new Sky(scene,true),weather=new Precipitation(scene,{zones:[]} as unknown as World,true)
    const land=new Landscape(atlas,s,scene,[],sky,true,true,weather,new T.Texture(),new StreetLights(scene,true,true),[])
    const eye=new T.PerspectiveCamera(50,1,.1,146)
    async function walk(x:number,z:number){
      eye.position.set(x,-1,z);eye.lookAt(x+20,-3,z);eye.updateMatrixWorld()
      for(let i=0;i<8;i++)land.update(eye,[0,0,0],0,false)
      await land.settle()
    }
    await walk(-215.8,-720.9)
    const prior=scene.getObjectByName('campus.0.-2.-6.6009')
    assert(prior)
    assert.equal(probes.length,0)
    await walk(-156,-719)
    assert.deepEqual(probes,[0,0])
    const fault=()=>land.metrics.stream.failures.find(r=>r.url===packet.path)
    assert.equal(fault()?.blocked,false)
    now=350
    await walk(-137,-716)
    const strips=()=>hosts.map(key=>scene.getObjectsByProperty('name','五山 · 路面拼接 · '+key).length)
    assert.deepEqual(strips(),[0,0])
    assert.equal(scene.getObjectByName(prior.name),prior)
    assert.deepEqual(probes,[0,0])
    now=1100
    await walk(-137,-716)
    if(!persistent){
      assert.deepEqual(probes,[0,0,1100])
      assert.deepEqual(strips(),[1,1])
      assert.equal(fault(),undefined)
      assert(land.metrics.stream.courseCache<=1048576)
      await walk(11,-687)
      assert.deepEqual(probes,[0,0,1100])
      assert.deepEqual(strips(),[1,1])
      continue
    }
    now=60000
    await walk(11,-687)
    assert.deepEqual(probes,[0,0,1100,1100])
    assert.deepEqual(strips(),[0,0])
    assert.equal(fault()?.attempts,2)
    assert.equal(fault()?.blocked,true)
    const resident=land.metrics.loaded
    const failed=land.preloadLanding([11,-4,-687])!
    await failed.settled
    assert.equal(failed.state,'failed')
    assert.equal(land.metrics.loaded,resident)
    assert.deepEqual(strips(),[0,0])
    until=0
    const ready=land.preloadLanding([11,-4,-687])!
    await ready.settled
    assert.equal(ready.state,'ready')
    assert.equal(land.metrics.loaded,resident)
    await land.prepareArrival([11,-4,-687],new AbortController().signal)
    await walk(11,-687)
    assert.deepEqual(strips(),[1,1])
    assert.equal(fault(),undefined)
    assert.deepEqual(probes,[0,0,1100,1100,60000,60000,60000])
  }
})
