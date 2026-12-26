// SPDX-License-Identifier: MIT
'use strict';
// Runs inside the offline audit page. Always enter from the walkable deck:
// the public travel selector stops outside, before the first interaction.
module.exports = function installPostFixture(){
  const {sail,rig,rigs}=window.inspectModel;
  const post=sail.post;
  const check=(ok,msg)=>{if(!ok)throw new Error(msg)};
  const button=code=>document.querySelector('#view').dispatchEvent(
    new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true}));
  const release=code=>document.querySelector('#view').dispatchEvent(
    new KeyboardEvent('keyup',{code,bubbles:true,cancelable:true}));
  function key(code){button(code);release(code)}
  function locked(label){
    const saved=rigs.map(r=>[r.gx,r.gy,r.ready]);
    rig.set(.92,.97);
    rig.start('fire');rig.end('fire');
    check(rigs.every((r,i)=>r.gx===saved[i][0]&&r.gy===saved[i][1]&&r.ready===saved[i][2]),label+' remote action');
  }
  function phase(name){
    for(let i=0;i<80&&post.phase!==name;i++)post.update(.02,0);
    check(post.phase===name,'expected '+name+', got '+post.phase);
    if(!post.seated)locked(name);
  }
  function enter(id){
    if(sail.mode==='gun')leave();
    if(sail.mode!=='walk')sail.setMode('walk');
    const travel=document.querySelector('#travel');
    travel.value=id;
    check(travel.value===id,id+' missing travel option');
    travel.dispatchEvent(new Event('change'));
    const r=rigs.find(r=>r.id===id);
    check(sail.mode==='walk'&&!post.seated&&post.option()?.gun===r,id+' landing');
    locked(id+' deck');
    key('KeyE');
    check(sail.mode==='gun'&&post.gun===r&&!post.seated,id+' approach');
    locked(id+' entering');
    if(r.main){
      phase('gate');
      check(Math.abs(r.Hatch.rotation.y-Math.PI/2)<.001,id+' hatch not open');
      key('Digit3');check(!post.third,id+' third-person before entry');
      key('KeyE');phase('inside');
      key('Digit1');check(sail.mode==='gun'&&!post.seated,id+' bypassed chair');
      key('KeyE');
    }
    phase('seated');
    check(!post.third&&sail.hasSeat(r)&&rig.selected===r,id+' seat ownership');
    check(!r.Hatch||Math.abs(r.Hatch.rotation.y)<.001,id+' hatch not closed');
    return r;
  }
  function leave(){
    key('Escape');
    check(sail.mode==='walk'&&!post.gun&&!post.seated,'Escape did not dismount');
    locked('dismount');
  }
  window.postTest={enter,leave,locked,check,key,button,release};
};
