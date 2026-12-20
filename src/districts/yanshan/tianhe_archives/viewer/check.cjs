// SPDX-License-Identifier: MIT
const {modules}=require('./build.cjs'),path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const {chromium}=require(path.join(modules,'playwright-core'));
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
 const p=await browser.newPage({viewport:{width:1240,height:795}});
 const errors=[];p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,280));errors.push(m.text())}});
 p.setDefaultTimeout(60000);
 await p.goto(pathToFileURL(path.resolve(__dirname,'../天河档案馆漫游.html')).href);
 for(let i=0;i<13;i++){
  await p.locator('nav button').nth(i).click();await p.locator('#shot').evaluate(el=>el.decode());
 }
 await p.locator('nav button').first().click();
 await p.locator('#space').click();await p.waitForFunction(()=>document.querySelector('#load').hidden&&!document.querySelector('canvas').hidden);
 for(const [i,key] of [[0,'front'],[5,'detail'],[3,'roads'],[9,'gallery'],[10,'kapok'],[11,'family'],[12,'lecture']]){
   if(i)await p.locator('nav button').nth(i).click();
   await p.screenshot({path:path.resolve(__dirname,'../tmp/web-'+key+'.png')});
   console.log(key,await p.locator('h2').innerText());
 }
 await p.keyboard.press('w');await p.locator('#home').click();await p.locator('#still').click();
 const compare=path.resolve(__dirname,'../新旧对照.html');
 if(require('node:fs').existsSync(compare)){
  await p.goto(pathToFileURL(compare).href);
  assert.equal(await p.locator('tbody tr').count(),100);
  for(let i=0;i<13;i++){
   await p.locator('nav button').nth(i).click();
   await p.locator('figure img').evaluateAll(images=>Promise.all(images.map(im=>im.decode())));
  }
  await p.locator('#area').click();assert.equal(await p.locator('tbody tr:visible').count(),5);
  await p.locator('#all').click();await p.selectOption('#type',{label:'推定'});
  assert.equal(await p.locator('tbody tr:visible').count(),14);
  await p.selectOption('#type',{label:'全部依据'});await p.fill('input','东北弯道');
  assert.equal(await p.locator('tbody tr:visible').count(),1);
  await p.fill('input','');await p.locator('nav button').first().click();
  await p.screenshot({path:path.resolve(__dirname,'../tmp/audit.png')});
  console.log('26 comparison plates / 100 rows / filters OK');
 }
 assert.equal(errors.length,0);console.log('13 plates / WebGL / switches OK')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
