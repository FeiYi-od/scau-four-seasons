// SPDX-License-Identifier: MIT
// Validate source and fitted cabins in Node and a network-disabled browser.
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

const [out,key="wagon",src,mode]=process.argv.slice(2)
assert(out&&/^[a-z][a-z0-9-]*$/.test(key)&&(!mode||mode==='source'),'node scripts/inspection/street-preview.mjs new-qa-folder MODEL [isolated-folder|-] [source]')
const meta=JSON.parse(readFileSync(join(src&&src!=='-'?src:'content/vehicles',key+'.json'),'utf8'))
const file=readFileSync(join(src&&src!=='-'?src:'public/models',key+'.glb.gz'))
assert.equal(meta.sha256,createHash('sha256').update(file).digest('hex'))
const data=gunzipSync(file),buffer=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)
const {scene}=await new GLTFLoader().parseAsync(buffer,'')
scene.updateMatrixWorld(true)
const report={parts:scene.children.length,faces:0,bytes:file.length,clear:0,obstructed:[],views:{},open:0,hood:[],roadFromAxle:[]}
assert.equal(meta.modelId,key)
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
assert.equal(report.faces,meta.sourceTriangles+meta.addedTriangles-(meta.replacedTriangles??0))
assert(scene.getObjectByName('glassFront').material.opacity<.12)
const raw=mode==='source'
if(!raw){
  assert.deepEqual(scene.getObjectByName('steering').position.toArray(),meta.steeringPivot)
  for(const side of [-1,1]){
    const open=scene.children.filter(o=>o.userData.ws_door?.side!==side)
    for(let i=0;i<4;i++)for(const z of [-.57,-.39,-.18,.04,.16]){
      const y=meta.steps[0][1]+.11+.199*i
      const ray=new T.Raycaster(new T.Vector3(side*1.54,y,z),new T.Vector3(-side,0,0),0,.858)
      assert.equal(ray.intersectObjects(open).length,0,'sealed door '+side+' at '+y+' '+z)
      assert(ray.intersectObjects(scene.children).length>0,'missing closed door '+side+' at '+y+' '+z)
    }
    const leaf=scene.children.filter(o=>o.userData.ws_door?.side===side)
    assert.equal(leaf.length,2)
    for(const o of leaf){
      const hinge=new T.Vector3(...meta.door.hinge)
      hinge.x*=side
      assert(o.position.distanceTo(hinge)<.0001,'different glass/skin pivots')
      assert.equal(o.userData.ws_door.yaw,side*meta.door.yaw)
      o.rotation.y=o.userData.ws_door.yaw
    }
    scene.updateMatrixWorld(true)
    // Cast through the real open leaf as well. Removing an entire side
    // node only for the aperture test could otherwise hide a bad pivot.
    for(const h of [.17,.33,.52,.68])for(const z of [-.29,-.14,.008,.135]){
      const eye=new T.Vector3(side*1.36,meta.steps[0][1]+h,z)
      const ray=new T.Raycaster(eye,new T.Vector3(-side,0,0),0,.656)
      const hits=ray.intersectObjects(scene.children)
      assert(!hits.length,'hinge blocks entry '+side+' '+z+' '+h+' '+hits[0]?.object.name)
      report.open++
    }
    for(const o of leaf)o.rotation.y=0
    scene.updateMatrixWorld(true)
  }
}
// Keep the extended near-hood rays in the record. The long silver
// saloon's own bonnet legitimately fills its lowest sight line.
const eye=new T.Vector3(...meta.eye)
function solid(x,y){
  const ray=new T.Raycaster(eye,new T.Vector3(x,y,-1).normalize(),0,5)
  return ray.intersectObjects(scene.children).find(h=>!h.object.material.transparent)
}
for(const x of [-.31,-.15,0,.15,.31]){
  for(const y of [-.18,-.1,0,.1,.22]){
    const hit=solid(x,y)
    if(hit)report.obstructed.push({x,y,name:hit.object.name,face:hit.faceIndex,p:hit.point.toArray()})
    else report.clear++
  }
  const low=solid(x,-.23)
  if(low){
    report.hood.push({x,p:low.point.toArray(),face:low.faceIndex,name:low.object.name})
    assert(low.object.name==='body'&&low.point.z< -1.5&&low.point.y<1,'unexpected near obstruction')
  }
  // First point on a horizontal road visible just beyond the body.
  let a=0,b=.85
  for(let i=0;i<11;i++){
    const y=(a+b)/2
    if(solid(x,-y))b=y
    else a=y
  }
  assert(a>.18)
  report.roadFromAxle.push(+((eye.y/a)-eye.z).toFixed(3))
}
// Seat height is the cushion surface, not a hip or eye marker.
if(!raw){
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
}
const player=gunzipSync(readFileSync('public/models/player.bin.gz')).toString('base64')
const result=await build({stdin:{resolveDir:process.cwd(),contents:`
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {createAvatar} from './src/view/avatar'
import {mountCoach} from './src/view/vehicle/coach'
import {steeringTurn,rimGrip} from './src/systems/cabin'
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
  const render=${raw} ? (()=>{}) : mountCoach(model,'coach',rigSpec)
  const avatar=createAvatar(Uint8Array.from(atob("${player}"),c=>c.charCodeAt(0)).buffer)
  await avatar.ready
  scene.add(avatar.root)
  document.body.appendChild(renderer.domElement)
  window.preview=(eye,at,fov,steer,pose,door=0,swing=1)=>{
    const vehicle={steer,wheelTravel:steer*2,frontTravel:steer*2.05,odometer:72.9,lastBell:-200,speed:5.79}
    const state={tick:7,hour:16.4,vehicles:{coach:vehicle},actor:{riding:pose?'coach':null,
      motion:{brake:false,forward:1},transition:door?{host:'coach',kind:'mount',index:50,duration:100,side:door,swing}:undefined}}
    const angle=steeringTurn(rigSpec,vehicle)
    const reflect=p=>[2*spec.seat[0]-p[0],p[1],p[2]]
    const a=new T.Vector3(...spec.steeringAxis),c=new T.Vector3(...spec.steeringPivot)
    const spin=p=>{
      const {turn,lift}=rimGrip(angle,p[0]<spec.seat[0]?-1:1)
      return new T.Vector3(...p).sub(c).applyAxisAngle(a,turn).add(c).addScaledVector(a,lift).toArray()
    }
    const ride={seat:[0,spec.seat[1],0],cabin:{steps:spec.steps},leftGrip:spin(reflect(spec.grip)),rightGrip:spin(spec.grip),leftRest:reflect(spec.foot),rightRest:[...spec.foot]}
    avatar.root.position.set(spec.seat[0],0,spec.seat[2])
    for(const k of ['leftGrip','rightGrip','leftRest','rightRest']){
      ride[k][0]-=spec.seat[0]
      ride[k][2]-=spec.seat[2]
    }
    avatar.root.visible=!!pose
    avatar.firstPerson(pose==='first')
    for(let j=0;j<25;j++)avatar.update({time:j/90,dt:1/90,speed:4,strafe:0,action:'ride',grounded:true,
      vertical:0,contact:1,steer,carry:null,held:null,charge:0,release:0,pitch:0,still:0,ride})
    if(avatar.rig.helmet.visible)throw Error('helmet inside cabin')
    const err=['L','R'].map(k=>{
      const hand=avatar.rig['hand'+k]
      const palm=new T.Vector3(0,-.071,0).applyQuaternion(hand.quaternion).add(hand.position)
      palm.y-=.039 // Same marker as the engine's rider-grip regression.
      return palm.distanceTo(new T.Vector3(...(k==='L'?ride.leftGrip:ride.rightGrip)))
    })
    camera.fov=fov;camera.updateProjectionMatrix()
    camera.position.fromArray(eye);camera.lookAt(...at)
    render(state,camera.position)
    const hinges={}
    for(const node of model.children){
      const d=node.userData.ws_door
      if(!d?.yaw)continue
      if(Math.abs(node.rotation.y-(d.side===door?d.yaw*swing:0))>.0001)throw Error('stale hinge '+node.name)
      hinges[node.name]=node.rotation.y
    }
    renderer.render(scene,camera)
    const feet=['L','R'].map(k=>avatar.rig['foot'+k].position.toArray())
    return {feet,hinges,readout:model.getObjectByName('CoachDisplay')?.userData.readout,palm:err,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}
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
  const [x,y,z]=meta.eye
  const target=[x,y-.46,z-1.8]
  const front=[[-4.35,1.67,-5.02],[0,.81,-.115],34,.18]
  const position=[[.62,y+.036,.5],[x,y-.19,-.32],75,0]
  const views={
    side:[[6.3,.94,0],[0,.76,0],31,0], nose:[[0,.835,-6.5],[0,.64,-.32],26,0], aft:[[0,.95,6.5],[0,.75,.48],26,0],
    front,rear:[[4.73,1.84,5.3],[0,.81,.04],31,-.28],
    cab:[meta.eye,target,72,0],seat:position,
    ...raw?{}:{
      driver:[...front,'third'],
      position:[...position,'third'],
      hands:[meta.eye,[x,y-.78,z-1.75],74,0,'first'],
      turning:[meta.eye,[x,y-.78,z-1.75],74,.074,'first'],
      partial:[[-3.39,1.02,.48],[-.4,.85,-.12],47,0,null,-1,.815],
      left:[[-3.39,1.02,.48],[-.4,.85,-.12],47,0,null,-1],
      right:[[3.39,1.02,.48],[.4,.85,-.12],47,0,null,1],
      close:[[-1.67,1.48,-3.85],[-.45,1.02,-1.1],38,0,'third'],
      axle:[[-2.01,.42,-1.9],[-meta.track*.5,meta.wheelRadius,-meta.axleLength*.5],44,-.34],
      run:[[-.24,y+.16,6.8],[0,.55,-.35],42,.018,'third']
    }
  }
  for(const [name,params] of Object.entries(views)){
    report.views[name]=await page.evaluate(args=>window.preview(...args),params)
    await page.evaluate(()=>document.activeElement?.blur())
    await page.screenshot({path:join(out,name+'.jpg'),quality:94,animations:'disabled'})
  }
  if(!raw)for(const v of Object.values(report.views))assert.equal(Object.keys(v.hinges).length,4)
  if(!raw)assert.deepEqual(report.views.hands.readout,{speed:21,mode:'D',time:'16:24'})
  if(!raw)for(const view of ['driver','hands','turning','position']){
    assert(Math.max(...report.views[view].palm)<.015,'missed steering rim '+view)
    for(const [i,foot] of report.views[view].feet.entries()){
      const point=new T.Vector3(...foot).sub(new T.Vector3(0,.108,.076))
      const goal=new T.Vector3(...meta.foot)
      goal.x=(goal.x-meta.seat[0])*(i?1:-1)
      goal.z-=meta.seat[2]
      assert(point.distanceTo(goal)<.006,'missed pedal '+view)
    }
  }
  assert.deepEqual(errors,[])
  writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2))
  console.log(key,'clear',report.clear,'open',report.open,'road',report.roadFromAxle,'hood',report.hood.length)
  if(!raw)assert.equal(report.obstructed.length,0,'inspect opaque fragments in the driver field')
}finally{await browser.close()}
