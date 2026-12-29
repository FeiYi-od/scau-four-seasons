// SPDX-License-Identifier: MIT
// Use the built site's real relative paths. No API keys, account or remote assets.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {cleanShot,launch} from '../../engine/scripts/chrome.mjs'

const home=new URL(process.argv[2]||'http://127.0.0.1:4187/')
const shots=process.env.WUSHAN_LANDING_SHOTS
if(shots)await mkdir(shots,{recursive:true})
const browser=await launch()
try{
  for(const touch of [false,true]){
    const label=touch?'touch':'desktop'
    const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1440,height:860},
      hasTouch:touch,isMobile:touch,reducedMotion:'reduce'})
    const errors=[],requests=[]
    page.setDefaultTimeout(30000)
    page.on('pageerror',error=>{errors.push(String(error));console.error(String(error))})
    page.on('response',response=>{if(response.status()>=400)errors.push(response.status()+' '+response.url())})
    // A connection reset has no HTTP status. Ignore navigations cancelling old
    // preloads, but never let an interrupted map page or thumbnail pass silently.
    page.on('requestfailed',request=>{
      const reason=request.failure()?.errorText
      if(reason==='net::ERR_ABORTED'||page.isClosed())return
      const message=reason+' '+request.url()
      errors.push(message)
      console.error(label,message)
    })
    page.on('request',request=>requests.push(request.url()))
    const press=async selector=>touch?page.locator(selector).tap():page.locator(selector).click()
    async function frame(name){
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' horizontal overflow')
      if(shots)await cleanShot(page,join(shots,label+'-'+name+'.png'))
    }
    const shared=new URL(home)
    shared.searchParams.append('v','old')
    await page.goto(shared.href)
    assert.equal(page.url(),home.href)
    await page.waitForFunction(()=>document.querySelector('#letterTitle img')?.naturalWidth>0)
    assert.equal(await page.locator('#repository').getAttribute('href'),'https://github.com/KevinYoung-Kw/scau-wushan')
    assert.match(await page.locator('#startPlace').textContent(),/体育馆广场/)
    assert.equal(await page.title(),'游历华南农业大学')
    assert.equal(await page.locator('html').getAttribute('data-build'),null)
    const play=new URL(await page.locator('#go').getAttribute('href'),home)
    assert.equal(play.pathname,new URL('play.html',home).pathname)
    assert.equal(play.searchParams.get('v'),null)
    await frame('cover')
    await press('#gameGuide')
    await page.waitForSelector('#contributors dt')
    assert(await page.locator('#contributors dt').count()>0)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await frame('guide')
    await page.goBack()
    await page.locator('#readJournal').waitFor()
    await press('#readJournal')
    await page.locator('#journal[open]').waitFor()
    assert.match(await page.locator('#engineGuide').getAttribute('href'),/\/tree\/main\/engine$/)
    await frame('journal')
    await press('#closeJournal')
    await press('#viewAlbum')
    await page.locator('#fullPhoto[open]').waitFor()
    await press('#printNext')
    await frame('album')
    await press('#closePhoto')
    await press('[data-place=lake]')
    assert.match(await page.locator('#startPlace').textContent(),/洪泽湖/)
    await press('#openOptions')
    await press('#qualityHigh')
    await page.keyboard.press('Escape')
    await press('#explore')
    await page.waitForURL(/explore\.html\?quality=clear/)
    assert.equal(new URL(page.url()).searchParams.get('v'),null)
    assert.equal(await page.locator('html').getAttribute('data-build'),null)
    await page.waitForFunction(()=>document.querySelector('#photo')?.naturalWidth>0)
    assert((await page.locator('#places button').count())>=39)
    assert(await page.evaluate(()=>{
      const tabs=document.querySelector('#tabs')
      const buttons=[...tabs.children]
      return tabs.scrollWidth<=tabs.clientWidth+1&&buttons.every((t,i)=>{
        const a=t.getBoundingClientRect()
        return t.scrollWidth<=t.clientWidth+1&&a.height>=32&&buttons.slice(0,i).every(other=>{
          const b=other.getBoundingClientRect()
          return a.top>=b.bottom-.5||a.left>=b.right-.5
        })
      })
    }),'area tabs overlap or clip')
    await page.waitForFunction(()=>{
      const list=document.querySelector('#places').getBoundingClientRect()
      const images=Array.from(document.querySelectorAll('#places img')).filter(i=>i.getBoundingClientRect().top<list.bottom)
      return images.length>0&&images.every(i=>i.complete&&i.naturalWidth>0)
    })
    await frame('atlas')
    // A query in the wrong district can be broadened without retyping it.
    await press('#tabs button:text-is("华山")')
    await page.fill('#find','紫荆桥东')
    assert.match(await page.locator('#empty button').textContent(),/全校/)
    if(touch)await press('#empty button')
    else{
      await page.keyboard.press('Enter')
      assert(await page.locator('#empty button').evaluate(el=>el===document.activeElement))
      await page.keyboard.press('Enter')
    }
    assert.equal(await page.locator('#find').inputValue(),'紫荆桥东')
    assert.equal(new URL(await page.locator('#play').getAttribute('href'),home).hash,'#campus.east-bank')
    await page.fill('#find','一处不存在的出发点')
    await press('#empty button')
    assert.equal(await page.locator('#find').inputValue(),'')
    await press('#tabs button:text-is("历史建筑区")')
    for(const id of ['district.twelve.entry','district.thirteen.entry','district.house14.arrival','district.house15.arrival','district.art24.entry']){
      assert.equal(await page.locator('#places img[data-id="'+id+'"]').count(),1)
    }
    await press('#tabs button:text-is("全部")')
    // Both art buildings should be discoverable, without sending a generic
    // college search to the music school or a dormitory.
    await page.fill('#find','艺术学院')
    assert.deepEqual(await page.locator('#places img').evaluateAll(a=>a.map(i=>i.dataset.id)),
      ['district.art24.entry','district.hs032.arrival'])
    await press('#places button:has(img[data-id="district.hs032.arrival"])')
    assert.equal(new URL(await page.locator('#play').getAttribute('href'),home).hash,'#district.hs032.arrival')
    await page.fill('#find','艺术学院主楼')
    assert.equal(new URL(await page.locator('#play').getAttribute('href'),home).hash,'#district.art24.entry')
    await page.fill('#find','足球')
    await page.waitForFunction(()=>document.querySelector('#title')?.textContent.includes('六一'))
    assert.equal(new URL(await page.locator('#play').getAttribute('href'),home).hash,'#liuyi.kickoff')
    for(const id of ['district.liuyi.arrival','district.liuyistore.arrival','district.liuyiprops.arrival','liuyi.kickoff']){
      await press('#choices [data-id="'+id+'"]')
      await page.waitForFunction(id=>{
        const image=document.querySelector('#photo')
        return image?.dataset.id===id&&image.naturalWidth>0
      },id)
      const point=new URL(await page.locator('#play').getAttribute('href'),home)
      assert.equal(point.hash,'#'+id)
      assert.equal(point.searchParams.get('quality'),'clear')
    }
    await frame('football')
    await page.fill('#find','档案馆')
    assert.equal(await page.locator('#places button').count(),2)
    for(const [term,title,points,shot] of [
      ['华农档案馆','华农档案馆',['district.archives.entry'],''],
      ['体育教研部','十二号楼',['district.twelve.entry'],''],
      ['艺术学院','艺术学院',['district.art24.entry','district.art24.gallery','district.art24.court','district.art24.terrace'],'art'],
      ['校友会','十三号楼',['district.thirteen.entry'],''],
      ['14 号楼','十四号楼',['district.house14.arrival','district.house14.east'],'history'],
      ['天河档案馆','天河区国家档案馆',['district.tianhe.arrival','district.tianhe.gallery','district.tianhe.lobby'],'archives'],
      ['华山十二栋','华山 12 栋',['district.hs17.open'],''],
      ['华山13栋','华山 13 栋',['district.hs17.mixed'],'room'],
      ['西湖步桥','星湖石拱桥',['huashan.bridge'],'bridge'],
      ['紫荆桥','紫荆桥',['campus.zijing','campus.east-bank'],'east'],
      ['紫金桥','紫荆桥',['campus.zijing'],'zijing'],
      ['清运','西北广场清运点',['clean.start','hn001.start'],'clean'],
      ['华山下院','华山下院',['huashan.shedwalk','huashan.shedtop'],'lower'],
      ['华山一号楼','一号楼',['district.hs029.arrival'],''],
      ['七号楼','七号楼（人文与法学学院）',['district.hs030.arrival'],''],
      ['食品学院','食品学院楼',['district.hs037.arrival'],''],
      ['温氏楼','温氏楼',['district.hs053.arrival'],''],
      ['蓝色厢式轻卡','华山快递站',['huashan.shelves','huashan.driver'],'van'],
      ['华山9栋快递站','华山快递站',['huashan.shelves'],''],
      ['华山9栋','华山 8、9 栋',['campus.hs.d08-09.lobby'],''],
      ['华山十一栋','华山 10、11 栋',['campus.hs.d10-11.lobby'],''],
      ['华山15栋','华山 15 栋',['campus.hs.d15.court'],'yard'],
      ['新学活','新学活',['huashan.activity'],''],
      ['东区运动场北侧','东区运动场北侧',['district.northfield.fitness','district.northfield.court','district.northfield.board'],'northfield'],
      ['紫金桥东引道','紫荆桥东引道',['district.eastapproach.gantry'],''],
      ['测速龙门架','紫荆桥东引道',['district.eastapproach.gantry'],''],
      ['紫荆桥东引道','紫荆桥东引道',['district.eastapproach.gantry','district.eastapproach.crossing'],'eastramp'],
      ['华山运动场','华山田径场',['huashan.stands'],'track']
    ]){
      await page.fill('#find',term)
      assert.equal(await page.locator('#title').textContent(),title)
      for(const id of points){
        await press('#choices [data-id="'+id+'"]')
        await page.waitForFunction(id=>{
          const photo=document.querySelector('#photo')
          return photo?.dataset.id===id&&photo.naturalWidth>0
        },id)
        const point=new URL(await page.locator('#play').getAttribute('href'),home)
        assert.equal(point.hash,'#'+id)
        assert.equal(point.searchParams.get('quality'),'clear')
      }
      if(shot)await frame(shot)
    }
    // Verify what the search actually selects before the user touches a result.
    // The older dormitory, market and two gates must keep their own shortcuts.
    for(const [query,id,title,area] of [
      ['飘香路北门','district.piaoxiang73.arrival','飘香路 · 北门管控口','泰山'],
      ['荷园食堂','district.heyuan77.arrival','荷园饭堂','启林南'],
      ['15 号楼','district.house15.arrival','十五号楼','历史建筑区'],
      ['三角市木屋','district.sanjiao89.arrival','三角市便民服务站','嵩山'],
      ['黑山十二栋','district.heishan90.arrival','黑山 12 栋南巷','南区']
    ]){
      await page.fill('#find',query)
      const point=new URL(await page.locator('#play').getAttribute('href'),home)
      assert.equal(point.hash,'#'+id,query)
      assert.equal(point.searchParams.get('quality'),'clear')
      assert.equal(point.searchParams.get('v'),null)
      assert.equal(await page.locator('#title').textContent(),title)
      assert.equal(await page.locator('#region span').textContent(),area)
      await page.waitForFunction(id=>{
        const photo=document.querySelector('#photo')
        const thumb=document.querySelector('#places [aria-current=true] img')
        return photo?.dataset.id===id&&thumb?.dataset.id===id&&photo.naturalWidth>thumb.naturalWidth&&thumb.naturalWidth>0
      },id)
    }
    // Choosing the right building alone is insufficient: check the actual
    // play target before any manual click on a door, vehicle or bridge bank.
    for(const [query,id] of [
      ['泰山宿舍北门','district.tsnorth.entry'],['北门管控口','district.piaoxiang73.arrival'],
      ['荷园','district.heyuan77.arrival'],['QN-006','district.heyuan77.arrival'],
      ['三十五号楼','district.hs042.arrival'],['十五号楼','district.house15.arrival'],
      ['华山15栋','campus.hs.d15.court'],['LS-013','district.house15.arrival'],
      ['三角市维修铺','district.sanjiao89.arrival'],['三角市','district.ss001.entry'],
      ['黑山 12 栋','district.heishan90.arrival'],['华山12栋','district.hs17.open'],
      ['东区篮球场','district.northfield.court'],['单杠','district.northfield.fitness'],['东区记分牌','district.northfield.board'],
      ['十二号楼','district.twelve.entry'],['LS-011','district.thirteen.entry'],
      ['24 号楼','district.art24.entry'],['二十四号楼','district.art24.entry'],
      ['艺术学院音乐楼','district.hs032.arrival'],['11 号楼','district.hs032.arrival'],
      ['音乐楼南门','district.hs032.arrival'],['艺术学院','district.art24.entry'],
      ['华山11栋','campus.hs.d10-11.lobby'],['教一','district.hs031.arrival'],
      ['教二南廊','district.hs042.arrival'],['公共管理学院','district.ls017.arrival'],
      ['温氏综合训练馆','district.qb020.arrival'],['生科楼','district.ss003.arrival'],
      ['园艺学院','district.ys002.arrival'],['莘园食堂','district.ys008.arrival'],
      ['1 号楼','district.hs029.arrival'],['人文与法学学院','district.hs030.arrival'],
      ['HS-037','district.hs037.arrival'],['食品学院南门','district.hs037.arrival'],
      ['22-2 号楼','district.hs053.arrival'],['动物科学学院温氏楼','district.hs053.arrival'],
      ['陈瑞球林满珍伉俪大楼','district.art24.entry'],['湾区设计与艺术学院','district.art24.entry'],
      ['LS-027','district.art24.entry'],['一楼美术馆','district.art24.gallery'],
      ['西中庭','district.art24.court'],['三楼连廊','district.art24.terrace'],
      ['艺术学院美术馆','district.art24.gallery'],['艺术学院外廊','district.art24.terrace'],
      ['十四号楼东门','district.house14.east'],['14号楼西门','district.house14.arrival'],
      ['东门','district.huijinggate.entry'],['东门停车场','district.huijinggate.parking'],
      ['东校门停车场','district.huijinggate.parking'],['汇景北门','district.huijinggate.entry'],
      ['林下停车场','district.huijinggate.parking'],['东广场','district.huijinggate.square'],
      ['蓝色厢式轻卡','huashan.driver'],['华山9栋快递站','huashan.shelves'],
      ['清运车','clean.start'],['HN-001','hn001.start'],['无人车','hn001.start'],
      ['泰山快递站','district.tsexpress.hall'],['取件柜','district.tsexpress.aisle'],
      ['顺丰','district.tsexpress.canopy'],['紫金桥','campus.zijing'],
      ['紫金桥东','campus.east-bank'],['紫荆桥西','campus.zijing'],['紫荆桥东','campus.east-bank']
    ]){
      await page.fill('#find',query)
      assert.equal(new URL(await page.locator('#play').getAttribute('href'),home).hash,'#'+id,query)
      assert.equal(await page.locator('#choices [aria-pressed=true]').getAttribute('data-id'),id)
    }
    // An explicit choice in the same search must survive history restore.
    await press('#choices [data-id="campus.zijing"]')
    await page.goBack()
    await page.waitForFunction(()=>location.hash==='#campus.east-bank')
    assert.equal(await page.locator('#choices [aria-pressed=true]').getAttribute('data-id'),'campus.east-bank')
    await page.goForward()
    await page.waitForFunction(()=>location.hash==='#campus.zijing')
    assert.equal(await page.locator('#choices [aria-pressed=true]').getAttribute('data-id'),'campus.zijing')
    await page.fill('#find','游泳场')
    await page.waitForFunction(()=>document.querySelector('#title')?.textContent.includes('游泳'))
    await page.locator('#choices button').last().click()
    const link=new URL(await page.locator('#play').getAttribute('href'),home)
    assert.equal(link.pathname,new URL('play.html',home).pathname)
    assert.equal(link.searchParams.get('quality'),'clear')
    assert.equal(link.searchParams.get('v'),null)
    assert.match(link.hash,/^#[a-z][a-z0-9_.-]+$/)
    assert(!requests.some(url=>/\/engine\.[a-f0-9]+\.js|\/play\.html/.test(url)), 'home unexpectedly downloaded the game')
    await press('#play')
    await page.waitForURL(link.href,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>!!window.wushan?.actor&&!document.querySelector('#boot'),null,{timeout:120000})
    // Old pinned sites have no movement pack. When it is present, a
    // normal trip from the atlas must activate it and retain room access.
    const entry=await page.evaluate(()=>({
      pack:!!JSON.parse(document.getElementById('wushan-build').textContent).movement,
      active:!!window.wushanNext,room:!!window.wushan.room()
    }))
    if(entry.pack){
      assert(entry.active,'the atlas opened a campus without movement')
      assert(entry.room,'the campus lost access to rooms')
    }
    assert.deepEqual(errors,[])
    console.log(label,'home, journal, album, atlas, live player',link.hash)
    await page.close()
  }
}finally{await browser.close()}
