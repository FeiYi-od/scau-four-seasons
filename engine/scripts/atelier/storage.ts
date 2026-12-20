// SPDX-License-Identifier: MIT
import {portraitDesk,undoLimit,type Profile,type Edit,type Patch} from '../../src/authoring/portraitDesk'
import {isPortraitPatch,resolvePortrait} from '../../src/content/portrait'

export const storageKey='wushan.atelier.offline.v1'
type Disk=Pick<Storage,'getItem'|'setItem'>
type File={schema:1,overlays:Record<string,Partial<Profile['appearance']>>,history:Edit[]}
// A complete roll stores both sides of an edit. Reserve enough space
// for all 64 full portraits (including brow, eye and model fields) plus
// the current cast. Keep schema 1 readable, including sparse old edits.
const limit=(2*undoLimit+32)*3072
const unavailable='浏览器未允许本地保存，请先导出造型文件'
const corrupt='本地造型记录损坏，未覆盖原记录。请先导出造型文件'
const patch=(value:unknown):value is Patch=>value===null||isPortraitPatch(value)
function load(data:string|null,roster:Profile[]):File{
  if(data===null)return {schema:1,overlays:{},history:[]}
  if(data.length>limit)throw Error(corrupt)
  const file=JSON.parse(data) as File
  const known=(id:string)=>roster.some(row=>row.id===id)
  if(file?.schema!==1||!file.overlays||typeof file.overlays!=='object'||Array.isArray(file.overlays)||
     Object.entries(file.overlays).some(([id,value])=>!known(id)||!isPortraitPatch(value))||
     !Array.isArray(file.history)||file.history.length>undoLimit||
     file.history.some(e=>!e||!known(e.id)||!patch(e.before)||!patch(e.after)))throw Error(corrupt)
  return file
}

/** Only the role overrides and undo journal live on disk. Identity, clothing
 * and authored defaults always come from this copy of the workshop. */
export function offlinePortraits(roster:Profile[],storage:()=>Disk,show?:(id?:string)=>void,changed?:(id:string)=>void){
  let disk:Disk|undefined,prior:string|null=null,error=''
  let file=load(null,roster)
  try{
    disk=storage()
    prior=disk.getItem(storageKey)
  }catch{error=unavailable}
  if(!error)try{file=load(prior,roster)}catch{error=corrupt}
  const desk=portraitDesk({
    history:file.history,open:show,changed:changed??show,
    list:()=>roster.map(row=>{
      const overlay=file.overlays[row.id]??null
      return {...row,overlay,appearance:resolvePortrait(row.authored,overlay)}
    }),
    write(id,value,history){
      if(error||!disk)throw Error(error||unavailable)
      const overlays={...file.overlays}
      if(value)overlays[id]=value
      else delete overlays[id]
      const next:File={schema:1,overlays,history}
      const text=JSON.stringify(next)
      if(text.length>limit)throw Error('保存空间不足，请先导出造型文件')
      let current:string|null
      try{current=disk.getItem(storageKey)}catch{throw Error(unavailable)}
      if(current!==prior)throw Error('其他窗口已修改造型，请先导出当前方案再重新打开')
      // Commit only after quota and file-origin restrictions have passed.
      try{disk.setItem(storageKey,text)}catch{throw Error(unavailable)}
      file=next
      prior=text
    }
  })
  return {...desk,warning:error}
}
