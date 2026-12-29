import {preparePrograms} from './programs'
import {resolvePortrait} from 'ws/content/portrait'
import {haunting} from './haunting'
import * as T from 'three'
import {importModel} from 'ws/view/avatar/import'
import {createAvatar} from 'ws/view/avatar'
// Mint rest meshes face +Z. Rotate vertices before the campus rest-pose fitter samples them.
function faceForward(b:ArrayBuffer){
 const n=new DataView(b).getUint32(12,true),json=JSON.parse(new TextDecoder().decode(new Uint8Array(b,20,n)))
 const prim=json.meshes[0].primitives[0]
 for(const k of ['POSITION','NORMAL']){
  const a=json.accessors[prim.attributes[k]],v=json.bufferViews[a.bufferView]
  if(a.componentType!==5126||a.type!=='VEC3'||v.byteStride&&v.byteStride!==12)throw Error('unexpected GLB')
  const f=new Float32Array(b,28+n+(v.byteOffset||0)+(a.byteOffset||0),a.count*3)
  for(let i=0;i<f.length;i+=3){f[i]*=-1;f[i+2]*=-1}
 }
 return b
}
function ink(body){
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128
 const a=canvas.getContext('2d');a.fillStyle='white';a.fillRect(0,0,512,128)
 a.strokeStyle='#091718';a.fillStyle='#101614';a.lineWidth=6
 for(let j=0;j<12;j++){
  const x=42.66*j+21
  a.beginPath();a.moveTo(x,17);a.lineTo(x+20,60);a.lineTo(x,111);a.lineTo(x-20,60);a.closePath();a.stroke()
  a.beginPath();a.ellipse(x,62,8,20,.03,0,7);a.fill()
 }
 a.fillStyle='white';a.fillRect(214,27,84,76);a.fillStyle='#051816';a.textAlign='center';a.font='bold 55px Georgia';a.fillText('04',256,80)
 const tx=new T.CanvasTexture(canvas)
 body.root.traverse(m=>{
  if(m.name!=='player-skin')return
  const mat=m.material,orig=mat.onBeforeCompile.bind(mat)
  mat.onBeforeCompile=(sh,r)=>{
    orig(sh,r);sh.uniforms.brand={value:tx}
    sh.vertexShader='varying vec3 rest;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrest=position;')
    sh.fragmentShader='uniform sampler2D brand; varying vec3 rest;\n'+sh.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    float h=(rest.y-1.421)/.112;
    if(h>0.&&h<1.&&length(rest.xz)<.125)diffuseColor.rgb*=texture2D(brand,vec2(.5+.159155*atan(rest.x,-rest.z),h)).rgb;

    `)
  }
  mat.customProgramCacheKey=()=>'night.ink'
 })
}
export function passengers(data){
 const native=(portrait)=>{
   const av=createAvatar(data.body)
   av.setOutfit(portrait.attire)
   if(data.atelier)av.setPortrait(data.atelier,resolvePortrait({model:'atelier',...portrait}),false)
   av.root.visible=false
   return av
 }
 const man=native({look:'jun',height:176,build:1,style:'twists',dye:'ink',attire:'varsity',tone:.58,jaw:.28})
 ink(man)
 const girl=native({look:'ning',height:165,style:'tail',dye:'darkTea',attire:'sprig'})
 const xu=native({look:'qiao',height:162,style:'bob',dye:'ink',attire:'scholar',tone:.4})
 // Sample each private portrait once so the native knee and lap morphs
 // are attached before the renderer chooses a skinning program.
 for(const actor of [girl,man,xu]){
   pose(actor,[0,0,0],0,0,0)
   actor.root.visible=false
 }
 return {man,girl,xu}
}
function pose(b,pos,yaw,time,dt,f={}){
  b.root.visible=true;b.root.position.fromArray(pos);b.root.rotation.set(0,yaw,0,'YXZ')
  b.update({action:'free',dt,time,grounded:true,vertical:0,held:null,charge:0,release:0,steer:0,pitch:0,carry:null,ride:null,strafe:0,speed:0,yaw,contact:0,...f})
}

export async function prepareCast(view,data,{man,girl,xu}){
 // Keep light count constant through shader warmup, play, and every cut.
 const light=new T.PointLight(0xffcead,0,5,1.6),edge=new T.PointLight(0x93caff,0,7,1.7)
 view.scene.add(light)
 if(!view.fast)view.scene.add(edge)
 const hero=view.player
 view.scene.add(man.root,girl.root,xu.root)
 preparePrograms(view,[hero,girl,man])
 const ghost=createAvatar(data.body)
 ghost.root.visible=false;view.scene.add(ghost.root)
 const spectral=fetch('./assets/ghost-woman-in-white-dress.glb').then(r=>r.arrayBuffer()).then(buf=>importModel(faceForward(buf),'automatic'))
 const bodies=[man,girl,ghost,hero,xu]
 const [model]=await Promise.all([spectral,...bodies.map(x=>x.ready)])
 const reveal=haunting(model)
 ghost.mountModel(model);ghost.setModel('custom')
 ghost.root.scale.set(.97,1.16,.95)
 const umbrella=new T.Group(),stem=new T.Mesh(new T.CylinderGeometry(.009,.011,1.13),new T.MeshStandardMaterial({color:0x3d231d}))
 const cap=new T.Mesh(new T.SphereGeometry(.73,24,10,0,Math.PI*2,0,1.38),new T.MeshStandardMaterial({color:0xc0211e,emissive:0x2c0503,side:T.DoubleSide,roughness:.26}))
 cap.scale.y=.49;cap.position.y=.48;umbrella.add(stem,cap)
 for(let j=0;j<12;j++){
   let a=j*Math.PI/6
   let pts=Array.from({length:15},(_,n)=>new T.Vector3(Math.sin(n*.098)*Math.cos(a)*.732,.48+.362*Math.cos(n*.098),Math.sin(n*.098)*Math.sin(a)*.732))
   umbrella.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),16,.003,5,false),new T.MeshStandardMaterial({color:0x541013})))
 }
 const rings=[0,1,2].map(j=>{
  const t=new T.Mesh(new T.TorusGeometry(.715-.021*j,.011,6,48),new T.MeshStandardMaterial({color:0xfff1df,emissive:0x958071}))
  t.rotation.x=Math.PI/2+(j===2?.05:0);t.position.y=.557+j*.045;umbrella.add(t);return t
 })
 girl.root.add(umbrella);umbrella.position.set(.015,1.31,-.235);umbrella.rotation.x=-.061;umbrella.rotation.z=.093
 // A second copy of the actual campus student, fitted once, only if this
 // chapter is visited. Reset visibility just like the other stage actors.
 let other,loaded=false
 function duplicate(){
   if(!other){
     other=createAvatar(data.body)
     other.root.visible=false
     view.scene.add(other.root)
     const p=view.w.state.playerPortrait??view.movementDefault
     if(p?.attire&&p.attire!=='authored')other.setOutfit(p.attire)
     if(p&&data.atelier)view.fitStudent(other,p)
     other.ready.then(()=>{loaded=true})
   }
   return loaded?other:null
 }
 function hideDouble(){if(other)other.root.visible=false}
 return {reveal,bodies,hero,man,girl,xu,ghost,pose,light,edge,umbrella,rings,duplicate,hideDouble}
}
