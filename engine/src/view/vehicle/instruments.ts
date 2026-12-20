// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Vehicle} from '../../kernel/protocol'
import {clock} from '../../ui/icons'
import {registerOverlay} from '../modelSource'
import {reflectionPose} from '../reflection'

/** One small canvas atlas for the whole cockpit, mapped to the real glass
 * planes under the steering hinge. Upload only when a displayed value changes. */
export type Panel={face:T.Object3D;width:number;height:number;mode:'speed'|'trip'}
export const instrumentSpeed=(v:Pick<Vehicle,'speed'>)=>Math.round(Math.abs(v.speed)*3.6)
export function telemetry(v:Pick<Vehicle,'speed'|'odometer'>,hour:number,brake:boolean){
  const n=instrumentSpeed(v)
  const distance=v.odometer<1000?Math.floor(v.odometer)+' m':(Math.floor(v.odometer/10)/100).toFixed(2)+' km'
  return {n,mode:brake?'B':v.speed<-.08?'R':'D',time:clock(hour),distance}
}
function atlas(panels:Panel[]){
  const vertices:number[]=[],uv:number[]=[],faces:number[]=[]
  for(const {face,width,height,mode} of panels){
    const i=vertices.length/3,offset=mode==='speed'?0:.5
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const p=new T.Vector3(x*width/2,y*height/2,0).applyMatrix4(face.matrix)
      vertices.push(p.x,p.y,p.z);uv.push(offset+(x+1)*.25,(y+1)*.5)
    }
    faces.push(i,i+1,i+2,i,i+2,i+3)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(faces)
  return geometry
}

export function dashboard(parent:T.Object3D,panels:Panel[],accent:string){
  const hasTrip=panels.some(p=>p.mode==='trip')
  for(const p of panels)p.face.updateMatrix()
  const canvas=typeof document==='undefined'?null:document.createElement('canvas')
  if(canvas){canvas.width=384;canvas.height=192}
  const ctx=canvas?.getContext('2d')
  const map=canvas?new T.CanvasTexture(canvas):null
  if(map){map.colorSpace=T.SRGBColorSpace;map.anisotropy=2}
  const mesh=new T.Mesh(atlas(panels),new T.MeshBasicMaterial({map,toneMapped:false}))
  mesh.name='VehicleDisplay';mesh.visible=false;parent.add(mesh)
  registerOverlay(mesh,face=>panels[Math.floor(face/2)]?.face)
  // Text is below a texel in the secondary pass. Reflect the original
  // glass there and upload the live atlas to the primary view only.
  reflectionPose(mesh,()=>{
    mesh.visible=false
    return ()=>{mesh.visible=true}
  })
  let last=''
  return (v:Vehicle,hour:number,active:boolean,brake:boolean,distance:number)=>{
    mesh.visible=distance<6&&(active||hasTrip)
    if(!mesh.visible||!ctx||!map)return
    const {time,mode,n,distance:odometer}=telemetry(v,hour,brake)
    const key=active?mode+n+'/'+time+(hasTrip?odometer:''):'off'
    if(key===last)return
    last=key
    const c=ctx
    const bg=c.createLinearGradient(0,0,32,180)
    bg.addColorStop(0,'#18303a');bg.addColorStop(.52,'#08181f');bg.addColorStop(1,'#0d2029')
    c.fillStyle=bg;c.fillRect(0,0,384,192)
    if(active){
      const color=mode==='B'?'#ff7150':mode==='R'?'#ffd072':accent
      const text=(s:string,x:number,y:number,size:number,tint:string)=>{
        c.textBaseline='middle';c.textAlign='center'
        c.fillStyle=tint;c.font='bold '+size+'px Arial,sans-serif';c.fillText(s,x,y)
      }
      c.fillStyle=color
      c.beginPath();c.roundRect(10,10,37,31,6);c.fill()
      text(mode,28,27,27,'#06151b')
      if(hasTrip){
        text(n.toString(),96,98,112,'#f3fff9')
        text('km/h',96,168,32,color)
        text(time,288,77,60,'#edfff6')
        c.fillStyle='#375059';c.fillRect(209,117,158,3)
        text(odometer,288,151,35,accent)
      }else{
        text(time,129,27,31,color)
        text(n.toString(),96,106,122,'#fffdf3')
        text('km/h',96,171,29,color)
      }
    }
    map.needsUpdate=true
  }
}
