// SPDX-License-Identifier: MIT
import * as T from 'three'
import {HZ} from '../kernel/protocol'
import type {World} from '../kernel/world'
import {registerOverlay} from './modelSource'

type Reading={
  mode:'clock'|'practice'|'countdown'|'completed'|'expired'|'badminton'
  left:number;right:number;main:string;caption:string;server?:'player'|'opponent'
}
const pair=(value:number)=>String(value).padStart(2,'0')
const clock=(value:number)=>pair(Math.floor(value/60))+':'+pair(value%60)

/** Read the simulation, never the wall clock, the HUD, or the number of frames
 * rendered. A sprint counts only made attempts accepted by that activity.
 * The hall totals also include shots taken without starting an activity. */
export function arenaScores(w:Pick<World,'state'|'events'|'challenge'|'defs'>){
  let epoch=w.events.epoch
  let sprint:{id:string;cursor:number;goal:number;end:number}|undefined
  let result:{until:number;reading:Reading}|undefined
  return ():Reading=>{
    const s=w.state,b=s.badminton,c=s.challenge
    if(epoch!==w.events.epoch){
      epoch=w.events.epoch;sprint=result=undefined
    }
    if(c||b)result=undefined
    if(b?.venue==='arena.point.court'){
      sprint=undefined
      const [left,right]=b.score,done=b.phase==='finished',point=b.phase==='point'
      const server=done?undefined:b.server
      const side=(done?b.winner:b.server)==='player'?'我方':'对方'
      // One point is awarded for each finished rally. b.rally counts hits,
      // not services. Between rallies server already names the next side.
      const turn=left+right+(point||done?0:1)
      const caption=done?side+'获胜':(point?'下轮':'')+side+'发球'+(b.phase==='flight'?' · '+b.rally+' 拍':'')
      return {mode:'badminton',left,right,main:'第 '+turn+' 回合',caption,server}
    }
    const game=c?w.challenge:undefined
    const practice=game?.zone==='zone.hall'&&game.item&&w.defs.get(game.item)?.tags?.includes('basketball')
    if(c&&practice&&game.timeLimit&&game.goal&&game.progress?.type==='ring.scored'){
      const end=c.start+game.timeLimit*HZ
      sprint={id:c.id,cursor:w.events.seq,goal:game.goal,end}
      return {mode:'countdown',left:c.count,right:game.goal,
        main:clock(Math.ceil(Math.max(0,end-s.tick)/HZ)),caption:'投篮倒计时'}
    }
    if(sprint){
      // The winning basket clears challenge in the very same tick. Hold the
      // recorded final count briefly, including when frames were dropped.
      if(!c&&!b){
        const e=w.events.since(sprint.cursor,{subject:sprint.id}).events.find(
          e=>e.type==='activity.completed'||e.type==='activity.expired')
        if(e&&typeof e.data?.count==='number'){
          const win=e.type==='activity.completed'
          result={until:e.tick+HZ*3,reading:{mode:win?'completed':'expired',left:e.data.count,right:sprint.goal,
            main:clock(Math.ceil(Math.max(0,sprint.end-e.tick)/HZ)),caption:win?'挑战达成':'时间到'}}
        }
      }
      sprint=undefined
    }
    if(result&&s.tick<result.until)return result.reading
    result=undefined
    const left=s.points['arena.hoop.west']??0,right=s.points['arena.hoop.east']??0
    if(practice&&c)return {mode:'practice',left,right,main:clock(Math.floor((s.tick-c.start)/HZ)),caption:'练习用时'}
    return {mode:'clock',left,right,main:clock(Math.round(s.hour*60)%1440),caption:'校园时间'}
  }
}

