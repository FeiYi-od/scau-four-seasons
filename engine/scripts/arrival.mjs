// SPDX-License-Identifier: MIT
// The same plate and keyframes drive Remotion and the playable page.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const read=(path)=>readFileSync(new URL('../src/app/'+path,import.meta.url))
export const plates=['avenue','rider','branch','court','player','brush','lake','photo','hall','team']
export function arrival(emit){
  const files={}
  const wind=Array.from({length:24},(_,i)=>{
    const x=(i*43)%118-7,t=7+i%7,d=-(i*31%113)/9,w=i%3===1?3:5+i*11%13
    return '<i style="--x:'+x+'%;--t:'+t+'s;--d:'+d.toFixed(2)+'s;--w:'+w+'px"></i>'
  }).join('')
  const {repository}=JSON.parse(read('../../package.json'))
  const markup=read('arrival.html').toString().replace('{{wind}}',wind).replace('{{repository}}',repository.url)
  const art=plates.map(name=>{
    const bytes=read('arrival/'+name+'.webp'),hash=createHash('sha256').update(bytes).digest('hex').slice(0,12)
    const path='arrival/'+name+'.'+hash+'.webp'
    if(emit){emit(path,bytes);files[name]=path}
    return [name,bytes]
  })
  function page(local){
    return art.reduce((html,[name,bytes])=>{
      const url=local?'data:image/webp;base64,'+bytes.toString('base64'):'./'+files[name]
      // Bind the same decoded cut-out to its light pass. The browser
      // deduplicates the image. Defer this binding for unseen shots.
      return html.replace('{{'+name+'}}',url)
    },markup)
  }
  return {page,files,css:read('arrival.css').toString()}
}
