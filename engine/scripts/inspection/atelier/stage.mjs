// SPDX-License-Identifier: MIT
// Browser half of turnaround.mjs. Bind the live atlas, material, fine hair,
// neck and jersey through exactly the same path as a resident on campus.
import {BufferAttribute,DirectionalLight,Euler,Group,HemisphereLight,MeshBasicMaterial,
  OrthographicCamera,Scene,Vector3,WebGLRenderer} from 'three'
import {basePortrait} from '@game/content/portrait'
import {readCage} from '@game/view/atelier/cage'
import {faceSurface,eyeLevel,frontOffset,proportion} from '@game/view/atelier/surface'
import {complexion} from '@game/view/atelier/fibre'
import {bindHead} from '@game/view/atelier/model'
import {neckline,prepareBody} from '@game/view/atelier/join'
import {makeHuman} from '@game/view/avatar/human'
import {anchors,eyes,framing,outline,panel,round,silhouette} from './measure'

const decode=s=>Uint8Array.from(atob(s),v=>v.charCodeAt(0)).buffer
const scene=new Scene(),gl=new WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
gl.setSize(panel,panel)
const key=new DirectionalLight(0xfff0e0,1.89),edge=new DirectionalLight(0xffdfbe,2.21)
scene.add(key,edge,new HemisphereLight(0xfff9ff,0xffecd8,1.84))
const c=document.createElement('canvas')
c.width=c.height=panel
const ctx=c.getContext('2d',{willReadFrequently:true})
const pixels=()=>ctx.getImageData(0,0,panel,panel).data
let cage,bodyData,indices
window.studio=({mesh,body,mapping})=>{
  cage=readCage(decode(mesh))
  if(!cage.alternates||!cage.brush)throw Error('缺少四人独立网格或颜料图集')
  bodyData=decode(body)
  indices=mapping
}
function frame(guide,angle,stress=false,layer=0){
  const f=framing(guide,angle),{rad}=f
  const s=f.s*(stress?.78:1),cy=stress?300:f.cy
  const cx=stress?panel/2-74*s*Math.sin(rad):f.cx
  const camera=new OrthographicCamera(-cx/s,(panel-cx)/s,cy/s,(cy-panel)/s,.2,2400)
  camera.layers.set(layer)
  camera.position.set(Math.sin(rad)*900,0,Math.cos(rad)*900)
  camera.lookAt(0,0,0)
  key.position.set(-1.2,1.4,2.2).applyQuaternion(camera.quaternion)
  edge.position.set(1.5,1.2,-1.8).applyQuaternion(camera.quaternion)
  gl.render(scene,camera)
  ctx.clearRect(0,0,panel,panel)
  ctx.drawImage(gl.domElement,0,0)
}
const vertex=(mesh,i)=>mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld)
const point=mesh=>i=>vertex(mesh,i).toArray()

// Isolate the *visible* cornea after depth testing. Tag 1 is the ocular
// surface. Eyelid skin still occludes it. Hair is removed from this pass.
function cornea(head,guide){
  const g=head.geometry,m=head.material,mask=new MeshBasicMaterial({vertexColors:true,toneMapped:false})
  const colors=new Float32Array(g.attributes.position.count*3)
  cage.tag.forEach((t,i)=>{if(t===1)colors[3*i]=1})
  g.setAttribute('color',new BufferAttribute(colors,3))
  head.material=mask
  head.layers.enable(2)
  try{
    frame(guide,0,false,2)
    const data=pixels(),counts=[0,0]
    for(let i=0;i<data.length;i+=4)if(data[i]>=188&&data[i+3]>=128)counts[i/4%panel<guide.centres[0]?0:1]++
    return counts
  }finally{
    head.layers.disable(2)
    head.material=m
    g.deleteAttribute('color')
    mask.dispose()
  }
}

function neck(head,skin,scale){
  const rim=neckline(skin.geometry).indices
  const N=cage.tag.length
  const tris=[],index=head.geometry.index.array
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],d=index[i+2]
    if([a,b,d].every(v=>v>=N||cage.tag[v]>=40))tris.push([a,b,d])
  }
  if(!tris.length||!rim.length||head.geometry.attributes.position.count!==N+rim.length)throw Error('领口拓扑不匹配')
  function normals(){
    const p=new Map()
    function at(i){
      if(!p.has(i))p.set(i,vertex(head,i))
      return p.get(i).clone()
    }
    return tris.map(([a,b,d])=>at(b).sub(at(a)).cross(at(d).sub(at(a))))
  }
  const rest=normals()
  return ()=>{
    const seam=rim.map((k,i)=>vertex(skin,k).distanceTo(vertex(head,N+i))*scale)
    const folds=[]
    let minAreaRatio=Infinity
    normals().forEach((v,i)=>{
      if(rest[i].lengthSq()<1e-8)return
      if(v.dot(rest[i])<0){
        const distance=round(v.angleTo(rest[i])*180/Math.PI)
        const triangle=tris[i],tags=triangle.map(id=>cage.tag[id]??'body')
        const at=triangle.map(id=>vertex(head,id).toArray().map(round))
        folds.push({triangle,tags,at,distance,originalMm2:round(rest[i].length()*scale**2/2)})
      }
      minAreaRatio=Math.min(minAreaRatio,v.length()/rest[i].length())
    })
    return {vertices:rim.length,maxGapMm:round(Math.max(...seam)),triangles:tris.length,through90:folds.length,folds,minAreaRatio:round(minAreaRatio)}
  }
}

