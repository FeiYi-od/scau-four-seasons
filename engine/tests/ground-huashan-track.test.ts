// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {GrassGrid,rootInset} from '../src/view/botany/grass'
import {pathRoots} from '../src/view/botany/pathRoots'
import bend from '../src/view/botany/trackRoots.json'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {groundProjection} from '../src/adapters/mapGroundProjection'
import {sportsWsp} from '../src/view/huashanSportsView'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const def=compile(loadSources('campus'),'campus'),live=surfaceFor(def)!
// The signed fan coordinates and track stencils precede the west grade.
const s=live.west?.survey??live
const layer=s.layers!,{fit,roadbed,regionSites,relief}=layer
const installed=!!relief?.spec.graded?.some(p=>p.part==='hsporch-verge-0')
const west=installed&&!!relief?.fan('63a978b7546dacd5',1)

test('Huashan track / gate the bend on both live sites and leave its bank and adjacent bays open',()=>{
  const current=pathRoots(layer)!,older=pathRoots({fit,roadbed,regionSites})!
  assert.equal(bend.inset,rootInset)
  const points=[[-1352,-225.5],[-1351,-225.5],[-1350.6,-225.5],[-1375,-209],[-1388,-206]]
  for(const [x,z] of points){
    assert.equal(current(x,z),installed,'track '+[x,z])
    assert(!older(x,z),'no repaired slope')
  }
  for(const key of ['hsporch','hstrack']){
    const changed=regionSites.map(r=>r.asset===key?{...r,sha256:'replaced'}:r)
    const absent=regionSites.filter(r=>r.asset!==key)
    for(const sites of [changed,absent]){
      const contains=pathRoots({fit,roadbed,regionSites:sites,relief})!
      for(const [x,z] of points)assert(!contains(x,z),key+' stale or absent')
    }
  }
  for(const [x,z] of [[-1395,-209],[-1403,-212],[-1410,-216]]){
    assert.equal(current(x,z),west,'pool bend '+[x,z])
    assert(!older(x,z),'no repaired pool verge')
  }
  for(const [x,z] of [[-1349,-225.5],[-1375,-207],[-1388,-204],[-1359,-206],
    [-1392,-202],[-1417,-216],[-1385,-224],[-1392,-238]])
    assert(!current(x,z),'overextended stencil '+[x,z])
})

test('Huashan track / the real slope emits roots beside the bend but none across the red or green strips',()=>{
  if(!installed)return
  const fan=relief!.spec.fans!.find(r=>r[0]==='63a978b7546dacd5'&&r[1]===5)!
  const vertices=fan[7].filter(([i])=>i>=18&&i<=630&&i!==35).flatMap(t=>t[2])
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(Int16Array.from(vertices),3))
  const ink=new Uint8Array(4*vertices.length/3)
  for(let i=3;i<ink.length;i+=4)ink[i]=4
  geo.setAttribute('ink',new T.BufferAttribute(ink,4,true))
  const mesh=new T.Mesh(geo)
  mesh.position.set(-1368,-4,-216)
  mesh.scale.setScalar(.001)
  const roots=pathRoots(layer)!,eye=new T.Vector3(-1351,-6,-225.5)
  const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().makeScale(.0001,.0001,.0001))
  const out=new T.InstancedBufferAttribute(new Float32Array(64*64*4),4)
  function plant(layers:typeof layer){
    const grass=new GrassGrid(Object.create(s,{layers:{value:layers}}),64,.31)
    grass.reset(eye)
    grass.sample(mesh)
    grass.finish()
    const n=grass.collect(out,frustum,eye)
    return Array.from({length:n},(_,i)=>[out.getX(i),out.getY(i),out.getZ(i)])
  }
  const removed=regionSites.filter(r=>r.asset!==bend.asset)
  const before=plant(Object.create(layer,{regionSites:{value:removed}}))
  const kept=plant(layer)
  assert(before.length>kept.length+50,'the original roots must reach the track')
  assert(kept.length>50,'the roadside grass must survive')
  assert.deepEqual(kept,before.filter(([x,,z])=>!roots(x,z)))
  geo.dispose()
})

