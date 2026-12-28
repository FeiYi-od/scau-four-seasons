import {assetURL} from './assets.js';
import {matchEngine} from './match13.js';

// One unacknowledged step batch at most. Input is FIFO, including changes
// to autonomy and explicit saves. Old replies cannot mutate a new match.
export function simulationChannel({B,bytes,paths,nav,enabled,onFrame,onThread,onFallback,onError}){
 let worker,gen=0,seq=0,sent=null,timer,usable=enabled&&typeof Worker!=='undefined';
 let active=false,pending=0,queue=[],history=[],config,backup,recovering=false;
 function stop(){
  ++gen;clearTimeout(timer);active=recovering=false;pending=0;
  for(const it of [sent,...queue])it?.reject?.(Error('对局已切换'));
  sent=null;queue=[];backup=config=null;history=[];onThread('local')
 }
 function dispose(){stop();worker?.terminate();worker=null}
 function complete(m){
  const {op,done}=sent;sent=null;clearTimeout(timer);
  if(m.save){backup=m.save;history=[]}
  else if(op.kind!=='start')history.push(op);
  pending=m.pending;
  onFrame(m,op);
  done?.(m);
 }
 function pump(){
  if(!active||sent||!queue.length||recovering)return;
  sent=queue.shift();const op=sent.op;
  const message={gen,id:sent.id,op};
  if(op.kind==='start'&&op.boot)message.op={...op,bytes,paths,nav};
  // Do not charge shader compilation, tab suspension or other main-thread
  // stalls to the worker. Its reply may already be queued behind this timer.
  const request=sent;
  let remaining=op.kind==='start'?20000:8000,checked=performance.now();
  function watch(){
   if(sent!==request||message.gen!==gen||recovering||!active)return;
   const now=performance.now();
   remaining-=Math.min(1000,now-checked);checked=now;
   if(remaining<=0)return fail('模拟线程未响应');
   timer=setTimeout(watch,Math.min(1000,Math.max(1,remaining)))
  }
  timer=setTimeout(watch,1000);
  sent.when=performance.now();
  try{worker.postMessage(message)}catch(e){fail(e)}
 }
 function add(op,done,reject){queue.push({op,id:++seq,done,reject});pump()}
 function receive({data:m}){
  if(m.gen!==gen||sent?.id!==m.id||recovering)return;
  if(m.error)return fail(m.error);
  m.rtt=performance.now()-sent.when;
  if(sent.op.kind==='start')onThread('worker');
  complete(m);pump()
 }
 // Rebuild from a private local checkpoint, replaying at most 45 simulated
 // seconds. The renderer stays responsive even if a worker is blocked by CSP.
 function fail(error){
  if(recovering)return;
  clearTimeout(timer);worker?.terminate();worker=null;usable=false;
  if(!active)return;
  console.warn('推演切回主线程',error);recovering=true;onThread('recovering');
  const current=gen;let core,index=0;
  function slice(){
   if(current!==gen)return;
   try{
    core??=matchEngine(B,config,backup);
    const end=performance.now()+9;
    while(index<history.length){
     core.perform(history[index++],true);
     if(performance.now()>=end){setTimeout(slice,1);return}
    }
    while(sent||queue.length){
     sent??=queue.shift();
     const m=core.perform(sent.op);
     if(m.save)m.save=structuredClone(m.save);
     complete(m);
     if(gen!==current)return
    }
    stop();onFallback(core.s,core.auto)
   }catch(e){stop();onError(e)}
  }
  setTimeout(slice,0)
 }
 function start(cfg,restore){
  stop();
  if(!usable)return false;
  const boot=!worker;
  if(boot)try{
   worker=new Worker(assetURL('engine13.worker.js'),{name:'wushan-r13'});
   const owner=worker;
   worker.onmessage=receive;
   worker.onerror=e=>{e.preventDefault();if(worker===owner)fail(e.message||'启动失败')};
   worker.onmessageerror=()=>{if(worker===owner)fail('传输失败')}
  }catch(err){usable=false;console.warn('使用主线程推演',err);return false}
  config=cfg;backup=restore;active=true;onThread('starting');
  add({kind:'start',boot,config,restore});return true
 }
 return {
  start,stop,dispose,get active(){return active},
  get busy(){return !!(sent||queue.length||recovering)},get pending(){return pending},
  order:(order,done)=>add({kind:'order',order},done),
  auto:(enabled,done)=>add({kind:'auto',enabled},done),
  save:()=>new Promise((resolve,reject)=>add({kind:'save'},m=>resolve(m.save),reject)),
  pump:()=>add({kind:'pump'}),
  advance:n=>add({kind:'advance',n}),
 }
}
