// SPDX-License-Identifier: MIT
// A single local source selection. No host filesystem path or URL is retained.
export const modelFormats=['glb','vrm','fbx','obj','pmx','pmd'] as const
export type ModelFormat=typeof modelFormats[number]
export const modelAccept='.glb,.vrm,.fbx,.obj,.pmx,.pmd,.mtl,.png,.jpg,.jpeg,.webp,.bmp,.tga,.json,model/gltf-binary'
const limit=64*1024**2
const extension=(name:string)=>name.split('.').pop()?.toLowerCase() as ModelFormat
const clean=(name:string)=>name.normalize('NFC').replace(/\\/g,'/').replace(/^(?:\.\/)+/,'')
const path=(file:File)=>clean(file.webkitRelativePath||file.name)
const fold=(s:string)=>s.normalize('NFC').toLowerCase()
export function selection(files:readonly File[]){
  const unique=Array.from(new Set(files))
  if(unique.length>128)throw Error('请只选择一个角色和对应的材质、骨名表及贴图')
  const sources=unique.filter(f=>modelFormats.includes(extension(f.name)))
  if(sources.length!==1)throw Error(sources.length?'一次只能导入一位角色，请仅选择一个主模型':'请选择 GLB、VRM、FBX、OBJ、PMX 或 PMD 模型')
  const root=sources[0],format=extension(root.name)
  if(!root.size||unique.some(f=>!Number.isSafeInteger(f.size)||f.size<0))throw Error('模型文件为空或已失效')
  if(unique.reduce((sum,f)=>sum+f.size,0)>limit)throw Error('本次模型和贴图超过 64 MB，请精简后再试')
  const companions=unique.filter(f=>f!==root)
  const dir=path(root).slice(0,-root.name.length)
  function find(name:string,from=dir){
    const relative=clean(name)
    if(!relative||relative.startsWith('/')||/[:?#%<>"|\x00-\x1f]/.test(relative)||relative.split('/').includes('..'))
      throw Error('请把引用改为相对路径，并与模型一起选择')
    const exact=fold(from+relative),leaf=fold(relative.split('/').pop()!)
    const byPath=companions.filter(f=>fold(path(f))===exact)
    const chosen=byPath.length?byPath:companions.filter(f=>fold(f.name)===leaf)
    if(chosen.length>1)throw Error('存在重名文件，请先区分 '+relative)
    if(!chosen.length)throw Error('请和模型一起选择 '+relative)
    return chosen[0]
  }
  return {root,format,companions,find,folder:(f:File)=>path(f).slice(0,-f.name.length)}
}
export type Selection=ReturnType<typeof selection>
declare const __BUILTIN_AVATARS__:boolean
export async function asGlb(source:Selection){
  const {root,format}=source
  const bytes=await root.arrayBuffer()
  if(format==='glb'||format==='vrm')return bytes
  if(typeof __BUILTIN_AVATARS__!=='undefined'&&__BUILTIN_AVATARS__)throw Error('本版本仅使用内置角色')
  const {transcode}=await import('../view/avatar/transcode')
  const out=await transcode(source,bytes)
  if(!out.byteLength||out.byteLength>limit)throw Error('转换后的 GLB 超过 64 MB，请降低面数或贴图尺寸')
  return out
}
