// Fixed-step authority. Its request clock is the game clock, never a wall timer.
export function setAutonomy(s,team,enabled){
 if(!enabled)return;
 s.brain[team]=0;
 // Toggling delegation is independent of hand-authored orders. Release
 // selected units explicitly with a front order instead of clearing every
 // manual hold on this side, including unspawned reserve squads.
 if(s.battle)s.battle.review[team]=0;
}
export function checkpoint(B,s,team,auto){
 // Clone state and scheduler together. A job references a unit in s.u.
 return {version:13,s,team,auto,routes:B.routeState(s)}
}
export function resumeCheckpoint(B,save){
 if(!save||save.version!==13||![0,1].includes(save.team)||!Array.isArray(save.s?.u)||
    save.s.u.length!==2*save.s.rules.size||!Number.isFinite(save.s.time))throw Error('无法读取此版本存档');
 B.restoreRoutes(save.s,save.routes);
 return save.s
}
export function matchEngine(B,config,save){
 const team=save?.team??config.team??0,s=save?resumeCheckpoint(B,save):B.init(config);
 let auto=!!save?.auto,lastBackup=s.time;
 function perform(op,catchup=false){
  const at=s.time,times=[];
  let count=0;
  if(op.kind==='advance'){
   const mode=auto?2:team?3:1;
   for(let i=0;i<op.n&&s.win<0;i++){
    const a=performance.now();B.step(s,.05,mode);times.push(performance.now()-a);
   }
  }else if(op.kind==='pump')B.pump(s);
  else if(op.kind==='auto'){auto=op.enabled;setAutonomy(s,team,auto)}
  else if(op.kind==='order')count=B.order(s,team,op.order);
  if(catchup)return;
  const snapshot=op.kind==='save'||s.time-lastBackup>=45&&s.win<0;
  if(snapshot)lastBackup=s.time;
  const save=snapshot?checkpoint(B,s,team,auto):undefined;
  const view=op.kind!=='save'?B.perspective(s,team):undefined;
  return {view,count,auto,at,times,save,metrics:B.metrics(s),pending:B.pendingCount(s)}
 }
 return {perform,s,get auto(){return auto}}
}
