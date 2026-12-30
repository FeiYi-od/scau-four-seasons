import {$} from './dom.js';
const num=(n,d=1)=>Number(n||0).toFixed(d);
const peak=(a,p=.95)=>a.slice().sort((x,y)=>x-y)[Math.max(0,Math.ceil(a.length*p)-1)]||0;
export function monitor(g,view,field,hud,model,live){
 if(new URLSearchParams(location.search).get('perf')!=='1')return;
 const el=document.createElement('aside');el.id='performance';$('hud').append(el);
 el.style.cssText='position:absolute;top:110px;right:16px;width:min(260px,89vw);color:#d4e9ed;background:#071720ee;box-shadow:0 10px 28px #07131b55;z-index:39;padding:10px 12px;border-radius:6px;border:1px solid #6ba6bc66;touch-action:none;pointer-events:auto;max-height:60vh;overflow:auto';
 el.innerHTML='<div style="display:flex;align-items:center;cursor:move;"><b style="margin-right:auto;color:#9de6ff;white-space:nowrap;font:600 12px Consolas">性能监测</b><button title="清空本次帧时间样本">重测</button><button title="复制本次数据">复制</button><button title="收起">−</button><button title="关闭 · F9 恢复" aria-label="关闭性能监测">×</button></div><pre style="margin:5px 0 0;font:12px/1.65 Consolas,Microsoft YaHei,monospace;white-space:pre-wrap"></pre>';
 const caption=el.firstElementChild,out=el.lastElementChild,[reset,copy,toggle,exit]=el.querySelectorAll('button');
 let placed=false;
 function dock(){
  if(el.hidden)return;
  const hud=$('hud'),w=hud.clientWidth||innerWidth,h=hud.clientHeight||innerHeight;
  if(!placed){
   const panel=$('plaMission'),bottom=panel&&!panel.hidden?panel.offsetTop+panel.offsetHeight:100;
   const top=Math.max(96,Math.min(bottom+10,h-166));
   el.style.top=top+'px';el.style.maxHeight=Math.max(54,h-top-112)+'px'
  }else{
   el.style.left=Math.min(el.offsetLeft,Math.max(0,w-el.offsetWidth))+'px';
   el.style.top=Math.min(el.offsetTop,Math.max(0,h-el.offsetHeight))+'px'
  }
 }
 caption.title='拖动移动 · 双击复位 · F9 显隐';
 caption.ondblclick=e=>{if(!e.target.closest('button')){placed=false;el.style.left='auto';el.style.right='16px';dock()}};
 exit.onclick=()=>{el.hidden=true;pin=null};
 const hide=()=>{el.hidden=!el.hidden;dock()};
 const resizer=new ResizeObserver(dock);resizer.observe($('hud'));
 if($('plaMission'))resizer.observe($('plaMission'));
 if(innerWidth<740){out.hidden=true;toggle.textContent='+'}
 let maxStep=0,maxGap=0,spikes=0,pin=null,frames=[],sims=[],route=[],sight=[],last=0,updated=0,bytes=0,start=performance.now(),bps=0,report={};
 caption.onpointerdown=e=>{if(e.target.closest('button'))return;caption.setPointerCapture(e.pointerId);pin=[e.clientX-el.offsetLeft,e.clientY-el.offsetTop]};
 caption.onpointermove=e=>{if(pin){placed=true;el.style.maxHeight='60vh';el.style.left=Math.max(0,Math.min(innerWidth-el.offsetWidth,e.clientX-pin[0]))+'px';el.style.top=Math.max(0,Math.min(innerHeight-el.offsetHeight,e.clientY-pin[1]))+'px';el.style.right='auto'}};
 caption.onpointerup=caption.onpointercancel=()=>pin=null;
 toggle.onclick=()=>{out.hidden=!out.hidden;toggle.textContent=out.hidden?'+':'−'};
 reset.onclick=()=>{maxStep=maxGap=spikes=0;frames=[];sims=[];route=[];sight=[];last=updated=bytes=bps=0;start=performance.now()};
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(report,null,2));copy.textContent='已复制'}catch{copy.textContent='不可用'}setTimeout(()=>copy.textContent='复制',1400)};
 function add(a,v){a.push(v);if(a.length>180)a.shift()}
 function plan(measureSight=false){
  const {navigation,vision}=(!g.lab&&g.simMetrics||model.metrics(live()));
  if(navigation.astarStep>0)add(route,navigation.astarStep);
  if(measureSight)add(sight,vision.lastMs)
 }
 function sample(t){
  if(last&&t>=last){const ms=t-last;add(frames,ms);maxGap=Math.max(maxGap,ms);if(ms>250)spikes++}last=t;
  if(t-updated<440)return;
  updated=t;
  if(t-start>=970){bps=bytes*1000/(t-start);bytes=0;start=t}
  const {render,memory}=view.renderer.info,stats=g.room?null:(!g.lab&&g.simMetrics||model.metrics(live())),nav=stats?.navigation,v=stats?.vision;
  const fog=hud.fogStats,r=field.rig;
  const fps=frames.length*1000/(frames.reduce((x,y)=>x+y,0)||1),p95=peak(frames);
  report={t:g.s.time,size:g.s.rules.size,mode:g.s.rules.mode,quality:g.quality,
   camera:{x:r.x,z:r.z,d:r.d,angle:r.angle,tilt:r.tilt},resolution:[view.renderer.domElement.width,view.renderer.domElement.height],
   personnel:g.big?null:{...field.personnel},simThread:g.simThread,transport:g.simTransport,frames:frames.length,maxGap,maxStep,spikes,fps,p50:peak(frames,.5),p95,sim95:peak(sims),astarStepP95:peak(route),sightP95:peak(sight),astarSamples:route.length,calls:render.calls,triangles:render.triangles,...memory,
   fog:{...fog},stats,rtt:g.ping,bytesPerSecond:bps};
  caption.firstElementChild.textContent=num(fps,0)+' FPS · '+num(p95)+' ms';
  if(out.hidden)return;
  out.textContent=[
    '帧时间  P50 '+num(report.p50)+' · P95 '+num(p95)+' ms',
    '最长帧 '+num(maxGap)+' ms · 超 250 ms '+spikes+' 次',
    !g.room&&g.simThread==='worker'?'独立推演 · 往返 '+num(g.simTransport?.rtt)+' ms':'',
    '最长推演步 '+num(maxStep)+' ms',
    g.big?'':'步兵    '+field.personnel.foot+' 人 · 近景骨骼 '+field.personnel.rigs,
    '绘制    '+render.calls+' 次 · '+num(render.triangles/1e4)+' 万面',
    '资源    '+memory.geometries+' 几何 · '+memory.textures+' 纹理',
    '画面    '+report.resolution.join(' × ')+' · '+num(r.d,0)+' m',
    g.room?'联机    '+(g.ping??'—')+' ms · '+num(bps/1024)+' KiB/s':'推演    P95 '+num(report.sim95,2)+' ms / 步',
    g.room?'待规划  '+g.room.pending+' 队':'A* 步耗 P95 '+num(report.astarStepP95,2)+' ms · 等待 '+nav.queued,
    !g.room?'视野    P95 '+num(report.sightP95,2)+' ms · '+v.scans+' 扫描':'',
    '扇区    '+fog.mode.toUpperCase()+' · '+num(fog.queryMs,2)+' ms',
    fog.worker?'后台    构建 '+num(fog.buildMs)+' ms':'',
    '相机    '+num(r.x)+' / '+num(r.z)+' · '+g.quality,
    g.big?'态势图开启 · 三维场景降频':''
  ].filter(Boolean).join('\n')
 }
 return {sample,hide,addBytes:n=>bytes+=n,plan,step:ms=>{maxStep=Math.max(maxStep,ms);add(sims,ms);plan(true)},get data(){return report},reset:reset.onclick,dispose(){resizer.disconnect();el.remove()}}
}
