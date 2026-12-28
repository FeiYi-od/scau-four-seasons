// SPDX-License-Identifier: MIT
// Only imported in the disposable local campus build. The hull is already in metres.
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {createShore} from './shore.mjs'
import lake from './lake.json'

export function installLakeVisit({view, hud, input, world, capture}) {
  const shore = createShore(lake)
  const pose = {...lake.start}
  const canvas = view.renderer.domElement
  const board = document.createElement('button')
  board.id = 'lake-board'
  board.type = 'button'
  board.hidden = true
  board.textContent = '登上雪风号'
  board.setAttribute('aria-keyshortcuts', 'P')
  const style = document.createElement('style')
  style.textContent = `
    #lake-board, #lake-cancel {
      border:1px solid #ddfff16b; background:#074b46f5; color:#fffcf2; border-radius:12px;
      box-shadow:0 3px 14px #0929304d; font:600 15px/1.4 system-ui,sans-serif;
      min-height:44px; padding:10px 17px; pointer-events:auto; touch-action:manipulation;
    }
    #lake-board { position:fixed; left:50%; transform:translateX(-50%);
      top:max(66px,calc(env(safe-area-inset-top) + 48px)); z-index:12; white-space:nowrap; }
    @media(pointer:fine){ #lake-board::after { content:'P'; margin-left:12px; padding:1px 5px;
      border:1px solid #fff7; color:#f6ce81; border-radius:5px; font-size:12px; } }
    #lake-trip { inset:0; margin:0; padding:0; border:0; width:100%; height:100%;
      max-width:none; max-height:none; overflow:hidden; background:#074b46; }
    #lake-trip iframe { display:block; width:100%; height:100%; border:0; }
    #lake-cancel { position:absolute; right:14px; top:14px; }
  `
  document.head.append(style)
  document.body.append(board)
  let ship, loading = false, dialog = null

  function place() {
    ship.position.set(pose.x, lake.level, pose.z)
    ship.rotation.y = pose.yaw
    ship.updateMatrixWorld(true)
  }

  function boardShip() {
    if (dialog || board.hidden || !ship || hud.paused || !input.active) return
    const before = hud.sound.enabled
    input.mouse.end()
    input.reset()
    input.active = false
    if (before) hud.sound.toggle()
    board.hidden = true
    dialog = document.createElement('dialog')
    dialog.id = 'lake-trip'
    dialog.setAttribute('aria-label', '洪泽湖 · 雪风号')
    const frame = document.createElement('iframe')
    frame.title = '雪风号湖上试航'
    frame.allowFullscreen = true
    const cancel = document.createElement('button')
    cancel.id = 'lake-cancel'
    cancel.textContent = '取消登舰'
    const src = new URL('./lake.html', location.href)
    src.search = new URLSearchParams({campus:'1', x:pose.x, z:pose.z, yaw:pose.yaw})
    src.hash = 'chase'
    const timer = setTimeout(() => {
      cancel.textContent = '加载超时 · 返回校园'
    }, 60000)

    function leave() {
      clearTimeout(timer)
      removeEventListener('message', receive)
      frame.remove()
      dialog.close()
      dialog.remove()
      dialog = null
      input.reset()
      input.active = true
      if (before !== hud.sound.enabled) hud.sound.toggle()
      canvas.focus({preventScroll:true})
      update()
    }

    function receive(event) {
      if (event.origin !== location.origin || event.source !== frame.contentWindow) return
      const {type,x,z,yaw} = event.data ?? {}
      if (type === 'yukikaze:ready') {
        clearTimeout(timer)
        cancel.hidden = true
        frame.focus()
      } else if (type === 'yukikaze:return') {
        if ([x,z,yaw].every(Number.isFinite) && shore.clear(x,z,yaw)) {
          Object.assign(pose,{x,z,yaw})
          place()
        }
        leave()
      }
    }

    // A modal dialog isolates keyboard, pointer and touch from the underlying world.
    addEventListener('message', receive)
    dialog.addEventListener('cancel', e => {
      e.preventDefault()
      if (!cancel.hidden) leave()
    })
    cancel.onclick = leave
    frame.src = src.href
    dialog.append(frame,cancel)
    document.body.append(dialog)
    dialog.showModal()
  }

  board.onclick = boardShip
  addEventListener('keydown', event => {
    if (event.code !== 'KeyP' || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
        event.isComposing || board.hidden || event.target.closest?.('input,textarea,[contenteditable]')) return
    event.preventDefault()
    boardShip()
  }, true)

  function update() {
    if (dialog) return
    const [x,,z] = capture ? view.camera.position.toArray() : world.actor.p
    const distance = Math.hypot(x-pose.x,z-pose.z)
    if (!loading && distance < 340) {
      loading = true
      new GLTFLoader().load('./yukikaze.glb', ({scene}) => {
        ship = scene
        ship.name = 'Yukikaze.Hongze'
        place()
        view.scene.add(ship)
        update()
      }, undefined, error => console.error('洪泽湖船模加载失败', error))
    }
    if (ship) ship.visible = distance < 340
    const visible = ship && distance < 155 && !hud.paused && input.active && !hud.editing && !view.handset
    if (board.hidden === Boolean(visible)) board.hidden = !visible
  }
  return {update, get active() { return !!dialog }}
}
