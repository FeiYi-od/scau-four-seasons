import {touchCopy} from './touchLabels'
import * as T from 'three'
export function display(view){
 const el=document.createElement('section')
 el.id='night';document.body.append(el)
 el.innerHTML='<div class="nb"></div><div class="scan"></div><div class="top"></div><div class="pin"></div><div class="tip"></div><div class="paper"></div><div class="options"></div><div class="pulse"></div>'
 const nodes=new Map(Array.from(el.children,n=>[n.className,n as HTMLElement] as const))
 const node=(n:string)=>nodes.get(n)!
 const bearing=new T.Vector3()
 function text(cls,s){let n=node(cls);if(n.dataset.html!==s){n.dataset.html=s;n.innerHTML=touchCopy(s)}}
 function menu(k,label,title,body,list=[]){
  el.className=k;document.body.classList.toggle('cinema04',!!k)
  text('paper',k?'<small>'+label+'</small><h1>'+title+'</h1><p>'+body+'</p><nav>'+list.map((x,i)=>'<button data-key="'+(1+i)+'"><i>0'+(1+i)+'</i>'+x+'<em>↗</em></button>').join('')+'</nav>':'')
  if(k){
   const paper=node('paper')
   if(el.dataset.phase==='routeBook')paper.querySelector('p')!.before(paper.querySelector('nav')!)
   paper.scrollTop=0
  }
  text('tip','');text('top','')
  node('pin').style.display='none'
 }
 function options(soft,mute){
  text('options','<button data-key="h">H　'+(soft?'低刺激':'标准惊吓')+'</button><button data-key="n">N　'+(mute?'氛围声关':'氛围声开')+'</button>')
 }
 function mark(point,caption){
  let pin=node('pin')
  pin.style.display=point?'block':'none';if(!point)return
  const v=bearing.fromArray(point).applyMatrix4(view.camera.matrixWorldInverse)
  const back=v.z>-.04,side=v.x<0?-1:1
  if(!back)v.applyMatrix4(view.camera.projectionMatrix)
  const field=el.dataset.phase==='field'
  const edge=Math.min(.33,Math.max(.1,(caption.length+2)*Math.min(innerWidth*.0123,20)*.49/innerWidth))
  const x=back?(side<0?edge:1-edge):T.MathUtils.clamp((v.x+1)/2,edge,1-edge)
  // Keep bearing labels below the receipt and above current speech.
  const low=field?(x>.65?.54:.33):.27
  const y=back?.58:T.MathUtils.clamp((1-v.y)/2,low,field?.62:.73)
  pin.style.left=x*100+'%';pin.style.top=y*100+'%'
  const arrow=back?side<0?'↶':'↷':x<=edge?'◀':x>=1-edge?'▶':'◇'
  text('pin',arrow+'　'+caption)
 }
 function pulse(scary=false){
  const n=node('pulse')
  n.style.background=scary?'#000':'radial-gradient(transparent 20%,#9d1309)'
  n.animate([{opacity:scary?1:.64},{opacity:0}],{duration:scary?450:640,easing:'ease-out'})
 }
 function relabel(){for(const n of el.querySelectorAll<HTMLElement>('[data-html]'))n.innerHTML=touchCopy(n.dataset.html)}
 const tip=node('tip')
 return {el,text,menu,mark,pulse,options,relabel,get prompt(){return tip.dataset.html||''},tip:s=>text('tip',s),goal:(mark,s)=>text('top','<small>'+mark+'</small><b>'+s+'</b>')}
}
