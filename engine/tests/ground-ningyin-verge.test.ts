// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {PerspectiveCamera,Raycaster,Triangle,Vector2,Vector3} from 'three'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {groundCourses} from '../src/view/grounds/lanes'

const page='fcf5ce569cfe27bf',chunk=12,detail='32b924b78663932d'
const world=compile(loadSources('campus'),'campus'),s=surfaceFor(world)!,layer=s.layers!.relief!
const pages=new SpatialPages(world.atlas!,'.')
const block=pages.blocks(pages.locate({page,chunk,sourceFace:363}))[chunk]
const [,ox,oy,oz,q]=block.part,fan=layer.fan(page,chunk)!,edge=layer.groundEdges!.get(page,chunk)!
const cells=new Map(fan[7].map(r=>[r[0],r]))
const moves=new Map<number,number>()
for(let k=0,corner=-1;k<edge[6].length;k+=2){
  corner+=edge[6][k]
  moves.set(corner,edge[6][k+1])
}
function pieces(id:number,old=false){
  const row=cells.get(id)
  assert(row,'missing Ningyin surface '+id)
  const data=row[old?1:2],out:Triangle[]=[]
  const vertex=(i:number)=>new Vector3(ox+q*data[i],
    oy+q*(data[i+1]+(i<9?moves.get(id*3+i/3)??0:0)),oz+q*data[i+2])
  for(let i=0;i<data.length;i+=9)out.push(new Triangle(vertex(i),vertex(i+3),vertex(i+6)))
  return out
}

test('Ningyin west walk / top stones, lawn and buried return meet at the same millimetre',()=>{
  assert.equal(block.fragment,19476)
  assert.equal(edge[4],fan[4]+fan[5])
  assert.equal(edge[5],2187122154)
  for(const i of [11348,11349,11353,11357])assert(!moves.has(i),'Grade compaction crossed the crest')
  const closures=new Map<number,number[]>()
  for(let i=0,at=-1;i<edge[7].length;i+=3){
    at+=edge[7][i]
    closures.set(at,edge[7].slice(i+1,i+3))
  }
  assert.deepEqual(closures.get(11347),[0,-214])
  assert.deepEqual(closures.get(11357),[-214,0])
  const rims=layer.groundEdges!.rims!.get(page,chunk)!
  assert.equal(rims[4],edge[4]+2*edge[7].length/3)
  assert.deepEqual(rims[6].filter(r=>[390,3758,3797].includes(r[1])).map(r=>r[1]),[390,3758,3797])
  const stone=pieces(337),wall=pieces(2500)
  assert.equal(stone.length,5)
  assert.equal(wall.length,3)
  assert.deepEqual(stone[1].a,wall[1].a)
  assert.deepEqual(stone[1].b,wall[1].c)
  assert.deepEqual(wall[1].b,wall[2].a)
  assert.deepEqual(wall[2].b,wall[0].a)
  assert(Math.abs(wall[1].a.y-wall[0].a.y-.488)<1e-9)
  assert.deepEqual(pieces(3757)[3].c,stone[1].a)
  assert.deepEqual(pieces(2480)[0].c,stone[1].b)
  assert.deepEqual(pieces(3751)[0].a,pieces(3757)[0].b)
  for(const [ids,bound] of [
    [[337,3751,3756,3757,2480,2499,2508,2528],.021],
    [[120,121,3799],.037],
  ] as const)for(const id of ids)for(const t of pieces(id)){
    for(let i=0;i<=32;i++)for(let j=0;j<=32-i;j++){
      const a=t.a.clone().multiplyScalar(i/32).addScaledVector(t.b,j/32).addScaledVector(t.c,1-(i+j)/32)
      assert(Math.abs(a.y-s.height(a.x,a.z))<bound,'Ningyin grade '+id)
    }
  }
})

