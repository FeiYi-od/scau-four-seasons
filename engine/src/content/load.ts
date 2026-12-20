import {existsSync,readdirSync,readFileSync} from 'node:fs'
import {campusInputs} from '../adapters/campus'
import type {Input} from './compiler'
import {blenderSource} from './blender'
import {AddonSchema,MountSchema,mountAddon} from './addons'

function files(dir:string){
  return existsSync(dir)?readdirSync(dir).filter(n=>n.endsWith('.json')).sort().map(n=>dir+'/'+n):[]
}
function read(path:string){
  try{return JSON.parse(readFileSync(path,'utf8'))}
  catch(error){throw Error('Cannot load '+path+' · '+(error as Error).message)}
}
// Discovery lists templates even before their first installation. One
// uninstalled draft must not prevent authors from finding the other inputs.
export function availableAddons(inputs:Input[]){
  return files('content/addons').map(source=>{
    try{
      const {id,ports,content}=AddonSchema.parse(read(source))
      if(source!=='content/addons/'+id+'.json')throw Error('addon-id')
      const installed=inputs.filter(i=>i.mount?.source===source).map(i=>(i.data as {map:string}).map)
      return {id,title:content.title,ports,source,installed}
    }catch(error){return {source,error:(error as Error).message.slice(0,500)}}
  })
}
export function loadSources(map?:string,build?:{projectBays?:boolean}):Input[]{
  const inputs:Input[]=(!map||map==='campus')&&existsSync('content/venues/arena.json')?campusInputs(build):[]
  for(const file of files('content/packs')){
    const data=read(file)
    if(map&&data?.map!==map)continue
    inputs.push({file,data})
  }
  for(const file of files('content/generated')){
    const data=read(file)
    if(map&&data?.map!==map)continue
    inputs.push(blenderSource(file,data).input)
  }
  for(const path of files('content/installs')){
    const raw=read(path)
    if(map&&raw?.map!==map)continue
    const link=MountSchema.parse(raw)
    const origin='content/addons/'+link.addon+'.json'
    inputs.push(mountAddon(link,read(origin),path,origin))
  }
  return inputs
}
