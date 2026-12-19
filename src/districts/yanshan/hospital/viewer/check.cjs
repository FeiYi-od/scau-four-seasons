// SPDX-License-Identifier: MIT
// node check.cjs                       builds a temporary scene to exercise the viewer
// node check.cjs "../out/校医院漫游.html"      tests an existing self-contained file
// node check.cjs --walk-only           checks the lobby routes without opening a browser
'use strict';
const {pack, modules}=require('./build.cjs');
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const interiorViews=JSON.parse(fs.readFileSync(path.join(__dirname,'../out/interior.json'),'utf8').replace(/^\uFEFF/,''));
const {chromium}=require(path.join(modules,'playwright-core'));
const dir=path.join(__dirname,'_test');
function checkLobby(){
  // Run the viewer's two pure movement functions without a DOM or a timing-
  // dependent keypress. No test-only globals are needed in the offline page.
  const source=fs.readFileSync(path.join(__dirname,'viewer.js'),'utf8');
  const functions=['makeWalkPlan','walkWithin'].map(name=>{
    const start=source.indexOf('function '+name+'(');
    const end=source.indexOf('\n}',start);
    assert(start>=0 && end>start,'找不到漫游函数 '+name);
    return source.slice(start,end+2);
  });
  const {makeWalkPlan,walkWithin}=require('node:vm').runInNewContext(functions.join('\n')+'\n({makeWalkPlan,walkWithin})');
  const entrance=interiorViews.hall[1];
  const accepts=makeWalkPlan(entrance);
  for(const key of ['hall','arrival','service','pharmacy','triage']){
    assert(interiorViews[key],'缺少一楼视角 '+key);
    const [,eye,look]=interiorViews[key];
    assert(accepts(...eye),'机位在一楼通道外 '+key);
    if(key==='service')assert(look[0]<eye[0] && eye[0]<0,'收费机位应朝向入口左侧');
    if(key==='pharmacy')assert(look[1]>eye[1] && Math.abs(look[0])<3.38,'取药机位应朝向正前方');
  }
  const visitor=()=>({x:entrance[0],z:-entrance[1]});
  const move=(pos,dx,dy)=>walkWithin(pos,dx,dy,accepts);
  for(const y of [-14.235,-12.425]){
    const pos=visitor();
    move(pos,0,y+pos.z);
    move(pos,-12,0);
    assert(Math.abs(-pos.z-y)<.001 && pos.x>-6.74 && pos.x<-6.3,'应走到左侧窗口并停在柜台前 '+y);
    assert(!accepts(-9.32,y),'不可从走廊绕进收费间');
  }
  const pos=visitor();
  move(pos,0,24);
  assert(-pos.z>4.9 && -pos.z<5.36,'入口沿中轴应直达取药柜台并停下');
  for(const x of [-3.18,3.18])assert(!accepts(x,5.4),'取药柜台两端不可穿越');
  for(const x of [11.53,19.52])assert(accepts(x,-8.23),'原右侧窗口仍在阻挡通行');
  assert(accepts(-9.35,-10.53),'左侧走廊不应被收费间封住');
  console.log('checked lobby paths, both registration windows and pharmacy');
}
function fixture(){
  const T=require(path.join(modules,'three'));
  const g=new T.BoxGeometry(1,1,1);
  const pos=Buffer.from(g.attributes.position.array.buffer), normal=Buffer.from(g.attributes.normal.array.buffer), index=Buffer.from(g.index.array.buffer);
  const bin=Buffer.concat([pos,normal,index]);
  const materials=['#f1eddf','#7f9385','#848889','#476374','#b52525','#1c706f'].map(c=>({
    pbrMetallicRoughness:{baseColorFactor:[...new T.Color(c).toArray(),1],roughnessFactor:.5,metallicFactor:0}
  }));
  const mesh=materials.map((_,material)=>({primitives:[{attributes:{POSITION:0,NORMAL:1},indices:2,material}]}));
  const nodes=[];
  function box(text,x,y,z,w,d,h,m){
    nodes.push({name:text+'_'+nodes.length,mesh:m,translation:[x,z,-y],scale:[w,h,d]});
  }
  box('SITE_lawn',-14,-14,-.2,228,158,.35,1);
  box('SITE_road',0,-32.3,.01,130,14,.02,2);
  box('SITE_north',-14,34,.01,198,9,.02,2);
  box('SITE_west',-44,-62,.012,12,47,.02,2);
  box('SITE_east',39.655,-3,.013,5.91,25,.02,2);
  box('SITE_dropoff',0,-32.3,.135,16,4,.24,1);
  box('SITE_split',-35.6,-36,.135,4,2,.24,1);
  box('core',0,0,16,70,18,17,0);
  box('portal',0,-15,8,71,11,2,0);
  for(let x=-33.15;x<35;x+=3.9){
    for(let level=0;level<4;level++)box('pane',x,-9.14,11+3.85*level,3.44,.4,2.8,3);
  }
  for(let x=-35.1;x<36;x+=7.8)box('post',x,-19.7,3.5,1.3,1.2,7,0);
  for(let x of [-31.2,0,31.2])box('sign',x,-20.58,8,3.9,.16,.93,4);
  box('fever',-49,-3,2.3,10,25,4.6,0);box('east',53,0,2.3,18,17,4.6,0);
  box('triage',-2.17,-4.18,.85,2.62,5.31,1.10,5);
  for(let y of [-14.235,-12.425])box('registration',-7.28,y,.85,1.08,1.81,1.10,5);
  box('pharmacy',0,5.68,.85,6.76,.64,1.10,5);
  box('wall',0,6.08,2.3,15,.17,4,0);
  box('floor',0,-4.75,.2,15,21.5,.2,0);
  for(let x of [-7.51,7.51])box('panel',x,-13.33,2.3,.15,4.11,4,0);
  const data={asset:{version:'2.0'},scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes:mesh,materials,
    buffers:[{byteLength:bin.length}],
    bufferViews:[{buffer:0,byteOffset:0,byteLength:pos.length},{buffer:0,byteOffset:pos.length,byteLength:normal.length},{buffer:0,byteOffset:pos.length+normal.length,byteLength:index.length}],
    accessors:[{bufferView:0,count:24,type:'VEC3',componentType:5126,min:[-.5,-.5,-.5],max:[.5,.5,.5]},
      {bufferView:1,count:24,type:'VEC3',componentType:5126},{bufferView:2,count:36,type:'SCALAR',componentType:5123}]};
  let str=JSON.stringify(data);
  while(Buffer.byteLength(str)%4)str+=' ';
  const header=Buffer.alloc(20);
  header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+Buffer.byteLength(str)+bin.length,8);
  header.writeUInt32LE(Buffer.byteLength(str),12);header.write('JSON',16);
  const bh=Buffer.alloc(8);bh.writeUInt32LE(bin.length,0);bh.write('BIN',4);
  const glb=path.join(dir,'sample.glb'),html=path.join(dir,'sample.html');
  fs.writeFileSync(glb,Buffer.concat([header,Buffer.from(str),bh,bin]));
  pack(glb,html);
  return html;
}

