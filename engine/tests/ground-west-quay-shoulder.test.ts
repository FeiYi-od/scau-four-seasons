// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh,Ray,Texture,Triangle,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {gradeParts} from '../src/view/grounds/gradedParts'
import {gradeFurnishings} from '../src/view/xiyuanWest'

test('Huashan 12 / the original dry shoulder and gallery turf follow the loaded walking bed',async()=>{
  const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
  assert(s.west?.court)
  const loader=new GLTFLoader().register(()=>({name:'withoutImages',loadTexture:async()=>new Texture()}))
  const ray=new Ray(new Vector3(),new Vector3(0,-1,0)),out=new Vector3()
  const watch:Record<string,Triangle[]>={}
  for(const [key,parts] of Object.entries({
    hslane:['hslane-streets-0'],
    hsapron:['hsapron-hs1113-west-groundcover','hsapron-hs1113-west-pavers','hsapron-hs1113-west-0'],
    hsreturns:['hsreturns-hs1113-gallery-0']
  })){
    const model=def.models![key],raw=gunzipSync(readFileSync('public/'+model.path))
    const {scene}=await loader.parseAsync(Uint8Array.from(raw).buffer,'')
    gradeParts(scene,key,model.sha256,s.layers!.relief!.spec.graded!)
    const keep=parts.map(name=>{
      const mesh=scene.getObjectByName(name)
      assert(mesh instanceof Mesh&&mesh.visible)
      const g=mesh.geometry,p=g.getAttribute('position')
      return {mesh,index:g.index!.array.slice(),before:p.clone()}
    })
    gradeFurnishings(scene,s.west)
    for(const {mesh,index,before} of keep){
      const g=mesh.geometry,p=g.getAttribute('position')
      // The later service-door cut appends its own faces to the gallery.
      // Compare its six original turf and heel faces at their source slots.
      const first=key==='hsreturns'?12552*3:0,end=key==='hsreturns'?12558*3:index.length
      assert.deepEqual(g.index!.array.slice(first,end),index.slice(first,end))
      const tris:Triangle[]=watch[mesh.name]=[]
      for(let j=first;j<end;j++){
        const i=index[j]
        assert.equal(p.getX(i),before.getX(i))
        if(mesh.name==='hsapron-hs1113-west-0'&&i===22740){
          assert.equal(j,74*3)
          assert.equal(before.getZ(i),-365.328125)
          assert.equal(p.getZ(i),-365)
        }else assert.equal(p.getZ(i),before.getZ(i))
      }
      const point=(j:number)=>new Vector3().fromBufferAttribute(p,index[j])
      for(let j=first;j<end;j+=3){
        const a=point(j),b=point(j+1),c=point(j+2)
        if(Math.max(a.y,b.y,c.y)>-1.4||Math.min(a.x,b.x,c.x)>-1087||Math.max(a.x,b.x,c.x)<-1101)continue
        tris.push(new Triangle(a,b,c))
      }
    }
  }
  function top(name:string,x:number,z:number){
    ray.origin.set(x,0,z)
    let y=-Infinity
    for(const {a,b,c} of watch[name])if(ray.intersectTriangle(a,b,c,false,out))y=Math.max(y,out.y)
    return y
  }
  const road='hslane-streets-0',bank='hsapron-hs1113-west-0'
  const check=(name:string,x:number,z:number,limit:number)=>{
    const bed=s.height(x,z),y=top(name,x,z)
    assert(Math.abs(bed-y)<limit,`${name} @ ${x},${z} bed ${bed} top ${y}`)
  }
  const floor=s.levels(-1088.62,-365.30).at(-1)!
  assert.equal(floor.id,'surface.ground.-35.-12')
  check(road,-1088.62,-365.30,.03)
  check(bank,-1088.64,-365.99,.06)
  check(bank,-1088.00,-365.27,.06)
  check('hsapron-hs1113-west-pavers',-1099.77,-378.34,.05)
  check('hsreturns-hs1113-gallery-0',-1088.29,-368.06,.07)
  // The original hslane joints run from chainage 13 to 47. Cross the
  // two concrete strips, 17 cm kerb, then the planted return or pavers.
  const dx=19.409,dz=21.0098,length=Math.hypot(dx,dz)
  for(let i=0;i<=84;i++){
    const k=21+i*.25
    for(const d of [-6.3,-6.56,-7.12,-7.46,-7.54,-7.626,-7.73]){
      const x=-1110.3541+dx*(k-13)/34-dz*d/length,z=-378.1752+dz*(k-13)/34+dx*d/length
      if(d> -7.655){
        check(road,x,z,.065)
        if(k>=40)assert(top(bank,x,z)<top(road,x,z))
      }else if(k>=24&&k<=40)check('hsapron-hs1113-west-groundcover',x,z,.05)
    }
  }
})
