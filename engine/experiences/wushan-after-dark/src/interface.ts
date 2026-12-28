import * as T from 'three'
export function display(view){
 const el=document.createElement('section')
 el.id='night';document.body.append(el)
 el.innerHTML='<div class="nb"></div><div class="scan"></div><div class="top"></div><div class="pin"></div><div class="tip"></div><div class="paper"></div><div class="options"></div><div class="pulse"></div>'
 const node=n=>el.querySelector('.'+n) as HTMLElement
 function text(cls,s){let n=node(cls);if(n.dataset.html!==s){n.dataset.html=s;n.innerHTML=s}}
 function menu(k,label,title,body,list=[]){
  el.className=k;document.body.classList.toggle('cinema04',!!k)
  text('paper',k?'<small>'+label+'</small><h1>'+title+'</h1><p>'+body+'</p><nav>'+list.map((x,i)=>'<button data-key="'+(1+i)+'"><i>0'+(1+i)+'</i>'+x+'<em>↗</em></button>').join('')+'</nav>':'')
  text('tip','');text('top','')
  node('pin').style.display='none'
 }
 function options(soft,mute){
  text('options','<button data-key="h">H　'+(soft?'低刺激':'标准惊吓')+'</button><button data-key="n">N　'+(mute?'氛围声关':'氛围声开')+'</button>')
 }
 function mark(point,caption){
  let pin=node('pin')
  pin.style.display=point?'block':'none';if(!point)return
  const v=new T.Vector3(...point).project(view.camera),back=v.z>1
  const x=back?(v.x<0?.91:.09):T.MathUtils.clamp((v.x+1)/2,.09,.91),y=back?.55:T.MathUtils.clamp((1-v.y)/2,.2,.73)
  pin.style.left=x*100+'%';pin.style.top=y*100+'%'
  text('pin',(x<.1?'◀　':x>.9?'▶　':'◇　')+caption)
 }
 function pulse(scary=false){
  const n=node('pulse')
  n.style.background=scary?'#000':'radial-gradient(transparent 20%,#9d1309)'
  n.animate([{opacity:scary?1:.64},{opacity:0}],{duration:scary?450:640,easing:'ease-out'})
 }
 return {el,text,menu,mark,pulse,options,tip:s=>text('tip',s),goal:(mark,s)=>text('top','<small>'+mark+'</small><b>'+s+'</b>')}
}