(async()=>{
 checkLobby();
 if(process.argv[2]==='--walk-only')return;
 fs.mkdirSync(dir,{recursive:true});
 const file=process.argv[2]?path.resolve(process.argv[2]):fixture();
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true,args:['--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
   const page=await browser.newPage({viewport:{width:1280,height:786},offline:true});
   page.setDefaultTimeout(90000);
   const errors=[];
   page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('External request: '+req.url());});
   page.on('pageerror',e=>{errors.push(e.message);console.warn(e.message.slice(0,330));});
   page.on('console',msg=>{if(['warning','error'].includes(msg.type()))console.warn(msg.text().slice(0,350));if(msg.type()==='error')errors.push(msg.text().slice(0,500));});
   await page.goto(pathToFileURL(file).href);
   await page.waitForFunction(()=>!document.body.classList.contains('loading') || !document.getElementById('error').hidden);
   assert.equal(await page.locator('#error').textContent(),'');
   async function shot(name){
     await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
     await page.waitForTimeout(170);
     await page.screenshot({path:path.join(dir,name+'.jpg'),quality:88});
     console.log('checked',name);
   }
   const select=async name=>{
     await page.locator('[data-view="'+name+'"]').click();
     assert.equal(await page.locator('[aria-current=true]').getAttribute('data-view'),name);
     await shot(name);
   };
   assert.equal(await page.locator('[aria-current=true]').getAttribute('data-view'),'overview');
   for(const name of ['overview','front','emergency','lobby','rear'])await select(name);
   assert.equal(await page.locator('#grounds').isVisible(),true);
   await page.click('#grounds');assert.equal(await page.locator('#grounds').getAttribute('aria-pressed'),'false');
   await shot('hidden');
   for (const name of ['roads','dropoff','southwest','courtyard']) {
     await select(name);
     assert.equal(await page.locator('#grounds').getAttribute('aria-pressed'),'true');
   }
   await page.keyboard.press('s');assert.equal(await page.locator('#grounds').getAttribute('aria-pressed'),'false');
   await page.keyboard.press('6');assert.equal(await page.locator('#grounds').getAttribute('aria-pressed'),'true');
   await page.locator('#traceSwitch').click();
   await shot('routes');
   assert.equal(await page.locator('#traces').isVisible(),true);
   await page.mouse.dblclick(640,393);
   await shot('roads-zoom');
   await page.keyboard.press('t');
   await page.click('#reset');
   for(const name of ['south','west','sign','entrance','plan','detail','hall','nurse']){
     await page.selectOption('#gallery',name);
     assert.equal(await page.locator('#galleryPicker').getAttribute('aria-current'),'true');
     assert.equal(await page.locator('#gallery').inputValue(),name);
     await shot('album-'+name);
   }
   const inside=page.locator('#insideSelect');
   assert.deepEqual(await inside.locator('option').evaluateAll(opts=>opts.map(o=>o.value).filter(Boolean)),Object.keys(interiorViews));
   for(const [key,[label,eye,look,mm]] of Object.entries(interiorViews)){
     assert(eye.length===3&&look.length===3&&[...eye,...look,mm].every(Number.isFinite)&&mm>0,'室内机位无效 '+key);
     await inside.selectOption(key);
     assert.equal(await inside.inputValue(),key);
     assert.equal(await page.locator('#insideName').textContent(),label);
     assert(await page.locator('#walkHint').isVisible());
     assert(await page.locator('#walkPad').isVisible());
     assert(await page.locator('#traces').isHidden());
     await shot('room-'+key.replace(/[^\w\u4e00-\u9fff-]/g,'_'));
   }
   await page.keyboard.press('4');
   assert.equal(await inside.inputValue(),'hall');
   for(const key of ['arrival','service','pharmacy']){
     const b=page.locator('#counterNav button[data-room="'+key+'"]');
     await b.click();
     assert.equal(await inside.inputValue(),key);
     assert.equal(await b.getAttribute('aria-pressed'),'true');
   }
   await page.keyboard.press('4');
   const siteState=await page.locator('#grounds').getAttribute('aria-pressed');
   await page.mouse.move(570,350);await page.mouse.down();await page.mouse.move(680,383,{steps:3});await page.mouse.up();
   await page.keyboard.down('w');await page.waitForTimeout(180);await page.keyboard.up('w');
   await page.keyboard.press('s');
   assert.equal(await page.locator('#grounds').getAttribute('aria-pressed'),siteState);
   await shot('inside-move');
   await page.keyboard.press('r');
   await page.keyboard.press('1');
   assert(await page.locator('#walkPad').isHidden());
   assert.equal(await inside.inputValue(),'');
   await page.mouse.move(592,355);await page.mouse.down();await page.mouse.move(665,390,{steps:3});await page.mouse.up();
   await page.mouse.wheel(0,-205);
   await shot('move');
   await page.click('#reset');await page.click('#help');
   assert.equal(await page.locator('dialog').isVisible(),true);
   await page.keyboard.press('Escape');
   await page.setViewportSize({width:390,height:844});await shot('mobile');
   await page.locator('[data-view="lobby"]').click();await shot('phone-lobby');
   for(const key of ['arrival','service','pharmacy']){
     await inside.selectOption(key);
     assert.equal(await inside.inputValue(),key);
     assert(await page.locator('#counterNav').isVisible());
     await shot('phone-'+key);
   }
   await inside.selectOption(Object.keys(interiorViews).find(k=>interiorViews[k][0].includes('口腔'))||'nurse');
   assert(await page.locator('#walkPad').isVisible());
   await shot('phone-room');
   await page.locator('[data-view="roads"]').click();await shot('phone-roads');await page.keyboard.press('t');await shot('phone-trace');await page.keyboard.press('t');
   await page.locator('[data-view="courtyard"]').click();await shot('phone-courtyard');
   await page.setViewportSize({width:844,height:390});
   await page.locator('[data-view="roads"]').click();await shot('phone-wide-roads');
   for(const [width,height] of [[320,650],[390,844],[720,1024],[844,390],[960,640],[1280,786]]){
     await page.setViewportSize({width,height});
     const fits=await page.locator('#views').evaluate(nav=>{
       const controls=[...nav.querySelectorAll('button,#galleryPicker')];
       return controls.every(el=>{
         const rect=el.getBoundingClientRect();
         return rect.left>=0 && rect.right<=innerWidth && rect.bottom<=innerHeight && el.scrollWidth<=el.clientWidth+1;
       });
     });
     assert(fits,'机位按钮越界 '+width+'×'+height);
   }
   assert.deepEqual(errors,[]);
   console.log('No page errors. Offline test complete.');
 } finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