window.turn=async({name,guide,sheet})=>{
  const p=basePortrait(name),outfit={qiao:'sprig',lin:'relay',ning:'mist',jun:'court'}[name]
  const image=new Image()
  image.src='data:image/png;base64,'+sheet
  await image.decode()
  if(image.width!==panel*3||image.height!==panel)throw Error('参考图应为三幅 724 像素的正交视图')
  const body=makeHuman(bodyData.slice(0)),{rig}=body,skin=rig.hip.parent
  await body.ready
  skin.skeleton.pose()
  body.setOutfit(outfit)
  body.setComplexion(complexion(p))
  body.firstPerson(false)
  body.root.traverse(o=>{if(o.name==='court-band')o.visible=false})
  skin.geometry=prepareBody(skin.geometry)
  const model=bindHead(cage,p,rig,skin,true),{head}=model
  skin.geometry.setDrawRange(0,model.cut)
  const {bodyY:h,ratio,vertical,lift}=proportion(p),scale=ratio*p.build
  if(Math.abs(h*vertical-scale)>1e-6)throw Error('标尺在三个轴向不一致')
  body.root.scale.set(p.build,h,p.build)
  // Undo only the documented skeleton transform. No fit to a silhouette
  // or to the rendered hair. A changed landmark must remain a discrepancy.
  const root=new Group()
  root.rotation.y=Math.PI
  root.scale.setScalar(1000/scale)
  root.position.set(0,-h*(eyeLevel+lift)*1000/scale,p.build*(-frontOffset+.074*(1-ratio))*1000/scale)
  root.add(body.root)
  scene.add(root)
  function sync(){scene.updateMatrixWorld(true);skin.skeleton.update()}
  function shot(angle,index,stress=false){
    frame(guide,angle,stress)
    const spans=outline(pixels()),png=c.toDataURL('image/png'),web=c.toDataURL('image/webp',.96)
    if(!spans.some(Boolean))throw Error('正交视图为空 '+name)
    if(index===undefined)return {angle,png,web}
    // Remove the shirt and torso from head spans. In particular a high
    // stand collar can reach the chin before its last recorded pixel.
    head.layers.enable(1);model.hair.layers.enable(1)
    frame(guide,angle,false,1)
    const bare=outline(pixels())
    head.layers.disable(1)
    frame(guide,angle,false,1)
    const hair=outline(pixels())
    model.hair.layers.disable(1)
    ctx.drawImage(image,index*panel,0,panel,panel,0,0,panel,panel)
    const target=outline(pixels(),true)
    if(!target.some(Boolean))throw Error('原画轮廓未识别 '+name)
    return {angle,png,web,reference:c.toDataURL('image/webp',.96),spans,target,edges:silhouette(guide,target,spans,bare),hairEnd:hair.findLastIndex(Boolean)}
  }
  try{
    sync()
    const at=point(head),fiducials=anchors(guide,indices,at)
    const chart=faceSurface(cage,p),raw=chart.getAttribute('position')
    let registration=0
    cage.tag.forEach((t,i)=>{
      if(t<40)registration=Math.max(registration,vertex(head,i).distanceTo(new Vector3().fromBufferAttribute(raw,i)))
    })
    chart.dispose()
    if(registration>.05)throw Error('绑定后未还原设计空间 '+round(registration)+' mm')
    const collar=neck(head,skin,scale)
    const open={...eyes(guide,cage.tag,at),visible:cornea(head,guide)}
    const poses={neutral:collar()}
    const pictures={front:shot(0,0),side:shot(90,1),back:shot(180,2),quarter:shot(35)}
    model.pose(0,0,1)
    const closed={...eyes(guide,cage.tag,at),visible:cornea(head,guide)}
    pictures.closed=shot(0)
    model.pose()
    const rest=rig.head.position.clone().sub(rig.neck.position)
    function bend(yaw,pitch){
      const rot=(joint,t)=>joint.quaternion.setFromEuler(new Euler(pitch*t*Math.PI/180,yaw*t*Math.PI/180,0,'YXZ'))
      rot(rig.neck,.414);rot(rig.head,1)
      rig.head.position.copy(rest).applyQuaternion(rig.neck.quaternion).add(rig.neck.position)
      sync()
      return {yaw,pitch,...collar()}
    }
    poses.nod=bend(0,-23)
    pictures.nod=shot(90,undefined,true)
    poses.turn=bend(46,-12)
    pictures.turn=shot(0,undefined,true)
    return {name,p,outfit,scale:round(scale),registration:round(registration),
      fiducials,open,closed,poses,pictures}
  }finally{
    root.removeFromParent()
    model.dispose();skin.geometry.dispose();body.dispose()
  }
}
