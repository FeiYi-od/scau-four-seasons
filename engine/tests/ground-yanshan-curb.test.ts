// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {PerspectiveCamera,Raycaster,Triangle,Vector2,Vector3} from 'three'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {stairPaving} from '../src/content/stairPaving'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {GroundEdges} from '../src/content/groundEdges'
import {courseDetail,groundCourses} from '../src/view/grounds/lanes'
import {joinGroundEdges} from '../src/view/grounds/groundEdges'
import {alignJoints} from '../src/view/joints'

const world=compile(loadSources('campus'),'campus'),s=surfaceFor(world)!,layer=s.layers!.relief!
const page='cf5a2af8654481d1',chunk=1,sourceFace=80
const pages=new SpatialPages(world.atlas!,'.'),read=geometryReader(world)
const row=layer.fan(page,chunk)
type Shot=[string,string,number[],number[],number,number,[number,number,string,number,number][]]

function curb(){
  assert(row,'missing Yanshan 9 stone ribbon')
  const faces:Triangle[]=[]
  for(let child=0;child<19;child++){
    const q=read({schema:1,face:{page,chunk,sourceFace,child}})
    assert(q.available&&q.selected?.structural)
    const hit=q.selected
    assert.equal(hit.tile.child,child)
    assert.equal(hit.placement?.recipe,'tools/terrain_survey/road_openings.py#fit')
    assert(hit.placement&&'way' in hit.placement)
    assert.equal(hit.placement.way,'884012024.0')
    const [a,b,c]=q.selected.structural.triangle.map(v=>new Vector3().fromArray(v))
    faces.push(new Triangle(a,b,c))
  }
  assert.throws(()=>read({schema:1,face:{page,chunk,sourceFace,child:19}}),/geometry-child-out-of-range/)
  return faces
}

test('Yanshan 9 / keep the road clear under the old 27 m chord and follow both original rims',()=>{
  const pieces=curb()
  let tops=0,area=0,peak=0
  for(const t of pieces){
    const up=t.getNormal(new Vector3()).y
    if(up>1e-7){
      assert(up>.99)
      area+=up*t.getArea()
      tops++
    }else assert(Math.abs(up)<1e-7&&t.getArea()>0)
    for(let i=0;i<=32;i++)for(let j=0;j<=32-i;j++){
      const {x,y,z}=t.a.clone().multiplyScalar(i/32).addScaledVector(t.b,j/32).addScaledVector(t.c,1-(i+j)/32)
      peak=Math.max(peak,Math.abs(s.height(x,z)-y))
    }
  }
  assert.equal(tops,14)
  assert(Math.abs(area-4.11)<1e-8)
  assert(peak<.008,'stone beyond the surveyed walk: '+peak)
  // The road starts inside the old projection. Its asphalt corners stay exposed.
  const ray=new Raycaster()
  for(const [x,z]of [[-7.5,-628.274],[1.5,-628.17],[10.5,-628.08],[19.5,-627.98]]){
    ray.set(new Vector3(x,4,z),new Vector3(0,-1,0))
    assert(!pieces.some(t=>ray.ray.intersectTriangle(t.a,t.b,t.c,false,new Vector3())))
  }
})

test('Yanshan 9 / retain each 0.5 mm paving edge and reject stale stone or material',()=>{
  assert(row)
  const b=pages.blocks(pages.locate({page,chunk,sourceFace}))[chunk]
  assert(b.ink instanceof Uint8Array)
  assert(stairPaving(row,b.ink)?.has(sourceFace))
  const damaged=structuredClone(row)
  damaged[7].find(r=>r[0]===sourceFace)![2][34]++
  assert.throws(()=>stairPaving(damaged),/mesh/)
  const repaint=b.ink.slice()
  repaint[12*sourceFace+10]++
  assert.throws(()=>stairPaving(row,repaint),/paint/)
  for(const [key,part,start,depth] of [
    ['d2d8490dca668d91',44,10,[0,-1,-3,-3,-2]],
    ['3e6549362686ab13',0,8,[-2,-1,-3,-2,0]],
    ['3e6549362686ab13',15,0,[0,-3,0]],
  ] as const){
    const commands=layer.groundEdges!.get(key,part)![7]
    const sides=new Map<number,number[]>()
    let corner=-1
    for(let i=0;i<commands.length;i+=3){
      corner+=commands[i]
      sides.set(corner,[commands[i+1],commands[i+2]])
    }
    for(let j=0;j+1<depth.length;j++)assert.deepEqual(sides.get((start+j)*3),depth.slice(j,j+2))
  }
})

test('Yanshan 9 / both former gaps resolve to the original stone on desktop and landscape phone',()=>{
  const poses:Shot[]=JSON.parse(readFileSync('scripts/inspection/ground-survey/yanshan-curb-views.json','utf8'))
  const pieces=curb(),caster=new Raycaster(),seen=new Set<string>()
  for(const [width,height]of [[1344,840],[844,390]]){
    for(const [tag,,eye,target,fov,,rays] of poses){
      const camera=new PerspectiveCamera(fov,width/height,.055,330)
      camera.position.fromArray(eye)
      camera.lookAt(new Vector3().fromArray(target))
      camera.updateMatrixWorld(true)
      for(const [x,y,k,c,face]of rays){
        assert.deepEqual([k,c,face],[page,chunk,sourceFace])
        const u=width/2+(x+.5-672)*height/840,v=(y+.5)*height/840
        caster.setFromCamera(new Vector2(2*u/width-1,1-2*v/height),camera)
        const label=[width,tag,x,y].join('/')
        assert(pieces.some(t=>caster.ray.intersectTriangle(t.a,t.b,t.c,true,new Vector3())),label)
        seen.add(label)
      }
    }
  }
  assert.equal(seen.size,46)
})

