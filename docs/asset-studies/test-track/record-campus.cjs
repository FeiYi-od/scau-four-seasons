// SPDX-License-Identifier: GPL-3.0-only
// Render the campus test drive frame by frame. Audio uses the exact vehicle
// state of each frame, not the wall clock, system loopback or a microphone.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve,join}=require('node:path');
const {spawn}=require('node:child_process');
const {pipeline}=require('node:stream/promises');
const {once}=require('node:events');
const fs=require('node:fs');
const assert=require('node:assert/strict');

const html=resolve(process.env.QA_HTML||'out/campus.html'),dir=resolve(process.env.QA_DIR||'out');
const output=resolve(dir,process.env.FILM_NAME||'campus.mp4');
const stills=process.argv.includes('--stills'),titles=process.env.FILM_TITLES!=='0';
const fps=30,count=16*fps,rate=48000;
const width=Number(process.env.FILM_WIDTH||(stills?960:3840)),height=width*9/16;
const encoder=process.env.FILM_NVENC==='1'?
  ['-c:v','h264_nvenc','-preset','p6','-rc','vbr','-cq','15','-b:v','48M','-maxrate','96M']:
  ['-c:v','libx264','-crf','15','-preset','fast'];
const shots=[
  [0,null,'紫荆小巴 · 校园试驾'],
  [53,'3','泰山九栋站出发'],
  [115,'1','驾驶位视角'],
  [188,'i','松开加速踏板，车速回落'],
  [264,'3','车后视角 · 再加速'],
  [348,'i','仪表特写 · 减速制动'],
  [435,'3','泰山宿舍北门前停车']
];
// Metres of clear road are limited. Coast before braking on this straight.
const controls=new Map([
  [3,['b','press']],[53,['w','down']],[139,['h','down']],[148,['h','up']],
  [176,['w','up']],[300,['w','down']],[333,['w','up']],
  [360,['Space','down']],[410,['Space','up']]
]);
const previews=new Set([30,96,140,218,282,327,368,379,394,416,455]);

async function ffmpeg(args,chunks){
  const child=spawn('ffmpeg',['-hide_banner','-loglevel','error','-n',...args],
    {stdio:['pipe','ignore','inherit'],windowsHide:true});
  const exit=once(child,'close');
  try{
    const [[code]]=await Promise.all([exit,pipeline(chunks,child.stdin)]);
    assert.equal(code,0,'FFmpeg 编码失败');
  }catch(error){
    child.stdin.destroy();
    if(child.exitCode===null&&child.pid)child.kill();
    await exit.catch(()=>{});
    throw error;
  }
}

async function setup(page){
  await page.goto(pathToFileURL(html).href+'#test',{timeout:120000});
  await page.waitForFunction(()=>!!window.rideTest,null,{timeout:120000});
  return page.evaluate(({width,height,titles,count})=>{
    const game=document.getElementById('road'),canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const g=canvas.getContext('2d',{alpha:false});
    window.campusFrame=({step,frame,chapter,title,save})=>{
      const {vehicle,view,shot,panelView,terrain,sound,xyz}=rideTest.advance(step);
      const state={vehicle,view,shot,panelView,terrain,horn:sound.horn,x:xyz[0]};
      if(!save)return state;
      // Copy before returning to the browser, while the WebGL frame is live.
      g.drawImage(game,0,0,width,height);
      if(titles){
        g.save();g.scale(width/1920,height/1080);
        const wash=g.createLinearGradient(0,907,0,1080);
        wash.addColorStop(0,'#0c201b00');wash.addColorStop(1,'#0c201bc9');
        g.fillStyle=wash;g.fillRect(0,907,1920,173);
        g.fillStyle='#f8c973';g.fillRect(74,946,6,77);
        g.fillStyle='#ffe4ab';g.font='600 21px "Microsoft YaHei",sans-serif';
        g.fillText('华南农业大学  /  五山校区      '+String(chapter).padStart(2,'0'),100,963);
        g.fillStyle='#fffdf8';g.font='600 37px "Microsoft YaHei",sans-serif';
        g.fillText(title,99,1017);
        g.fillStyle='#fffcf499';g.fillRect(1490,1001,356,3);
        g.fillStyle='#ffd37f';g.fillRect(1490,999,356*(frame+1)/count,7);
        g.restore();
      }
      return {...state,jpeg:canvas.toDataURL('image/jpeg',.977).split(',')[1]};
    };
    const gl=game.getContext('webgl2'),debug=gl?.getExtension('WEBGL_debug_renderer_info');
    return {pixels:[game.width,game.height],gpu:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'WebGL'};
  },{width,height,titles,count});
}

