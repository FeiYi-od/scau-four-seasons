// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Ray,Vector3} from 'three'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {groundProjection,originalFace} from '../src/adapters/mapGroundProjection'
import {lakesideFrontages} from '../src/content/huashanLakeside'
import {Lot} from '../src/view/xiyuanWest'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const world=compile(loadSources('campus'),'campus'),live=surfaceFor(world)!
const surface=live.west?.survey??live
const page='b3405fd77b75ca5d',chunk=15

test('Huashan 2 / close the abandoned stair cut without restoring its landing or changing support',()=>{
  const read=geometryReader(world)
  for(const sourceFace of [528,529]){
    const q=read({schema:1,face:{page,chunk,sourceFace},limit:1})
    assert(q.available&&q.selected)
    assert.equal(q.selected.component?.id,'campus.plot.694564808.entry-2')
    assert.equal(q.selected.placement?.status,'retired')
  }
  const pages=new SpatialPages(world.atlas!,'.')
  const block=pages.blocks(pages.locate({page,chunk,sourceFace:415}))[chunk]
  const [,ox,oy,oz,q]=block.part
  assert.equal(block.fragment,9291)
  const fan=surface.layers!.relief!.fan(page,chunk)!
  const tiles=new Map(fan[7].map(r=>[r[0],r]))
  const faces=[122,135,136,138,459,460,461,612,613,415].flatMap(id=>{
    const data=tiles.get(id)?.[2]??[]
    const vertex=(j:number)=>new Vector3(ox+q*data[j],oy+q*data[j+1],oz+q*data[j+2])
    return Array.from({length:data.length/9},(_,i)=>{
      const a=vertex(i*9),b=vertex(i*9+3),c=vertex(i*9+6)
      const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize()
      return {id,a,b,c,n}
    })
  })
  const walls=faces.filter(({n})=>Math.abs(n.y)<1e-8)
  assert.deepEqual(walls.map(f=>f.id).sort(),[136,136,136,136,415,415,415,415])
  assert(walls.every(f=>f.n.z>.97))
  const sight=(x:number,z:number,to:Vector3,wall=false)=>{
    const eye=new Vector3(x,surface.height(x,z)+1.6,z)
    const ray=new Ray(eye,to.clone().sub(eye).normalize())
    return faces.some(({a,b,c,n})=>{
      const p=ray.intersectTriangle(a,b,c,true,new Vector3())
      if(!p)return false
      // The raised turf occludes the lower part of the return. Its hit
      // must be closer than the wall. The wall itself must be coincident.
      if(wall)return n.y>.5?p.distanceTo(eye)<to.distanceTo(eye):p.distanceTo(to)<.0001
      return p.distanceTo(to)<.45
    })
  }
  // The original hole exposed both the large landing notch and a
  // sub-millimetre taper along the slope. Check from the exposed side.
  let bank=0,stone=0
  for(const [dx,dz]of [[0,1],[0,-1],[1,0],[-1,0],[-.7,.7],[.7,.7],[-.7,-.7],[.7,-.7]]){
    for(const y of [-4.921,-5.128]){
      if(sight(-1194.02+dx,-330.8+dz,new Vector3(-1194.02,y,-330.8)))bank++
    }
    if(dx<0||!dx&&dz<0){
      const target=new Vector3(-1194.2974,-4.30,-328.285)
      if(sight(target.x+dx,target.z+dz,target))bank++
    }
  }
  const normal=new Vector3(.7,0,4.8).normalize()
  for(const x of [-1194,-1195.3,-1197.6])for(const distance of [.6,1.2]){
    const z=-330.3-.7*(x+1198.5)/4.8
    for(let i=1;i<=10;i++){
      if(sight(x+distance*normal.x,z+distance*normal.z,new Vector3(x,-5.2+.326*i/11,z),true))stone++
    }
  }
  assert.deepEqual([bank,stone],[20,60],'missing turf or outward-facing wall at Huashan 2')
  // The same trench continues to the fine-band paving on the east.
  for(const x of [-1193.58,-1193,-1192.2,-1191,-1190,-1189.2])for(const d of [.6,1.2,2]){
    const t=(x+1193.7)/4.7,z=-331-.6*t
    assert(sight(x,z+d,new Vector3(x,-5.038-.022*t,z),true))
  }
  const path=tiles.get(415)!
  assert.deepEqual(path[2].slice(0,9),path[1])
  // The lifted corners of the terrace and the unedited apron are fixed.
  // Test the route between them, including both worst old leg penetrations.
  for(const [x,z]of [[-1194.02,-330.8],[-1194.2974,-328.285],[-1194.615,-326.885],[-1194.579,-327.055]]){
    const layers=surface.levels(x,z)
    assert.deepEqual(layers.map(t=>t.id),['surface.ground.-38.-11'])
    assert(Math.abs(layers[0].y-surface.height(x,z))<.001)
    const down=new Ray(new Vector3(x,0,z),new Vector3(0,-1,0))
    const hit=faces.flatMap(({a,b,c})=>{
      const p=down.intersectTriangle(a,b,c,true,new Vector3())
      return p?[p.y]:[]
    })
    assert.deepEqual(hit.length,1)
    assert(Math.abs(hit[0]-layers[0].y)<.02)
  }
})