function elevations(v:number[],x:number,z:number,ox:number,oy:number,oz:number){
  const heights:number[]=[]
  for(let j=0;j<v.length;j+=9){
    const a=v[j+3]-v[j],b=v[j+5]-v[j+2],c=v[j+6]-v[j],d=v[j+8]-v[j+2]
    const u=Math.round((x-ox)*1000)-v[j],w=Math.round((z-oz)*1000)-v[j+2],det=a*d-b*c
    const f=(d*u-c*w)/det,g=(a*w-b*u)/det
    if(f<0||g<0||f+g>1)continue
    heights.push(oy+((1-f-g)*v[j+1]+f*v[j+4]+g*v[j+7])*.001)
  }
  return heights
}

test('Huashan west track / the footpath bank follows its original bed without seeding the rubber',()=>{
  const bank=relief?.fan('2950f329a51f6197',11)
  const current=pathRoots(layer)!,older=pathRoots({fit,roadbed,regionSites})!
  assert(!older(-1431,-244))
  assert(!current(-1434,-244))
  assert.equal(current(-1431,-244),!!bank)
  if(!bank)return
  assert.deepEqual(bank.slice(2,6),[4251,362,362,356])
  assert.deepEqual(bank[7].map(([i])=>i),[10,11,12,13,16,17,18,19,20,21,22,23,53])
  const raw=bank[7].find(([i])=>i===18)![1]
  const [old]=elevations(raw,-1434,-241.5,-1423,-6,-248)
  assert(s.height(-1434,-241.5)-old>.469)
  for(const [x,z] of [[-1434,-241.5],[-1435.5,-244.5],[-1434,-244],[-1435,-243],[-1434,-248],[-1433,-246]]){
    const heights=bank[7].flatMap(([,,v])=>elevations(v,x,z,-1423,-6,-248))
    assert(heights.length>0&&heights.every(y=>Math.abs(y-s.height(x,z))<=.01),'missed bank '+[x,z])
  }
  const removed=regionSites.filter(r=>r.asset!==bend.asset)
  assert(!pathRoots({fit,roadbed,regionSites:removed,relief})!(-1431,-244))
})

test('Huashan west track / one seam joins the track cut to its separately lowered pool neighbours',()=>{
  const bank=relief?.fan('2950f329a51f6197',11)
  if(!bank)return
  const turn=relief!.fan('2950f329a51f6197',12)!
  assert.deepEqual(turn.slice(2,6),[4613,554,554,954])
  const patch=turn[7].slice(84)
  assert.deepEqual(patch.map(([i])=>i),[342,343,346,347,348,349,350,351])
  const [old]=elevations(patch[1][1],-1435,-237,-1428,1,-216)
  assert(s.height(-1435,-237)-old>.42)
  for(const [x,z] of [[-1435,-237],[-1436,-237],[-1434,-236],[-1432,-236.5],[-1431.5,-235],[-1434,-239.8]]){
    const hits=patch.flatMap(([,,v])=>elevations(v,x,z,-1428,1,-216))
    assert(hits.length>0&&hits.every(y=>Math.abs(y-s.height(x,z))<=.025),'missed turn '+[x,z])
    if(z===-239.8){
      const northern=bank[7].flatMap(([,,v])=>elevations(v,x,z,-1423,-6,-248))
      assert(northern.length&&northern.every(y=>Math.abs(y-hits[0])<1e-7),'open seam')
    }
  }
  const roots=pathRoots(layer)!
  assert(roots(-1430,-237)&&!roots(-1435,-237))
})

