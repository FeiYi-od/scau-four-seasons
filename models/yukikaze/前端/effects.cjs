// SPDX-License-Identifier: MIT
'use strict';
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const output=path.join(__dirname,'核验');
require('fs').mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:850},offline:true,reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
  await page.addInitScript(()=>{
    const now=performance.now.bind(performance),raf=requestAnimationFrame.bind(window);
    window.freeze=null;
    performance.now=()=>window.freeze??now();
    window.requestAnimationFrame=fn=>raf(t=>fn(window.freeze??t));
    window.clips=[];
    const orig=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      const a=this.buffer.getChannelData(0);
      window.clips.push({duration:this.buffer.duration,peak:Math.max(...a.subarray(0,512))});
      orig.apply(this,args);
    };
  });
  await page.goto(pathToFileURL(path.resolve(__dirname,'巡检.tmp.html')).href);
  await page.waitForFunction(()=>!!window.inspectModel);
  const click=s=>page.locator(s).click();
  const advance=ms=>page.evaluate(ms=>new Promise(resolve=>{
    window.freeze+=ms;
    requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()));
  }),ms);
  const shot=async name=>{await page.screenshot({path:path.join(output,name+'.png')})};
  const read=()=>page.evaluate(()=>{
    const {scene,rigs}=window.inspectModel;
    const count=name=>scene.getObjectByName(name).geometry.instanceCount;
    const smoke=count('Muzzle_Smoke'),bright=count('Muzzle_Flame');
    const light=scene.getObjectByName('Muzzle_Light').intensity;
    return {bright,smoke,light,clips:window.clips,slides:rigs.filter(r=>r.main).flatMap(r=>r.bars.map(b=>b.slide.position.x-b.x))};
  });
  await click('[data-view=M]');await page.waitForTimeout(340);
  await page.evaluate(()=>window.freeze=performance.now());
  await page.keyboard.press('Space');
  await advance(71);
  const flash=await read();console.log('首管闪光',flash);
  assert(flash.bright>=6&&flash.smoke>=6&&flash.clips.length===0&&flash.light>5);
  assert(flash.slides[0]>.16&&flash.slides.slice(1).every(x=>x===0));
  await advance(35);await advance(52);
  const twin=await read();
  assert(twin.bright>flash.bright&&twin.slides[1]>.11);
  await shot('17-主炮闪光');
  await advance(340);
  const cloud=await read();console.log('膛烟',cloud);
  assert(cloud.bright===0&&cloud.smoke>=8&&cloud.light===0);
  await shot('18-短烟');
  await advance(1100);assert((await read()).smoke>0);
  await advance(1950);assert.equal((await read()).smoke,0);
  await click('#sound');await click('[data-link=all]');await click('[data-view=full]');
  await click('#fire');
  for(const dt of [55,50,56,39])await advance(dt);
  const wave=await read();console.log('主炮编组',wave);
  assert(wave.slides.every(x=>x>.09)&&wave.clips.length===2&&wave.clips[0].peak>.1&&wave.clips[0].duration>2);
  await shot('19-主炮编组');
  await advance(3575);
  await click('[data-view=A]');
  const button=await page.locator('#fire').boundingBox();
  await page.mouse.move(button.x+button.width/2,button.y+button.height/2);await page.mouse.down();
  for(let i=0;i<18;i++)await advance(50);
  const repeat=await read();console.log('长按防空',repeat);
  assert(repeat.clips.length>=6&&repeat.clips[2].peak>.1&&repeat.clips[2].duration<.6&&repeat.bright>=31);
  assert(repeat.bright<=416&&repeat.smoke>60&&repeat.smoke<=576);
  await shot('20-防空连发');
  await page.mouse.up();await advance(100);await advance(1200);
  const end=await read();
  assert(end.clips.length===repeat.clips.length&&!end.smoke&&!end.bright);
  await click('#sound');await page.keyboard.press('Space');await advance(80);
  assert.equal((await read()).clips.length,repeat.clips.length);
  await click('#reset');await advance(20);const clean=await read();
  assert(!clean.bright&&!clean.smoke&&!clean.light);
  assert.deepEqual(errors,[]);
  console.log('通过，分管点火、膛烟、闪光、声场、连发上限和复位均已验证。');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
