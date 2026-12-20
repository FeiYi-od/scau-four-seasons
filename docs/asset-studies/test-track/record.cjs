// SPDX-License-Identifier: GPL-3.0-only
// Deterministic offline playback. Each frame advances the real simulation.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const fs=require('node:fs'),{spawn}=require('node:child_process');
const {once}=require('node:events');
const html=process.env.QA_HTML||'out/shuttle.html',dir=process.env.QA_DIR||'out';
const sample=process.argv.includes('--stills'),rate=30;
const width=sample?832:Number(process.env.FILM_WIDTH||3840),height=width*9/16;
const output=resolve(dir,process.env.FILM_NAME||'shuttle-motion.mp4');
const hardware=process.env.FILM_NVENC==='1';
const codec=hardware?['-c:v','h264_nvenc','-preset','p6','-rc','vbr','-cq','16','-b:v','32M','-maxrate','70M']:['-c:v','libx264','-crf','16','-preset','fast'];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.QA_BROWSER,
   args:['--enable-gpu','--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
 let enc,finished;
 try{
   const page=await browser.newPage({viewport:{width,height}});
   page.on('pageerror',e=>console.error(e.message.slice(0,260)));
   await page.goto(pathToFileURL(resolve(html)).href+'#test');
   await page.waitForFunction(()=>window.rideTest,null,{timeout:75000});
   await page.evaluate(()=>{
     const canvas=document.createElement('canvas'),game=document.querySelector('#road');
     const w=canvas.width=game.width,h=canvas.height=game.height;
     const g=canvas.getContext('2d',{alpha:false});
     window.renderFrame=({step,framing,scene,title,at})=>{
       rideTest.advance(step,null,framing);
       g.drawImage(game,0,0,w,h);
       g.save();g.scale(w/1920,w/1920);
       const wash=g.createLinearGradient(0,876,0,1080);
       wash.addColorStop(0,'#10211c00');wash.addColorStop(1,'#10211cb8');
       g.fillStyle=wash;g.fillRect(0,876,1920,204);
       g.fillStyle='#f8cb79';g.fillRect(75,945,6,78);
       g.fillStyle='#ffe8bb';g.font='600 21px "Microsoft YaHei", sans-serif';
       g.fillText('五山   /   紫荆小巴      '+String(scene).padStart(2,'0'),101,960);
       g.fillStyle='#fffdf8';g.font='600 39px "Microsoft YaHei", sans-serif';g.fillText(title,98,1018);
       g.fillStyle='#fffcf4a6';g.fillRect(1480,1000,364,3);
       g.fillStyle='#ffd37f';g.fillRect(1480,998,364*at,7);
       g.restore();
       return canvas.toDataURL('image/jpeg',.967).split(',')[1];
     };
   });
   if(!sample){
     enc=spawn('ffmpeg',['-hide_banner','-loglevel','error','-n','-f','image2pipe','-c:v','mjpeg','-framerate',String(rate),
       '-i','pipe:0','-an','-vf','scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
       ...codec,'-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',output],
       {stdio:['pipe','ignore','inherit'],windowsHide:true});
     finished=once(enc,'close');
     enc.stdin.on('error',e=>console.error(e.message));
   }
   const go=(s,until)=>page.evaluate(args=>rideTest.advance(...args),[s,until]);
   const check=async predicate=>{const r=await go(0);if(!predicate(r))throw Error('场景状态错误 '+JSON.stringify(r).slice(0,270))};
   const key=k=>page.keyboard.press(k),view=i=>page.evaluate(i=>rideTest.view(i),i);
   let scene=0;
   async function take(title,seconds,cam,speed=1){
     ++scene;
     const count=Math.round(seconds*rate);
     let prior=0;
     for(let i=1;i<=count;i++){
       if(sample&&i!==Math.round(count*.18)&&i!==Math.round(count*.49)&&i!==Math.round(count*.86)&&i!==count)continue;
       const at=i/count,framing=cam?cam(at):null;
       const frame=await page.evaluate(x=>renderFrame(x),{step:(i-prior)*speed/rate,framing,scene,title,at});
       prior=i;
       const bytes=Buffer.from(frame,'base64');
       if(sample)fs.writeFileSync(resolve(dir,'scene-'+scene+'-'+Math.round(at*10)+'.jpg'),bytes);
       else if(enc.exitCode!==null)throw Error('编码器已退出');
       else if(!enc.stdin.write(bytes))await once(enc.stdin,'drain');
     }
     console.log(scene,title,count,new Date().toISOString());
   }
   const boarding=t=>({eye:[4.31,.3*t+1.53,3.16-.92*t],target:[.84,1,1.86],fov:44});
   const belt=t=>({eye:[-.124+.075*t,1.328,2.042],target:[.403,.997,1.743],fov:53});
   const side=t=>({eye:[-6.61,1.66+.41*t,2.48-2.14*t],target:[-.55,1.01,.08],fov:43});
   const front=t=>({eye:[.102,1.29,2.052-.048*t],target:[-.37,.988,1.716],fov:55});
   await key('f');await go(3.1);await key('f');
   await take('驾驶员上车',2.8,boarding);
   await check(r=>!r.door&&!r.parked);await key('b');await take('拉出腰带，扣好锁舌',1.7,belt);
   await check(r=>r.driverBelt);await key('e');await take('乘客从各排入口上车',3.9,side);
   await take('副驾系好安全带',1.56,front);
   await take('全员系好后发车',2.17,t=>({eye:[-5.4,2.31,4.74-t*.82],target:[0,.95,.3],fov:41}));
   await check(r=>r.secured&&r.passengers===4);await page.evaluate(()=>rideTest.demoRoute());await view(1);await take('驾驶位视角',3.9);
   await go(30,'alighting');await check(r=>r.auto&&r.dwell>1);await view(2);
   await take('到站解带',1.8,front);
   await take('起身下车，走向站台',4.2,t=>side(1-t));
   const stop=await go(0);
   await go(stop.dwell+2.18);
   await take('扶稳、换脚、转身落座  ·  半速',5.93,t=>({
     eye:[-3.54,1.28+.41*t,1.39-.61*t],target:[-.64+.49*t,.95,.24-.18*t],fov:43
   }),.5);
   await go(120,'bend');await check(r=>Math.abs(r.steer)>.06&&r.speed>0);await view(7);
   await take('弯道转向',2.67,t=>({eye:[-.58,1.45,2.19+.074*t],target:[.395,1.264,1.81],fov:67}));
   await view(0);await take('车轮随方向盘转动',2.7,t=>({eye:[-4.92+t*.68,1.34,5.36],target:[0,.96,.45],fov:39}));
   await go(60,'layover');await check(r=>r.passengers===0&&r.terminal&&r.delivered===16);
   await key('b');await take('停稳后解开驾驶位腰带',1.6,belt);
   await key('f');await take('端点离车',2.8,t=>boarding(1-t));
   await check(r=>r.parked);
   await key('p');await page.click('#choosePassenger');await page.click('[data-seat="16"]');
   await go(10.75);await check(r=>r.seatNumber===16&&r.speed>0&&r.auto);
   await take('16 号座  ·  车尾护栏与防滑踏板',1.9);
   await key('q');await take('点按座前二维码',2.1);
   await key('Escape');await take('返回乘客视角',1.55);
   await key('3');await take('车后视角  ·  自动进站',2.3);
   if(enc){enc.stdin.end();const [code]=await finished;if(code!==0)throw Error('视频编码失败 '+code)}
 }finally{if(enc&&!enc.stdin.writableEnded)enc.stdin.end();await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,800));process.exitCode=1});
