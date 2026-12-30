// Test the keyboard path against a running local preview, with no in-game test hooks.
const {createRequire} = require('node:module')
const path = require('node:path')
const {existsSync} = require('node:fs')
const assert = require('node:assert/strict')
const engine = createRequire(path.resolve(__dirname, '../../engine/package.json'))
const {chromium} = engine('playwright-core')

async function check() {
  const exe = process.env.CHROME_PATH || chromium.executablePath()
  const browser = await chromium.launch({
    ...(existsSync(exe) ? {executablePath:exe} : {channel:'chrome'}),
    headless:true, args:['--mute-audio','--enable-webgl','--enable-gpu']
  })
  try {
    const page = await browser.newPage({viewport:{width:1600,height:960}})
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('response', r => {if (r.status() >= 400) errors.push(r.url().slice(0,120))})
    const mode = async text => {
      await page.locator('#mode').filter({hasText:text}).waitFor({state:'visible', timeout:25000})
      console.log(await page.locator('#mode').innerText())
    }
    const key = k => page.keyboard.press(k)
    const ready = () => page.locator('#others').waitFor({state:'visible', timeout:30000})
    const port = Number(process.env.PORT || 4457)
    await page.goto('http://127.0.0.1:'+port+'/',{waitUntil:'domcontentloaded',timeout:145000})
    await page.locator('#boot').waitFor({state:'detached',timeout:145000})
    await mode(/步行/)
    await key('e')
    await mode(/已持有/)
    await page.waitForTimeout(1000)
    await key('f')
    await ready()
    for (const [k, text] of [
      ['j',/直拳/], ['k',/前踢/], ['l',/屏障|护盾/], ['1',/光箭/], ['2',/闪光/],
      ['3',/切割/], ['4',/冷冻/], ['5',/连射/], ['6',/定身/], ['7',/爆裂/]
    ]) {
      await key(k)
      await mode(text)
      await ready()
    }
    await key('Space')
    await mode(/小跳/)
    await page.waitForTimeout(310)
    await key('Space')
    await mode(/二段/)
    await page.waitForTimeout(260)
    await key('Shift')
    await mode(/飞行/)
    // The item viewer must own Q even when flight binds it to descend.
    const viewer=page.locator('#glass')
    await page.locator('#gameUI [data-act="inspect"]').click()
    await viewer.waitFor({state:'visible'})
    await key('q')
    await viewer.waitFor({state:'hidden',timeout:5000})
    await mode(/飞行/)
    for (const [k, form, attack] of [['x',/空中型/,/兰帕尔特/],['b',/强力型/,/迪拉休姆/]]) {
      await key(k)
      await mode(form)
      await page.waitForTimeout(1400)
      await key('v')
      await mode(attack)
      await mode(/飞行/)
    }
    await key('c')
    await mode(/地面/)
    await ready()
    await key('z')
    await mode(/复合型/)
    await ready()
    await page.keyboard.down('v')
    await mode(/发射|持续/)
    await page.waitForTimeout(1200)
    await page.keyboard.up('v')
    await ready()
    await key('f')
    await mode(/已持有/)
    assert.deepEqual(errors, [])
    console.log('通过七招、近战、屏障、飞行换型、三种必杀技、落地与解除变身检查')
  } finally {
    await browser.close()
  }
}
check().catch(error => {console.error(error); process.exitCode = 1})
