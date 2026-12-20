// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Box3,Mesh,MeshBasicMaterial,Vector3} from 'three'
import {capacity} from '../src/content/loads'
import type {Pack} from '../src/content/schema'
import type {TravelState} from '../src/kernel/protocol'
import {feedOf} from '../src/systems/hands'
import {portableArt} from '../src/view/art/portable'
import {bindTool} from '../src/view/art/loaded'

const kit:Pack=JSON.parse(readFileSync('content/packs/campus.kit.json','utf8'))
for(const id of ['kit.camera','kit.toy','kit.sun','kit.wave']){
  test('handheld art / '+id+' rests inside its body and rewinds from a visible stroke without rebuilding',()=>{
    const entity=kit.entities!.find(e=>e.id===id)!
    const v=entity.view!,b=entity.body!
    assert(b.shape==='box'&&(v.kind==='camera'||v.kind==='blaster'))
    const root=portableArt(v.kind,b.size,v.design,v.color),paint=bindTool(entity,root)!
    const render=(tick:number,spent=0,reload=false)=>{
      const device={id,...(reload?{feed:{id,at:300}}:{})}
      paint({tick,actor:{device},devices:{[id]:{uses:spent,spent,last:300}}} as unknown as TravelState)
      root.updateMatrixWorld()
      const values:unknown[]=[]
      root.traverse(m=>values.push([m.uuid,m.matrixWorld.toArray(),m instanceof Mesh?{...m.geometry.drawRange}:null]))
      return values
    }
    const idle=render(590)
    const box=new Box3().setFromObject(root,true)
    const extent=new Vector3().fromArray(b.size).multiplyScalar(.5).addScalar(.0005)
    assert(new Box3(extent.clone().negate(),extent).containsBox(box))
    let triangles=0,draws=0
    root.traverse(m=>{
      if(!(m instanceof Mesh))return
      const g=m.geometry
      const p=g.getAttribute('position'),n=g.getAttribute('normal')
      assert(p&&p.array.every(Number.isFinite))
      if(n)assert(n.array.every(Number.isFinite))
      else assert(m.material instanceof MeshBasicMaterial&&g.getAttribute('color').array.every(Number.isFinite))
      if(g.index)assert(g.index.array.every((v:number)=>v<p.count))
      triangles+=(g.index?.count??p.count)/3;draws++
    })
    assert(draws<=14&&triangles<80000)
    assert.notDeepEqual(render(301,1),idle)
    if(v.kind==='blaster'){
      const lid=root.getObjectByName('Insert')!,rest=lid.position.clone()
      const gauge=(root.getObjectByName('ChargeStrip') as Mesh).geometry
      const n=capacity(entity)
      render(590);const bars=gauge.drawRange.count
      assert(bars>0&&Number.isFinite(bars))
      render(590,n)
      assert.equal(gauge.drawRange.count,0)
      const rotor=root.getObjectByName('Carousel')
      if(v.design==='whirl'){
        assert(rotor)
        const rounds=(rotor.getObjectByName('StoredRounds') as Mesh).geometry
        assert.equal(rounds.drawRange.count,0)
        render(590,1)
        assert.equal(rounds.drawRange.count,rounds.index!.count*(n-1)/n)
        assert(Math.abs(rotor.rotation.x+2*Math.PI/n)<1e-6)
      }else{
        const slide=root.getObjectByName('SoftSlide')!,home=slide.position.z
        render(306,1);assert(slide.position.z>home+.005)
      }
      render(300+Math.round(feedOf(entity).ticks*.56),1,true)
      assert(lid.position.distanceTo(rest)>.07)
    }
    assert.deepEqual(render(590),idle)
  })
}
