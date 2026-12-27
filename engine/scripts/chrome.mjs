import {chromium} from 'playwright-core'
import {existsSync} from 'node:fs'
import {homedir} from 'node:os'
export async function launch(){
  const paths=[process.env.CHROME_PATH,chromium.executablePath(),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/chromium','/usr/bin/google-chrome']
  const executablePath=paths.find(p=>p&&existsSync(p))
  if(!executablePath)throw Error('Set CHROME_PATH or run npx playwright-core install chromium')
  return chromium.launch({executablePath,headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--enable-webgl',
    ...(process.platform==='darwin'?['--use-angle=metal']:['--enable-unsafe-swiftshader'])]})
}
// The portrait studio pauses simulation on a fresh campus visit. Use the
// visible entry button before waiting for a tick, including on touch screens.
export async function enterWorld(page,touch){
  await page.waitForFunction(()=>!!window.wushan?.actor&&!document.querySelector('#boot'))
  if(await page.evaluate(()=>window.wushan.overlay())!=='admission')return false
  const skip=page.locator('.admission button[data-id=skip]:visible').first()
  if(touch)await skip.tap()
  else await skip.click()
  await page.waitForSelector('.admission',{state:'detached'})
  return true
}
// Bring up the same controls a player would reach after standing still.
export async function wakeControls(page,touch){
  if(!await page.locator('#hud.resting').count())return
  const {width,height}=page.viewportSize()
  if(touch)await page.touchscreen.tap(Math.round(width*.52),Math.round(height*.42))
  else await page.mouse.move(width-144,69,{steps:2})
  await page.locator('#hud:not(.resting)').waitFor({state:'attached',timeout:4000})
}
export async function cleanShot(page,path){
  if(!await page.evaluate(()=>!!document.pointerLockElement))await page.mouse.move(-8,-8)
  await page.evaluate(()=>document.activeElement?.blur())
  await page.waitForTimeout(260)
  await page.screenshot({path,animations:'disabled'})
}

// Rejected draws can be logged at warning level while the UI and game
// continue normally. Collapse the per-context prefix on repeated warnings.
export function rejectedDraw(message){
  if(/GL_INVALID_(OPERATION|ENUM|VALUE|FRAMEBUFFER_OPERATION)|GL_OUT_OF_MEMORY|WebGLProgram: Shader Error|WebGL: INVALID_/i.test(message))
    return message.replace(/\[\.WebGL-[^\]]*\]\s*/,'').slice(0,240)
}

// A captured scene has no requestAnimationFrame loop. Finish the same
// terrain handover a real player sees before sending pointer input.
// Each frame is zero simulated ticks so it cannot accelerate the test.
export async function settleCapture(page){
  for(let pass=0;pass<8;pass++){
    await page.evaluate(async()=>{
      await window.wushan.warm()
      window.wushan.renderSteps(0)
    })
    if(!await page.locator('#view[aria-busy=true]').count())return
  }
  throw Error('scene-handover-still-pending')
}
