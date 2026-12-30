// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {groundProjection} from '../src/adapters/mapGroundProjection'
import {compile} from '../src/content/compiler'
import {build as innerWalks} from '../src/content/hs2Inner'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {assembleApron} from '../src/view/aprons'
import {Lot} from '../src/view/xiyuanWest'

test('Huashan / the imported lawn stays below both the long walks and the tight landing seams',()=>{
  const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,s=surfaceFor(def)!
  const reader=new SpatialPages(atlas,'.')
  // Walk centres, stepped mouths and diagonal corners. Read the actual
  // streamed triangles at each point, independently of the fitted table.
  for(const [page,samples] of [
    ['63a978b7546dacd5',[[-1333.25,-203.152192],[-1319.041579,-207.083159],
      [-1321.345623,-231.747003,'hs2-inner-walk1-deck-0']]],
    ['994f1c998812d374',[[-1107.558773,-207.142368],[-1148.5,-206],[-1084.807279,-208.72208]]],
    ['d10c1969a58ff284',[[-918.096751,-581.806498]]],
    ['b3405fd77b75ca5d',[[-1232.074083,-267.351833],[-1225.075683,-268.872419]]],
    ['f3acedfbd25e5231',[[-1269.747232,-245.397175]]],
    ['7997b193e9d3e16b',[[-1072.327744,-261.844512],[-1071.636665,-262.838611]]],
    ['3b1e156dbffcd536',[[-1158.595506,-530.808988]]]
  ] as const){
    const ref=reader.locate({page,chunk:0,sourceFace:0})
    const project=groundProjection(atlas,s,ref.bounds)
    const results=samples.map(()=>({soil:-Infinity,pad:-Infinity}))
    for(const {chunk,fragment,part,position,ink} of reader.blocks(ref)){
      if(part[5]||!(ink instanceof Uint8Array))continue
      const {position:p,ink:c}=project(chunk,fragment,part,position.slice(),ink.slice())
      const [,ox,oy,oz,q]=part
      for(let i=0,k=0;i<p.length;i+=9,k+=12){
        const rgb=c[k]*65536+c[k+1]*256+c[k+2]
        const turf=rgb===0x99b761&&c[k+3]===4
        if(!turf&&rgb!==0xaeaa99&&rgb!==0xaa947a&&rgb!==0xb5ad99)continue
        const ax=p[i],az=p[i+2],bx=p[i+3]-ax,bz=p[i+5]-az,cx=p[i+6]-ax,cz=p[i+8]-az
        const det=bx*cz-bz*cx
        if(det>=0)continue
        for(const [j,[x,z]] of samples.entries()){
          const dx=(x-ox)/q-ax,dz=(z-oz)/q-az
          const b=(dx*cz-dz*cx)/det,d=(dz*bx-dx*bz)/det
          if(b< -1e-6||d< -1e-6||b+d>1.000001)continue
          const y=oy+q*((1-b-d)*p[i+1]+b*p[i+4]+d*p[i+7])
          const r=results[j],kind=turf?'soil':'pad'
          r[kind]=Math.max(r[kind],y)
        }
      }
    }
    for(const [i,{soil,pad}] of results.entries()){
      const point=page+' '+samples[i]+' soil '+soil+' paving '+pad
      assert(Number.isFinite(soil)&&Number.isFinite(pad),point)
      const [x,z,deck]=samples[i]
      if(!deck){
        assert(pad-soil>=.008,point)
        continue
      }
      // At No. 1 the original ochre path and lawn are both buried.
      // Check the replacement tiles against the actual walking support.
      const support=s.levels(x,z).at(-1)
      assert(support&&support.id.startsWith('surface.'+deck+'.'),point)
      const lots:Lot[]=[]
      innerWalks(s,p=>{
        if(Math.hypot(p[0]-x,p[2]-z)>15)return
        const lot=new Lot(s.west!,p,0)
        lots.push(lot)
        return lot
      })
      const walk=new T.Group()
      for(const lot of lots)walk.add(assembleApron(lot.finish('walk','walk'),new T.ShaderMaterial(),false))
      walk.updateMatrixWorld(true)
      const ray=new T.Raycaster(new T.Vector3(x,support.y+1,z),new T.Vector3(0,-1,0))
      const tile=ray.intersectObject(walk,true)[0]
      assert(tile&&Math.abs(tile.point.y-support.y)<.001,point)
      assert(tile.point.y-Math.max(soil,pad)>=.008,point)
    }
  }
})
