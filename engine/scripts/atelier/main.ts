// SPDX-License-Identifier: MIT
import {BodyLibrary} from '../../src/app/bodyLibrary'
import type {Profile} from '../../src/authoring/portraitDesk'
import {openAtelier} from '../../src/ui/atelier'
import {readCage} from '../../src/view/atelier/cage'
import {offlinePortraits} from './storage'
import {steps} from './sources'

type Bundle={preview:string,player:string,cage:string,roster:Profile[]}
const status=document.getElementById('loading')!
const notice=document.getElementById('credits')!
async function inflate(value:string){
  const bytes=Uint8Array.from(atob(value),c=>c.charCodeAt(0))
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
async function start(){
  if(location.hash==='#credits'){notice.hidden=false;status.remove();return}
  if(typeof DecompressionStream==='undefined')throw Error('请用支持 gzip 解压的新版浏览器打开工坊')
  const data=document.getElementById('bundle')!
  const payload:Bundle=JSON.parse(data.textContent!)
  data.remove()
  const [player,geometry]=await Promise.all([inflate(payload.player),inflate(payload.cage)])
  const cage=readCage(geometry)
  const models=new BodyLibrary()
  const {roster}=payload
  const desk=offlinePortraits(roster,()=>localStorage,show,id=>panel?.refresh(desk.api(id)[0]))
  const wanted=new URLSearchParams(location.search).get('portrait')||location.hash.slice(1)||payload.preview
  const crouch=wanted==='crouch.shallow'||wanted==='crouch.deep'
  const movement=wanted==='motion'||crouch
  let panel:ReturnType<typeof openAtelier>|undefined
  function show(id?:string){
    if(panel){if(id)panel.select(id);return}
    panel=openAtelier({player,cage,models,steps,movement,roster:desk.api(),initial:id??'town.qiao',fullBody:!wanted||wanted==='body'||movement,neckDetail:location.hash==='#neck',
      onApply:desk.onApply,onUndo:desk.onUndo,canUndo:desk.canUndo})
  }
  show(roster.find(r=>r.id===wanted)?.id)
  if(crouch)panel?.motion?.play(wanted)
  status.remove()
  Object.assign(window,{wushan:{motion:panel?.motion,models:models.api,portraits:desk.api,credits:()=>notice.textContent,warning:desk.warning}})
}
start().catch(error=>{
  status.setAttribute('role','alert')
  status.textContent='工坊未能打开。'+(error instanceof Error?error.message:'请检查本地文件是否完整。')
})
