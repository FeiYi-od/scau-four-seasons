// SPDX-License-Identifier: MIT
import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
const get=id=>document.getElementById(id)
const book=JSON.parse(get('catalog').textContent)
const choices=book.entries
const all=book.models
const canvas=get('surface'),stage=get('stage')
const pad=i=>String(i).padStart(2,'0')
const clock=s=>pad(Math.floor(s/60))+':'+pad(s%60)
const mapOf=k=>all.filter(m=>m.key===k)
const entryOf=m=>choices.find(row=>row.id===m.key)
const element=(kind,str)=>{const el=document.createElement(kind);el.textContent=str;return el}
const replace=(id,kind,rows,prep)=>get(id).replaceChildren(...rows.map((row,i)=>{const item=document.createElement(kind);prep(item,row,i);return item}))
const notes=new Map()
let renderer,camera,scene,controls,root,loader,floor,light,highlight,model,parts,shot,stamp=0,asset,active,down
const vec=p=>new THREE.Vector3(...p)
function paint(){
 if(renderer&&root)renderer.render(scene,camera)
}
function setup(){
 if(renderer)return
 renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})
 renderer.setPixelRatio(Math.min(2,devicePixelRatio||1))
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=THREE.PCFShadowMap
 scene=new THREE.Scene()
 camera=new THREE.PerspectiveCamera(40,1,.014,184)
 scene.add(new THREE.HemisphereLight(0xfffcf5,0xc1d0e5,1.7))
 light=new THREE.DirectionalLight(0xfff4de,1.94)
 light.castShadow=true
 light.shadow.mapSize.set(2048,2048)
 Object.assign(light.shadow,{bias:-.0002,normalBias:.013,radius:3.25})
 scene.add(light,light.target)
 const edge=new THREE.DirectionalLight(0xe4f3ff,.83)
 edge.position.set(5,6,-4);scene.add(edge)
 const generator=new THREE.PMREMGenerator(renderer)
 const room=new RoomEnvironment()
 scene.environment=generator.fromScene(room,.061).texture
 scene.environmentIntensity=.4
 generator.dispose();room.dispose()
 floor=new THREE.Mesh(new THREE.PlaneGeometry(140,140),new THREE.ShadowMaterial({opacity:.23,color:0x24322d}))
 floor.rotation.x=-Math.PI/2;floor.receiveShadow=true
 scene.add(floor)
 controls=new OrbitControls(camera,canvas)
 controls.enableDamping=false
 controls.enablePan=false
 controls.minPolarAngle=.024;controls.maxPolarAngle=Math.PI*.624
 controls.minDistance=.075;controls.maxDistance=94
 controls.addEventListener('change',paint)
 controls.addEventListener('start',clearSelection)
 loader=new GLTFLoader()
 resize()
}
function dispose(obj){
 const contents=new Set()
 obj.traverse(a=>{
  if(a.geometry)contents.add(a.geometry)
  if(a.material)for(const m of [a.material].flat()){
   contents.add(m)
   if(m.map){contents.add(m.map);m.map.image?.close?.()}
  }
  if(a.isInstancedMesh)a.dispose()
 })
 contents.forEach(e=>e.dispose())
}
function resize(){
 if(!renderer)return
 const w=stage.clientWidth,h=stage.clientHeight
 if(!w||!h)return
 camera.aspect=w/h
 camera.updateProjectionMatrix()
 renderer.setSize(w,h,false)
 if(root&&shot!==undefined)position(shot)
 else paint()
}
function position(i){
 if(!root)return
 shot=i
 const spec=model.shots[i]
 const eye=vec(spec.eye),look=vec(spec.aim)
 camera.position.copy(eye)
 camera.fov=spec.fov
 if(i===0){
  const box=new THREE.Box3(vec(model.bounds[0]),vec(model.bounds[1]))
  const mid=box.getCenter(new THREE.Vector3())
  const dir=eye.sub(look).normalize()
  const right=new THREE.Vector3().crossVectors(camera.up,dir).normalize()
  const up=new THREE.Vector3().crossVectors(dir,right)
  const limit=Math.tan(spec.fov*Math.PI/360)
  let wanted=0
  for(let j=0;j<8;j++){
   const v=new THREE.Vector3(...[0,1,2].map((k)=>model.bounds[(j>>k)&1][k])).sub(mid)
   wanted=Math.max(wanted,v.dot(dir)+Math.max(Math.abs(v.dot(right))/camera.aspect,Math.abs(v.dot(up)))/(limit*.875))
  }
  look.copy(mid)
  camera.position.copy(mid).addScaledVector(dir,wanted)
 }else if(camera.aspect<1.27){
  camera.fov=Math.min(81,spec.fov*(1+.35*(1.27-camera.aspect)))
 }
 camera.updateProjectionMatrix()
 controls.target.copy(look)
 controls.update()
 ;[...get('shots').children].forEach((e,j)=>e.setAttribute('aria-pressed',String(i===j)))
 hideBox();paint()
}
function clearSelection(){shot=undefined;for(const e of get('shots').children)e.setAttribute('aria-pressed','false')}
function operate(action){
 if(!root)return
 if(action==='home'){position(0);return}
 const offset=camera.position.clone().sub(controls.target)
 const s=new THREE.Spherical().setFromVector3(offset)
 switch(action){
  case 'left':s.theta-=Math.PI/12;break
  case 'right':s.theta+=Math.PI/12;break
  case 'up':s.phi-=Math.PI/15;break
  case 'down':s.phi+=Math.PI/15;break
  case 'out':s.radius*=1.22;break
  case 'in':s.radius/=1.22;break
  default:return
 }
 clearSelection()
 camera.position.setFromSpherical(s).add(controls.target)
 controls.update();paint()
}
function hideBox(){
 if(!highlight)return
 scene.remove(highlight);dispose(highlight);highlight=null
}
function inspectPart(i,snap){
 if(!parts[i])return
 const [id,name,room,role,node,first,instance,faces,lo,hi]=parts[i]
 const label=get('pieceinfo')
 const volume=new THREE.Box3(vec(lo),vec(hi))
 const size=volume.getSize(new THREE.Vector3())
 label.textContent=room+' · '+size.toArray().map(v=>v.toFixed(2)).join(' × ')+' 米 · '+faces.toLocaleString('zh-CN')+' 面 · '+id
 if(!snap||!root)return
 hideBox()
 highlight=new THREE.Box3Helper(volume.expandByScalar(.012),0xd86a23)
 highlight.material.depthTest=false;highlight.renderOrder=7;scene.add(highlight)
 if(snap==='near'){
  const c=volume.getCenter(new THREE.Vector3())
  const r=size.length()*.832
  const n=Math.max(.29,r/(Math.tan(THREE.MathUtils.degToRad(22))*Math.min(camera.aspect,1)))
  camera.position.copy(c).add(new THREE.Vector3(-.26,.23,1).normalize().multiplyScalar(n))
  camera.fov=44;camera.updateProjectionMatrix();controls.target.copy(c);controls.update()
 }
 clearSelection()
 paint()
}
function pick(ev){
 if(!root||!down||Math.hypot(ev.clientX-down[0],ev.clientY-down[1])>4||ev.button!==0)return
 const r=canvas.getBoundingClientRect()
 const xy=new THREE.Vector2((ev.clientX-r.left)/r.width*2-1,1-2*(ev.clientY-r.top)/r.height)
 const ray=new THREE.Raycaster();ray.setFromCamera(xy,camera)
 const hits=ray.intersectObject(root,true)
 const obj=hits.find(h=>!h.object.material.transparent)??hits[0]
 if(!obj)return
 const data=obj.object.userData
 const uid=data.sourceIds?.[obj.instanceId??0]??data.sourceSpans?.find(([n,count])=>n<=obj.faceIndex&&n+count>obj.faceIndex)?.[2]
 const i=parts.findIndex(p=>p[0]===uid)
 if(i<0)return
 get('piece').selectedIndex=i;get('parts').open=true
 inspectPart(i,'highlight');get('partlabel').textContent='已选 · '+parts[i][1]
}
function setupSource(entry){
 const links=[...entry.refs]
 replace('sources','a',links,(a,l)=>{
  const url=new URL(l.url)
  if(l.from!=null)url.searchParams.set('t',l.from)
  a.href=url.href;a.target='_blank';a.rel='noreferrer noopener'
  a.append(element('span',l.detail),element('span',l.from!=null?clock(l.from)+' ↗':'↗'))
  a.lastElementChild.className='time'
  a.setAttribute('aria-label',a.textContent.replace('↗','')+'，在新标签页打开')
 })
}
function viewLabels(m){
 const info=entryOf(m),k=choices.indexOf(info)
 document.title=m.title+' · 五山校园模型审阅'
 get('title').textContent=info.title
 get('phase').textContent=(info.mode==='history'?'历史资料':book.draft?'草稿':'局部预审')+'　/　'+m.period
 get('summary').textContent=info.observed
 get('edition').textContent=m.about
 get('doubt').textContent=info.unknown
 get('indexMark').textContent=pad(k+1)+' / '+pad(choices.length)
 get('location').value=m.key
 for(const e of get('places').children)e.setAttribute('aria-current',String(e.dataset.key===m.key))
 const variants=mapOf(m.key)
 const old=get('models').contains(document.activeElement)
 replace('models','button',variants.length>1?variants:[],(b,v)=>{
  b.textContent=v.title.split(' · ').at(-1)
  b.setAttribute('aria-pressed',String(v===m))
  b.onclick=()=>go(v.id)
 })
 if(old)get('models').querySelector('[aria-pressed="true"]')?.focus()
 replace('shots','button',m.shots,(b,s,i)=>{b.textContent=s.name;b.onclick=()=>position(i)})
 get('sizes').textContent=m.objects+' 个构件　/　'+m.triangles.toLocaleString('zh-CN')+' 面　/　'+Math.round(m.bytes/1024)+' KiB'
 get('parts').open=false
 get('partlabel').textContent='查看构件'
 replace('piece','option',parts,(o,p,i)=>{o.value=i;o.textContent=pad(i+1)+' · '+p[1]+'  /  '+p[3]})
 inspectPart(0,false);setupSource(info)
}
function lockView(lock){
 document.querySelectorAll('#shots button,.tools button,#inspect').forEach(b=>b.disabled=lock)
 canvas.setAttribute('aria-busy',String(lock))
}
async function show(id){
 const want=all.find(m=>m.id===id)||all[0]
 const ticket=++stamp
 if(root){scene.remove(root);dispose(root);root=null}
 if(renderer)renderer.clear()
 if(asset){URL.revokeObjectURL(asset);asset=null}
 if(dialog.open)dialog.close()
 get('export').removeAttribute('href');get('export').hidden=true
 get('state').textContent='正在打开'+want.title
 get('retry').hidden=true
 model=want;parts=book.objects[all.indexOf(model)]
 hideBox();viewLabels(model);lockView(true)
 try{
  const blob=new Blob([Uint8Array.from(atob(get('packed-'+model.id).textContent),ch=>ch.charCodeAt(0))])
  const bytes=await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  if(ticket!==stamp)return
  asset=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}))
  get('export').href=asset;get('export').download=want.id+'.glb';get('export').hidden=false
  setup()
  const glb=await loader.parseAsync(bytes,'')
  if(ticket!==stamp){dispose(glb.scene);return}
  root=glb.scene
  root.traverse(m=>{
   if(!m.isMesh)return
   const set=m.material
   m.castShadow=!set.transparent&&set.name!=='Wushan / light'
   m.receiveShadow=!set.transparent
   if(set.transparent)set.depthWrite=false
   if(set.map)set.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  })
  scene.add(root)
  const bbox=new THREE.Box3(vec(model.bounds[0]),vec(model.bounds[1]))
  const scale=bbox.getSize(new THREE.Vector3()).length()*.667
  const p=bbox.getCenter(new THREE.Vector3())
  light.target.position.copy(p)
  light.position.copy(p).addScaledVector(new THREE.Vector3(-.57,1,.92),scale*2)
  Object.assign(light.shadow.camera,{left:-scale,right:scale,top:scale,bottom:-scale,near:.04,far:scale*6+6})
  light.shadow.camera.updateProjectionMatrix()
  floor.position.y=bbox.min.y-.014
  position(0)
  get('state').textContent='';lockView(false)
 }catch(e){
  if(ticket!==stamp)return
  get('state').textContent=asset?'请使用支持 WebGL 2 的浏览器，或保存 GLB 后用 Blender 查看。':'请使用新版浏览器重新打开文件。也可查看下方实拍来源。'
  get('retry').hidden=false
  console.error(e)
 }
}
function go(id){if(id!==model?.id)location.hash=id;else position(0)}
get('retry').onclick=()=>show(model.id)
get('piece').onchange=ev=>{inspectPart(ev.target.selectedIndex,'highlight');get('partlabel').textContent='已选 · '+parts[ev.target.selectedIndex][1]}
get('inspect').onclick=()=>{inspectPart(get('piece').selectedIndex,'near');canvas.focus()}
get('location').onchange=e=>go(mapOf(e.target.value)[0].id)
document.querySelectorAll('[data-op]').forEach(b=>b.onclick=()=>operate(b.dataset.op))
canvas.addEventListener('keydown',ev=>{
 const key={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down','+':'in','=':'in','-':'out',Home:'home'}[ev.key]
 if(!key||ev.ctrlKey||ev.metaKey||ev.altKey)return
 ev.preventDefault();operate(key)
})
canvas.addEventListener('pointerdown',ev=>{down=[ev.clientX,ev.clientY]})
canvas.addEventListener('pointerup',pick)
const dialog=get('comment')
get('review').onclick=()=>{
 active=model
 const prev=notes.get(active.id)
 get('decision').value=prev?.action??'needs-location'
 get('remark').value=prev?.text??''
 get('which').textContent=active.title+' · '+active.period
 dialog.showModal()
}
function remember(){notes.set(active.id,{action:get('decision').value,text:get('remark').value})}
dialog.addEventListener('close',remember)
get('save').onclick=()=>{
 remember()
 const changes={schema:1,model:active.id,sha256:active.sha256,source:active.sources[0].label,...notes.get(active.id)}
 const file=new Blob([JSON.stringify(changes,null,2)+'\n'],{type:'application/json;charset=utf-8'})
 const link=document.createElement('a')
 link.href=URL.createObjectURL(file);link.download=active.id+'.review.json';link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),15000)
}
get('count').textContent=choices.length+' 组　/　'+all.length+' 件'
replace('location','option',choices,(o,e)=>{o.value=e.id;o.textContent=e.title})
replace('places','button',choices,(b,e,i)=>{
 b.append(element('span',pad(i+1)),element('span',e.title))
 b.firstChild.className='num';b.dataset.key=e.id
 b.onclick=()=>go(mapOf(e.id)[0].id)
})
new ResizeObserver(resize).observe(stage)
addEventListener('hashchange',()=>show(location.hash.slice(1)))
show(location.hash.slice(1))