// Chamfered light bars, also legible when the whole display is 200 px wide.
// A single mipmapped texture replaces the old static digit submission.
const segments=[0x3f,0x06,0x5b,0x4f,0x66,0x6d,0x7d,0x07,0x7f,0x6f]
const mint='#80f5ce',gold='#ffcd76',white='#f0ede0'
function digits(p:CanvasRenderingContext2D,value:string,x:number,y:number,height:number,width:number,color:string){
  const advance=(c:string)=>c===':'?26:71
  const span=Array.from(value).reduce((n,c)=>n+advance(c),0)
  const scale=Math.min(height/100,width/span)
  p.save();p.translate(x,y);p.scale(scale,scale);p.translate(-span/2,-50)
  const bar=(x:number,y:number,n:number,vertical:boolean)=>{
    p.save();p.translate(x,y);if(vertical)p.rotate(Math.PI/2)
    p.beginPath();p.moveTo(-n,0);p.lineTo(-n+5,-6);p.lineTo(n-5,-6);p.lineTo(n,0)
    p.lineTo(n-5,6);p.lineTo(-n+5,6);p.closePath();p.fill();p.restore()
  }
  for(const c of value){
    if(c===':'){
      p.fillStyle=color
      for(const y of [31,69]){p.beginPath();p.arc(13,y,6.5,0,Math.PI*2);p.fill()}
    }else{
      const bits=segments[Number(c)]
      for(let i=0;i<7;i++){
        p.fillStyle=bits&(1<<i)?color:'#1a2024'
        if(i%3===0)bar(35.5,i===0?6:i===3?94:50,22,false)
        else bar(i<3?59:12,i===1||i===5?28:72,20.5,true)
      }
    }
    p.translate(advance(c),0)
  }
  p.restore()
}
function draw(p:CanvasRenderingContext2D,r:Reading){
  function text(label:string,x:number,y:number,size:number,width:number,color:string){
    p.fillStyle=color;p.font='600 '+size+'px system-ui, sans-serif'
    p.fillText(label,x,y,width)
  }
  const singles=r.mode==='badminton',hoops=r.mode==='clock'||r.mode==='practice'
  const hot=r.mode==='expired'||r.mode==='countdown'&&r.main<='00:10'
  p.fillStyle='#080b10';p.fillRect(0,0,1536,248)
  p.textAlign='center';p.textBaseline='middle'
  for(const right of [false,true]){
    const x=right?1362:174
    const label=singles?(right?'对方':'我方'):hoops?(right?'东篮命中':'西篮命中'):(right?'目标':'命中')
    const serve=r.server===(right?'opponent':'player')
    digits(p,pair(right?r.right:r.left),right?1128:408,112,144,230,gold)
    text(label,x,99,55,213,serve?mint:white)
    p.fillStyle=serve?mint:'#223237'
    p.fillRect(x-70,158,140,10)
  }
  if(singles)text(r.main,768,91,79,410,white)
  else digits(p,r.main,768,94,111,425,hot?'#ff7756':white)
  text(r.caption,768,194,46,467,mint)
}

