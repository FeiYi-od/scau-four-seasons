import {resolveGameMenu} from './src/save13.js';

import {checkTerrain,terrain} from './src/terrainRevision.js';
import {unpackCampus} from './src/campusCodec.js';
// First-party optional module. The original backpack owns world save/restore,
// the single WebGL view and the integrity-checked installation.
import {play} from './src/play.js';
import {warm,guardSiteLinks} from './src/warm.js';
import {menu} from './src/commanders.js';
import {assetBundle} from './src/assets.js';
import {setPanel,dismissMenu,$} from './src/dom.js';
import './src/command.css';
const layout='<main id="game"><div id="view"></div><canvas id="overlay"></canvas><div id="hud"></div></main>';
const decode=encoded=>{
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(encoded);
 const chars=atob(encoded),bytes=new Uint8Array(chars.length);
 for(let i=0;i<chars.length;i++)bytes[i]=chars.charCodeAt(i);
 return bytes
};
async function unpack(item){
 const [codec,raw,type]=item;
 const zipped=decode(raw);
 if(!codec)return new Blob([zipped],{type});
 const stream=new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Blob([await new Response(stream).arrayBuffer()],{type})
}
export function launch(host,files,styles){
 let root,container,start,releaseLinks,disposed=false,problem='';
 const lifecycle=new AbortController();
 async function boot(){
  try{
   checkTerrain(host.world.def);
   const data=await Promise.all(Object.entries(files).map(async ([name,file])=>[name,await unpack(file)]));
   if(disposed)return;
   files=null;
   const table=new Map(data);
   for(const name of ['campus.dat','path.bin','foot-campus.bin','radar.webp','engine13.worker.js',
    'F-16C.air','UH-1H.air','Z-20.air','asphalt-01-pbr.webp','park-parking.hdr',
    ...['cannon','gunshot','explosion','heli'].map(key=>'sfx/'+key+'.ogg')]){
    if(!table.get(name)?.size)throw Error('缺少兵棋资源 '+name)
   }
   const urls=new Map();
   for(const [name,blob] of data)if(!name.endsWith('.bin')&&!name.endsWith('.dat'))urls.set(name,URL.createObjectURL(blob));
   assetBundle(urls);
   const [raw,nav,paths]=await Promise.all(['campus.dat','foot-campus.bin','path.bin'].map(async name=>new Uint8Array(await table.get(name).arrayBuffer())));
   const city=table.get('skyline.bin');
   const exterior=city?new Uint8Array(await city.arrayBuffer()):null;
   if(exterior&&exterior.length%28)throw Error('校园外景数据长度不符');
   table.clear();data.length=0;
   if(disposed)return;
   const bytes=unpackCampus(raw);

   if(disposed)return;
   setPanel(root.shadowRoot,false);
   $('opening').remove();
   const config=await resolveGameMenu(menu);
   if(disposed)return; if(!config||config.entry==='back')return host.exit();
   const view=host.view,world=host.world;
   const horizon=exterior?.length?{raw:exterior,meta:{total:exterior.length/28}}:null;
   if(disposed)return;
   releaseLinks=guardSiteLinks(view);
   start=play({view,world,config,bytes,nav,paths,horizon,session:{manualFrame:true,simWorker:true}});
   const pending=document.createElement('p');
   pending.id='opening';pending.textContent='准备演习场景…';
   container.append(pending);
   const draw=()=>{if(!disposed)start.drawOnce()};
   try{
    await new Promise(resolve=>requestAnimationFrame(resolve));
    if(disposed)return;
    await warm(view,draw,(n,msg)=>{if(!disposed)pending.textContent=msg+'　'+n+'%'},()=>{},new Set(),start.airMaterial)
   }catch(error){if(disposed)return;console.warn('Using normal draw',error);draw()}
   pending.remove();if(disposed)return;
   // Keep the return action in the masthead. A floating button would cover
   // the objective at the right, particularly on small displays.
   const identity=$('identity'),exit=$('campusExit');
   const emblem=identity.querySelector(':scope > svg');
   if(emblem)emblem.replaceWith(exit);else identity.prepend(exit);
   start()
  }catch(e){
   if(disposed)return;
   problem=e?.message||String(e);
   host.reportFailure(e);if(disposed)return;
   $('opening')?.remove();
   const message=document.createElement('p');message.id='opening';
   message.textContent='未能载入兵棋 · '+problem;
   container.append(message)
  }
 }
 function open(){
  if(root||disposed)return false;
  host.resetForActivity();
  // The modal suspends roaming and mouse capture. It also pauses the host's
  // normal render loop, so play() renders through the original View.frame.
  host.modal(true);
  host.panel.classList.add('wsc-shell');
  root=document.createElement('div');root.className='wsc-root';
  host.panel.append(root);
  const shadow=root.attachShadow({mode:'open'});
  setPanel(shadow);
  const sheet=document.createElement('style');
  sheet.textContent=styles;
  container=document.createElement('div');container.className='wsc-surface';
  container.innerHTML=layout+'<p id="opening">载入五山兵棋…</p><button type="button" id="campusExit" title="结束本次演习并返回校园" aria-label="返回校园">'+
    '<svg aria-hidden="true" viewBox="0 0 20 20" width="17" height="17" stroke="currentColor" stroke-width="1.65" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H3v14h5M7 10h10m-4-4 4 4-4 4"/></svg>'+
    '<span>返回校园</span></button>';
  shadow.append(sheet,container);
  $('campusExit').onclick=()=>host.exit();
  for(const key of ['pointerdown','pointermove','pointerup','click','contextmenu','wheel','keydown']){
   root.addEventListener(key,e=>e.stopPropagation(),{signal:lifecycle.signal})
  }
  boot();return true
 }
 function dispose(){
  if(disposed)return;disposed=true;
  if(!root)return;
  lifecycle.abort();dismissMenu();
  try{start?.dispose()}finally{
    releaseLinks?.();releaseLinks=null;
    assetBundle(null);setPanel(null);root.remove();
    host.panel.classList.remove('wsc-shell');
    start=null;container=root=null;files=null
  }
 }
 function key(e){
  if(disposed||!root)return false;
  const origin=e.composedPath?.()[0];
  // Let native dialogs and form fields handle their own keyboard events.
  // The ShadowRoot boundary keeps them from reaching campus controls.
  if(origin?.closest?.('dialog[open]'))return false;
  if(e.key==='Escape'&&!start){host.exit();return true}
  if(e.key==='Tab'&&!start){
   const panel=root.shadowRoot;
   const choices=[...panel.querySelectorAll('button:enabled,input:enabled,select:enabled,[tabindex="0"]')]
    .filter(el=>el.tabIndex>=0&&el.getClientRects().length);
   const at=choices.indexOf(panel.activeElement),n=choices.length;
   choices[at<0?(e.shiftKey?n-1:0):(at+(e.shiftKey?-1:1)+n)%n]?.focus();
   return true
  }
  if(origin?.matches?.('select,input,textarea')&&!['Escape','Tab'].includes(e.key))return false;
  if(!start&&origin?.closest?.('#prep'))return false;
  if(origin?.matches?.('button:focus-visible')&&['Enter',' '].includes(e.key))return false;
  if(start)start.key(e);
  return true
 }
 return {
  handle(name){if(name==='open')return open();if(name==='escape'&&root){if(start)start.key({key:'Escape',preventDefault(){}});else host.exit();return true}return false},
  key,draw(){if(!disposed)start?.focus()},beforeStep(){},afterStep(){},
  status(){return {id:'wushan.command',terrain:terrain.revision,campus:host.world.def.version,screen:problem?'error':start?'play':'setup',problem,...(start?.state()||{})}},
  dispose
 }
}
