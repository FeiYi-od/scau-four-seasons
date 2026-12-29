export function installSouthwest(options:{
  T: object
  GLTFLoader: unknown
  R: unknown
  merge: unknown
  w: import('../../engine/src/kernel/world').World
  view: import('../../engine/src/view/scene').View
  models: Record<string,unknown>
  files: Record<string,unknown>
  read: (path:string)=>Promise<ArrayBuffer>
  capture: boolean
  contacts?: NonNullable<Awaited<ReturnType<typeof import('../../engine/next/src/project').connect>>>['contacts']
  active: ()=>boolean
  primaryBusy: ()=>boolean
}): {use():boolean; frameFrom(eye?:number[]):void; step(dt:number):void; inspect():unknown; ready(): Promise<void> | undefined} | undefined
