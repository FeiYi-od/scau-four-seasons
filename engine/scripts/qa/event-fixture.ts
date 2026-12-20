// SPDX-License-Identifier: MIT
// A disposable, asset-free world. Only acceptance code knows its layout.
export function tank(map:string,x=0){
  const id=(name:string)=>map+'.'+name
  const block=(key:string,name:string,y:number,z:number,depth:number,height:number,surface:string,color:string)=>({
    id:id(key),name,p:[x,y-height/2,z],view:{kind:'box',color},
    body:{mode:'fixed',shape:'box',surface,size:[16,height,depth]}})
  return {schema:1,id:map,map,spawn:id('start'),title:'潮汐试验台',entities:[
    {id:id('start'),name:'起点',p:[x,.1,8],anchor:{target:[x,1.72,-6],travel:true}},
    {id:id('footing'),name:'水池基础',p:[x,-3.48,0],body:{mode:'fixed',shape:'box',size:[16,.4,24]}},
    block('bed','池床',-3,0,24,.28,'stone','#849b9c'),
    block('deck','木跳台',.1,8,8,3.1,'wood','#AE7854'),
    block('shelf','涉水台阶',-.18,2.5,3,2.82,'stone','#55afac'),
    {id:id('cargo'),name:'采样匣',p:[x-.98,.34,7.25],grip:{reach:.71},view:{kind:'crate'},
      body:{mode:'dynamic',shape:'box',size:[.48,.48,.48],mass:3,surface:'metal',restitution:.02}},
    {id:id('tray'),name:'托盘',p:[x,.42,7.29],zone:{size:[1.45,.68,1.32]}},
    {id:id('tide'),name:'潮池',p:[x,0,-4],water:{size:[16,16],depth:3}}
  ]}
}

export function swim(item:string){
  const move=(ticks:number,forward=0,right=0,vertical=0)=>({ticks,cmd:{type:'move',forward,right,vertical}})
  return {steps:[
    {ticks:22,cmd:{type:'invoke',id:'tidelog.phone.begin'}},{ticks:130,cmd:{type:'jump'}},
    {ticks:110,cmd:{type:'grab',id:item}},{ticks:140,cmd:{type:'drop'}},
    move(43,0,1),move(18),move(347,1),move(220),
    move(56,0,0,-1),{ticks:120},move(238)
  ]}
}

export type Ports={deck:string;sample:string;tray:string;pool:string}
export function sampling({deck,sample,tray,pool}:Ports){
  const physical=(type:string,target:string,subject='player')=>({type,origin:'physics',subject,target})
  const result=(key:string)=>({type:'state.changed',origin:'rule',where:{key}})
  const request=(cmd:string)=>({type:'command.requested',origin:'agent',where:{cmd}})
  const jump=physical('actor.landed',deck)
  const drop={type:'grip.released',target:sample,origin:'agent'}
  const strike={...physical('body.impact',deck,sample),where:{normalSpeed:{gte:2},impulse:{gte:.2},surface:'metal',otherSurface:'wood'}}
  const rest=physical('zone.settled',tray,sample)
  const wet={type:'actor.footstep',origin:'physics',where:{water:pool,depth:{gte:.06},wet:1,surface:'stone'}}
  const down=physical('dive.started',pool),up=physical('dive.ended',pool)
  const reading={type:'custom.tidelog.reading',target:pool,origin:'rule',where:{rule:'tidelog.dip'}}
  const delivered={type:'custom.tidelog.delivered',subject:sample,target:tray,origin:'rule'}
  const done={type:'activity.completed',subject:'tidelog.round',origin:'system'}
  const cause=(id:string,...events:object[])=>({id,kind:'cause',events})
  const once=(id:string,on:object)=>({id,kind:'count',on,equals:1})
  return {...swim(sample),expect:[jump,strike,rest,wet,down,reading,result('recorder.samples'),up,done],assertions:[
    cause('landing',request('jump'),{type:'actor.jumped'},jump,result('tidelog.landings')),
    cause('impact',request('drop'),drop,strike,result('tidelog.hits')),
    cause('supported',request('drop'),drop,rest,delivered),
    cause('wading',wet,result('tidelog.wetSteps')),
    cause('sample',request('move'),down,reading,result('recorder.samples')),
    cause('prompt',down,reading,{type:'ui.notice',subject:'recorder.save'}),
    cause('surfaced',down,up,done,result('tidelog.rounds')),
    {id:'order',kind:'order',events:[jump,strike,rest,wet,down,reading,up,done]},
    once('noReboundScore',result('tidelog.hits')),once('oneReading',reading),
    once('oneReturn',result('tidelog.returns')),once('oneRound',done),
    {id:'deliveredOnce',kind:'flag',key:'tidelog.released',equals:false},
    {id:'sampleSaved',kind:'flag',key:'recorder.samples',equals:1}
  ]}
}

// Pause between the dive and its delayed reading. A second author can
// verify the new write against the retained command, without diving twice.
export function splitSampling(ports:Ports){
  const route=sampling(ports),sample=route.assertions.find(a=>a.id==='sample')!
  const split=route.steps.length-2
  return {
    first:{steps:route.steps.slice(0,split),expect:[{type:'dive.started',target:ports.pool}]},
    rest:{steps:route.steps.slice(split),assertions:[
      {...sample,from:'checkpoint',within:160},
      {kind:'count',on:{type:'dive.started'},equals:0},
      {kind:'count',on:{type:'custom.tidelog.reading'},equals:1},
      {kind:'flag',key:'recorder.samples',equals:1},
      {kind:'flag',key:'tidelog.rounds',equals:1}
    ]}
  }
}
