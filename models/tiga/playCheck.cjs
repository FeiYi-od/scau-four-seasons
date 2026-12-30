const assert = require('node:assert/strict')
const {existsSync} = require('node:fs')
const {createRequire} = require('node:module')
const path = require('node:path')
const engine = createRequire(path.resolve(__dirname, '../../engine/package.json'))
const {chromium} = engine('playwright-core')

async function check() {
  const executablePath = process.env.CHROME_PATH || chromium.executablePath()
  const browser = await chromium.launch({
    ...(existsSync(executablePath) ? {executablePath} : {channel:'chrome'}),
    headless:true,
    args:['--mute-audio', '--enable-gpu', '--enable-webgl', '--enable-unsafe-swiftshader']
  })
  try {
    const page = await browser.newPage({viewport:{width:1450, height:879}})
    const errors = [], resources = new Set()
    page.setDefaultTimeout(45000)
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', m => {
      if (/Shader Error|GL_INVALID|failed to compile|LINK_STATUS|TypeError|ERROR: 0:|音效载入失败|动作拟音载入失败/i.test(m.text()))
        errors.push(m.text().slice(0, 320))
    })
    page.on('response', res => {
      const name = new URL(res.url()).pathname
      if (name.startsWith('/lab/') && res.ok()) resources.add(name.slice(5))
      if (res.status() >= 400) errors.push(name + ' ' + res.status())
    })
    const url = 'http://127.0.0.1:' + Number(process.env.PORT || 4457) + '/'
    await page.goto(url, {waitUntil:'domcontentloaded', timeout:145000})
    const visible = (sel, timeout = 45000) => page.locator(sel).waitFor({state:'visible', timeout})
    const mode = re => page.locator('#mode').filter({hasText:re}).waitFor({state:'visible'})
    try {
      await page.locator('#boot').waitFor({state:'detached', timeout:145000})
      await visible('#gameUI .action')
      assert.deepEqual([...resources].sort(), ['field-sfx.wav','giant-sfx.wav','main.mjs','target-m1.glb','tiga.glb'])
      const viewer = page.locator('#glass')
      for (const exit of ['Escape', 'q']) {
        await page.keyboard.press('q')
        await visible('#glass')
        await page.keyboard.press('e')
        await page.keyboard.press(exit)
        await viewer.waitFor({state:'hidden', timeout:5000})
        await mode(/步行/)
      }
      await page.keyboard.press('e')
      await mode(/已持有/)
      await page.keyboard.press('f')
      await visible('#beam')
      await visible('#charge')
      assert.equal(await page.locator('#others button').count(), 10)
      for (const [width, height] of [[1450,879],[390,844],[844,390],[1280,800]]) {
        await page.setViewportSize({width, height})
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        const outside = await page.locator('#gameUI button:visible').evaluateAll(items =>
          items.filter(el => {
            const r = el.getBoundingClientRect()
            return r.x < -.5 || r.y < -.5 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5
          }).map(el => el.textContent))
        assert.deepEqual(outside, [], '按钮越界 ' + width + ' × ' + height + ' ' + outside.join('、'))
      }
      await page.keyboard.press('2')
      await mode(/释放/)
      await visible('#others')
      await page.keyboard.press('Tab')
      await visible('#sight')
      await page.keyboard.press('v')
      await mode(/发射/)
      await visible('#others')
      for (const [key, form] of [['x','空中型'],['b','强力型'],['z','复合型']]) {
        await page.keyboard.press(key)
        await mode(form)
        await visible('#others')
        assert(await page.locator('#sight').isVisible())
      }
      await page.keyboard.press('f')
      await mode(/已持有/)
      await page.locator('#charge').waitFor({state:'hidden'})
      assert.deepEqual(errors, [])
      console.log('通过拾取、变身、四种视口、计时器闪光、第一人称、短射、三种形态与解除变身检查')
    } catch (error) {
      console.error('页面异常', errors, await page.locator('#mode').allTextContents())
      throw error
    }
  } finally {
    await browser.close()
  }
}

check().catch(error => {console.error(error); process.exitCode = 1})
