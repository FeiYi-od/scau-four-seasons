// SPDX-License-Identifier: MIT
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type {Field} from '../content/pitch'
import {localPoint} from '../content/pitch'
import type {TravelState} from '../kernel/protocol'
import {labels} from '../systems/football/setPieces'
import {matchTime} from '../systems/football/state'

/** Geometry is shared by both ends and derived from the same dimensions as
 * goalBodies. All tubes, including the net stanchions, use one draw. */
export function goalFrame(field:Field){
  const {length,goal:[w,h,d]}=field.pitch
  const parts:T.BufferGeometry[]=[]
  const pipe=(a:T.Vector3,b:T.Vector3,r:number)=>{
    const dir=b.clone().sub(a),p=a.clone().lerp(b,.5)
    const g=new T.CylinderGeometry(r,r,dir.length(),12)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()))
    g.translate(p.x,p.y,p.z)
    parts.push(g)
  }
  for(const sign of [-1,1]){
    const point=(x:number,y:number,depth=0)=>new T.Vector3(x,y,sign*(length/2+depth))
    for(const x of [-w/2,w/2]){
      pipe(point(x,-.035),point(x,h),.065)
      pipe(point(x,.03),point(x,.03,d),.03)
      pipe(point(x,.02,d),point(x,h-.26,d),.025)
      pipe(point(x,h),point(x,h-.26,d),.026)
    }
    pipe(point(-w/2-.067,h),point(w/2+.067,h),.065)
    pipe(point(-w/2,.03,d),point(w/2,.03,d),.03)
    pipe(point(-w/2,h-.26,d),point(w/2,h-.26,d),.023)
  }
  const model=new T.Mesh(mergeGeometries(parts,false),new T.MeshStandardMaterial({color:0xf7f6ef,roughness:.4,metalness:.12}))
  model.name=field.id+'.frames'
  model.receiveShadow=model.castShadow=true
  for(const p of parts)p.dispose()
  return model
}

const pair=(n:number)=>String(n).padStart(2,'0')
/** Repaint the authored display only on a minute, a goal, or a second of
 * game time. No web fonts, network requests or full-size UI render target. */
export function scoreboard(field:Field,root:T.Group){
  const screen=field.pitch.board
  if(!screen||typeof document==='undefined')return
  const canvas=document.createElement('canvas')
  canvas.width=768;canvas.height=348
  const c=canvas.getContext('2d')
  if(!c)return
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  const mesh=new T.Mesh(new T.PlaneGeometry(...screen.size),new T.MeshBasicMaterial({map:texture,toneMapped:false}))
  mesh.position.fromArray(localPoint(field,screen.p))
  mesh.rotation.y=screen.yaw-(field.yaw??0)
  mesh.name=field.id+'.board'
  root.add(mesh)
  let previous=''
  function words(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,size:number,color:string){
    ctx.fillStyle=color
    ctx.font='700 '+size+'px "PingFang SC", "Microsoft Yahei", sans-serif'
    ctx.fillText(value,x,y,Math.min(x,768-x)*1.78)
  }
  return (s:TravelState)=>{
    const m=s.football?.field===field.id&&s.football.players.length?s.football:undefined
    const t=m&&!m.drill?matchTime(field,m):Math.floor(s.hour*60)%1440
    const time=pair(Math.floor(t/60))+':'+pair(t%60)
    const label=m?.drill?labels[m.drill]+'练习':m?.phase==='result'?'全场结束':m?.phase==='goal'?'进  球':m?.extra?'金球决胜':'五人制足球'
    const key=time+(m?label+m.score.join('-')+'|'+m.shots[0]:'')
    if(key===previous)return
    previous=key
    c.fillStyle='#081618';c.fillRect(0,0,768,348)
    for(const i of [0,1]){
      c.fillStyle=i?'#ffa469':'#77efc4'
      c.fillRect(24+i*364,20,356,9)
    }
    c.textAlign='center';c.textBaseline='middle'
    const text=(value:string,x:number,y:number,size:number,color='#effbf2')=>words(c,value,x,y,size,color)
    if(m?.drill){
      text(label,384,74,43,'#eefae8')
      text(String(m.score[0]),170,181,145,'#71f4c7')
      text('进球',170,285,46)
      text(String(m.shots[0]),598,181,145,'#ff9d60')
      text('射门',598,285,46)
      text(time,384,188,54,'#ffe69c')
    }else if(m){
      text(label,384,74,43,'#eefae8')
      for(const i of [0,1]){
        text(String(m.score[i]),163+i*442,177,152,i?'#ff9d60':'#71f4c7')
        text(field.pitch.teams[i],163+i*442,284,49)
      }
      text(time,384,188,65,'#ffe69c')
    }else{
      text('六 一 运 动 场',384,104,67)
      text(time,384,231,136,'#97facb')
    }
    texture.needsUpdate=true
  }
}
