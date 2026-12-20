// SPDX-License-Identifier: MIT
import {constants} from 'node:fs'
import {lstat,open,realpath,writeFile} from 'node:fs/promises'
import {dirname,isAbsolute,join,relative,resolve,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'
import {convertMmd} from './convert'
import {fileLimit} from './textures'
import {MiB} from './read'

const usage='node --import tsx scripts/avatar/mmd/cli.ts <模型.pmx|模型.pmd> <新文件.glb> [--scale 0.08] [--strict-textures | --no-textures]'

async function binary(path:string,limit:number){
  const stat=await lstat(path)
  if(!stat.isFile()||stat.size<1||stat.size>limit)throw Error('仅支持限额内的普通文件，不读取链接或设备')
  const handle=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0))
  try{
    const file=await handle.stat()
    if(!file.isFile()||stat.ino!==file.ino||stat.dev!==file.dev||file.size!==stat.size)
      throw Error('文件在读取前发生变化')
    const data=new Uint8Array(file.size)
    for(let i=0;i<data.length;){
      const {bytesRead}=await handle.read(data,i,data.length-i,i)
      if(!bytesRead)throw Error('文件在读取中被截断')
      i+=bytesRead
    }
    return data
  }finally{await handle.close()}
}

export async function main(args:string[]){
  const {values,positionals:[source,dest,...extra]}=parseArgs({args,allowPositionals:true,options:{
    help:{type:'boolean'},scale:{type:'string'},'strict-textures':{type:'boolean'},'no-textures':{type:'boolean'}
  }})
  if(values.help){console.log(usage);return}
  if(!source||!dest||extra.length||!/\.(pmx|pmd)$/i.test(source)||!/\.glb$/i.test(dest)||
    values['no-textures']&&values['strict-textures'])throw Error(usage)
  const base=await realpath(dirname(resolve(source)))
  const readTexture=async(key:string)=>{
    try{
      const parts=key.split('/')
      let path=base
      for(const folder of parts.slice(0,-1)){
        path=join(path,folder)
        const stat=await lstat(path)
        if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('不允许通过链接读取贴图')
      }
      const file=join(path,parts.at(-1)!)
      const within=relative(base,await realpath(file))
      if(within==='..'||within.startsWith('..'+sep)||isAbsolute(within))throw Error('贴图超出模型目录')
      return await binary(file,fileLimit)
    }catch(error){
      if((error as NodeJS.ErrnoException).code==='ENOENT')return null
      throw Error('无法安全读取普通贴图文件 '+key)
    }
  }
  const input=await binary(source,64*MiB)
  const {glb,report}=await convertMmd(input,{readTexture:values['no-textures']?undefined:readTexture,
    strictTextures:values['strict-textures'],scale:values.scale===undefined?undefined:Number(values.scale)})
  await writeFile(dest,glb,{flag:'wx'})
  console.log(JSON.stringify(report,null,2))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  main(process.argv.slice(2)).catch(error=>{console.error((error as Error).message);process.exitCode=1})
}
