// SPDX-License-Identifier: MIT
// Verify that the single-file shuttle works both without DOM and over file://.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import * as T from 'three'
import {build} from 'esbuild'
import {launch} from '../chrome.mjs'

const [out,src]=process.argv.slice(2)
assert(out,'node scripts/inspection/coach-preview.mjs new-qa-folder [isolated-model-folder]')
const meta=JSON.parse(readFileSync(join(src??'content/vehicles','coach.json'),'utf8'))
const file=readFileSync(join(src??'public/models','coach.glb.gz'))
assert.equal(meta.sha256,createHash('sha256').update(file).digest('hex'))
const data=gunzipSync(file),buffer=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)
const {scene}=await new GLTFLoader().parseAsync(buffer,'')
scene.updateMatrixWorld(true)
const report={parts:scene.children.length,faces:0,bytes:file.length,clear:0,obstructed:[],views:{}}
for(const o of scene.children){
  assert(o.isMesh)
  const g=o.geometry,entry=meta.parts[o.name]
  report.faces+=g.index.count/3
  assert.equal(g.index.count/3,entry.triangles)
  assert.equal(g.attributes._ws_pbr.itemSize,2)
  assert.equal(g.attributes._ws_pbr.normalized,true)
  assert(o.material.vertexColors&&!o.material.map)
  assert.equal(o.material.transparent,o.name.startsWith('glass'))
  assert(o.position.distanceTo(new T.Vector3(...entry.pivot))<1e-6)
  for(let i=0;i<g.attributes.normal.count;i++)
    assert(Math.abs(new T.Vector3().fromBufferAttribute(g.attributes.normal,i).length()-1)<1e-5)
  if(o.name in meta.hubs){
    assert.deepEqual(o.position.toArray(),meta.hubs[o.name])
    const bounds=new T.Box3().setFromBufferAttribute(g.attributes.position)
    for(const d of [-bounds.min.y,-bounds.min.z,bounds.max.y,bounds.max.z])assert(Math.abs(d-meta.wheelRadius)<.002)
    const sample=new T.Vector3(),p=g.attributes.position
    for(let j=0;j<p.count;j++){
      sample.fromBufferAttribute(p,j)
      assert(Math.hypot(sample.y,sample.z)<meta.wheelRadius+.001)
    }
  }
}
assert.equal(report.faces,meta.triangles)
assert.equal(report.faces,meta.sourceTriangles-meta.driverRemoved+meta.addedTriangles+meta.wheelArchDelta+meta.doorDelta)
assert(scene.getObjectByName('glassFront').material.opacity<.12)
assert.deepEqual(scene.getObjectByName('steering').position.toArray(),meta.steeringPivot)
assert(Math.abs(new T.Vector3(...meta.steeringAxis).length()-1)<1e-6)
// Both entry passages must open through the actual shell. A painted
// cut-out covering up a solid inner skin cannot pass this test.
for(const side of [-1,1]){
  const open=scene.children.filter(o=>o.userData.ws_door?.side!==side)
  for(const y of [.79,1.12,1.32,1.58,1.85,2.08,2.48])
    for(const z of [-3.735,-3.395,-3.08]){
      const ray=new T.Raycaster(new T.Vector3(side*1.7,y,z),new T.Vector3(-side,0,0),0,.878)
      assert.equal(ray.intersectObjects(open).length,0,'sealed door '+side+' at '+y+' '+z)
      assert(ray.intersectObjects(scene.children).length>0,'missing closed door')
    }
}
const eye=new T.Vector3(...meta.eye)
for(const x of [-.31,-.15,0,.15,.31])
  for(const y of [-.23,-.1,0,.1,.22]){
    const ray=new T.Raycaster(eye,new T.Vector3(x,y,-1).normalize(),0,5)
    const hits=ray.intersectObjects(scene.children)
    const blocked=hits.find(h=>!h.object.material.transparent)
    if(blocked)report.obstructed.push({x,y,name:blocked.object.name,face:blocked.faceIndex,p:blocked.point.toArray()})
    else report.clear++
  }