test('Huashan pool / both sides of the old fragment boundary meet the same dry walking bed',()=>{
  if(!west)return
  const blocks=[
    ['63a978b7546dacd5',5,-1368,-4,-216],
    ['63a978b7546dacd5',1,-1400,-7,-216],
    ['2950f329a51f6197',12,-1428,1,-216],
  ] as const
  const probes=[[-1392,-202],[-1396,-202],[-1403,-202],[-1405,-202],[-1425,-203],
    ...Array.from({length:10},(_,i)=>[-1391.5,-205.5+.5*i])]
  assert.equal(s.height(-1392,-202),-639*.01)
  for(const [x,z] of probes){
    const heights:number[]=[]
    for(const [page,chunk,ox,oy,oz] of blocks){
      const fan=relief!.fan(page,chunk)!
      for(const [,,v] of fan[7])heights.push(...elevations(v,x,z,ox,oy,oz))
    }
    assert(heights.length>0,'lost pool-side lawn '+[x,z])
    assert(heights.every(y=>Math.abs(y-s.height(x,z))<=.025),'missed bed '+[x,z])
    if(x===-1392){
      assert(heights.length>=2)
      assert(Math.max(...heights)-Math.min(...heights)<1e-7)
    }
  }
})

// X,Z followed by independently checked survey/finished elevations in metres.
// Include both sides of each WSP seam and every original pool transect point.
const grades=[
  [-1351,-225.5,-6.38,-3.9925],
  [-1434,-241.5,-6.38,-3.98],[-1435.5,-244.5,-6.575,-4.175],[-1434,-244,-6.38,-3.98],
  [-1435,-243,-6.51,-4.11],[-1434,-248,-6.38,-3.98],[-1433,-246,-6.38,-3.98],
  [-1435,-237,-6.58,-4.18],[-1436,-237,-6.64,-4.24],[-1434,-236,-6.52,-4.12],
  [-1432,-236.5,-6.38,-3.98],[-1431.5,-235,-6.38,-3.98],[-1434,-239.8,-6.394,-3.994],
  [-1392,-202,-6.39,-4],[-1396,-202,-6.52,-4.12],[-1403,-202,-6.64,-4.24],
  [-1405,-202,-6.64,-4.24],[-1425,-203,-6.58,-4.19],
  [-1391.5,-205.5,-6.38,-3.98],[-1391.5,-205,-6.38,-3.98],[-1391.5,-204.5,-6.38,-3.98],
  [-1391.5,-204,-6.38,-3.98],[-1391.5,-203.5,-6.3825,-3.985],[-1391.5,-203,-6.385,-3.99],
  [-1391.5,-202.5,-6.3875,-3.995],[-1391.5,-202,-6.39,-4],[-1391.5,-201.5,-6.4525,-4.06],
  [-1391.5,-201,-6.515,-4.12]
]

