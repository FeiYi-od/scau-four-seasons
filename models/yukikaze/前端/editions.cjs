// SPDX-License-Identifier: MIT
// Offline release smoke test. Run after building all four editions.
'use strict';
const {chromium}=require('playwright');
const {takePost,leavePost,aimCenter}=require('./test.cjs');
const {pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs');
const assert=require('node:assert/strict');
const {gunzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
const out=path.join(__dirname,'核验');
fs.mkdirSync(out,{recursive:true});

(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']});
 const textures=new Set();
 try{
  for(const [id,label] of Object.entries({red:'教官团红旗版',white:'教官团白旗版',mosaic:'打码版',original:'原旗版'})){
   const dir=path.resolve(__dirname,'..',id==='mosaic'?'':label);
   const html=path.join(dir,'雪风号.html'),payload=fs.readFileSync(html,'utf8').match(/id="model">([^<]+)/)[1];
   const glb=fs.readFileSync(path.join(dir,'雪风号.glb'));
   assert(glb.equals(gunzipSync(Buffer.from(payload,'base64'))));
   const end=20+glb.readUInt32LE(12),doc=JSON.parse(glb.subarray(20,end));
   for(const name of ['Yuki_Br_walnut','Yuki_Br_plot','Yuki_Br_enamel']){
     const index=doc.materials.findIndex(m=>m.name===name);
     assert(doc.materials[index]?.pbrMetallicRoughness?.baseColorTexture,id+' missing '+name);
     const faces=doc.meshes.flatMap(m=>m.primitives).filter(p=>p.material===index);
     assert(faces.length>0&&faces.every(p=>Number.isInteger(p.attributes.TEXCOORD_0)),id+' UV '+name);
   }
   const flag=doc.nodes.find(n=>n.name==='Ensign');
   assert.equal(flag.extras.edition,id);
   const mat=doc.materials[doc.meshes[flag.mesh].primitives[0].material];
   assert.equal(mat.name.toLowerCase(),'fly_'+id);
   assert.equal(doc.materials.filter(m=>m.name.startsWith('Fly_')).length,1);
   const tex=doc.textures[mat.pbrMetallicRoughness.baseColorTexture.index];
   const buf=doc.bufferViews[doc.images[tex.source].bufferView];
   const at=end+8+(buf.byteOffset||0);
   textures.add(createHash('sha256').update(glb.subarray(at,at+buf.byteLength)).digest('hex'));
   const page=await browser.newPage({offline:true,viewport:{width:1170,height:740}});
   const errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,300))});
   page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
   await page.addInitScript(()=>{
    const start=AudioBufferSourceNode.prototype.start;
    window.sounds=[];
    AudioBufferSourceNode.prototype.start=function(...args){
     window.sounds.push([this.loop,this.buffer.duration]);
     return start.apply(this,args);
    };
   });
   await page.goto(pathToFileURL(html).href);
   await page.waitForFunction(()=>document.querySelector('#progress').hidden);
   assert((await page.title()).includes(label));
   await page.locator('[data-view=ensign]').click();
   await page.waitForTimeout(930);
   await page.screenshot({path:path.join(out,id+'.png')});
   const press=k=>page.keyboard.press(k);
   await press('1');
   await page.waitForSelector('#aboard[data-mode=helm]');
   await press('m');
   await page.waitForFunction(()=>window.sounds.filter(([loop,d])=>loop&&d>8).length===2);
   await page.keyboard.down('w');await page.keyboard.down('d');
   await page.waitForFunction(()=>Number(document.querySelector('#kt').textContent)>0.5);
   await press('c');
   await page.waitForSelector('#aboard[data-mode=chase]');
   assert(await page.evaluate(()=>Number(document.querySelector('#kt').textContent)>.5));
   await page.keyboard.up('w');await page.keyboard.up('d');
   await press('h');await press('x');
   await takePost(page,'M1');
   // A decoded 2.93 s report belongs to the mouse shot, not the horn.
   const reports=()=>page.evaluate(()=>window.sounds.filter(([loop,d])=>!loop&&d>2.8&&d<3).length);
   assert.equal(await reports(),0);
   await aimCenter(page);await page.mouse.down();await page.mouse.up();
   await page.waitForFunction(()=>window.sounds.some(([loop,d])=>!loop&&d>2.8&&d<3));
   await leavePost(page);await press('Escape');
   await page.waitForSelector('#views');
   console.log(id,mat.name,await page.evaluate(()=>window.sounds),errors);
   assert.deepEqual(errors,[]);await page.close();
  }
  assert.equal(textures.size,4);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