// Seat height is the cushion surface, not a hip or eye marker.
const seat=new T.Vector3(...meta.seat)
const rest=new T.Raycaster(seat.clone().add(new T.Vector3(0,.08,0)),new T.Vector3(0,-1,0),0,.16)
const pad=rest.intersectObjects(scene.children)[0]
assert(pad&&pad.object.name==='cockpit'&&Math.abs(pad.point.y-seat.y)<.004)
const screen=meta.dashboard
for(const x of [-.47,0,.47])for(const y of [-.47,0,.47]){
  const p=new T.Vector3(...screen.center)
  p.x+=x*screen.size[0]
  p.y+=y*screen.size[1]*screen.normal[2]
  p.z-=y*screen.size[1]*screen.normal[1]
  const ray=new T.Raycaster(eye,p.clone().sub(eye).normalize(),0,p.distanceTo(eye))
  assert.equal(ray.intersectObjects(scene.children).filter(h=>!h.object.material.transparent).length,0,'obscured dashboard '+x+'/'+y)
}
const player=gunzipSync(readFileSync('public/models/player.bin.gz')).toString('base64')
const result=await build({stdin:{resolveDir:process.cwd(),contents:`
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {createAvatar} from './src/view/avatar'
import {mountCoach} from './src/view/vehicle/coach'
import {steeringTurn} from './src/systems/cabin'
const source="${data.toString('base64')}",spec=${JSON.stringify(meta)}
async function show(){
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  renderer.setSize(1152,704)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.12
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,1152/704,.025,140)
  scene.background=new T.Color(0xc5d8e8)
  scene.fog=new T.Fog(0xc5d8e8,12,48)
  function box(size,p,color){
    const o=new T.Mesh(new T.BoxGeometry(...size),new T.MeshStandardMaterial({color}))
    o.position.fromArray(p);o.receiveShadow=true;scene.add(o)
  }
  box([90,.2,140],[0,-.1,0],0x6c7376)
  for(const side of [-1,1]){
    box([.1,.003,130],[side*3,.001,0],0xd7d3bc)
    box([30,.16,130],[side*19,.035,0],0x9caaa0)
    for(let i=3;i<=9;i++){
      box([.7,3.4,.7],[side*5.35,1.72,-i*4],0x506558)
      box([.09,1.4,.23],[side*3.85,.7,-i*4],0xebe3d0)
      box([.1,.25,.24],[side*3.85,1.15,-i*4],0xd29c39)
    }
  }
  for(let j=0;j<15;j++)box([.1,.003,1.8],[.75,.001,-5-j*4],0xddd3a5)
  scene.add(new T.HemisphereLight(0xf9fcff,0x999b95,2.05))
  const sun=new T.DirectionalLight(0xfff1dc,2.9)
  sun.position.set(-4,7,-4);sun.castShadow=true;sun.shadow.mapSize.set(1536,1536)
  Object.assign(sun.shadow.camera,{top:6,bottom:-6,left:-6,right:6,near:.1,far:25})
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.016
  scene.add(sun)
  const data=Uint8Array.from(atob(source),c=>c.charCodeAt(0))
  const {scene:model}=await new GLTFLoader().parseAsync(data.buffer,'')
  model.traverse(o=>{if(o.isMesh){
    o.castShadow=!o.material.transparent;o.receiveShadow=o.castShadow
    if(o.material.transparent)o.material.depthWrite=false
  }})
  scene.add(model)
  const rigSpec={...spec,wheelbase:spec.axleLength,cabin:spec}
  const render=mountCoach(model,'coach',rigSpec)
  const avatar=createAvatar(Uint8Array.from(atob("${player}"),c=>c.charCodeAt(0)).buffer)
  await avatar.ready
  scene.add(avatar.root)
  document.body.appendChild(renderer.domElement)
  window.preview=(eye,at,fov,steer,pose,door=0)=>{
    const vehicle={steer,wheelTravel:steer*2,frontTravel:steer*2.05,odometer:72.9,lastBell:-200,speed:5.79}
    const state={tick:7,hour:16.4,vehicles:{coach:vehicle},actor:{riding:pose?'coach':null,
      motion:{brake:false,forward:1},transition:door?{host:'coach',kind:'mount',index:50,duration:100,side:door}:undefined}}
    const angle=steeringTurn(rigSpec,vehicle)
    const reflect=p=>[2*spec.seat[0]-p[0],p[1],p[2]]
    const a=new T.Vector3(...spec.steeringAxis),c=new T.Vector3(...spec.steeringPivot)
    const spin=p=>new T.Vector3(...p).sub(c).applyAxisAngle(a,angle).add(c).toArray()
    const ride={seat:spec.seat,leftGrip:spin(reflect(spec.grip)),rightGrip:spin(spec.grip),leftRest:reflect(spec.foot),rightRest:spec.foot}
    avatar.root.visible=!!pose
    avatar.firstPerson(pose==='first')
    for(let j=0;j<25;j++)avatar.update({time:j/90,dt:1/90,speed:4,strafe:0,action:'ride',grounded:true,
      vertical:0,contact:1,steer,carry:null,held:null,charge:0,release:0,pitch:0,still:0,ride})
    // Pose-only preview on engines where the generic two-wheel ride
    // animation still automatically equips a helmet.
    avatar.rig.helmet.visible=false
    const err=['L','R'].map(k=>{
      const hand=avatar.rig['hand'+k]
      const palm=new T.Vector3(0,-.071,0).applyQuaternion(hand.quaternion).add(hand.position)
      palm.y-=.039 // Same marker as the engine's rider-grip regression.
      return palm.distanceTo(new T.Vector3(...(k==='L'?ride.leftGrip:ride.rightGrip)))
    })
    camera.fov=fov;camera.updateProjectionMatrix()
    camera.position.fromArray(eye);camera.lookAt(...at)
    render(state,camera.position)
    renderer.render(scene,camera)
    return {readout:model.getObjectByName('CoachDisplay')?.userData.readout,palm:err,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}
  }
}
show()`},bundle:true,write:false,format:'iife',minify:true})
mkdirSync(out)
const pageFile=join(out,'preview.html')
writeFileSync(pageFile,'<!doctype html><meta charset="utf-8"><style>body{margin:0;cursor:none}</style><body><script>'+
  result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>')
const browser=await launch()
try{
  const page=await browser.newPage({viewport:{width:1152,height:704},offline:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',entry=>{if(entry.type()==='error')errors.push(entry.text())})
  await page.goto(pathToFileURL(pageFile).href)
  await page.waitForFunction(()=>typeof window.preview==='function',null,{timeout:12000}).catch(e=>{
    throw Error(errors.join('\n')||String(e))
  })
  await page.mouse.move(-10,-10)
  const views={
    front:[[-8.15,2.85,-9.5],[0,1.54,-.34],35,.25],
    rear:[[7.9,3.1,8.54],[0,1.42,.52],38,-.3],
    cab:[meta.eye,[-.49,1.45,-5.33],76,0],
    driver:[[-8.15,2.85,-9.5],[0,1.54,-.34],35,.045,'third'],
    position:[[.83,1.96,-2.59],[-.43,1.43,-3.37],67,0,'third'],
    hands:[meta.eye,[-.49,1.17,-5.33],76,0,'first'],
    turning:[meta.eye,[-.49,1.25,-5.33],76,.085,'first'],
    left:[[-3.9,1.5,-3.46],[-.4,1.48,-3.395],58,0,null,-1],
    right:[[3.9,1.5,-3.46],[.4,1.48,-3.395],58,0,null,1],
    close:[[-2.5,2.13,-6.54],[-.45,1.72,-3.4],39,0,'third'],
    seat:[[.83,1.96,-2.59],[-.43,1.43,-3.37],67,-.35],
    axle:[[-2.94,.65,-3.46],[-1.135,.58,-2.328],43,-.34]
  }
  for(const [name,params] of Object.entries(views)){
    report.views[name]=await page.evaluate(args=>window.preview(...args),params)
    await page.screenshot({path:join(out,name+'.jpg'),quality:94})
  }
  assert.deepEqual(report.views.hands.readout,{speed:21,mode:'D',time:'16:24'})
  for(const view of ['driver','hands','turning','position'])assert(Math.max(...report.views[view].palm)<.004,'missed steering rim '+view)
  assert.deepEqual(errors,[])
  writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2))
  console.log(report)
  assert.equal(report.obstructed.length,0,'inspect opaque fragments in the driver field')
}finally{await browser.close()}