// The replacement storefront and the original fan have independent owners.
// Retain all sight lines from the exposed cut, then resolve their live floor.
test('Huashan 2 / the west survey supports and covers the old stair opening',async()=>{
  assert(live.west)
  const atlas=world.atlas!,pages=new SpatialPages(atlas,'.')
  const ref=pages.locate({page,chunk,sourceFace:415})
  type Face={id:number;a:Vector3;b:Vector3;c:Vector3}
  function nearby(out:Face[],id:number,a:Vector3,b:Vector3,c:Vector3){
    if(Math.min(a.x,b.x,c.x)>-1187||Math.max(a.x,b.x,c.x)<-1199||
       Math.min(a.z,b.z,c.z)>-325||Math.max(a.z,b.z,c.z)<-333)return
    out.push({id,a,b,c})
  }
  function project(data:typeof live){
    const apply=groundProjection(atlas,data,ref.bounds),out:Face[]=[]
    for(const b of pages.blocks(ref)){
      const [n,x,y,z,step,m]=b.part
      if(m!==0||!(b.ink instanceof Uint8Array))continue
      const {position:p,parents}=apply(b.chunk,b.fragment,b.part,b.position.slice(),b.ink.slice())
      if(b.chunk!==chunk)continue
      const v=(i:number)=>new Vector3(x+p[i]*step,y+p[i+1]*step,z+p[i+2]*step)
      for(let i=0;i<p.length;i+=9)nearby(out,originalFace(i/9,n,parents),v(i),v(i+3),v(i+6))
    }
    return out
  }
  const previous=project(surface),graded=project(live),tiles:Face[]=[],joints:Face[]=[]
  // Decode the actual 2 mm display tape. Only the sign lettering is omitted.
  const lot=lakesideFrontages(live.west,Lot,()=>{}).find(e=>e.spec.id==='hslakeside2-0')!
  assert.equal(lot.spec.source,'huashan/694564808.0')
  const [ox,oy,oz]=lot.spec.origin,buf=new DataView(lot.data.buffer,lot.data.byteOffset,lot.data.byteLength)
  const v=(i:number)=>new Vector3(ox+.002*buf.getInt16(i,true),oy+.002*buf.getInt16(i+2,true),oz+.002*buf.getInt16(i+4,true))
  for(let id=0;id<lot.spec.faces;id++){
    const i=id*22,ink=buf.getUint32(i+18)>>>8
    if(ink===0xdad7c1||ink===0xd5d2bd||ink===0x928e85)
      nearby(ink===0x928e85?joints:tiles,id,v(i),v(i+6),v(i+12))
  }
  function hits(list:Face[],eye:Vector3,target:Vector3){
    const r=new Ray(eye,target.clone().sub(eye).normalize())
    return list.flatMap(({id,a,b,c})=>{
      const p=r.intersectTriangle(a,b,c,true,new Vector3())
      return p?[{id,p,d:p.distanceTo(eye)}]:[]
    }).sort((a,b)=>a.d-b.d)
  }
  const points=[
    [-1194.02,-330.8],[-1194.2974,-328.285],[-1194.615,-326.885],[-1194.579,-327.055],
    ...[-1194,-1195.3,-1197.6].map(x=>[x,-330.3-.7*(x+1198.5)/4.8]),
    ...[-1193.58,-1193,-1192.2,-1191,-1190,-1189.2].map(x=>[x,-331-.6*(x+1193.7)/4.7])
  ]
  const floor=points.map(([x,z],i)=>{
    const rows=live.levels(x,z)
    assert.deepEqual(rows.map(t=>t.id),['surface.ground.-38.-11','surface.hs-lakeside-2-0.-38.-11'])
    const y=rows[1].y,eye=new Vector3(x,0,z),target=new Vector3(x,y,z)
    const tile=hits(tiles,eye,target),trim=hits(joints,eye,target)
    assert.equal(tile.length,1)
    assert(Math.abs(tile[0].p.y-y)<.0011)
    assert.equal(trim.length,i===6?1:0)
    if(trim.length)assert(Math.abs(trim[0].p.y-y-.008)<.0011)
    const underlying=hits(graded,eye,target)
    assert(underlying.every(h=>h.p.y<y-.146))
    if(i<4){
      const prior=hits(previous,eye,target)
      assert.deepEqual(prior.map(h=>h.id),[[460],[135],[460],[460]][i])
      assert(Math.abs(prior[0].p.y-surface.height(x,z))<.02)
      assert.deepEqual(underlying.map(h=>h.id),prior.map(h=>h.id))
      assert(Math.abs(underlying[0].p.y-y+.148)<.0002)
    }
    return target
  })
  let covered=0,above=0,lines=0
  function sight(i:number,dx:number,dz:number,oldY:number){
    const to=floor[i],x=to.x+dx,z=to.z+dz
    const eye=new Vector3(x,live.levels(x,z).at(-1)!.y+1.6,z)
    const [pick]=hits(tiles,eye,to)
    assert(pick&&pick.p.distanceTo(to)<.003)
    assert(hits(graded,eye,to).every(h=>h.d>pick.d))
    lines++
    const old=to.clone().setY(oldY)
    if(old.y>to.y){
      assert(i===1&&Math.abs(old.y-to.y-.3663)<.0001)
      above++
    }else{
      const [block]=hits(tiles,eye,old)
      assert(block&&block.d<eye.distanceTo(old))
      assert(hits(graded,eye,old).every(h=>h.d>block.d))
      covered++
    }
  }
  for(const [dx,dz]of [[0,1],[0,-1],[1,0],[-1,0],[-.7,.7],[.7,.7],[-.7,-.7],[.7,-.7]]){
    for(const y of [-4.921,-5.128])sight(0,dx,dz,y)
    if(dx<0||!dx&&dz<0)sight(1,dx,dz,-4.30)
  }
  const normal=new Vector3(.7,0,4.8).normalize()
  for(let i=4;i<7;i++)for(const d of [.6,1.2])for(let j=1;j<=10;j++)
    sight(i,d*normal.x,d*normal.z,-5.2+.326*j/11)
  for(let i=7;i<floor.length;i++)for(const d of [.6,1.2,2])
    sight(i,0,d,-5.038-.022*(floor[i].x+1193.7)/4.7)
  assert.deepEqual([lines,covered,above],[98,94,4])

  await ready()
  const w=new World(world,true)
  try{
    for(const {x,y,z}of floor){
      const start=w.run({type:'visit',p:[x,y+.22,z],yaw:0})
      assert(!start.some(e=>e.type==='command.rejected'||e.type==='actor.recovered'))
      assert(w.actor.p[1]>y+.21)
      for(let frame=0;frame<40;frame++){
        for(const e of w.step())assert(!['actor.travelled','actor.recovered','command.rejected'].includes(e.type))
        if(frame<12)assert(!w.actor.grounded)
        if(frame<20)continue
        const {grounded,p}=w.actor
        assert(grounded&&Math.hypot(p[0]-x,p[2]-z)<.001)
        assert(p[1]-y>.009&&p[1]-y<.017)
      }
    }
  }finally{w.dispose()}
})
