// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {wingView,WingMirror} from '../src/view/vehicle/wingMirror'
import {planarReflection} from '../src/view/reflection'

const V=T.Vector3
for(const id of ['so7','cove']){
  test(id+' / both real door apertures clip ahead of the glass, show the rear lane and retain a strip of the flank',async()=>{
    const source=readFileSync('public/models/'+id+'.glb.gz')
    const spec=JSON.parse(readFileSync('content/vehicles/'+id+'.json','utf8'))
    const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(gunzipSync(source)).buffer,'')
    const cockpit=new WingMirror()
    const eye=new T.PerspectiveCamera(64,1.6,.055,330),camera=new T.PerspectiveCamera()
    const opaque=scene.children.filter((o):o is T.Mesh=>o instanceof T.Mesh&&!o.material.transparent)
    scene.position.set(-118.2,.352,489.13)
    scene.rotation.set(.068,1.71,.031,'YXZ')
    scene.updateMatrixWorld(true)
    eye.position.fromArray(spec.eye).applyMatrix4(scene.matrixWorld)
    for(const side of ['L','R']){
      const node=scene.getObjectByName('door'+side)!
      const kind=node.userData.ws_mirror
      assert.deepEqual(kind,spec.mirrors[node.name])
      const at=new V().fromArray(kind.center).applyMatrix4(node.matrixWorld)
      eye.lookAt(at);eye.updateMatrixWorld()
      cockpit.update(scene,eye,12)
      scene.updateMatrixWorld(true)
      const lens=node.getObjectByName('WingMirror:'+node.name) as T.Mesh
      assert.ok(lens)
      assert(wingView(eye,camera,lens.matrixWorld,kind.radius))
      const behind=new V(0,0,-.015).applyMatrix4(lens.matrixWorld).project(camera)
      assert(behind.z< -1)
      const near=new V(0,0,.015).applyMatrix4(lens.matrixWorld).project(camera)
      assert(near.z> -1)
      for(const x of [-1,1])for(const y of [-1,1]){
        const corner=new V(x,y,0).applyMatrix4(lens.matrixWorld).project(camera)
        assert(corner.distanceTo(new V(-x,y,-1))<1e-7)
      }
      const ray=new T.Raycaster()
      let samples=0,flank=0,obscured=0
      for(let yi=-4;yi<=4;yi++)for(let xi=-10;xi<=10;xi++){
        const x=xi/11,y=yi/5
        if(x*x+y*y>.9)continue
        const surface=new V(x,y,0).applyMatrix4(lens.matrixWorld)
        const trace=(from:T.Vector3)=>ray.set(from,surface.clone().sub(from).normalize())
        trace(eye.position)
        ray.near=.03;ray.far=eye.position.distanceTo(surface)-.003
        if(ray.intersectObjects(opaque,false).length)obscured++
        trace(camera.position)
        ray.near=camera.position.distanceTo(surface)+.003;ray.far=5
        if(ray.intersectObjects(opaque,false).length)flank++
        samples++
      }
      const info={id,side,samples,flank,obscured}
      assert(flank/samples>.025&&flank/samples<.24,JSON.stringify(info))
      assert(obscured/samples<.085,JSON.stringify(info))
    }
    cockpit.dispose()
    assert(!scene.getObjectByName('WingMirror:doorR'))
  })
}

test('local mirrors yield to water, reuse only successful renders and dispose their single target',()=>{
  const scene=new T.Scene(),eye=new T.PerspectiveCamera()
  eye.position.set(0,1.4,2);eye.updateMatrixWorld()
  const a=new T.Mesh(),lake=new T.Mesh()
  scene.add(a,lake)
  let cached=false,renders=0,fail=false
  const glass=planarReflection({height:0,maxSize:224,aspect:2.24,
    reuse:()=>cached,project:(source,camera)=>{camera.copy(source);return true}})
  const water=planarReflection({height:0})
  glass.bind(a);water.bind(lake)
  const raw={
    info:{render:{frame:1},autoReset:true},shadowMap:{autoUpdate:true,needsUpdate:true},
    autoClear:true,xr:{enabled:false},extensions:{has:()=>true},
    state:{buffers:{depth:{setMask(){}}}},
    getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget(){},clear(){},getDrawingBufferSize:(s:T.Vector2)=>s.set(1500,1000),
    render(){
      renders++;raw.info.render.frame++
      assert(!a.visible&&!lake.visible)
      if(fail)throw Error('missed frame')
    }
  }
  const draw=(m:T.Mesh)=>m.onBeforeRender(raw as unknown as T.WebGLRenderer,scene,eye,m.geometry,m.material as T.Material,new T.Group())
  draw(lake);draw(a)
  assert.equal(renders,1)
  assert.equal(glass.uniforms.reflectionEnabled.value,0)
  raw.info.render.frame++;draw(a);draw(lake)
  assert.equal(renders,2)
  assert.equal(water.uniforms.reflectionEnabled.value,0)
  const texture=glass.uniforms.reflectionMap.value!
  assert.deepEqual(glass.uniforms.reflectionTexel.value.toArray(),[1/224,1/100])
  raw.info.render.frame++;cached=true;draw(lake);draw(a)
  assert.equal(renders,3)
  assert.equal(glass.uniforms.reflectionEnabled.value,1)
  raw.info.render.frame++;cached=false;fail=true
  assert.throws(()=>draw(a),/missed frame/)
  raw.info.render.frame++;cached=true;fail=false;draw(a)
  assert.equal(renders,5)
  assert.equal(glass.uniforms.reflectionMap.value,texture)
  glass.dispose();water.dispose()
  assert.equal(glass.uniforms.reflectionMap.value,null)
  assert.throws(()=>planarReflection({height:0,aspect:0}),/aspect/)
})
