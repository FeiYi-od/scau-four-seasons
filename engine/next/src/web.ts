// SPDX-License-Identifier: MIT
// A production campus uses the existing verified downloader, inflater and
// retry policy. Node tests and the dedicated development server stay local.
declare const __MOVEMENT_WEB__:boolean
export const onSite=typeof __MOVEMENT_WEB__!=='undefined'&&__MOVEMENT_WEB__

type Reader=(path:string)=>Promise<ArrayBuffer>
let request:Reader|undefined

// Join the campus loading wave. Keep each expanded buffer only until its
// first owner claims it. Never fetch all the parked cars or the source ZIP.
export function campusMotionFiles(files:Record<string,string>|undefined,read:Reader,customVehicle:boolean){
  function path(key:string){
    if(!files||!Object.hasOwn(files,key))throw Error('动作资源未登记 · '+key)
    return files[key]
  }
  const keys=['joints.wasm','motions.bin','apron.json','clearance.json.gz','fleet/index.json']
  if(!customVehicle)keys.push('car.glb')
  const primed=new Map<string,ArrayBuffer>()
  request=async key=>{
    const bytes=primed.get(key)
    if(!bytes)return read(path(key))
    primed.delete(key)
    return bytes
  }
  return {
    paths:keys.map(path),
    prepare:()=>Promise.all(keys.map(async key=>{primed.set(key,await read(path(key)))}))
  }
}
export async function motionBytes(key:string){
  if(!request)throw Error('校园动作资源尚未就绪')
  return request(key)
}
