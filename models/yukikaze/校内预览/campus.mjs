// SPDX-License-Identifier: MIT
// Mounted only by the optional local build. Use one decoded GLB for every row.
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {mountFleet} from './fleet.mjs'
import report from './fleet.json'

export function installLakeDisplay(scene, params) {
  const key = params.get('yukikaze')
  const mode = params.get('size') === 'actual' ? 'actual' : 'fit'
  const sites = report.lakes.filter(lake => lake[mode] && (key === 'all' || key === lake.key)).map(lake => ({...lake}))
  if (!sites.length) return
  let loading = false
  const nearby = (lake, eye) => lake[mode].centers.some(([x,z]) =>
    (eye.x-x)**2 + (eye.z-z)**2 < 340**2)
  return eye => {
    if (!loading && sites.some(lake => nearby(lake, eye))) {
      loading = true
      new GLTFLoader().load('./yukikaze.glb', ({scene:ship}) => {
        for (const lake of sites) {
          const fleet = mountFleet(scene, ship, report)
          lake.display = fleet
        }
      }, undefined, err => console.error('雪风号预览加载失败', err))
    }
    for (const lake of sites) {
      if (!lake.display) continue
      const visible = nearby(lake, eye)
      if (visible === lake.shown) continue
      if (visible) lake.display.show(lake.key, mode)
      else lake.display.hide()
      lake.shown = visible
    }
  }
}
