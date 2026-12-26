// SPDX-License-Identifier: MIT
// Run node 前端/build.cjs --check followed by node 前端/wingtest.cjs [inspector.html].
// Traverse the ship via actual browser input, starting outside the wheelhouse.
'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const html=process.argv[2]?path.resolve(process.argv[2]):path.join(__dirname,'巡检.tmp.html');

(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1280,height:800}});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  // Freeze only the animation clock after embarkation. Each 20 ms step runs
  // the ship's complete input, collision, camera, interaction and HUD update.
  await page.addInitScript(()=>{
    const raf=window.requestAnimationFrame;
    window.requestAnimationFrame=cb=>raf(t=>{if(!window.wingClock)cb(t)});
  });
  await page.goto(pathToFileURL(html).href);
  await page.waitForFunction(()=>!!window.inspectModel?.sail);
  await page.click('#embark');
  await page.evaluate(()=>{window.wingClock=performance.now();inspectModel.sail.frame(window.wingClock)});
  const key=k=>page.keyboard.press(k);
  async function walk(button,goal={},limit=100){
    if(button)await page.keyboard.down(button);
    try{
      return await page.evaluate(({goal,limit})=>{
        const s=inspectModel.sail,d=s.deck,p=d.p;
        const initial=p.level,loc=()=>[p.x,p.z].map(v=>+v.toFixed(3));
        let worst=0,first=null,frames=0,exit=null;
        for(let i=0;i<limit;i++){
          const prev=d.eye().clone();
          s.frame(window.wingClock+=20);
          worst=Math.max(worst,d.eye().distanceTo(prev));
          if(d.moving){first??=loc();frames++}
          if(p.level!==initial&&!d.moving){exit=loc();break}
          if(goal.maxX!=null&&p.x<=goal.maxX||goal.minX!=null&&p.x>=goal.minX||
             goal.z!=null&&Math.abs(goal.z-p.z)<.018)break;
        }
        return {pos:loc(),level:p.level,room:d.room(),yaw:+p.yaw.toFixed(3),
          action:document.querySelector('#interact[hidden]')?'':document.querySelector('#interact span').textContent,
          first,frames,exit,worst:+worst.toFixed(4),clear:d.fits(p.x,p.z),height:+d.eye().y.toFixed(3)};
      },{goal,limit});
    }finally{if(button)await page.keyboard.up(button)}
  }
  const idle=()=>walk(null,{},1);
  async function look(target=Math.PI){
    const [yaw,pitch]=await page.evaluate(()=>{const p=inspectModel.sail.deck.p;return [p.yaw,p.pitch]});
    const dx=Math.round(200*Math.atan2(Math.sin(yaw-target),Math.cos(yaw-target)));
    const dy=Math.round(200*(pitch+.46));
    await page.mouse.move(640-dx/2,360-dy/2);await page.mouse.down();
    await page.mouse.move(640+dx/2,360+dy/2,{steps:4});await page.mouse.up();
    const pos=await idle();
    assert(Math.cos(pos.yaw-target)>.99,'未完成转身 '+JSON.stringify(pos));
    return pos;
  }
  async function roundTrip(side,useE,z){
    const tag=(side>0?'左':'右')+'舷 '+(useE?'E':'W')+' z='+z;
    const check=(condition,step,state)=>assert(condition,tag+' '+step+' '+JSON.stringify(state));
    // R resets the entire ship to the original walk start, with the doors shut.
    await key('r');const start=await idle();
    check(start.room==='舰桥侧翼'&&start.pos[0]<-19,'初始位置',start);
    // Pass forward of the inboard railing end, then strafe into the narrow lane.
    await walk('w',{maxX:-19.81});
    const lane=await walk(side>0?'a':'d',{z:side*z},170);
    check(Math.abs(lane.pos[1]-side*z)<.04&&lane.level==='bridge','内栏入口',lane);
    await look();
    for(const down of [true,false]){
      const step=down?'下梯':'上梯';
      if(useE){
        const at=await walk('w',{minX:down?-19.12:-18.95});
        check(at.action.startsWith(down?'下':'上')&&at.action.includes('舰桥'),step+' 提示',at);
        if(!down){
          const aside=await look(side*Math.PI/2);
          check(aside.action.endsWith(side>0?'08':'09'),'转向外舷时应能选择机炮',aside);
          const forward=await look();
          check(forward.action===at.action,'转回梯口时应可上梯',forward);
        }
        await key('e');
      }
      const out=await walk(useE?null:'w',{},500);
      console.log(tag,step,JSON.stringify(out));
      check(out.first&&out.exit&&out.frames>45,step+' 未走完',out);
      check(out.worst<.105&&out.clear,step+' 突跳或落在障碍物内',out);
      check(out.level===(down?'deck':'bridge')&&Math.abs(out.height-(down?6.745:11.685))<.08,step+' 层高',out);
      check(Math.abs(out.pos[1]-side*3.04)<.27&&Math.cos(out.yaw)>.9,step+' 出口方向',out);
      if(!down&&(useE||z<3)){
        // A player who has just stepped off can use E immediately or
        // back down the same flight with S, without a full turn in place.
        check(out.action.startsWith('下')&&out.action.includes('舰桥'),'登顶返回提示',out);
        if(useE)await key('e');
        const again=await walk(useE?null:'s',{},500);
        check(again.exit&&again.level==='deck'&&again.clear&&again.worst<.105,'原路下梯',again);
        check(again.action.startsWith('上')&&again.action.includes('舰桥'),'下端返回提示',again);
        if(useE)await key('e');
        const backUp=await walk(useE?null:'w',{},500);
        check(backUp.exit&&backUp.level==='bridge'&&backUp.clear&&backUp.worst<.105,'原路登顶',backUp);
      }
      const clear=await walk('w',{maxX:down?-19.54:-19.81},125);
      check(clear.level===out.level&&!clear.first&&clear.pos[0]<(down?-19.52:-19.79),step+' 离开出口',clear);
      if(down)await look();
    }
    const back=await walk(side>0?'d':'a',{z:1.76},170);
    check(back.room==='舰桥侧翼'&&Math.abs(back.pos[1]-1.76)<.04,'返回门外',back);
  }
  for(const side of [1,-1])for(const [e,z] of [[false,3.018],[true,3.018],[false,2.86]]){
    try{await roundTrip(side,e,z)}catch(err){errors.push(err.message)}
  }
  assert.deepEqual(errors,[]);
  console.log('两舷各 5 次往返，按键、入口提示、通行、眼位和层高检查通过');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
