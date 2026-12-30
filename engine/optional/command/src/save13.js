import {terrain,slotId} from './terrainRevision.js';
const metaKey=slotId('wushan.save13.meta'),DB='wushan-battles-13',SLOTS='matches';
let opening;
function db(){
 if(!opening)opening=new Promise((resolve,reject)=>{
  const r=indexedDB.open(DB,1);
  r.onupgradeneeded=()=>r.result.createObjectStore(SLOTS);
  r.onerror=()=>reject(r.error);
  r.onblocked=()=>reject(Error('存档库被其他页面占用'));
  r.onsuccess=()=>{const d=r.result;d.onversionchange=()=>{d.close();opening=null};resolve(d)}
 }).catch(e=>{opening=null;throw e});
 return opening
}
async function transaction(action,readonly=false){
 const d=await db();
 return new Promise((resolve,reject)=>{
  const tx=d.transaction(SLOTS,readonly?'readonly':'readwrite');
  let req;
  tx.onabort=()=>reject(tx.error||Error('写入被中断'));
  tx.onerror=()=>reject(tx.error||Error('存档不可用'));
  tx.oncomplete=()=>resolve(req?.result);
  try{req=action(tx.objectStore(SLOTS))}catch(e){tx.abort();reject(e)}
 })
}
export function gameMeta(){
 try{return JSON.parse(localStorage.getItem(metaKey))||{}}catch{return {}}
}
function setMeta(meta){
 try{localStorage.setItem(metaKey,JSON.stringify(meta));return true}catch{return false}
}
const two=n=>String(Math.floor(n)).padStart(2,'0');
export const elapsed=t=>two(t/60)+':'+two(t%60);
export function slotLabel(state,team){
 return (team?'红方':'蓝方')+' · '+(state.battle?'第 '+(state.battle.phase+1)+' 区':state.rules.chapter!=null?'第 '+(state.rules.chapter+1)+' 章':'全图')+' · '+elapsed(state.time)
}
// Two independent slots, never a network seat. The journal and the saved game
// share a transaction. The lobby hint is updated only after IndexedDB commits.
export async function saveGame(game,slot){
 if(!['manual','auto'].includes(slot)||game.world.s.win!==-1)throw Error('本局无法保存');
 const stamp=Date.now(),{s,team}=game.world;
 const label=(slot==='auto'?'自动 · ':'')+slotLabel(s,team);
 const note={stamp,label,slot,terrain:terrain.gameplay};
 const stored={world:game.world,rec:game.rec,ui:game.ui,note};
 await transaction(store=>store.put(stored,slotId(slot)));
 const meta=gameMeta();
 meta[slot]=note;
 const last=['manual','auto'].map(k=>meta[k]).filter(Boolean).sort((a,b)=>b.stamp-a.stamp)[0];
 return setMeta({...meta,...last})
}
export async function loadGame(slot=gameMeta().slot||'manual'){
 const game=await transaction(s=>s.get(slotId(slot)),true);
 const w=game?.world,c=game?.rec?.config;
 if(game?.note?.terrain!==terrain.gameplay||!c||!w||w.version!==13||![0,1].includes(w.team)||c.team!==w.team||
   !w.s||w.s.win!==-1||w.s.u?.length!==2*w.s.rules?.size||!Array.isArray(game.rec.orders))throw Error('未找到兼容的本地进度');
 return game
}
export async function resolveGameMenu(menu){
 let c=await menu();
 while(c?.entry==='resume13'){
  try{
   const game=await loadGame();
   return {...game.rec.config,entry:'resume13',resume:game}
  }catch(e){
   console.warn('进度不可用',e);
   setMeta({});c=await menu()
  }
 }
 return c
}