test('Ningyin west walk / lower the same 108 interior points once across the stone and asphalt edges',()=>{
  const shifts=new Map<string,number>()
  let count=0
  for(const [corner,dy]of moves){
    const id=Math.floor(corner/3)
    if(id<2448||id>3601)continue
    assert.deepEqual([...block.ink.subarray(corner*4,corner*4+4)],[153,183,97,4])
    const point=[block.position[corner*3],block.position[corner*3+2]].join('/')
    assert(dy<0&&dy>=-28)
    if(shifts.has(point))assert.equal(shifts.get(point),dy)
    shifts.set(point,dy)
    count++
  }
  assert.equal(shifts.size,108)
  assert.equal(count,648)
  for(const [id,j] of [[2559,1],[2584,1],[2587,0],[2588,0],[2589,0],[2613,1]])
    assert.equal(moves.get(id*3+j),-16)
  assert.equal(moves.get(2588*3+2),undefined,'keep the buried toe')
})

test('Ningyin east walk / keep the original weld, paving and both fine courses at distance',()=>{
  assert.equal(moves.get(3799*3+2),-4)
  const east=pieces(3799)
  assert.deepEqual(east[0].c,pieces(120)[0].a)
  assert.deepEqual(east[0].b,pieces(120)[0].b)
  assert.deepEqual(east[0].b,pieces(121)[0].a)
  assert(Math.abs(east[0].b.y-3.053)<1e-9)
  const [top,north,south]=pieces(363)
  assert.deepEqual(top,pieces(363,true)[0])
  assert.deepEqual(north.a,top.c)
  assert.deepEqual(south.b,top.b)
  assert.deepEqual(north.c,south.c)
  assert(Math.abs(north.b.y-north.c.y-.017)<1e-9)
  assert.deepEqual(north.b,south.a)
  for(const t of [north,south]){
    const normal=t.getNormal(new Vector3())
    assert(normal.x>.97&&Math.abs(normal.y)<1e-11)
  }
  const active=groundCourses(layer.spec.entries,layer)(detail,1)
  for(const [k,stamp]of [[47,218525061],[49,2214049345]]){
    assert(active?.includes(k))
    assert.equal(layer.groundEdges!.get(detail,k)![5],stamp)
  }
})

function fineStep(old:boolean){
  const source=pages.blocks(pages.locate({page:detail,chunk:47,sourceFace:11}))[47]
  const row=layer.groundEdges!.rims!.get(detail,47)!
  assert.deepEqual(row.slice(2,6),[13605,326,350,500])
  assert.deepEqual(row[6][0].slice(0,2),[11,11])
  const [,x,y,z,unit]=source.part,coords=[...source.position.subarray(99,108)]
  if(!old)coords.push(...row[6][0][3])
  const vertex=(j:number)=>new Vector3(x+coords[j]*unit,y+coords[j+1]*unit,z+coords[j+2]*unit)
  const triangles:Triangle[]=[]
  for(let j=0;j<coords.length;j+=9)triangles.push(new Triangle(vertex(j),vertex(j+3),vertex(j+6)))
  return triangles
}

type Shot=[string,string,number[],number[],number,number,[number,number,string,number,number,number?,number?][]]
test('Ningyin / 124 former backdrop rays hit the intended parent once on both viewports',()=>{
  const poses:Shot[]=JSON.parse(readFileSync('scripts/inspection/ground-survey/ningyin-verge-views.json','utf8'))
  const caster=new Raycaster(),seen=new Set<string>()
  for(const [width,height]of [[1344,840],[844,390]]){
    for(const [tag,,eye,target,fov,,rays] of poses){
      const camera=new PerspectiveCamera(fov,width/height,.055,330)
      camera.position.fromArray(eye)
      camera.lookAt(new Vector3().fromArray(target))
      camera.updateMatrixWorld(true)
      for(const [x,y,p,c,id,w=1344,h=840]of rays){
        if(p===detail)assert.deepEqual([c,id],[47,11])
        else assert.deepEqual([p,c],[page,chunk])
        const u=width/2+(x+.5-w/2)*height/h,v=(y+.5)*height/h
        caster.setFromCamera(new Vector2(2*u/width-1,1-2*v/height),camera)
        const label=[width,tag,x,y].join('/')
        const hit=(t:Triangle)=>caster.ray.intersectTriangle(t.a,t.b,t.c,true,new Vector3())
        const faces=(old:boolean)=>p===detail?fineStep(old):pieces(id,old)
        assert.equal(faces(true).filter(hit).length,0,label)
        assert.equal(faces(false).filter(hit).length,1,label)
        seen.add(label)
      }
    }
  }
  assert.equal(seen.size,248)
})
