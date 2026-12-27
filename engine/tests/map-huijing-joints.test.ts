// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera,Raycaster,Vector2,Vector3} from 'three'
import {readFileSync} from 'node:fs'
import {compile,hash} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {gateJointParcels,roadSurfaces} from '../src/view/roads'

const world=compile(loadSources('campus'),'campus'),atlas=world.atlas!,pages=new SpatialPages(atlas,'.')
const overlay=roadSurfaces(atlas),query=geometryReader(world)
const groups=gateJointParcels.flatMap(r=>r.chunks)
const bed='e512b5dab0f3f215',slabs='27fe6202f080cf85'
const file='src/view/grounds/huijingJoints.json'
const signature=hash(readFileSync(file))
const isLip=(page:string,chunk:number,id:number)=>page===bed&&chunk===14&&[6,7,47,48,53,54].includes(id)

test('Taishan 5 / continuous porch edge, with the existing 121 parents and 56 old slots intact',()=>{
  const old=JSON.parse(readFileSync(file,'utf8'))
  const grass=old[0].chunks[0].panels.splice(-2).reverse()
  const east=old[0].chunks[0].panels.splice(-3)
  const row=old[0].chunks[0].panels.pop()
  // Validate today's binder separately from the old 121 signed parents.
  // Remounting an unrelated parcel changes the sitefit digest, never the lip.
  for(const parcel of old){
    const layer='campus/sitefit.bin.gz'
    assert.equal(parcel.layers[layer],atlas.layers!.find(f=>f.path===layer)!.sha256)
    parcel.layers[layer]='f6a67b4a91fccc5acc2ced915ce5b1cd79476bbebdeea723078ceb825d15da5b'
  }
  assert.equal(hash(JSON.stringify(old)+'\n'),'0bef1972bd2546562716f7f8f4bff3875ad6e8df738b657bf5811e9dcd5c2b3f')
  const panels=groups.find(c=>c.page===bed&&c.chunk===14)!.panels!
  const point=(face:number,index:number)=>panels.find(r=>r[0]===face)!.slice(1+3*index,4+3*index)
  const a=point(47,0),b=point(47,1),c=point(47,2),p=point(315,0),k=point(1156,1),t=point(1156,0)
  const west=[-3033,-4780,-1233]
  assert.equal(row[0],47)
  assert.deepEqual(row.slice(14),[a,west,c, west,p,c, p,b,c, p,k,b, b,t,k].flat())
  assert.equal((west[0]-a[0])*(b[2]-a[2]),(west[2]-a[2])*(b[0]-a[0]))
  assert.deepEqual([b[0],b[1]-18,b[2]],t)
  let upper=b,lower=t
  for(const [i,id,drop] of [[0,48,28],[1,53,26],[2,54,23]]){
    const corner=point(id,1),far=[corner[0],corner[1]-drop,corner[2]]
    assert.equal(east[i][0],id)
    assert.deepEqual(east[i].slice(14),[upper,corner,point(id,2),upper,far,lower,corner,far,upper].flat())
    upper=corner
    lower=far
  }
  for(const [i,id,drop] of [[0,7,20],[1,6,16]]){
    const far=point(id,0),corner=[far[0],far[1]+drop,far[2]]
    assert.equal(grass[i][0],id)
    assert.deepEqual(grass[i].slice(14),[far,lower,point(id,2),upper,far,lower,corner,far,upper].flat())
    upper=corner
    lower=far
  }
  for(const panel of [row,...east,...grass]){
    const sourceFace=panel[0],count=(panel.length-14)/9
    for(let child=0;child<count;child++){
      const hit=query({schema:1,face:{page:bed,chunk:14,sourceFace,child}})
      assert(hit.available&&hit.selected?.structural)
      assert.equal(hit.selected.placement?.sha256,signature)
      assert(hit.selected.hosts.includes('campus.plot.205502450'))
      const triangle=[0,1,2].map(v=>[927,2,631].map((o,j)=>o+panel[14+9*child+3*v+j]*.002))
      assert.deepEqual(hit.selected.structural.triangle,triangle)
    }
    assert.throws(()=>query({schema:1,face:{page:bed,chunk:14,sourceFace,child:count}}),/geometry-child-out-of-range/)
  }
})

