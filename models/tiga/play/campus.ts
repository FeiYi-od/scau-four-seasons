// The compiler resolves this standalone browser entry relative to engine/src/app.
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import R from '@dimforge/rapier3d-compat'
import {World} from '../kernel/world'
import {ready} from '../kernel/physics'
import {DT} from '../kernel/protocol'
import {View} from '../view/scene'
import {assets, manifest} from './assets'
import {enterWorld} from './entry'
import {attachScreen} from './display'
import {status, handOver} from './arrival'
import './style.css'

async function start() {
  const [data] = await Promise.all([assets(), ready()])
  status(82, '准备场地')
  const w = new World(data.def)
  const chosen = manifest.preview?.character
  const lead = chosen && data.art?.list.flatMap(row => row.clothes)
    .find(o => o.id === chosen || o.id === chosen + '-home')
  if (lead) w.run({type:'appearance', model:'custom', asset:lead.asset})
  enterWorld(w, 'here_-2892_6245_0_0_935')
  status(86, '绘制街景')
  attachScreen()
  const compact = matchMedia('(pointer: coarse)').matches || innerWidth < 700
  const canvas = document.querySelector('canvas')!
  // Changing the chase camera by >100 m can evict a site with a pending
  // parallel link. Chromium then queries the retired program (GL_INVALID_VALUE).
  // Use Three's synchronous linking path on this dedicated context only.
  const gl = canvas.getContext('webgl2', {antialias:!compact, alpha:false, powerPreference:'high-performance'})
  if (!gl) throw Error('需要浏览器支持 WebGL 2')
  const extension = gl.getExtension.bind(gl)
  gl.getExtension = ((name:string) => name === 'KHR_parallel_shader_compile' ? null : extension(name)) as typeof gl.getExtension
  const view = new View(w, canvas, data, compact)
  await Promise.all([view.player.ready, view.landscape?.prime(w.actor.p), view.warmCast()])
  status(95, '加载角色')
  view.scale = 1
  view.resize()
  view.frame(.015)
  const app = await import(location.origin + '/lab/main.mjs')
  await app.mount({T, R, w, view, GLTFLoader, DT})
  handOver(true)
}

start().catch(error => {
  status(1, '加载失败，请检查校园和角色资源是否完整')
  document.body.dataset.failed = 'true'
  console.error(error)
})