// The two small faces are a second, shared primitive in the Blender file.
// Display genuine seconds during a timed drill or the local basket total in
// practice. There is no 24-second rule in this world. Leave them dark otherwise.
function backboards(root:T.Object3D){
  const court=root.getObjectByName('court')
  const source=court?.children.find(o=>o instanceof T.Mesh&&o.material.name==='gym-digits')
  if(!court||!(source instanceof T.Mesh)||!source.visible)return
  const g=source.geometry as T.BufferGeometry
  if(!g.boundingBox)g.computeBoundingBox()
  const box=g.boundingBox!,size=box.getSize(new T.Vector3()),unit=size.x/25.65
  if(!unit||Math.abs(size.y/unit-.43)>.02||Math.abs(size.z/unit-.62)>.02)return
  const canvas=document.createElement('canvas')
  canvas.width=320;canvas.height=104
  const p=canvas.getContext('2d',{alpha:false})
  if(!p)return
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const material=new T.MeshBasicMaterial({map,toneMapped:false,fog:false})
  material.name='arena-basket-clocks'
  material.addEventListener('dispose',()=>map.dispose())
  const positions:number[]=[],uv:number[]=[]
  const mid=box.getCenter(new T.Vector3())
  for(const side of [0,1]){
    const sign=side?1:-1,x=(side?box.max.x:box.min.x)-sign*unit*.003
    for(const v of [0,1])for(const u of [0,1]){
      positions.push(x,mid.y+(v-.5)*unit*.47,mid.z+sign*(u-.5)*unit*.72)
      uv.push((u+side)*.5,v)
    }
  }
  const faces=new T.BufferGeometry()
  faces.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  faces.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  faces.setIndex([0,1,2,2,1,3,4,5,6,6,5,7])
  faces.computeVertexNormals()
  const clocks=new T.Mesh(faces,material)
  clocks.name=material.name
  if(source.matrixAutoUpdate)source.updateMatrix()
  clocks.applyMatrix4(source.matrix)
  court.add(clocks);source.visible=clocks.visible=false
  registerOverlay(clocks,()=>source)
  let previous=''
  return (r:Reading)=>{
    clocks.visible=r.mode!=='clock'&&r.mode!=='badminton'
    if(!clocks.visible)return
    const practice=r.mode==='practice'
    const key=practice?r.left+'|'+r.right:r.main
    if(key===previous)return
    previous=key
    const seconds=practice?0:Number(r.main.slice(0,-3))*60+Number(r.main.slice(-2))
    p.fillStyle='#04060a';p.fillRect(0,0,320,104)
    for(const side of [0,1]){
      const value=practice?(side?r.right:r.left):seconds
      digits(p,pair(value),80+160*side,52,91,146,!practice&&seconds<=10?'#ff7756':gold)
    }
    map.needsUpdate=true
  }
}

export function arenaBoard(root:T.Object3D,w:World,compact=false){
  const bowl=root.getObjectByName('bowl')
  const source=bowl?.children.find(o=>o instanceof T.Mesh&&o.material.name==='gym-digits')
  if(!bowl||!(source instanceof T.Mesh)||!source.visible||typeof document==='undefined')return
  // The Blender node and its quantization transform are the mounting frame.
  // Cover only the lower readout, including the baked-in period and faux
  // status bars. Preserve its case and original university lettering.
  // Never edit the shared GLB buffers/material.
  const g=source.geometry as T.BufferGeometry
  if(!g.boundingBox)g.computeBoundingBox()
  const size=g.boundingBox!.getSize(new T.Vector3()),unit=size.z/11.37
  if(!unit||Math.abs(size.y/unit-2.01)>.03||size.x/unit>.01)return
  const canvas=document.createElement('canvas')
  canvas.width=compact?960:1536;canvas.height=compact?155:248
  const p=canvas.getContext('2d',{alpha:false})
  if(!p)return
  p.scale(canvas.width/1536,canvas.height/248)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=compact?1:2
  const material=new T.MeshBasicMaterial({map,toneMapped:false,fog:false})
  material.name='arena-scoreboard'
  material.addEventListener('dispose',()=>map.dispose())
  const board=new T.Mesh(new T.PlaneGeometry(21.56*unit,3.48*unit),material)
  board.name='arena-scoreboard'
  g.boundingBox!.getCenter(board.position)
  board.position.x-=.065*unit;board.position.y-=.59*unit
  board.rotation.y=-Math.PI/2
  if(source.matrixAutoUpdate)source.updateMatrix()
  board.applyMatrix4(source.matrix)
  bowl.add(board);source.visible=false
  registerOverlay(board,()=>source)
  board.updateWorldMatrix(true,false)
  const frustum=new T.Frustum(),clip=new T.Matrix4()
  const read=arenaScores(w),clocks=backboards(root)
  let last:Reading|undefined
  return (camera:T.PerspectiveCamera)=>{
    if(!root.visible||!bowl.visible)return
    const r=read()
    clocks?.(r)
    if(last&&r.mode===last.mode&&r.left===last.left&&r.right===last.right&&r.main===last.main&&
      r.caption===last.caption&&r.server===last.server)return
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    if(!frustum.intersectsObject(board))return
    draw(p,r)
    last=r;map.needsUpdate=true
  }
}
