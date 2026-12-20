// SPDX-License-Identifier: MIT
import * as T from 'three'
import {toCreasedNormals} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {gunzipSync} from 'fflate'

const $=s=>document.querySelector(s)
const {report,models,credits}=JSON.parse($('#evidence').textContent)
const viewport=$('#viewport'),canvas=$('canvas'),mobile=matchMedia('(max-width:880px)')
const number=n=>n.toLocaleString('en-US'),pct=n=>(n*100).toFixed(n<.01?2:1)+'%'
let choice=0,proposed='mid',active=1,wire=false
const names=['Blender 原件','当前导出','按部件减面']
let yaw=.56,tilt=.45,zoom=1
const activeIndices=()=>mobile.matches?[active]:[0,1,2]

function init(){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true})
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2))
  renderer.setClearColor(0,0)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const scenes=new Map()
  const camera=new T.OrthographicCamera(-1,1,1,-1,.02,24)
  function getStage(id){
    if(scenes.has(id))return scenes.get(id)
    const model=models[choice][id],scene=new T.Scene()
    const raw=gunzipSync(Uint8Array.from(atob(model.data),c=>c.charCodeAt(0)))
    const v=model.size,positions=new Float32Array(raw.buffer,raw.byteOffset,v*3)
    const colors=new Uint8Array(raw.buffer,raw.byteOffset+v*12,v*3)
    const idx=new Uint16Array(raw.buffer,raw.byteOffset+v*16,model.triangles*3)
    const p=new Float32Array(v*3),rgb=new Float32Array(v*3)
    const color=new T.Color()
    for(let i=0;i<positions.length;i+=3){
      p[i]=positions[i];p[i+1]=positions[i+2];p[i+2]=-positions[i+1]
      color.setRGB(colors[i]/255,colors[i+1]/255,colors[i+2]/255,T.SRGBColorSpace).toArray(rgb,i)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('color',new T.BufferAttribute(rgb,3))
    g.setIndex(new T.BufferAttribute(idx,1))
    const geo=toCreasedNormals(g,.73)
    g.dispose()
    const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.69,metalness:.047,
      polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1,side:T.DoubleSide})
    const modelMesh=new T.Mesh(geo,material)
    modelMesh.castShadow=true;modelMesh.receiveShadow=true
    const edge=new T.Mesh(geo,new T.MeshBasicMaterial({wireframe:true,color:0x0a312d,transparent:true,opacity:.62}))
    const ground=new T.Mesh(new T.PlaneGeometry(20,20),new T.ShadowMaterial({opacity:.31,color:0x293b33}))
    ground.rotation.x=-Math.PI*.5;ground.position.y=-.002;ground.receiveShadow=true
    const sky=new T.HemisphereLight(0xfffdf4,0xbecac5,1.96)
    const key=new T.DirectionalLight(0xfff2d9,2.03)
    key.position.set(3.1,7,4.5);key.castShadow=true
    key.shadow.mapSize.setScalar(1024)
    key.shadow.radius=5.5;key.shadow.bias=-.00018;key.shadow.normalBias=.0019
    Object.assign(key.shadow.camera,{left:-1.53,right:1.53,top:1.53,bottom:-1.53,near:.3,far:14})
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.autoUpdate=false;key.shadow.needsUpdate=true
    const rim=new T.DirectionalLight(0xd0eaff,1.1)
    rim.position.set(-4,3,-6)
    scene.add(ground,sky,key,rim,modelMesh,edge)
    const entry={scene,edge,dispose(){
      key.shadow.dispose();geo.dispose();ground.geometry.dispose();ground.material.dispose()
      material.dispose();edge.material.dispose()
    }}
    scenes.set(id,entry);return entry
  }
  return {
    clear(){for(const s of scenes.values())s.dispose();scenes.clear()},
    render(keys){
      const width=viewport.clientWidth,height=viewport.clientHeight
      if(!width||!height)return
      renderer.setSize(width,height,false)
      renderer.setScissorTest(false)
      renderer.clear()
      renderer.setScissorTest(true)
      const visible=activeIndices(),cell=width/visible.length
      const shift=height<377?.102:.078
      const half=Math.max(1.38,1.00*cell/height)/zoom
      const distance=5.5
      camera.position.set(distance*Math.cos(tilt)*Math.sin(yaw),.425+distance*Math.sin(tilt),distance*Math.cos(tilt)*Math.cos(yaw))
      camera.lookAt(0,.425,0)
      camera.left=-half;camera.right=half;camera.top=half*height/cell*(1+shift);camera.bottom=-half*height/cell*(1-shift)
      camera.updateProjectionMatrix()
      visible.forEach((n,i)=>{
        const x=Math.round(cell*i),w=Math.round(cell*(i+1))-x
        renderer.setViewport(x,0,w,height);renderer.setScissor(x,0,w,height)
        const {scene,edge}=getStage(keys[n])
        edge.visible=wire
        renderer.render(scene,camera)
      })
      renderer.setScissorTest(false)
    }
  }
}
let preview
try{preview=init()}catch{canvas.hidden=true;$('#fallback').hidden=false}
let raf=0
const draw=()=>{
  if(raf)return
  raf=requestAnimationFrame(()=>{raf=0;preview?.render(['source','current',proposed])})
}
const buttons=(nodes,id)=>nodes.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===id)))
const tabs=Array.from(document.querySelectorAll('.modes button'))
tabs.forEach((tab,i)=>tab.onclick=()=>{active=i;show()})
const collection=report.templates.map((entry,i)=>{
  const b=document.createElement('button')
  b.textContent=entry.name
  b.onclick=()=>{choice=i;preview?.clear();reset();show()}
  $('#models').appendChild(b)
  return b
})
function show(){
  buttons(tabs,active);buttons(collection,choice)
  buttons([$('#mid'),$('#near')],Number(proposed==='near'))
  const data=report.templates[choice],list=[data.variants.source,data.variants.current,data.variants[proposed]]
  const section=(row,idx)=>'<section class="'+(idx===active?'active':'')+'">'+row+'</section>'
  $('#caseCount').textContent=data.instances+' 套 · '+data.instances*4+' 把椅子'
  $('#caseId').textContent='西园 / 共享网格 '+data.master
  $('.legend').innerHTML=list.map((m,i)=>section('<h2>'+names[i]+'</h2><span class="small">'+number(m.triangles)+' 面 / 套</span>',i)).join('')
  const stat=(n,title,style='')=>'<div class="metric"><span>'+title+'</span><strong class="'+style+'">'+pct(n).slice(0,-1)+'<small>%</small></strong></div>'
  $('#readout').innerHTML=list.map((m,i)=>section(stat(m.metrics.topOverlap,'椅壳投影重合率')+stat(m.metrics.mean,'整体轮廓重合率','neutral'),i)).join('')
  const savings=list[1].triangles-list[2].triangles
  const note=proposed==='mid'?(savings?'按部件减面每套节省 '+number(savings)+' 个三角面':'按部件减面使用相同面数')+'，四把椅子的椅面和靠背都能保留。':
    '近景保留更多弧面细节，椅壳投影重合率为 '+pct(list[2].metrics.topOverlap)+'。'
  $('#conclusion').textContent='当前导出中，每把椅子的椅壳只剩 '+data.shellWeb/(4*data.instances)+' 个三角面。'+note
  $('#trace').textContent=data.name+'共 '+data.instances+' 套。经两次配对核验，椅壳三角面从 '+number(data.shell)+' 个减少至 '+number(data.shellWeb)+' 个，保留了 '+pct(data.shellAreaWeb/data.shellArea)+' 的表面积。'
  $('#fingerprint').textContent='来源为 SCAU Four Seasons 上游版本 '+report.upstream.slice(0,8)+'。校园游戏几何摘要 '+report.geometry.slice(0,12)+'。'
  $('#gesture').textContent=mobile.matches?'单指旋转 · 双指缩放':'拖动同步旋转 · 滚轮缩放'
  draw()
}
$('#credits').textContent=credits
$('#mid').onclick=()=>{proposed='mid';active=2;show()}
$('#near').onclick=()=>{proposed='near';active=2;show()}
$('#wire').onclick=()=>{$('#wire').setAttribute('aria-pressed',String(wire=!wire));draw()}
function reset(){yaw=.56;tilt=.45;zoom=1;draw()}
$('#reset').onclick=reset
canvas.ondblclick=reset
const fingers=new Map()
const spread=()=>{const [a,b]=Array.from(fingers.values());return !b?0:Math.hypot(a.x-b.x,a.y-b.y)}
const scale=factor=>{zoom=Math.max(.76,Math.min(2.28,zoom*factor));draw()}
function spin(u,v){yaw+=u;tilt=Math.max(.05,Math.min(1.52,tilt+v));draw()}
canvas.onpointerdown=event=>{
  canvas.setPointerCapture(event.pointerId);fingers.set(event.pointerId,{x:event.clientX,y:event.clientY})
}
canvas.onpointermove=event=>{
  if(!fingers.has(event.pointerId))return
  const before=spread(),prior=fingers.get(event.pointerId)
  fingers.set(event.pointerId,{x:event.clientX,y:event.clientY})
  if(fingers.size===1)spin((prior.x-event.clientX)*.009,(event.clientY-prior.y)*.007)
  else if(before>1)scale(spread()/before)
}
canvas.onpointercancel=canvas.onpointerup=canvas.onlostpointercapture=e=>fingers.delete(e.pointerId)
canvas.addEventListener('wheel',e=>{e.preventDefault();scale(Math.exp(-e.deltaY*.0017))},{passive:false})
canvas.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','+','-','='].includes(e.key))return
  e.preventDefault()
  if(e.key==='Home')return reset()
  if(e.key.length===1)return scale(e.key==='-'?.9:1.1)
  spin(e.key==='ArrowLeft'?-.17:e.key==='ArrowRight'?.17:0,e.key==='ArrowUp'?.12:e.key==='ArrowDown'?-.12:0)
}
$('#method').onclick=()=>$('#detail').showModal()
$('#close').onclick=()=>$('#detail').close()
$('#report').onclick=()=>{
  const a=document.createElement('a')
  a.download='西园桌椅减面对照.json'
  a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
new ResizeObserver(draw).observe(viewport)
mobile.addEventListener('change',show)
show()
