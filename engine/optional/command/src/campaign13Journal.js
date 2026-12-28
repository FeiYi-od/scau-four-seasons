import {chapterRules} from './organization.js';
import {rules} from './rules.js';
import {phase,newBook,choose,validBook,linked,chapterResult} from './campaign13State.js';

export const saveKey='wushan.r13.rainwatch.1';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fresh=()=>newBook(Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));

export function configFor(book){
 if(!validBook(book)||phase(book)!=='ready')return null;
 return {...rules(chapterRules(book.rows.length)),team:0,doctrine:'balanced',
  entry:'campaign13',campaign13:structuredClone(book)}
}

// Keep the whole checkpoint in one atomic storage write. A configuration carries
// an immutable copy of the checkpoint it started from. Reopening a completed
// report or finishing an older tab must never replace a newer chapter or reset.
export function campaignJournal(storage=()=>globalThis.localStorage){
 let volatile=false,raw=null;
 function read(){
  if(!volatile)try{raw=storage().getItem(saveKey)}catch{volatile=true}
  let book=null;
  if(raw!=null&&raw.length<8192)try{
   const data=JSON.parse(raw);
   if(validBook(data))book=data
  }catch{}
  return {book,volatile,damaged:raw!=null&&!book}
 }
 function save(before,after,damaged=false){
  const current=read();
  if(!validBook(after)||current.damaged!==damaged||!same(current.book,before))return null;
  raw=JSON.stringify(after);
  if(!volatile)try{storage().setItem(saveKey,raw)}catch{volatile=true}
  return after
 }
 function start(){
  const {book,damaged}=read();
  return damaged?null:configFor(book??save(null,fresh()))
 }
 function restart(snapshot){
  return configFor(save(snapshot.book,fresh(),snapshot.damaged))
 }
 function decide(book,choice){
  const next=choose(book,choice);
  return next?configFor(save(book,next)):null
 }
 function settle(config,s,replay=false){
  if(!linked(config,s.rules)||![0,1,2].includes(s.win))return null;
  const previous=config.campaign13,row=chapterResult(s);
  const won=s.win===0;
  const after=won?{...previous,rows:[...previous.rows,row]}:previous;
  const {book}=read();
  const valid=validBook(after);
  const active=valid&&!replay&&(same(book,after)||won&&!!save(previous,after));
  return {row,book:after,won,replay,active,valid,volatile}
 }
 return {read,start,restart,decide,settle}
}
