import {physics} from './physical.js';
import {installInfantry} from './infantry.js';
import {exercise} from './sim.js';
import {matchEngine} from './match13.js';

let B,engine,version;
self.onmessage=({data})=>{
 const {id,gen,op}=data;
 try{
  const start=performance.now();
  if(op.kind==='start'){
   if(!B){
    const P=physics(op.bytes,op.paths);
    if(op.nav)installInfantry(P,op.nav);
    B=exercise(P)
   }
   version=gen;engine=matchEngine(B,op.config,op.restore);
  }
  if(version!==gen)return;
  const result=engine.perform(op);
  postMessage({id,gen,...result,workMs:performance.now()-start})
 }catch(err){
  postMessage({id,gen,error:String(err.stack||err)})
 }
}
