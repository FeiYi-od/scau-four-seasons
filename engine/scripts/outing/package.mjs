// SPDX-License-Identifier: MIT
// yc5991, scau-wushan #54 and #55. Build data from the selected campus
// rather than checking in solver output tied to a previous set of roads.
import {readFileSync} from 'node:fs'
import {siteGzip} from '../siteGzip.mjs'
import {register} from 'tsx/esm/api'

const encoded=(dir,files)=>JSON.stringify(Object.fromEntries(files.map(file=>{
  const data=readFileSync('optional/'+dir+'/'+file)
  return file==='commuter.glb'?[file+'.gz',siteGzip(data,{level:9}).toString('base64')]:[file,data.toString('base64')]
})))

export function inventoryDefines(){
  return {__CAMPUS_CARRY__:encoded('carry',[
    'hiking.glb','duffel.glb','stretch_poplin.webp','stretch_poplin_nor_gl.webp',
    'stretch_poplin_rough.webp','denim_nor.webp','denim.webp'
  ])}
}

export async function outingDefines(_scratch,def){
  const unregister=register()
  try{
    const {routes}=await import('./routes.ts')
    const {lanes,skyline}=await routes(def)
    return {
      __OUTING_PLANE__:encoded('art',['commuter.glb','metal_plate_02.webp','metal_plate_02_nor_gl.webp','metal_plate_02_rough.webp']),
      __OUTING_LANES__:JSON.stringify(lanes),__OUTING_SKYLINE__:JSON.stringify(skyline.toString('base64'))
    }
  }finally{await unregister()}
}