test('Yanshan 9 / retain just the three companion L1 blocks on maps with the signed ribbon',()=>{
  assert(row)
  const active=groundCourses(undefined,{fan:layer.fan.bind(layer),groundEdges:layer.groundEdges})
  const west='d2d8490dca668d91',east='3e6549362686ab13'
  const old=groundCourses(layer.spec.entries,{fan:()=>undefined})
  assert.equal(groundCourses(undefined,{fan:()=>undefined}),courseDetail)
  const edges=[]
  let count=0
  for(const [page,chunks]of [[west,[44]],[east,[0,15]]] as const){
    const ref=pages.locate({page,chunk:chunks[0],sourceFace:0})
    const blocks=pages.blocks(ref)
    assert.equal(ref.level,1)
    // Other signed corridors now share these pages. Verify the union,
    // and below isolate the original ribbon from the other corridors.
    assert.deepEqual(active(page,1),[...new Set([...chunks,...(layer.groundEdges?.rims?.detail.get(page)??[])])])
    assert.equal(active(page,0),undefined)
    assert.equal(active(page,2),undefined)
    assert.equal(old(page,1),undefined)
    for(const chunk of chunks){
      const {fragment,part}=blocks[chunk]
      const entry=layer.groundEdges!.get(page,chunk)!
      assert.deepEqual(entry.slice(0,5),[page,chunk,fragment,part[0],part[0]])
      assert.equal(part[4],.0005)
      assert.equal(part[5],0)
      count+=part[0]+2*entry[7].length/3
      edges.push(entry)
    }
  }
  assert.equal(count,105)
  const ribbonOnly=groundCourses(undefined,{fan:()=>row,groundEdges:new GroundEdges(edges,world.atlas!.pages)})
  assert.deepEqual(ribbonOnly(west,1),[44])
  assert.deepEqual(ribbonOnly(east,1),[0,15])
  assert.throws(()=>groundCourses(undefined,{fan:()=>row}),/Stale Yanshan rim/)
  const bad=structuredClone(edges)
  bad[2][5]++
  const stale=new GroundEdges(bad,world.atlas!.pages)
  assert.throws(()=>groundCourses(undefined,{fan:()=>row,groundEdges:stale}),/Stale Yanshan rim/)
  const torn=structuredClone(row)
  torn[7][0][2][1]++
  assert.throws(()=>groundCourses(undefined,{fan:()=>torn,groundEdges:layer.groundEdges}),/mesh/)
})

// The L1 rim is ordinary paving, not a split fan. Apply its actual WSP
// adjustments and original join commands, including the fine Y lattice.
function rimTriangle(page:string,chunk:number,sourceFace:number){
  const block=pages.blocks(pages.locate({page,chunk,sourceFace}))[chunk]
  const {fragment,part}=block,[,x,y,z,step]=part
  assert(block.ink instanceof Uint8Array)
  const p=block.position.slice(),ink=block.ink.slice(),layers=s.layers!
  layers.elevation?.adjust(page,fragment,p)
  layers.cuts?.render(page,chunk,fragment,p)
  layers.roadbed?.render(page,chunk,fragment,p)
  alignJoints(s.shape.joins,p,x,y,z,step)
  layers.fit?.render(page,chunk,fragment,p,ink)
  const joined=joinGroundEdges(s,page,chunk,fragment,part,p,ink)!
  return [0,3,6].map(offset=>{
    const i=sourceFace*9+offset,v=joined.position
    return new Vector3(x+step*v[i],y+step*v[i+1],z+step*v[i+2])
  })
}

test('Yanshan 9 / the same original rim face covers both sides of the desktop and touch cutoffs',()=>{
  const poses:Shot[]=JSON.parse(readFileSync('scripts/inspection/ground-survey/yanshan-rim-views.json','utf8'))
  const active=groundCourses(layer.spec.entries,layer)
  const distances=new Map<string,Set<string>>()
  const ray=new Raycaster()
  for(const [tag,,eye,target,fov,,rays]of poses){
    const camera=new PerspectiveCamera(fov,1344/840,.055,330)
    camera.position.fromArray(eye)
    camera.lookAt(new Vector3().fromArray(target))
    camera.updateMatrixWorld(true)
    for(const [x,y,page,chunk,sourceFace]of rays){
      assert(active(page,1)?.includes(chunk))
      const [a,b,c]=rimTriangle(page,chunk,sourceFace)
      ray.setFromCamera(new Vector2((x+.5)/672-1,1-(y+.5)/420),camera)
      const p=ray.ray.intersectTriangle(a,b,c,false,new Vector3())
      assert(p,tag)
      const distance=p.distanceTo(camera.position)
      const key=[page,chunk,sourceFace].join('/')
      if(!distances.has(key))distances.set(key,new Set())
      distances.get(key)!.add(distance<49?'near':distance<90?'middle':'far')
    }
  }
  assert.equal(distances.size,3)
  for(const row of distances.values())assert(row.has('near')&&row.has('far'))
  assert.equal([...distances.values()].filter(row=>row.has('middle')).length,2)
})