test('Huashan sports grade / decode the four mounted WSP blocks and preserve the outer bank',()=>{
  const grade=live.west
  assert(grade&&grade.survey===s)
  const atlas=def.atlas!,pages=new SpatialPages(atlas,'.'),meshes:T.Mesh[]=[]
  const shots=grades.map(():number[]=>[])
  try{
    for(const [page,chunks]of [['63a978b7546dacd5',[1,5]],['2950f329a51f6197',[11,12]]] as [string,number[]][]){
      const ref=pages.locate({page,chunk:chunks[0],sourceFace:0})
      const apply=groundProjection(atlas,s,ref.bounds)
      // The drape budget is page-local. Decode in order, before selecting
      // the bank blocks. Apply the same survey -> sports pass as Campus.
      for(const {chunk,part,fragment,position,ink}of pages.blocks(ref)){
        const [,x,y,z,q,material]=part
        if(material||!(ink instanceof Uint8Array))continue
        const fit=apply(chunk,fragment,part,position.slice(),ink.slice())
        if(!chunks.includes(chunk))continue
        assert.equal(q,.001)
        assert.equal(ref.level,0)
        const p=fit.position,c=fit.ink
        grade.drape(p,c,x,y,z,q,ref.level)
        sportsWsp(grade,p,c,x,y,z,q,material,ref.level)
        const geo=new T.BufferGeometry()
        geo.setAttribute('position',new T.BufferAttribute(p,3))
        geo.setAttribute('ink',new T.BufferAttribute(c,4,true))
        const mesh=new T.Mesh(geo)
        mesh.position.set(x,y,z)
        mesh.scale.setScalar(q)
        meshes.push(mesh)
        const turf:number[]=[]
        for(let i=0,j=3;i<p.length;i+=9,j+=12){
          if(c[j]!==4||(p[i+3]-p[i])*(p[i+8]-p[i+2])===(p[i+5]-p[i+2])*(p[i+6]-p[i]))continue
          turf.push(...p.subarray(i,i+9))
        }
        grades.forEach(([u,v],i)=>shots[i].push(...elevations(turf,u,v,x,y,z)))
        if(page==='63a978b7546dacd5'&&chunk===5){
          // Course shoulder, former obstruction and the outer fan where
          // the analytic weight vanishes before the grid triangle ends.
          for(const [u,v,old,bed,top]of [
            [-1349,-225.5,-6.38,-3.985,-3.998],
            [-1351.56,-220.56,-6.38,-3.98,-3.990],
            [-1353.25,-215.5,-3.82625,-3.5675,-3.574]
          ]){
            const hits=elevations(turf,u,v,x,y,z)
            assert(Math.abs(s.height(u,v)-old)<1e-9&&Math.abs(live.height(u,v)-bed)<1e-9)
            assert(hits.length&&hits.every(h=>Math.abs(h-top)<=.000501),'shoulder '+[u,v])
          }
        }
      }
    }
    assert.equal(meshes.length,4)
    grades.forEach(([x,z,old,y],i)=>{
      const hits=shots[i],key=[x,z].join(',')
      assert(Math.abs(s.height(x,z)-old)<1e-9,'survey '+key)
      assert(Math.abs(live.height(x,z)-y)<1e-9,'sports ground '+key)
      assert(!live.isWet(x,z)&&hits.length,'dry turf '+key)
      // Preserve the 12 mm recess to within half a native lattice interval.
      assert(hits.every(h=>Math.abs(h-(y-.012))<=.000501),'cover '+key)
      if(x===-1392||z===-239.8){
        assert(hits.length>=2)
        assert(Math.max(...hits)-Math.min(...hits)<1e-7,'open live seam '+key)
      }
    })
    const eye=new T.Vector3(-1351,live.height(-1351,-225.5),-225.5)
    const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().makeScale(.0001,.0001,.0001))
    const out=new T.InstancedBufferAttribute(new Float32Array(64*64*4),4)
    function roots(data:typeof live){
      const grass=new GrassGrid(data,64,.31)
      grass.reset(eye)
      for(const mesh of meshes)grass.sample(mesh)
      grass.finish()
      const n=grass.collect(out,frustum,eye)
      return Array.from({length:n},(_,i)=>[out.getX(i),out.getY(i),out.getZ(i)])
    }
    // Keep the final heightfield and stencils in both passes. The only
    // difference here is the oval exclusion around its southern end cap.
    // Phase-two decks are stored in west.edges. Hiding west must not
    // decode those synthetic rows as unrelated survey triangles.
    const pagesBefore=new Map([...live.pages].map(([key,rows])=>
      [key,rows.filter(row=>!row.kind.startsWith('hs2-'))] as const))
    const original=Object.create(live,{pages:{value:pagesBefore}})
    const bank=roots(Object.create(original,{west:{value:undefined}}))
    const kept=roots(original)
    // Levelling the former cut admits 257 more roots off the track.
    // The same 462 centres stay inside the running-surface exclusion.
    assert.equal(bank.length,1441)
    assert.equal(kept.length,979)
    assert.deepEqual(kept,bank.filter(([x,,z])=>Math.hypot(x+1384+39.8*.09386164,z+289.8-39.8*.99558525)>=45.04))
    const blocked=pathRoots(live.layers!)!
    assert(kept.every(([x,,z])=>!blocked(x,z)))
    // With the new walk installed, keep its actual contact geometry in
    // both passes. Only the oval stencil should differ between them.
    const all=roots(Object.create(live,{west:{value:undefined},triangles:{value:live.triangles.bind(live)}}))
    const installed=roots(live)
    assert.deepEqual(installed,all.filter(([x,,z])=>Math.hypot(x+1384+39.8*.09386164,z+289.8-39.8*.99558525)>=45.04))
    // Isolate the tiled shoulder. On these four blocks the drive must
    // not remove a single additional root from the planted bank.
    const walkPages=new Map([...live.pages].map(([key,rows])=>[key,rows.filter(row=>
      !row.kind.startsWith('hs2-')||row.kind.startsWith('hs2-pool-1-deck'))] as const))
    assert.deepEqual(roots(Object.create(live,{pages:{value:walkPages}})),installed)
    // The F0916–20 return moves eight tufts under the walk at the gate
    // and frees one at the opposite end. X, Z and the ground-to-walk
    // clearance before the bend adjustment (08eb086), all in mm.
    const shifted=[
      [-1348249,-220443,254],[-1348543,-219633,256],[-1348851,-219094,258],
      [-1348921,-218759,257],[-1349205,-217963,260],[-1349239,-217693,252],
      [-1349543,-217269,259],[-1349832,-216574,254],[-1343886,-227897,245]
    ]
    const present=new Set(installed.map(p=>p.join(',')))
    for(const [u,v,prior] of shifted){
      const root=kept.find(([x,,z])=>Math.round(x*1000)===u&&Math.round(z*1000)===v)
      assert(root,'missing bank candidate at '+[u,v])
      const [x,,z]=root
      const walk=live.levels(x,z).find(r=>r.id.startsWith('surface.hs2-pool-1-deck'))
      assert(walk,'missing walk at '+[u,v])
      const clearance=walk.y-live.height(x,z)
      assert(clearance>.23&&clearance<.26)
      assert.equal(clearance<.25,prior>250,'walk clearance at '+[u,v])
      assert.equal(present.has(root.join(',')),clearance>=.25,'tuft at '+[u,v])
    }
    // Keep both flanks and the middle of the bank pinned independently.
    const bands=[0,0,0,0,0]
    for(const [,,z] of installed)bands[z< -229?0:z< -227?1:z< -221?2:z< -216?3:4]++
    assert.deepEqual(bands,[127,98,297,321,19])
    assert.equal(installed.length,869-8+1)
    const free=new Set(kept.map(p=>p.join(',')))
    assert(installed.every(p=>free.has(p.join(','))))
  }finally{for(const mesh of meshes)mesh.geometry.dispose()}
})

test('Huashan sports grade / the capsule settles on the installed dry bed at all 28 probes',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    for(const [x,z,,y]of grades){
      const key=[x,z].join(',')
      const initial=w.run({type:'visit',p:[x,y+.22,z],yaw:0})
      assert(!initial.some(e=>e.type==='command.rejected'||e.type==='actor.recovered'),key)
      assert(w.actor.p[1]>y+.21&&w.actor.p[1]<y+.221,'start above '+key)
      for(let frame=0;frame<40;frame++){
        for(const e of w.step())assert(!['actor.travelled','actor.recovered','command.rejected'].includes(e.type),key)
        if(frame<12)assert(!w.actor.grounded&&w.actor.p[1]>y+.11,'free fall '+key)
        if(frame<20)continue
        const {grounded,p}=w.actor
        assert(grounded&&Math.hypot(p[0]-x,p[2]-z)<.001,'stable '+key)
        assert(p[1]-y>.009&&p[1]-y<.018,'foot clearance '+key)
      }
    }
  }finally{w.dispose()}
})
