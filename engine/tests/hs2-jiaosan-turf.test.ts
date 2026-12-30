// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {groundProjection} from '../src/adapters/mapGroundProjection'
import {compile} from '../src/content/compiler'
import {build as boulevard} from '../src/content/hs2Boulevard'
import {third} from '../src/content/hs2Third'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {assembleApron} from '../src/view/aprons'
import {bedJiaosanTurf} from '../src/view/grounds/hs2Turf'
import north from '../src/view/grounds/jiaosanTurf.json'
import type {Fragment} from '../src/view/pageGeometry'
import {Lot} from '../src/view/xiyuanWest'

test('Jiaosan / only the surveyed lawn copies in the original fragment are lowered',()=>{
  const frame:Fragment=[4113,-702,11,-111,.002,0]
  const {page,chunk,fragment}=north
  for(const [x,y,z,h] of north.limits){
    assert(h<y&&y-h<=200)
    const p=new Int16Array([x,y,z, x,y+1,z, x,y,z, x,y,z, x,y,z])
    const ink=new Uint8Array([153,183,97,4, 153,183,97,4, 181,173,153,0, 136,145,80,4, 153,183,97,4])
    const source=p.slice()
    bedJiaosanTurf('other',chunk,fragment,frame,p,ink)
    bedJiaosanTurf(page,chunk+1,fragment,frame,p,ink)
    bedJiaosanTurf(page,chunk,fragment+1,frame,p,ink)
    bedJiaosanTurf(page,chunk,fragment,[4113,-702,11,-111,.001,0],p,ink)
    assert.deepEqual(p,source)
    bedJiaosanTurf(page,chunk,fragment,frame,p,ink)
    assert.deepEqual([...p],[x,h,z, x,y+1,z, x,y,z, x,y,z, x,h,z])
  }
})