async function* frames(page,trace){
  let shot=-1,startX,distance=0,lastSpeed=0,previous=-1;
  if(await page.locator('#track').getAttribute('aria-pressed')==='true')await page.keyboard.press('t');
  for(let frame=0;frame<count;frame++){
    const cut=shots[shot+1]?.[0]===frame,control=controls.get(frame);
    const save=!stills||previews.has(frame);
    // In preview mode finish the preceding interval with its old inputs
    // before pressing a new key (in particular before the belt unlocks W).
    const boundary=controls.has(frame+1)||shots[shot+1]?.[0]===frame+1;
    if(!save&&!cut&&!control&&!boundary&&frame<count-1)continue;
    if(cut){
      const key=shots[++shot][1];
      if(key)await page.keyboard.press(key);
    }
    if(control){
      const [key,event]=control;
      await page.keyboard[event](key);
    }
    const step=(frame-previous)/fps,title=shots[shot][2];
    const {vehicle,view,shot:current,panelView,terrain,horn,x,jpeg}=await page.evaluate(args=>campusFrame(args),
      {step,frame,chapter:shot+1,title,save});
    assert(terrain&&Number.isFinite(vehicle?.speed),'需要实景试驾页的 rideTest.vehicle');
    assert.equal(current,frame<53?2:shots[shot][1]==='3'?0:1,'机位与镜头不匹配');
    assert.equal(panelView,shots[shot][1]==='i','仪表特写未正确切换');
    assert.equal(horn,frame>=139&&frame<148,'鸣笛状态不匹配');
    if(cut)console.log(frame,title,'view',view,'km/h',Math.round(vehicle.speed*3.6));
    trace.push({vehicle,horn});
    previous=frame;
    startX??=x;distance=startX-x;lastSpeed=vehicle.speed;
    if(!save)continue;
    const bytes=Buffer.from(jpeg,'base64');
    if(stills)fs.writeFileSync(join(dir,'campus-'+String(frame).padStart(3,'0')+'.jpg'),bytes);
    else yield bytes;
  }
  console.log('行程',distance.toFixed(2),'m，结束速度',lastSpeed.toFixed(2),'m/s');
  assert(trace.some(x=>x.vehicle.belted>0)&&trace.some(x=>x.vehicle.brake&&x.vehicle.speed>0),
    '未捕获扣带或行车制动');
  assert(distance>78&&distance<82&&Math.abs(lastSpeed)<.02,'请核对可行驶距离和刹停点');
}

async function soundtrack({trace,source,fps,rate}){
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  const {vehicleAudio}=await import(url);
  URL.revokeObjectURL(url);
  const context=new OfflineAudioContext(2,trace.length*rate/fps,rate);
  const audio=vehicleAudio({context});
  await audio.unlock();
  function apply({vehicle,horn}){
    audio.update(vehicle,1/fps);
    audio.horn(horn);
  }
  apply(trace[0]);
  const steps=trace.slice(1).map((state,i)=>context.suspend((i+1)/fps).then(()=>{
    apply(state);return context.resume();
  }));
  const [buffer]=await Promise.all([context.startRendering(),...steps]);
  audio.dispose();
  const pcm=new DataView(new ArrayBuffer(8*buffer.length));
  let peak=0,sum=0;
  for(let c=0;c<2;c++){
    const channel=buffer.getChannelData(c);
    for(let i=0;i<channel.length;i++){
      const s=channel[i];
      peak=Math.max(peak,Math.abs(s));sum+=s*s;
      pcm.setFloat32(8*i+4*c,s,true);
    }
  }
  const bytes=new Uint8Array(pcm.buffer);
  let binary='';
  for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
  return {peak,rms:Math.sqrt(sum/(2*buffer.length)),data:btoa(binary)};
}

(async()=>{
  assert(width>0&&width%32===0,'FILM_WIDTH 必须为 32 的正整数倍');
  if(!stills)assert(!fs.existsSync(output),'文件已存在，请指定其他 FILM_NAME');
  fs.mkdirSync(dir,{recursive:true});
  const browser=await chromium.launch({headless:true,executablePath:process.env.QA_BROWSER,
    args:['--enable-gpu','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--mute-audio']});
  let tmp;
  try{
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
    const errors=[],trace=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,250))});
    const setupInfo=await setup(page);
    console.log(setupInfo);
    assert.deepEqual(setupInfo.pixels,[width,height],'原始画布分辨率不匹配');
    if(stills){
      for await(const _ of frames(page,trace)){/* previews are written in frames */}
      assert.deepEqual(errors,[]);return;
    }
    tmp=fs.mkdtempSync(join(dir,'campus-film-'));
    const video=join(tmp,'frames.mp4');
    await ffmpeg(['-f','image2pipe','-c:v','mjpeg','-framerate',String(fps),'-i','pipe:0','-an',
      '-vf','scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
      ...encoder,'-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',video],frames(page,trace));
    assert.equal(trace.length,count);
    const source=fs.readFileSync(join(__dirname,'vehicle-audio.js'),'utf8');
    const {peak,rms,data}=await page.evaluate(soundtrack,{trace,source,fps,rate});
    assert.deepEqual(errors,[]);
    assert(peak>.05&&peak<.7&&rms>.003,'请检查音轨电平');
    const pcm=Buffer.from(data,'base64');
    assert.equal(pcm.length,8*count*rate/fps);
    const gain=Math.min(2.2,.76/peak);
    console.log('PCM',rate,'Hz stereo', {peak,rms,gain});
    await ffmpeg(['-i',video,'-f','f32le','-ar',String(rate),'-ac','2','-i','pipe:0',
      '-map','0:v:0','-map','1:a:0','-c:v','copy','-af','volume='+gain,
      '-c:a','aac','-b:a','256k','-movflags','+faststart',output],[pcm]);
    console.log(output,count+' frames',count/fps+' s');
  }finally{
    await browser.close();
    if(tmp){
      const video=join(tmp,'frames.mp4');
      if(fs.existsSync(video))fs.unlinkSync(video);
      fs.rmdirSync(tmp);
    }
  }
})().catch(e=>{console.error(e.stack.slice(0,1000));process.exitCode=1});