test('Taishan 5 / only the signed gate installation may repair these original surfaces',()=>{
  const detached=roadSurfaces({...atlas,layers:atlas.layers!.filter(r=>r.path!=='campus/taishan.bin.gz')})
  assert.equal(groups.length,12)
  assert.equal(overlay.reserve(bed)-detached.reserve(bed),56+14)
  for(const {page,chunk,panels} of groups){
    const block=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
    const {part,position,ink}=block
    assert(ink instanceof Uint8Array)
    assert.equal(detached.fit(page,chunk,part,position,ink),undefined)
    // Simulate an upstream repaint of just the last colour corner.
    assert(overlay.fit(page,chunk,part,position.slice(),ink.slice()))
    const paint=ink.slice()
    paint[12*panels!.at(-1)![0]+11]^=1
    assert.throws(()=>overlay.fit(page,chunk,part,position.slice(),paint),/Stale road surface/)
  }
})

test('Taishan 5 / every grass edge has a reversed twin, with no XZ expansion or duplicate slivers',()=>{
  const edges=new Map<string,number>()
  let parents=0,extra=0,spares=0
  const area=(p:number[])=>(p[5]-p[2])*(p[6]-p[0])-(p[3]-p[0])*(p[8]-p[2])
  for(const {page,chunk,panels,frame:[,x,y,z,q]} of groups){
    const source=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
    const {part,position,ink}=source
    assert(ink instanceof Uint8Array)
    // Include unsplit neighbours on the finer side of the lawn.
    if(page===bed&&chunk===14){
      const added=overlay.fit(page,chunk,part,position.slice(),ink.slice())!
      const p=added.position
      assert.equal(added.extra,56+14)
      for(let k=0;k<p.length;k+=9){
        if(added.ink[k/9*12+3]!==4||area(Array.from(p.subarray(k,k+9)))<=0)continue
        for(let u=0;u<3;u++){
          const i=k+3*u,j=k+3*((u+1)%3)
          const endpoint=(a:number)=>Array.from(p.subarray(a,a+3)).join(',')
          const key=endpoint(i)+'/'+endpoint(j)
          edges.set(key,(edges.get(key)??0)+1)
        }
      }
    }
    for(const row of panels!){
      // Only the new porch has a vertical return. Its complete signed
      // tessellation and child addresses are asserted separately above.
      if(isLip(page,chunk,row[0]))continue
      parents++
      const sourceFace=row[0]
      let areaSum=0,children=0
      for(let i=14;i<row.length;i+=9){
        const p=row.slice(i,i+9),a=area(p)
        if(!a){
          assert.equal(i+9,row.length)
          assert.deepEqual(p,[...p.slice(0,3),...p.slice(0,3),...p.slice(0,3)])
          spares++
          continue
        }
        assert(a>0)
        areaSum+=a
        if(i!==14)extra++
        const face={page,chunk,sourceFace,child:children++}
        const hit=query({schema:1,face})
        assert(hit.available&&hit.selected?.structural)
        assert(hit.selected.hosts.includes('campus.plot.205502450'))
        assert.equal(hit.selected.placement?.sha256,signature)
        const triangle=[0,1,2].map(v=>[x,y,z].map((o,k)=>o+p[3*v+k]*q))
        assert.deepEqual(hit.selected.structural.triangle,triangle)
      }
      assert.equal(areaSum,area(row.slice(1,10)))
      assert.throws(()=>query({schema:1,face:{page,chunk,sourceFace,child:children}}),/geometry-child-out-of-range/)
    }
  }
  assert.deepEqual([parents,extra,spares],[121,32,26])
  let twin=0
  // The return into the building at z=628.5 is not a grass/grass edge.
  for(const [edge,count] of edges){
    const [a,b]=edge.split('/'),[i,,k]=a.split(',').map(Number),[j,,l]=b.split(',').map(Number)
    const east=i===j&&i===-3000&&Math.min(k,l)>=-1232
    const west=i===j&&i===-6000&&Math.min(k,l)>=-1172
    if(!((east||west)&&Math.max(k,l)<=1000||k===l&&k===1000&&Math.min(i,j)>=-6000&&Math.max(i,j)<=-3000))continue
    assert.equal(count,1)
    assert.equal(edges.get(b+'/'+a),1,'missing reverse edge '+edge)
    twin++
  }
  assert(twin>=70,'incomplete joint coverage '+twin)
})

