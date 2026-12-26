// SPDX-License-Identifier: MIT
'use strict';
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const snap=process.argv.includes('--snap');

(async()=>{
  const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']});
  try {
    const page=await b.newPage({offline:true,viewport:{width:1224,height:740}});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))});
    await page.goto(pathToFileURL(path.resolve(__dirname,'巡检.tmp.html')).href);
    await page.waitForFunction(()=>!!window.inspectModel?.sail);
    const shot=async id=>{
      if(!snap)return;
      const dir=path.join(__dirname,'核验');fs.mkdirSync(dir,{recursive:true});
      await page.waitForTimeout(350);
      await page.screenshot({path:path.join(dir,'rescue-'+id+'.png')});
    };
    // Project a visible part into the live canvas and exercise the actual pointer handler.
    const clickPart=async kind=>{
      await page.waitForTimeout(340);
      const [x,y]=await page.evaluate(kind=>{
        const {sail,renderer}=inspectModel;
        const bounds=renderer.domElement.getBoundingClientRect();
        const node=(kind==='buoy'?sail.rescue.rings:sail.rescue.boats)
          .find(n=>n.id===(kind==='buoy'?'Aft_P':'Waist_P'));
        const target=node.pos.clone();
        target.y+=kind==='buoy'?.302:.689;
        target.project(sail.camera);
        return [bounds.left+bounds.width*(1+target.x)/2,bounds.top+bounds.height*(1-target.y)/2];
      },kind);
      await page.mouse.click(x,y);
    };
    await page.locator('#embark').click();
    const summary=await page.evaluate(()=>{
      const {rescue:r,deck}=window.inspectModel.sail;
      const failures=[],notes=[];
      const check=(ok,msg)=>{if(!ok)failures.push(msg)};
      for(const b of r.boats){
        const {id,pos,dir}=b;
        deck.locate(pos.x,dir*4.75,false,-dir*Math.PI*.5,-.51);
        check(r.option()?.boat===b,'deck '+id);
        check(r.hit(b.hull),'lower '+id);
        r.tick(1,true);check(b.hull.position.y>pos.y,'lift '+id);
        r.tick(1,true);check(Math.abs(b.hull.position.z)>5.3,'swing '+id);
        r.tick(4,true);check(b.progress===1&&b.hull.position.y<.6,'afloat '+id);
        check(r.option()?.title==='登上小艇','ready '+id);
        r.act(r.option());r.tick(2,true);
        check(r.seated&&r.eye().y<2&&Math.abs(r.eye().z)>6,'boarding '+id);
        r.act(r.option());r.tick(2,true);check(!r.seated,'leave '+id);
        check(r.hit(b.winch),'winch '+id);r.tick(6,true);
        check(!b.progress&&pos.distanceTo(b.hull.position)<.001,'recover '+id);
        notes.push([id,deck.p.x,deck.p.z]);
      }
      for(const ring of r.rings) {
        const {id,pos,dir}=ring;
        const z=id.startsWith('Stores')?4.37:pos.z*dir+.98;
        deck.locate(pos.x,z*dir,false,-Math.PI*.5*dir,-.45);
        check(r.option()?.ring===ring,'reach '+id);
        check(r.hit(ring.node)&&r.held===ring,'take '+id);r.tick(.1,true);
        const n=ring.node.position.clone();
        deck.locate(44,1.51,false,0,0);
        check(!r.hit(ring.rack)&&r.held===ring,'cannot reach distant rack '+id);
        deck.locate(pos.x,z*dir,false,-Math.PI*.5*dir,-.45);
        r.act(r.option());
        check(!r.held&&ring.node.position.distanceTo(pos)<.001&&n.distanceTo(pos)>1,'hang '+id);
        r.reset();
        notes.push([id,deck.p.x,deck.p.z]);
      }
      return {notes,failures,boats:r.boats.length,rings:r.rings.length};
    });
    console.log(JSON.stringify(summary));
    assert.equal(summary.boats,4);assert.equal(summary.rings,8);
    await page.evaluate(()=>inspectModel.sail.jump('buoy'));
    await shot('rack');
    await clickPart('buoy');await shot('ring');
    assert(await page.evaluate(()=>!!inspectModel.sail.rescue.held));
    await page.keyboard.press('e');
    assert(await page.evaluate(()=>!inspectModel.sail.rescue.held));
    await page.evaluate(()=>inspectModel.sail.jump('boat'));
    await shot('boat');
    await clickPart('boat');
    await page.evaluate(()=>inspectModel.sail.rescue.tick(6,true));
    await shot('water');
    await page.keyboard.press('e');
    await page.evaluate(()=>inspectModel.sail.rescue.tick(2,true));
    await shot('seat');
    assert(await page.evaluate(()=>inspectModel.sail.rescue.seated));
    await page.keyboard.press('e');
    await page.evaluate(()=>inspectModel.sail.rescue.tick(2,true));
    assert(await page.evaluate(()=>!inspectModel.sail.rescue.seated));
    await page.keyboard.press('r');
    assert(await page.evaluate(()=>inspectModel.sail.rescue.boats.every(b=>!b.goal&&!b.progress)));
    assert.deepEqual(summary.failures,[]);
    assert.deepEqual(errors,[]);
    console.log('四艇下水、登艇、回收和八个救生圈取挂通过。');
  } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
