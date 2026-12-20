// SPDX-License-Identifier: MIT
import {modelAccept} from '../../app/modelFiles'
import type {ModelShelf} from '../../app/bodyLibrary'
import type {Portrait} from '../../content/portrait'
import {icon} from './icons'
import {axis,button,symbol,paintRange} from './controls'

export const shelfButton=()=>symbol('shelf','角色模型库','clay')
export const shelfMarkup=()=>`
  <section id="models" class="sheet" hidden aria-label="角色模型库">
    <div class="bar"><h2>角色模型库</h2>${symbol('dismiss','关闭模型库','close')}</div>
    <input type="file" id="body-file" accept="${modelAccept}" multiple hidden>
    ${button('loadbody','导入本地模型',icon('open')+'选择本地模型','sub')}
    <div class="formats">GLB · VRM · FBX · OBJ · PMX · PMD<br>与贴图、MTL 或骨名表一起选择，合计 64 MB 以内。文件只在本机处理。</div>
    <div class="formats">优先保留人形骨架。无骨架请用直立、双臂分开的全身模型。选中预览后按 Tab 切换造型。</div>
    <div class="shelfList"></div>
  </section>`

export function modelEditor(shelf:ModelShelf,edit:HTMLElement,upload:HTMLElement){
  const at=(q:string)=>edit.querySelector<HTMLElement>(q)!
  const btn=(cmd:string)=>edit.querySelector<HTMLButtonElement>('[data-cmd="'+cmd+'"]')!
  const query=(id:string)=>shelf.entries.find(b=>b.id===id)
  edit.innerHTML=`<div class="bar"><h2>外部模型</h2>${button('builtin','返回捏脸','返回捏脸','link')}</div>
    <div class="custom-scroll">
      <strong class="body-name"></strong>
      <div class="type" role="status"></div>
      <div class="model-actions">${button('models','选择其他模型',icon('clay',17)+'更换模型','sub')}
        ${button('writebody','另存模型 GLB',icon('save',17)+'保存 GLB','sub')}</div>
      <div class="guest-axes"></div>
      <p class="formats">这个角色使用模型自带的面部和衣装。造型 JSON 只记录模型编号，分享时请带上对应模型。</p>
    </div>`
  let current=''
  const label=at('.type')
  function state(title:string,failed:boolean){
    label.textContent=title
    label.dataset.failed=String(failed)
    btn('writebody').disabled=failed
  }
  function sync(p:Portrait){
    const id=p.model
    edit.hidden=id==='atelier'
    if(edit.hidden){current='';return}
    if(id!==current){
      current=id
      const item=query(id)
      at('.body-name').textContent=item?.name??'模型 '+id.slice(0,10)
      state(item?.title??'正在检查模型',false)
      at('.guest-axes').innerHTML=axis('height',p)+axis('build',p)
    }
    for(const input of edit.querySelectorAll<HTMLInputElement>('[data-axis]')){
      const key=input.dataset.axis as 'height'|'build'
      input.value=String(p[key])
      const value=key==='height'?p.height+' cm':Math.round(p.build*100)+'%'
      input.nextElementSibling!.textContent=value
      input.setAttribute('aria-valuetext',value);paintRange(input)
    }
  }
  function choices(p:Portrait){
    upload.replaceChildren()
    const group=document.createDocumentFragment()
    for(const {id,name,title,stored} of shelf.entries){
      const item=document.createElement('button')
      item.type='button'
      item.dataset.cmd='asset-'+id
      item.setAttribute('aria-pressed',String(p.model===id))
      const label=document.createElement('span'),subtitle=document.createElement('small')
      label.textContent=name
      subtitle.textContent=title+(stored?'':' · 仅本次')
      item.append(label,subtitle);group.append(item)
    }
    upload.append(group)
  }
  return {sync,choices,state}
}

export const shelfCss=`
#models{top:calc(12px + env(safe-area-inset-top))}
#models .bar{margin-bottom:15px}
#models [data-cmd=loadbody]{border:1px dashed #ecce92a8;color:var(--gold);background:#efcb9010;min-height:48px}
.formats,.type{font-size:13px;letter-spacing:0;color:#b4c7c0;line-height:1.65;margin:10px 0 0}
.type[data-failed=true]{color:#ffccaa}
.shelfList{overflow-wrap:anywhere}
.shelfList button{width:100%;border-top:1px solid var(--line);border-radius:0;display:flex;flex-direction:column;align-items:flex-start;gap:3px;padding:12px 4px;white-space:normal;word-break:break-word;text-align:left}
.shelfList button:first-child{margin-top:16px}
.shelfList button[aria-pressed=true]{color:var(--gold)}
.shelfList small{color:#b4c7c0;font-size:12px}
.external{display:flex;flex-direction:column;min-height:0;flex:1;padding:0 var(--u)}
.external .bar{border-block:1px solid var(--line);padding-block:12px}
.external .type{margin-top:5px;overflow-wrap:anywhere}
.external .body-name{font-size:20px;display:block;overflow-wrap:anywhere;padding-top:21px;font-weight:520}
.external .custom-scroll{min-height:0;overflow:auto;overscroll-behavior:contain;padding-bottom:14px;scrollbar-width:thin}
.model-actions{display:flex;gap:10px;margin:16px 0 10px}
.model-actions .sub{height:38px;flex:1 1 0;min-width:0}
.edit[data-external]>.body,.edit[data-external]>.generate,.edit[data-external]>nav,.edit[data-external] [data-cmd=vary]{display:none}
.edit[data-external] .bottom [data-cmd=compare]{flex:1}
@media(max-height:540px){
 .external .bar{padding-block:3px}.external .body-name{padding-top:10px;font-size:17px}.external .formats{font-size:12px}.model-actions{margin-block:8px}
}
`
