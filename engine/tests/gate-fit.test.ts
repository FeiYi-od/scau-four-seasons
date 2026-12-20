// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {readSpatialAsset} from '../src/content/compileAtlas'
import {unpack,type Atlas,type Page,SurfaceData} from '../src/content/surface'
import {decodeFragment,type Fragment} from '../src/view/pageGeometry'
import {GateFit} from '../src/view/gateFit'
import data from '../src/view/gateFit.json'

test('gate attachments are scoped to their signed WSP edition, not a campus position',()=>{
  const absent=new GateFit('other-world')
  const [page,chunk,count,x,y,z,step]=data.frames[0],id=data.pages[page]
  const p=new Int16Array(count*9),material=new T.MeshBasicMaterial()
  assert.equal(absent.reserve(id),0)
  assert.equal(absent.fit(id,chunk,[count,x,y,z,step,0],p,material),undefined)
  assert(p.every(n=>!n))
  const active=new GateFit(data.geometry)
  assert.throws(()=>active.fit(id,chunk,[count,x,y,z,.1,0],p,material),/Stale/)
  assert(p.every(n=>!n))
  material.dispose()
})

test('all 18 bowls move intact with soil and shoots. Six fitted bases terminate on the signed apron',()=>{
  const atlas:Atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8'))
  const {header,data:src}=unpack<{pages:Page[]}>(readSpatialAsset(atlas.geometry))
  assert.equal(atlas.geometry.sha256,data.geometry,'Review source signatures before rebinding gate fit')
  for(const id of data.supports)assert(header.pages.some(p=>p[11]===id))
  const surface=new SurfaceData(gunzipSync(readFileSync('public/campus/surface.bin.gz')))
  const fit=new GateFit(atlas.geometry.sha256),material=new T.MeshBasicMaterial()
  let offset=0,shoots=0,bowls=0,soil=0,stones=0,extra=0
  for(const row of header.pages){
    const start=offset
    offset+=row[10]
    const id=row[11],page=data.pages.indexOf(id)
    if(page<0)continue
    const {header:chunks,data:body}=unpack<Fragment[]>(gunzipSync(src.subarray(start,offset)))
    let n=0
    for(const [ordinal,part] of chunks.entries()){
      const [count,x,y,z,step]=part
      const job=decodeFragment(body,n,part)
      let result=job.next()
      while(!result.done)result=job.next()
      const {position,ink,at}=result.value
      n=at
      const before=position.slice(),delta=new Int16Array(count)
      for(const [,,,shift,...runs] of data.vessels){
        for(let i=0;i<runs.length;i+=4)if(runs[i]===page&&runs[i+1]===ordinal){
          for(let k=runs[i+2];k<runs[i+2]+runs[i+3];k++){
            assert.equal(delta[k],0)
            delta[k]=shift
            const l=k*12
            if(ink[l+3]===0)shoots++
            else if(ink[l+3]===19){
              if(ink[l]===53&&ink[l+1]===41&&ink[l+2]===34)soil++
              else bowls++
            }else assert.fail('Foreign material moved with the planter')
          }
        }
      }
      const foot=fit.fit(id,ordinal,part,position,material)
      for(let j=0;j<position.length;j++)
        assert.equal(position[j]-before[j],j%3===1?delta[Math.floor(j/9)]:0)
      if(!foot)continue
      extra+=foot.count
      const a=foot.mesh.geometry.getAttribute('position')
      const bases=data.bases.filter(r=>r[0]===page&&r[1]===ordinal)
      assert.equal(a.count,225*3*bases.length)
      for(const [i,[,,,first,cx,cz,low,top]] of bases.entries()){
        stones++
        assert.equal(ink[first*12+3],19)
        assert(Math.abs(surface.height(cx,cz)-low)<.025)
        assert(top>y+before[first*9+1]*step)
        for(let j=675*i;j<675*(i+1);j++){
          assert(Math.hypot(x+a.getX(j)*step-cx,z+a.getZ(j)*step-cz)<.14)
          assert(y+a.getY(j)*step>=low-.00026&&y+a.getY(j)*step<=top+.00026)
        }
      }
      foot.mesh.geometry.dispose()
    }
    assert.equal(n,body.length)
  }
  assert.equal(stones,6)
  assert.equal(extra,1350)
  assert.equal(extra,data.pages.reduce((n,id)=>n+fit.reserve(id),0))
  assert.equal(data.vessels.length,18)
  assert.equal(shoots,45362)
  assert.equal(soil,18*36)
  assert.equal(bowls,18*936)
  material.dispose()
})