test('Taishan 5 / stone, asphalt and the original tree bed share the same world-space endpoint across levels',()=>{
  const shared=new Map<string,number>()
  for(const {page,chunk,panels,frame:[,x,y,z,q]} of groups){
    for(const row of panels!)for(let j=14;j<row.length;j+=3){
      if(isLip(page,chunk,row[0]))break
      if(row[13]===4)break // subdivided lawn is checked edge by edge above
      if(j===row.length-9&&row.slice(j,j+3).every((v,k)=>v===row[j+k+3]&&v===row[j+k+6]))break
      const a=x+row[j]*q,b=y+row[j+1]*q,c=z+row[j+2]*q
      const id=[Math.round(a*2000),Math.round(c*2000)].join(',')
      const level=Math.round(2000*b)
      const corner=[1,4,7].find(i=>row[i]===row[j]&&row[i+2]===row[j+2])
      if(corner===undefined){
        // Split the long asphalt edge at the original kerb endpoint.
        assert.deepEqual([page,chunk,row[0],id,level],['ebaa24b3cd0f89a1',4,160,'1890800,1282200',-19764])
      }else{
        assert(Math.abs(row[j+1]-row[corner+1])*q<=(id==='1908000,1282200'?.007:id==='1919400,1198200'?.0065:.006)+1e-12,id)
      }
      if(shared.has(id))assert.equal(shared.get(id),level,id)
      shared.set(id,level)
    }
  }
  assert.equal(shared.get('1907400,1210000'),-21648)
  assert.equal(shared.get('1907600,1221000'),-21628)
  assert.equal(shared.get('1909600,1232000'),-21616)
  assert.equal(shared.get('1912000,1235400'),-21596)
  assert.equal(shared.get('1915000,1239000'),-21548)
  assert.equal(shared.get('1916600,1236600'),-21592)
  assert.equal(shared.get('1917200,1235800'),-21612)
  assert.equal(shared.get('1919600,1219000'),-21692)
  // Use the L0 asphalt height at the shared road/brick junction, measured
  // on the original edge (0.002 m below the old, separately rounded brick).
  assert.equal(shared.get('1919400,1208600'),-21724)
  assert.equal(shared.get('1919600,1229400'),-21656)
  assert.equal(shared.get('1839000,1271000'),-16800)
  assert.equal(shared.get('1850600,1270600'),-17624)
  assert.equal(shared.get('1885000,1282200'),-19574)
  assert.equal(shared.get('1890800,1282200'),-19764)
  assert.equal(shared.get('1896600,1282200'),-19912)
  assert.equal(shared.get('1908000,1282200'),-20048)
  assert.equal(shared.get('1920000,1219000'),-21688)
  assert.equal(shared.get('1920400,1208600'),-21724)
  assert.equal(shared.get('1873600,1282200'),-19058)
  assert.equal(shared.get('1850600,1271200'),-17632)
  assert(groups.some(c=>c.page===slabs&&c.chunk===49))
})

test('Taishan 5 / desktop and landscape phone sight lines hit the intended WSP parent after assembly',()=>{
  type Ray=[number,number,string,number,number,number?,number?]
  type Shot=[string,string,number[],number[],number,number,Ray[]]
  for(const [file,width,height,count] of [['gate',1344,840,11],['gate-touch',844,390,21]] as const){
    const shots:Shot[]=JSON.parse(readFileSync('scripts/inspection/ground-survey/'+file+'-views.json','utf-8'))
    const seen=new Set<string>()
    const caster=new Raycaster()
    for(const [name,,eye,target,fov,,rays] of shots){
      const camera=new PerspectiveCamera(fov,width/height,.055,330)
      camera.position.fromArray(eye)
      camera.lookAt(new Vector3().fromArray(target))
      camera.updateMatrixWorld(true)
      for(const [x,y,page,chunk,sourceFace,w=1344,h=840] of rays){
        assert.deepEqual([w,h],[width,height])
        assert(x>=0&&x<w&&y>=0&&y<h)
        const label=[file,name,x,y].join('/')
        const row=groups.find(c=>c.page===page&&c.chunk===chunk)?.panels?.find(p=>p[0]===sourceFace)
        assert(row,label)
        caster.setFromCamera(new Vector2((x+.5)*2/w-1,1-(y+.5)*2/h),camera)
        let hit=false
        for(let k=14,child=0;k<row.length;k+=9,child++){
          if(row[k]===row[k+3]&&row[k+1]===row[k+4]&&row[k+2]===row[k+5])continue
          const geometry=query({schema:1,face:{page,chunk,sourceFace,child}})
          assert(geometry.available&&geometry.selected?.structural)
          const [a,b,c]=geometry.selected.structural.triangle.map(p=>new Vector3().fromArray(p))
          if(caster.ray.intersectTriangle(a,b,c,false,new Vector3()))hit=true
        }
        assert(hit,label)
        seen.add(label)
      }
    }
    assert.equal(seen.size,count)
  }
})
