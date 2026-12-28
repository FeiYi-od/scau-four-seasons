// SPDX-License-Identifier: MIT
// Offline smoke test. Pass an output directory when using build.py --out.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {chromium} from 'playwright'
import * as T from 'three'
import {mountFleet} from './fleet.mjs'

const directory = resolve(process.argv[2] ?? join(import.meta.dirname,'build'))
const file = join(directory,'雪风号湖上列阵.html')
const survey = JSON.parse(readFileSync(join(directory,'fleet.json')))
const html = readFileSync(file,'utf8')
const blob = JSON.parse(html.split('id="assets">')[1].split('</script>')[0])
assert.deepEqual(blob.report, survey)
const glb = gunzipSync(Buffer.from(blob.ship,'base64'))
assert.equal(createHash('sha256').update(glb).digest('hex'), survey.shipSHA256)

function lifecycle() {
  const world = new T.Scene(), ship = new T.Group(), part = new T.Mesh(new T.BoxGeometry())
  part.position.set(-40,2,1)
  ship.add(part)
  const fleet = mountFleet(world,ship,survey)
  const group = world.children[0], mesh = group.children[0]
  assert(!group.visible)
  assert.equal(mesh.geometry,part.geometry)
  assert.equal(mesh.material,part.material)
  for (const mode of ['fit','actual']) for (const lake of survey.lakes) {
    const row = fleet.show(lake.key,mode)
    assert.equal(row,lake[mode])
    assert.equal(mesh.count,row?.centers.length ?? 0)
    assert.equal(group.visible,!!row)
    if (!row) continue
    row.centers.forEach(([x,z],i)=>{
      const matrix = new T.Matrix4()
      mesh.getMatrixAt(i,matrix)
      const expected = part.position.clone().multiplyScalar(row.scale)
        .applyAxisAngle(new T.Vector3(0,1,0),row.yaw)
        .add(new T.Vector3(x,lake.level,z))
      assert(expected.distanceTo(new T.Vector3().setFromMatrixPosition(matrix)) < .0002)
    })
  }
  fleet.hide()
  assert.equal(mesh.count,0)
  assert.throws(()=>fleet.show('unknown'))
  fleet.dispose()
  fleet.dispose()
  assert.equal(world.children.length,0)
  assert.throws(()=>fleet.show('hongze'))
}

lifecycle()
const browser = await chromium.launch({
  channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']
})
try {
  const page = await browser.newPage({viewport:{width:1680,height:960},offline:true,hasTouch:true})
  const errors = []
  page.on('request',r=>{if (/^https?:/.test(r.url())) errors.push(r.url())})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if (e.type()==='error') errors.push(e.text())})
  const byId = id=>page.locator('#'+id)
  const shot = name=>page.screenshot({path:join(directory,name+'.jpg'),quality:93})
  const active = ()=>byId('position').innerText()
  await page.goto(pathToFileURL(file).href)
  await byId('progress').waitFor({state:'hidden',timeout:90000})
  await shot('hongze')
  for (const lake of survey.lakes) {
    await byId('lake').selectOption(lake.key)
    for (const mode of ['fit','actual']) {
      await byId(mode).click()
      const state = await active()
      assert(state.includes(lake.name))
      assert(state.includes((lake[mode]?.centers.length ?? 0)+' 艘'))
      assert.equal(await byId('close').isDisabled(), !lake[mode])
      if (lake.key==='zhaoyang' && mode==='fit') await shot('preview')
      if (lake.key==='xihu' && mode==='actual') await shot('empty')
    }
  }
  await byId('fit').click()
  await byId('lake').selectOption('hongze')
  await byId('toggle').click()
  assert((await active()).includes('已隐藏'))
  await shot('hidden')
  await byId('toggle').click()
  await byId('overhead').click()
  await shot('overhead')
  await byId('close').click()
  await shot('close')
  await byId('license').click()
  assert(await byId('credits').isVisible())
  await page.keyboard.press('Escape')
  await page.setViewportSize({width:390,height:844})
  await byId('orbit').tap()
  await shot('phone')
  await byId('actual').tap()
  assert((await active()).includes('100%'))
  await byId('toggle').tap()
  assert((await active()).includes('已隐藏'))
  assert.deepEqual(errors,[])
  console.log('OK: two modes, seven lakes, three views, hide/show, dispose, offline desktop & touch')
} finally {
  await browser.close()
}