test('Jiaosan / the north walk, both wings and the road cover the original lawn without opening the edge',()=>{
  const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,s=surfaceFor(def)!
  const reader=new SpatialPages(atlas,'.')
  const lots:Lot[]=[],walk=new T.Group()
  for(const build of [third.build,boulevard])build(s,p=>{
    if(Math.abs(p[0]+685)>56)return
    const lot=new Lot(s.west!,p,0)
    lots.push(lot)
    return lot
  })
  for(const lot of lots)walk.add(assembleApron(lot.finish('walk','walk'),new T.ShaderMaterial(),false))
  walk.updateMatrixWorld(true)
  const points=[
    [-685.052872,-120.340189,3.6146],[-685,-120.70,3.4444],[-684.901,-120.376,3.5734],
    // The narrow strip on the player's left belongs to a second page.
    [-684.7,-120.65,3.4391,0,445],[-684.77,-120.72,3.4116,0,445],[-684.699,-121.04,3.2808,0,442],
    [-684.7,-125.95,1.612,0,59],[-678.79,-125.832,1.6132,0,2],[-694.83,-126.15,1.5948,0,26],
    [-681.802,-121.8,2.3585],[-683.068,-121.988,2.5636],
    // Test both sides of the raised planting edge. Its exact X rounds
    // from -690.080299 to -690.080 in the packed 2 mm render mesh.
    [-690.10,-124.14,2.1461,0x889150],[-690.06,-124.14,2.0467,0xb49b8c],
    [-681.036,-123.968,1.7176,0xb49b8c],[-680.996,-123.968,1.7787,0x889150],
    [-690.5,-122.4,3.0181],[-690.5,-126.4,1.5961],[-690.5,-126.23,1.5953]
  ].map(([x,z,y,color,face])=>({x,z,y,color,face,ray:new T.Raycaster(new T.Vector3(x,y+.2,z),new T.Vector3(0,-1,0)),soil:-Infinity}))
  const apron=[[-685,-118.4,3.898],[-687,-118.7,3.8814],[-689,-118.9,3.857],[-683,-118.04,3.9135]]
    .map(([x,z,y])=>({x,z,y,ray:new T.Raycaster(new T.Vector3(x,y+.2,z),new T.Vector3(0,-1,0)),brick:-Infinity}))
  // A vertical survey alone cannot see under the raised east end.
  // Replay pixels in the 1280 x 740 entry and after a 2 m walk.
  const oblique=(eye:[number,number,number],pixels:number[][])=>{
    const camera=new T.PerspectiveCamera(56,1280/740,.045,330)
    camera.position.set(...eye)
    camera.rotation.set(-.061,3.12813963,0,'YXZ')
    camera.updateMatrixWorld()
    return pixels.map(([x,y])=>{
      const ray=new T.Raycaster()
      ray.setFromCamera(new T.Vector2(x/640-1,1-y/370),camera)
      return {x,y,ray,brick:Infinity}
    })
  }
  const entry:[number,number,number]=[-685.195,4.850157,-127.617297]
  const near:[number,number,number]=[-685.222181,5.669216,-125.596147]
  const plinth=[...oblique(entry,[[30,448],[100,460],[240,443],[280,433],[340,427]]),
    ...oblique(near,[[50,580]])]
  const paving=oblique(near,[[780,522],[1030,525],[1100,530],[1123,518]])
  const hit=new T.Vector3()
  let curb=0
  for(const source of [north,north.fan]){
    const ref=reader.locate({page:source.page,chunk:source.chunk,sourceFace:38})
    const project=groundProjection(atlas,s,ref.bounds)
    const copies=source.limits.map(()=>0)
    for(const {chunk,fragment,part,position,ink} of reader.blocks(ref)){
      if(part[5]||!(ink instanceof Uint8Array))continue
      const {position:p,ink:c}=project(chunk,fragment,part,position.slice(),ink.slice())
      if(chunk!==source.chunk)continue
      const [,ox,oy,oz,q]=part
      const v=(i:number)=>new T.Vector3(ox+p[i]*q,oy+p[i+1]*q,oz+p[i+2]*q)
      for(let i=0,k=0;i<p.length;i+=3,k+=4){
        const rgb=c[k]*65536+c[k+1]*256+c[k+2]
        if(rgb===0xb5ad99&&p[i]===5750&&p[i+1]===-4716&&p[i+2]===-7700)curb++
        if(i%9===0&&rgb===0xa87d6b){
          const a=v(i),b=v(i+3),d=v(i+6)
          for(const point of apron)if(point.ray.ray.intersectTriangle(a,b,d,false,hit))
            point.brick=Math.max(point.brick,hit.y)
          for(const point of paving)if(point.ray.ray.intersectTriangle(a,b,d,true,hit))
            point.brick=Math.min(point.brick,point.ray.ray.origin.distanceTo(hit))
        }
        if(rgb!==0x99b761||c[k+3]!==4)continue
        const j=source.limits.findIndex(([x,,z])=>p[i]===x&&p[i+2]===z)
        if(j>=0){
          assert.equal(p[i+1],source.limits[j][3],'unseated lawn corner '+source.page+'/'+j)
          copies[j]++
        }
        if(i%9)continue
        const a=v(i),b=v(i+3),d=v(i+6)
        for(const point of points)if(point.ray.ray.intersectTriangle(a,b,d,false,hit))
          point.soil=Math.max(point.soil,hit.y)
      }
    }
    // Include the split skirt endpoints and fine fan emitted by settleGrade.
    assert.deepEqual(copies,source===north?[4,4,3,5,8,2,3,5,4,6,2,2,4,7,2,7,2,3,6,9,2,2]:[1,5,3,3,4,2])
  }
  assert.equal(curb,3,'preserve the original road skirt')
  for(const {x,y,ray} of plinth){
    const wall=ray.intersectObject(walk,true)[0]
    assert(wall?.object instanceof T.Mesh&&wall.face,'open forecourt '+[x,y])
    const colors=wall.object.geometry.getAttribute('ink').array,k=wall.face.a*4
    assert.equal(colors[k]*65536+colors[k+1]*256+colors[k+2],0x956753,'missing masonry '+[x,y])
  }
  for(const {x,y,ray,brick} of paving){
    const tile=ray.intersectObject(walk,true)[0]
    assert(Number.isFinite(brick)&&(!tile||tile.distance>brick+.008),'pavement over brick '+[x,y])
  }
  for(const {x,z,y,ray,brick} of apron){
    assert(Math.abs(brick-y)<.001,'brick missing '+[x,z])
    assert(s.levels(x,z).some(t=>t.id.startsWith('surface.hs2-third-walk1-deck')))
    assert(!ray.intersectObject(walk,true).some(t=>t.object instanceof T.Mesh&&t.face&&
      t.object.geometry.getAttribute('ink').array[t.face.a*4+3]===4),'lawn over brick '+[x,z])
  }
  for(const {x,z,y,color,face,ray,soil} of points){
    const id=z< -125.8?'surface.hs2-boulevard-deck':'surface.hs2-third-walk1-deck'
    let support=s.levels(x,z).find(t=>t.id.startsWith(id))
    // levels() merges ground and deck within 5 mm. For the fine seam
    // and street edge check the signed triangle itself at this XZ.
    if(face!==undefined){
      const key=id+(z> -125.8?'-0.-22.-4':x< -679.05?'-2-5.-22.-5':'-3-1.-22.-5')
      const row=s.pages.get(s.cell(x,z))?.find(r=>r.key===key)
      assert(row?.support,key)
      const p=s.triangles(row),v=(n:number)=>new T.Vector3().fromArray(p,face*9+n*3)
      assert(ray.ray.intersectTriangle(v(0),v(1),v(2),false,hit),key+' face '+face)
      support={id:key,y:hit.y}
    }
    const tile=ray.intersectObject(walk,true).find(t=>Math.abs(t.point.y-y)<.001)
    const detail=JSON.stringify({x,z,y,soil,support,tile:tile?.point.y})
    assert(support&&tile&&Math.abs(tile.point.y-support.y)<.001,detail)
    assert(Number.isFinite(soil)&&tile.point.y-soil>=.008,detail)
    if(color){
      assert(tile.object instanceof T.Mesh&&tile.face)
      const c=tile.object.geometry.getAttribute('ink').array,k=tile.face.a*4
      assert.equal(c[k]*65536+c[k+1]*256+c[k+2],color,detail)
    }
  }
})
